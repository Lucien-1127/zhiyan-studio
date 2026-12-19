import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "release", Path(__file__).with_name("release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

GOOD_INDEX = " ".join(f"NT${p:,}" for p in sorted(release.CANONICAL_PRICES))


class PriceCheckTest(unittest.TestCase):
    def test_current_site_prices_pass(self):
        release.check_prices()

    def test_old_price_in_samples_blocked(self):
        with self.assertRaises(ValueError):
            release.check_prices({
                "index.html": GOOD_INDEX,
                "samples.html": "NT$18,000",
                "src/app.js": "NT$4,900",
            })

    def test_missing_canonical_on_index_blocked(self):
        with self.assertRaises(ValueError):
            release.check_prices({
                "index.html": "NT$4,900",
                "samples.html": "",
                "src/app.js": "",
            })


if __name__ == "__main__":
    unittest.main()
