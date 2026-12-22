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
