// Firebase AI Logic (Gemini) cho trang web. Tách riêng khỏi app.js: nếu AI chưa bật, phần còn lại vẫn chạy.
import { getApps, getApp, initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-ai.js';
import { firebaseConfig, aiConfig } from './firebase-config.js';
import { STAFF_PROMPT, CHAT_PROMPT, normalizeStaff, miniMarkdown } from './ai-core.mjs?v=23.7';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// App Check chỉ bật khi đã có site key reCAPTCHA Enterprise trong firebase-config.js.
if (aiConfig.recaptchaEnterpriseKey || aiConfig.recaptchaV3Key) {
  const m = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js');
  const provider = aiConfig.recaptchaEnterpriseKey
    ? new m.ReCaptchaEnterpriseProvider(aiConfig.recaptchaEnterpriseKey)
    : new m.ReCaptchaV3Provider(aiConfig.recaptchaV3Key);
  const appCheck = m.initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  // Lấy thử mã App Check để biết lý do nếu Google từ chối (key sai dự án, thiếu tên miền…).
  window.__appCheckProbe = () => m.getToken(appCheck, true).then(() => 'App Check lấy mã được.', (e) => 'App Check: ' + (e?.code || '') + ' ' + String(e?.message || e).slice(0, 300));
}

const ai = getAI(app, { backend: new GoogleAIBackend() });
const person = Schema.object({ properties: { name: Schema.string(), grade: Schema.string() } });
const staffModel = getGenerativeModel(ai, {
  model: aiConfig.model,
  systemInstruction: STAFF_PROMPT,
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: Schema.object({
      properties: {
        female: Schema.array({ items: person }),
        male: Schema.array({ items: person }),
        leaders: Schema.array({ items: Schema.string() }),
        unclear: Schema.array({ items: Schema.string() }),
      },
    }),
  },
});

// Câu giải thích dễ hiểu, kèm dòng lỗi gốc để dò nguyên nhân.
async function explainAI(e) {
  const m = String(e?.message || e);
  let probe = '';
  if (/app.?check/i.test(m) && window.__appCheckProbe) probe = '\n' + (await window.__appCheckProbe());
  return friendly(e, m) + '\n\nChi tiết: ' + (e?.code ? e.code + ' · ' : '') + m.slice(0, 300) + probe;
}
function friendly(e, m) {
  console.error(e);
  if (/app.?check|attestation/i.test(m)) return (aiConfig.recaptchaEnterpriseKey || aiConfig.recaptchaV3Key ? 'App Check từ chối. Kiểm tra site key đúng loại và đã thêm tên miền ' + location.hostname + ' vào key.' : 'AI đang bật App Check nhưng trang chưa có site key reCAPTCHA. Xem README, mục AI.');
  if (/not been used|disabled|SERVICE_DISABLED|PERMISSION_DENIED|403/i.test(m)) return 'Firebase AI Logic chưa được bật cho dự án. Vào Firebase Console → AI Logic → Get started.';
  if (/not found|404/i.test(m)) return `Không tìm thấy model “${aiConfig.model}”. Đổi tên model trong JS/firebase-config.js.`;
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(m)) return 'AI đang hết lượt dùng, thử lại sau ít phút.';
  if (!navigator.onLine) return 'Đang mất mạng.';
  return 'AI lỗi: ' + m;
}

export async function askStaff(raw) {
  const r = await staffModel.generateContent('Danh sách cần chuyển:\n' + raw);
  return normalizeStaff(JSON.parse(r.response.text()));
}

/* ---------- Hộp thoại "Sắp xếp danh sách bằng AI" ---------- */
const $ = (id) => document.getElementById(id);
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let result = null;

function showResult() {
  const box = (title, list) => (list.length ? `<h3>${title} (${list.length})</h3><pre>${escHtml(list.join('\n'))}</pre>` : '');
  $('aiPreview').innerHTML =
    box('Nữ', result.female) + box('Nam', result.male) + box('Trưởng nhóm', result.leaders) +
    (result.unclear.length ? `<h3 class="lack">Cần xem lại (${result.unclear.length})</h3><pre>${escHtml(result.unclear.join('\n'))}</pre>` : '') ||
    '<p class="hint">AI không nhận ra ai trong đoạn này.</p>';
  $('aiApply').hidden = !(result.female.length || result.male.length || result.leaders.length);
}

$('btnAiStaff')?.addEventListener('click', () => {
  result = null;
  $('aiRaw').value = '';
  $('aiPreview').innerHTML = $('aiError').textContent = '';
  $('aiApply').hidden = true;
  $('dlgAi').showModal();
  $('aiRaw').focus();
});
$('aiCancel')?.addEventListener('click', () => $('dlgAi').close());
$('aiRun')?.addEventListener('click', async () => {
  const raw = $('aiRaw').value.trim();
  if (!raw) return ($('aiError').textContent = 'Dán danh sách vào ô trên trước.');
  if (raw.length > 8000) return ($('aiError').textContent = 'Danh sách dài quá 8.000 ký tự, hãy chia làm hai lần.');
  $('aiRun').disabled = true;
  $('aiRun').textContent = 'AI đang đọc…';
  $('aiError').textContent = '';
  try {
    result = await askStaff(raw);
    showResult();
  } catch (e) {
    $('aiError').textContent = await explainAI(e);
    $('aiError').style.whiteSpace = 'pre-line';
  }
  $('aiRun').disabled = false;
  $('aiRun').textContent = 'Cho AI sắp xếp';
});
$('aiApply')?.addEventListener('click', () => {
  const replace = $('aiMode').value === 'replace';
  for (const [id, list] of [['femaleStaff', result.female], ['maleStaff', result.male], ['leaders', result.leaders]]) {
    if (!list.length && !replace) continue;
    const el = $(id);
    const old = replace ? [] : el.value.split('\n').map((x) => x.trim()).filter(Boolean);
    const have = new Set(old.map((x) => x.split(/\s+-\s+/)[0].toLowerCase()));
    el.value = [...old, ...list.filter((x) => !have.has(x.split(/\s+-\s+/)[0].toLowerCase()))].join('\n');
    window.onField?.('f.' + id, el.value); // tự lưu và đồng bộ như khi gõ tay
  }
  $('dlgAi').close();
});

/* ---------- Bong bóng chat (kiểu Botpress) ---------- */
const chatModel = getGenerativeModel(ai, { model: aiConfig.model, systemInstruction: CHAT_PROMPT });
let chat = null;
const SUGGEST = {
  event: ['Tóm tắt tiệc này', 'Sơ đồ còn thiếu vị trí nào?', 'Ai đang chưa được phân bổ?', 'Kiểm tra cảnh báo giúp mình'],
  other: ['Portion và Share khác nhau thế nào?', 'Cách thêm nhiều sảnh một lúc?', 'Cách giao sảnh cho admin phụ?'],
};

document.body.insertAdjacentHTML('beforeend', `
<button id="botFab" class="bot-fab" aria-label="Mở trợ lý AI" hidden>💬</button>
<section id="botPanel" class="bot-panel" role="dialog" aria-label="Trợ lý AI" hidden>
  <header><div><b>Trợ lý vận hành</b><small>Gemini · đọc màn hình đang mở</small></div>
    <button type="button" id="botReset" title="Cuộc trò chuyện mới">↺</button><button type="button" id="botClose" aria-label="Đóng">✕</button></header>
  <div id="botLog" class="bot-log" aria-live="polite"></div>
  <div id="botChips" class="bot-chips"></div>
  <form id="botForm"><textarea id="botInput" rows="1" maxlength="2000" placeholder="Hỏi về tiệc, sơ đồ, nhân sự…"></textarea><button id="botSend" aria-label="Gửi">➤</button></form>
</section>`);

const onEvent = () => !!$('vEvent') && !$('vEvent').hidden;
const val = (id) => $(id)?.value?.trim() || '';
const text = (el, max) => (el?.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

// Gom chữ đang hiện trên màn hình để AI trả lời đúng tiệc đang mở.
function screenContext() {
  if (!onEvent()) {
    const view = [...document.querySelectorAll('main > section')].find((s) => !s.hidden);
    return 'Trang: ' + (view?.querySelector('h1')?.innerText || 'không rõ') + '\n' + text(view, 3000);
  }
  const f = ['event', 'venue', 'date', 'time', 'pax', 'menu', 'layout', 'bar', 'belt', 'wash', 'special', 'care', 'reserve'].map((k) => `${k}: ${val(k)}`).join('\n');
  const staff = `Nữ:\n${val('femaleStaff')}\nNam:\n${val('maleStaff')}\nTrưởng nhóm:\n${val('leaders')}`;
  return `Trang: tiệc đang mở\n${f}\n\nDANH SÁCH NHÂN SỰ\n${staff.slice(0, 3000)}\n\nSƠ ĐỒ PHÂN BỔ\n${text($('result'), 7000) || 'Chưa xếp sơ đồ.'}\n\nĐẾM KHÁCH\n${text($('guestTotals'), 800) || 'Chưa đếm.'}`;
}

function bubble(who, html) {
  const el = document.createElement('div');
  el.className = 'bot-msg ' + who;
  el.innerHTML = html;
  $('botLog').append(el);
  $('botLog').scrollTop = $('botLog').scrollHeight;
  return el;
}
function chips() {
  // Gợi ý chỉ hiện lúc mới mở, hỏi rồi thì nhường chỗ cho câu trả lời.
  if ($('botLog').children.length > 1) return ($('botChips').innerHTML = '');
  $('botChips').innerHTML = SUGGEST[onEvent() ? 'event' : 'other'].map((q) => `<button type="button">${escHtml(q)}</button>`).join('');
}
function resetChat() {
  chat = chatModel.startChat();
  $('botLog').innerHTML = '';
  bubble('bot', miniMarkdown(onEvent() ? `Chào bạn, mình đang xem tiệc **${val('event') || 'đang mở'}**. Bạn cần kiểm tra gì?` : 'Chào bạn, mình là trợ lý vận hành tiệc. Mở một tiệc thì mình đọc được sơ đồ và danh sách nhân sự của tiệc đó.'));
  chips();
}

let busy = false;
async function send(q) {
  q = q.trim();
  if (!q || busy) return;
  busy = true;
  $('botSend').disabled = true;
  $('botChips').innerHTML = '';
  bubble('me', escHtml(q).replace(/\n/g, '<br>'));
  const out = bubble('bot', '<span class="bot-typing">Đang trả lời…</span>');
  let all = '';
  try {
    const r = await chat.sendMessageStream(`MÀN HÌNH HIỆN TẠI:\n${screenContext()}\n\nCÂU HỎI: ${q}`);
    for await (const part of r.stream) {
      all += part.text();
      out.innerHTML = miniMarkdown(all);
      $('botLog').scrollTop = $('botLog').scrollHeight;
    }
    if (!all) out.innerHTML = '<p>AI không trả lời câu này. Thử hỏi cách khác nhé.</p>';
  } catch (e) {
    out.classList.add('err');
    out.textContent = await explainAI(e);
    out.style.whiteSpace = 'pre-line';
    chat = chatModel.startChat(); // bỏ lượt lỗi khỏi lịch sử
  }
  busy = false;
  $('botSend').disabled = false;
  chips();
}

$('botFab').onclick = () => {
  $('botPanel').hidden = false;
  $('botFab').hidden = true;
  if (!chat) resetChat();
  else chips();
  $('botInput').focus();
};
$('botClose').onclick = () => {
  $('botPanel').hidden = true;
  $('botFab').hidden = false;
};
$('botReset').onclick = resetChat;
$('botChips').onclick = (e) => e.target.closest('button') && send(e.target.closest('button').textContent);
$('botForm').onsubmit = (e) => {
  e.preventDefault();
  const q = $('botInput').value;
  $('botInput').value = '';
  $('botInput').style.height = '';
  send(q);
};
$('botInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('botForm').requestSubmit();
  }
});
$('botInput').addEventListener('input', (e) => {
  e.target.style.height = '';
  e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
});

// Chỉ hiện bong bóng khi đã đăng nhập; đăng xuất thì xóa cuộc trò chuyện.
function syncFab() {
  const signed = !!$('me') && !$('me').hidden;
  if (!signed) {
    $('botPanel').hidden = true;
    chat = null;
  }
  $('botFab').hidden = !signed || !$('botPanel').hidden;
}
new MutationObserver(syncFab).observe($('me'), { attributes: true, attributeFilter: ['hidden'] });
syncFab();
