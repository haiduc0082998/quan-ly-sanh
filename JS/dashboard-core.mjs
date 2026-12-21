import { attendanceTotals } from './attendance-core.mjs?v=23.5';
// Management Dashboard V23.4 — pure functions, no Firebase writes.
export function shiftOf(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time ?? ''));
  return match ? (Number(match[1]) < 15 ? 'noon' : 'evening') : 'unknown';
}
function nonnegativeInteger(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function layoutTableCount(layout) {
  const sides = String(layout ?? '').split('|');
  if (sides.length !== 2 || !sides.every(s => /^\s*\d+(?:\s*-\s*\d+)*\s*$/.test(s))) return null;
  const numbers = sides.flatMap(s => s.split('-').map(x => Number(x.trim())));
  if (numbers.some(n => !Number.isSafeInteger(n) || n < 0 || n > 200)) return null;
  return numbers.reduce((total, n) => total + n, 0);
}
export function eventMetrics(event) {
  const f = event?.f ?? {};
  let plan = null;
  try {
    plan = typeof event?.plan === 'string' ? JSON.parse(event.plan) : event?.plan;
  } catch { /* Keep missing rather than inventing a staff count. */ }
  const staffSet = new Set();
  const slots = Array.isArray(plan?.slots) ? plan.slots : null;
  if (slots) {
    const door = Array.isArray(plan?.doorSlots) ? plan.doorSlots : [];
    for (const slot of [...slots, ...door]) {
      const person = slot?.p;
      const key = String(person?.name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
      if (key) staffSet.add(key);
    }
  }
  const result = {
    ...attendanceTotals(f,event?.attendance),
    staff: slots ? staffSet.size : null,
    tables: layoutTableCount(f.layout),
    openTables: null,
    doneTables: null,
    m: null,
    c: null,
    officialM: nonnegativeInteger(f.officialM),
    officialC: nonnegativeInteger(f.officialC),
    shift: shiftOf(f.time),
  };
  const guest = event?.guest;
  if (!Array.isArray(guest?.n)) return result;
  let m = 0, c = 0, seenM = false, seenC = false, open = 0, done = 0;
  guest.n.forEach((count, i) => {
    const n = nonnegativeInteger(count);
    if (n === null || n > 200) return;
    for (let j = 0; j < n; j++) {
      const cell = guest.t?.[String(i) + '_' + j] || {};
      if (cell.dp === true) continue;
      open++;
      const cm = nonnegativeInteger(cell.m), cc = nonnegativeInteger(cell.c);
      if (cm !== null) { m += cm; seenM = true; }
      if (cc !== null) { c += cc; seenC = true; }
      if (cm !== null && cc !== null) done++;
    }
  });
  result.openTables = open;
  result.doneTables = done;
  result.m = seenM ? m : null;
  result.c = seenC ? c : null;
  return result;
}
export function aggregateDashboard(rows) {
  const out = { events: rows.length };
  for (const key of ['staff', 'tables', 'openTables', 'doneTables', 'm', 'c', 'officialM', 'officialC','attendanceExpected','attendanceChecked','attendanceMissing']) {
    const valid = rows.filter(r => Number.isFinite(r[key]));
    out[key] = valid.length ? valid.reduce((total, row) => total + row[key], 0) : (rows.length ? null : 0);
    out[key + 'Missing'] = rows.length - valid.length;
  }
  return out;
}
export function csvText(rows) {
  const headers = ['Ngày', 'Sảnh', 'Tên tiệc', 'Giờ', 'Ca', 'Nhân sự', 'Bàn theo layout',
    'Bàn mở', 'Bàn đã đếm đủ', 'Khách mặn thực tế', 'Khách chay thực tế',
    'Khách mặn chính thức', 'Khách chay chính thức'];
  const data = rows.map(r => [r.date, r.hallName, r.eventName, r.time,
    r.shift === 'noon' ? 'Ca trưa' : r.shift === 'evening' ? 'Ca tối' : 'Chưa có giờ',
    r.staff, r.tables, r.openTables, r.doneTables, r.m, r.c, r.officialM, r.officialC]);
  // Escape spreadsheet formulas even if a name starts with whitespace.
  const quote = value => {
    let str = String(value ?? '');
    if (/^\s*[=+\-@\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headers, ...data].map(row => row.map(quote).join(',')).join('\r\n');
}
