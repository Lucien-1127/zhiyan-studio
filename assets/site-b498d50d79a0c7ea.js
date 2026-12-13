'use strict';

const root = document.documentElement;
const themeButton = document.querySelector('#theme');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
let preference;
try {
  preference = localStorage.getItem('zhiyan-theme');
} catch { /* Some browsers block storage for local files. */ }
function renderTheme() {
  const dark = preference === 'dark' || (preference !== 'light' && systemTheme.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-label', dark ? '切換為淺色模式' : '切換為深色模式');
  themeButton.title = themeButton.getAttribute('aria-label');
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
}
renderTheme();
themeButton.hidden = false;
systemTheme.addEventListener('change', renderTheme);
themeButton.addEventListener('click', () => {
  preference = root.dataset.theme === 'light' ? 'dark' : 'light';
  renderTheme();
  try { localStorage.setItem('zhiyan-theme', preference); } catch { /* Session choice still applies. */ }
});

const menu = document.querySelector('#menu');
const menuToggle = menu.querySelector('summary');
function closeMenu(restoreFocus) {
  if (!menu.open) return;
  menu.open = false;
  if (restoreFocus) menuToggle.focus();
}
menu.querySelector('nav').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  closeMenu(false);
  const heading = document.querySelector(link.hash + ' h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) closeMenu(true);
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) closeMenu(false);
});
document.addEventListener('focusin', event => {
  if (!menu.contains(event.target)) closeMenu(false);
});
window.matchMedia('(min-width: 54.01rem)').addEventListener('change', event => {
  if (event.matches) closeMenu(false);
});

const contactForm = document.querySelector('#contactForm');
const contactMailto = document.querySelector('#contact-email').getAttribute('href');
const contactEmail = contactMailto.slice('mailto:'.length);
const plan = document.querySelector('#plan');
const draftResult = document.querySelector('#draftResult');
const draftText = document.querySelector('#draftText');
const copyStatus = document.querySelector('#copyStatus');
const openDraft = document.querySelector('#openDraft');
openDraft.href = contactMailto;
document.querySelector('#draftRecipient').textContent = contactEmail;
contactForm.hidden = false;
function discardDraft() {
  draftResult.hidden = true;
  draftText.value = '';
  openDraft.href = contactMailto;
  copyStatus.textContent = '';
}
document.querySelectorAll('[data-plan], [data-service]').forEach(link => {
  link.addEventListener('click', () => {
    if (link.dataset.plan) plan.value = link.dataset.plan;
    if (link.dataset.service) contactForm.elements.service.value = link.dataset.service;
    discardDraft();
  });
});
contactForm.addEventListener('input', event => {
  event.target.setCustomValidity?.('');
  discardDraft();
});
contactForm.addEventListener('change', discardDraft);
contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  for (const field of [contactForm.elements.name, contactForm.elements.message]) {
    if (!field.value.trim()) {
      field.setCustomValidity('請填寫這個欄位。');
      field.reportValidity();
      return;
    }
  }
  const data = new FormData(contactForm);
  const read = name => String(data.get(name) || '').trim();
  const subject = '【智研先聊聊】' + read('name') + '－' + read('plan');
  const body = [
    '稱呼：' + read('name'), '電子郵件：' + read('email'),
    '想了解的方案：' + read('plan'), '職業／公司：' + (read('company') || '未填寫'),
    '煩惱類型：' + (read('service') || '未指定'), '預算範圍：' + (read('budget') || '尚未確定'),
    '', '目前最煩的重複事：', read('message')
  ].join('\r\n');
  const status = document.querySelector('#formStatus');
  const submitBtn = document.querySelector('#submitBtn');
  submitBtn.disabled = true;
  status.textContent = '送出中…';
  try {
    const payload = {
      '稱呼': read('name'), '電子郵件': read('email'),
      '想了解的方案': read('plan'), '煩惱類型': read('service') || '未指定',
      '職業／公司': read('company') || '未填寫', '預算範圍': read('budget') || '尚未確定',
      '你的煩惱': read('message'),
      _subject: subject, _honey: read('_honey'), _captcha: 'false'
    };
    const response = await fetch('https://formsubmit.co/ajax/' + contactEmail, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === 'false' || result.success === false) {
      throw new Error('send failed');
    }
    status.textContent = '已送出，謝謝你。通常一個工作天內回覆，也可以加 LINE（vbn920）先聊。';
    contactForm.reset();
    draftResult.hidden = true;
  } catch {
    status.textContent = '送出遇到問題，請用下方備援方式寄出，或加 LINE（vbn920）。';
    draftText.value = '主旨：' + subject + '\r\n\r\n' + body;
    draftResult.hidden = false;
    openDraft.href = contactMailto + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    draftResult.scrollIntoView({ block: 'nearest' });
  } finally {
    submitBtn.disabled = false;
  }
});
document.querySelector('#copyDraft').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(draftText.value);
    copyStatus.textContent = '已複製草稿。';
  } catch {
    draftText.focus();
    draftText.select();
    copyStatus.textContent = '已選取草稿，可使用裝置的複製功能。';
  }
});

const answers = [
  { keys: ['試做', '內容', 'line', '自動回覆', '拿到'], text: '兩個試做選一個，各 NT$4,900：內容試做給你 30 個題目、FB 與 IG 草稿各 7 篇、私訊回覆範本和追蹤表；LINE 自動回覆試做把官方帳號設定好，照你的規則回 10 題，答不出來轉真人。做完一個，另一個加購 NT$3,900，兩個一起 NT$7,900，前 3 名合計。' },
  { keys: ['費用', '價格', '多少錢', '預算', '報價', '訂金', '退'], text: '先聊 15 分鐘免費。試做 NT$4,900，訂金 NT$1,000，檢查沒問題再付 NT$3,900，沒做到說好的訂金全退。之後固定做法 NT$12,900 起，資料隨問隨找 NT$24,900 起，月維運 NT$990 可選不綁約。' },
  { keys: ['檢查', '一頁紙', '視同'], text: '開工前一頁紙寫清含什麼、不含什麼、你要提供什麼、怎麼檢查。做完逐項一起打勾，沒問題再付尾款；交給你後 7 個工作天沒回覆，視同檢查通過。' },
  { keys: ['保證', '收入', '爆文', '排名', '不能', '邊界', '不做'], text: '我不保證營收、爆文或排名，也不取代律師醫師等專業判斷，不碰你的個人帳號、不群發。保證的是做到說好的東西，做不到退訂金。' },
  { keys: ['開始', '聯絡', '洽談', '信箱', '郵件', 'email', 'proton'], text: '可寄信到 ' + contactEmail + '、用表單直接送出，或加 LINE（vbn920）。先聊 15 分鐘免費，不適合我會直說。' },
  { keys: ['法律', '合約', '法規', '判決', '查證', '出處'], text: '查證類工作會附上出處，你可以自己對。重要結果仍需由合格專業人士確認，不構成法律意見。' },
  { keys: ['資料', '隨問隨找', '文件', '報價'], text: 'NT$24,900 起的方案會把你的菜單、價目、規定和常見問答整理好，問了就找得到，答不出來轉真人，不亂編。' }
];
function findAnswer(question) {
  const query = question.toLowerCase();
  let bestScore = 0;
  let reply = '這個問題需要了解實際工作。請在洽談需求表單說明，或直接寄信到 ' + contactEmail + '。';
  for (const answer of answers) {
    const score = answer.keys.reduce((sum, key) => sum + (query.includes(key) ? key.length : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      reply = answer.text;
    }
  }
  return reply;
}
const chat = document.querySelector('#chat');
const chatOpen = document.querySelector('#chatOpen');
const chatLog = document.querySelector('#chatLog');
const chatInput = document.querySelector('#chatInput');
function replyTo(question) {
  const query = question.trim();
  if (!query) return;
  const userMessage = document.createElement('p');
  userMessage.className = 'question';
  userMessage.textContent = query;
  const answer = document.createElement('p');
  answer.textContent = findAnswer(query);
  chatLog.append(userMessage, answer);
  chatLog.scrollTop = chatLog.scrollHeight;
}
if (typeof chat.showModal === 'function') {
  chatOpen.hidden = false;
  chatOpen.addEventListener('click', () => chat.showModal());
  chat.addEventListener('close', () => chatOpen.focus());
  chat.querySelector('.quick').addEventListener('click', event => {
    if (event.target.matches('button')) replyTo(event.target.textContent);
  });
  document.querySelector('#chatForm').addEventListener('submit', event => {
    event.preventDefault();
    replyTo(chatInput.value);
    chatInput.value = '';
    chatInput.focus();
  });
}
