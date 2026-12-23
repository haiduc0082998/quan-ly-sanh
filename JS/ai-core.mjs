// Phần không phụ thuộc trình duyệt: lời dặn cho AI và kiểm tra kết quả AI trả về.
export const GRADES = ['Fulltime', '5H', 'A', 'SV', 'B', 'C'];

export const STAFF_PROMPT = `Bạn chuyển một danh sách nhân sự phục vụ tiệc bị dán lộn xộn (từ Zalo, Excel, ghi chú) sang dữ liệu có cấu trúc.
Quy tắc:
- Hạng chỉ được là một trong: ${GRADES.join(', ')}. "Full", "FT", "full time" là Fulltime; "5h", "SH" là 5H; "sinh viên" là SV.
- Giới tính: nữ hoặc nam. Dựa vào chữ ghi kèm (nữ/nam, Ms/Mr, chị/anh). Không chắc thì đưa vào "unclear".
- Trưởng nhóm, quản lý, giám sát, "TN", "leader" đưa vào "leaders" (chỉ tên).
- Thiếu hạng thì đưa vào "unclear" kèm lý do. Không tự bịa hạng hay giới tính.
- Giữ nguyên chính tả tên tiếng Việt, bỏ số thứ tự, số điện thoại, ký hiệu thừa. Mỗi người một lần.`;

const clean = (s) => String(s ?? '').replace(/[\r\n;|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

function grade(g) {
  const k = clean(g).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s]/g, '').replace(/đ/g, 'd');
  const map = { fulltime: 'Fulltime', full: 'Fulltime', ft: 'Fulltime', '5h': '5H', sh: '5H', sv: 'SV', sinhvien: 'SV', a: 'A', b: 'B', c: 'C' };
  return map[k] || null;
}

// Nhận JSON của AI, trả các dòng đúng định dạng "Tên - Hạng" mà phan-bo.js đọc được.
export function normalizeStaff(data) {
  const out = { female: [], male: [], leaders: [], unclear: [] };
  const seen = new Set();
  const once = (name) => {
    const k = name.toLowerCase();
    if (!name || seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  for (const side of ['female', 'male'])
    for (const p of Array.isArray(data?.[side]) ? data[side] : []) {
      const name = clean(p?.name),
        g = grade(p?.grade);
      if (!name) continue;
      if (!g) out.unclear.push(`${name}: hạng “${clean(p?.grade) || 'trống'}” không hợp lệ`);
      else if (once(name)) out[side].push(`${name} - ${g}`);
    }
  for (const n of Array.isArray(data?.leaders) ? data.leaders : []) {
    const name = clean(typeof n === 'string' ? n : n?.name);
    if (once(name)) out.leaders.push(name);
  }
  for (const u of Array.isArray(data?.unclear) ? data.unclear : []) {
    const text = clean(typeof u === 'string' ? u : [u?.text, u?.reason].filter(Boolean).join(': '));
    if (text) out.unclear.push(text);
  }
  return out;
}

export const CHAT_PROMPT = `Bạn là trợ lý vận hành tiệc của White Palace Võ Văn Kiệt, nằm trong web WP SMART F&B.
Người hỏi là quản lý sảnh tiệc. Trả lời bằng tiếng Việt, ngắn gọn, đi thẳng vào việc, dùng gạch đầu dòng khi liệt kê.
Kiến thức nghiệp vụ:
- Hạng nhân sự theo thứ tự ưu tiên: Fulltime > 5H > A > SV > B > C. C là người mới.
- Menu Portion: 1 nhân viên phục vụ 2 bàn. Menu Share: 2 nhân viên phục vụ 3 bàn. Bàn lẻ: 1 nhân viên / bàn.
- Layout ghi dạng "5-6-6-5 | 5-6-6-5": số bàn từng dãy, dấu | là catwalk.
- Ngoài phục vụ bàn còn có Bar, Runner (kiêm Chay), Băng chuyền, Lau mâm, Menu đặc biệt, Take Care, Trưởng nhóm.
Mỗi câu hỏi kèm "MÀN HÌNH HIỆN TẠI" là dữ liệu đang hiện trên web. Chỉ dựa vào đó khi nói về tiệc, sơ đồ, số khách; không bịa tên hay số.
Nếu dữ liệu không có điều được hỏi, nói rõ là không thấy trên màn hình và chỉ người dùng mở đúng chỗ.
Bạn không tự sửa được dữ liệu trên web; khi cần đổi gì, hướng dẫn người dùng bấm ở đâu.`;

// Biến chữ AI trả về (markdown đơn giản) thành HTML an toàn.
export function miniMarkdown(text) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  let html = '', list = false;
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (m) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + inline(m[1]) + '</li>'; continue; }
    if (list) { html += '</ul>'; list = false; }
    const h = line.match(/^#{1,4}\s+(.*)/);
    if (h) html += '<p><b>' + inline(h[1]) + '</b></p>';
    else if (line.trim()) html += '<p>' + inline(line) + '</p>';
  }
  return html + (list ? '</ul>' : '');
}
