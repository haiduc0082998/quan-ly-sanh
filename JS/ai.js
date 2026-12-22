// Firebase AI Logic (Gemini) cho trang web. Tách riêng khỏi app.js: nếu AI chưa bật, phần còn lại vẫn chạy.
import { getApps, getApp, initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-ai.js';
import { firebaseConfig, aiConfig } from './firebase-config.js';
import { STAFF_PROMPT, normalizeStaff } from './ai-core.mjs?v=23.6';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// App Check chỉ bật khi đã có site key reCAPTCHA Enterprise trong firebase-config.js.
if (aiConfig.recaptchaEnterpriseKey || aiConfig.recaptchaV3Key) {
  const m = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js');
  const provider = aiConfig.recaptchaEnterpriseKey
    ? new m.ReCaptchaEnterpriseProvider(aiConfig.recaptchaEnterpriseKey)
    : new m.ReCaptchaV3Provider(aiConfig.recaptchaV3Key);
  m.initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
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

function explainAI(e) {
  console.error(e);
  const m = String(e?.message || e);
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
    $('aiError').textContent = explainAI(e);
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
