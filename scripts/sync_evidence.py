"""Refresh publicly reproducible site metrics from the pinned legal Git tree."""

import argparse
from datetime import date
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory


ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT_PATH = Path("data/project-evidence.json")
OWNER = "https://github.com/Lucien-1127"
LAW_REPO = "zhiyan-legal"
LAW_DIR = "data/articles"
BEGIN = "<!-- evidence:start -->"
END = "<!-- evidence:end -->"


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def decode(data):
    return json.loads(data, object_pairs_hook=unique_keys)


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], timeout=90)


def checkout(temp, name, supplied=None):
    if supplied is None:
        supplied = Path(temp) / name
        subprocess.run(["git", "clone", "--quiet", "--depth=1", "--single-branch",
                        "--no-checkout", f"{OWNER}/{name}.git",
                        str(supplied)], check=True, timeout=150)
    origin = git(supplied, "remote", "get-url", "origin").decode().strip().removesuffix(".git")
    if origin not in (f"{OWNER}/{name}", f"git@github.com:Lucien-1127/{name}"):
        raise ValueError(f"unexpected upstream for {name}: {origin}")
    rev, day = git(supplied, "show", "-s", "--format=%H %cs", "HEAD").decode().strip().split()
    return supplied, {"revision": rev, "commit_date": day}


def count_articles(editions):
    if not isinstance(editions, dict):
        raise ValueError("law editions must be an object")
    dates = [k for k in editions if re.fullmatch(r"[0-9]{8}", k)]
    if not dates or set(editions).difference(dates, {"_oldver"}):
        raise ValueError("unrecognized law edition format")
    for stamp in dates:
        date.fromisoformat(f"{stamp[:4]}-{stamp[4:6]}-{stamp[6:]}")
    articles = editions[max(dates)]
    if not isinstance(articles, dict) or not articles:
        raise ValueError("empty law edition")
    count = 0
    for number, text in articles.items():
        if not re.fullmatch(r"[1-9][0-9]*(?:-[0-9]+)*", number) or not isinstance(text, str):
            raise ValueError(f"invalid article record: {number}")
        text = text.strip()
        if text and not re.fullmatch(r"[（(]?\s*刪\s*除\s*[）)]?[。.]?", text):
            count += 1
    return count


def law_counts(root, revision):
    listing = git(root, "ls-tree", "-z", f"{revision}:{LAW_DIR}").decode()
    laws, articles = 0, 0
    for entry in listing.rstrip("\0").split("\0"):
        metadata, name = entry.split("\t", 1)
        if not name.endswith(".json"):
            continue
        if not re.fullmatch(r"[A-Z][0-9]{7}\.json", name) or not metadata.startswith("100644 blob "):
            raise ValueError(f"unexpected law file: {name}")
        articles += count_articles(decode(git(root, "show", f"{revision}:{LAW_DIR}/{name}")))
        laws += 1
    return {"laws": laws, "articles": articles}


def collect(args):
    with TemporaryDirectory() as temp:
        legal_root, legal = checkout(temp, LAW_REPO, args.legal_root)
        legal.update(law_counts(legal_root, legal["revision"]))
    return {"schema": 1, LAW_REPO: legal}


def validate(data):
    if not isinstance(data, dict) or data.get("schema") != 1:
        raise ValueError("unexpected evidence schema")
    for name, counters in [(LAW_REPO, ("laws", "articles"))]:
        source = data[name]
        if not re.fullmatch(r"[0-9a-f]{40}", source["revision"]):
            raise ValueError(f"invalid commit for {name}")
        date.fromisoformat(source["commit_date"])
        if any(type(source[key]) is not int or source[key] < 1 for key in counters):
            raise ValueError(f"empty or invalid count for {name}; keeping the last verified snapshot")


def render(data):
    validate(data)
    laws = data[LAW_REPO]
    law = f"{OWNER}/{LAW_REPO}/tree/{laws['revision']}/{LAW_DIR}"
    return f'''      <section class="project-evidence" aria-labelledby="evidence-title">
        <h3 id="evidence-title">公開工程數據</h3>
        <ul class="evidence-list">
          <li><strong>{laws['articles']:,} 條</strong><span>法律研究資料夾收錄 {laws['laws']} 部法規，各取最新收錄版本，排除空白與標記刪除的條次。</span><a href="{law}">核對法規快照</a></li>
        </ul>
        <p>來源版本日期：法律 {laws['commit_date']}。<a href="./{SNAPSHOT_PATH.as_posix()}">下載數據</a> · <a href="{OWNER}/zhiyan-studio/actions/workflows/sync-evidence.yml">查看同步紀錄</a></p>
      </section>'''


def replace_block(page, block):
    if page.count(BEGIN) != 1 or page.count(END) != 1:
        raise ValueError("index.html must have exactly one pair of evidence markers")
    before, rest = page.split(BEGIN)
    _, after = rest.split(END)
    return f"{before}{BEGIN}\n{block}\n{END}{after}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("refresh", "check"))
    parser.add_argument("--legal-root", type=Path, help="existing public zhiyan-legal checkout")
    args = parser.parse_args()
    snapshot = ROOT / SNAPSHOT_PATH
    index = ROOT / "index.html"
    page = index.read_text(encoding="utf-8")
    data = collect(args) if args.action == "refresh" else decode(snapshot.read_bytes())
    new_page = replace_block(page, render(data))
    if args.action == "check":
        if page != new_page:
            raise ValueError("HTML differs from the verified snapshot; refresh the site evidence")
    else:
        snapshot.parent.mkdir(exist_ok=True)
        snapshot.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        index.write_text(new_page, encoding="utf-8")
    print(f"Verified {data[LAW_REPO]['articles']:,} articles.")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, TypeError, ValueError, SyntaxError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error)) from error
