import test from 'node:test';
import assert from 'node:assert/strict';
import { shiftOf, eventMetrics, aggregateDashboard, csvText } from '../JS/dashboard-core.mjs';

test('mốc ca 15:00 và thời gian không hợp lệ', () => {
  assert.equal(shiftOf('14:59'), 'noon');
  assert.equal(shiftOf('15:00'), 'evening');
  assert.equal(shiftOf('00:00'), 'noon');
  assert.equal(shiftOf('23:59'), 'evening');
  assert.equal(shiftOf(''), 'unknown');
  assert.equal(shiftOf('9:00'), 'unknown');
});
test('nhân sự kiêm nhiệm không tính hai lần và bảng bố trí', () => {
  const result = eventMetrics({ f: { layout: '2-3 | 4-5' },
    plan: JSON.stringify({ slots: [{ p: { name: 'Nguyễn Văn A' } }, { p: { name: 'B' } }, { p: null }],
      doorSlots: [{ p: { name: 'Nguyễn Văn A' } }, { p: { name: 'C' } }] }) });
  assert.equal(result.staff, 3);
  assert.equal(result.tables, 14);
  assert.equal(result.m, null);
});
test('guest DP không tính, đếm một phần không biến thành số 0', () => {
  const result = eventMetrics({ f: { officialM: '167', officialC: '0', time: '15:00' },
    guest: { n: [3], t: { '0_0': { m: 8, c: 2 }, '0_1': { m: 10, c: 0, dp: true }, '0_2': { m: 7, c: null } } } });
  assert.equal(result.openTables, 2);
  assert.equal(result.doneTables, 1);
  assert.equal(result.m, 15);
  assert.equal(result.c, 2);
  assert.equal(result.officialM, 167);
  assert.equal(result.officialC, 0);
  assert.equal(result.shift, 'evening');
});
test('dữ liệu thiếu không bị báo sai bằng 0', () => {
  const result = eventMetrics({ f: { officialM: '', officialC: 'bad' }, plan: null });
  assert.equal(result.staff, null);
  assert.equal(result.officialM, null);
  assert.equal(result.officialC, null);
  assert.equal(result.tables, null);
  const sum = aggregateDashboard([result, eventMetrics({ f: { officialM: '0', officialC: '3', layout: '2 | 2' } })]);
  assert.equal(sum.staffMissing, 2);
  assert.equal(sum.officialM, 0);
  assert.equal(sum.officialMMissing, 1);
  assert.equal(sum.tables, 4);
  assert.equal(sum.tablesMissing, 1);
});
test('CSV có BOM, chống công thức và escape chuỗi', () => {
  const csv = csvText([{ date: '2026-12-20', hallName: 'Nora', eventName: '=HYPERLINK("x")', time: '14:00', shift: 'noon', staff: 3 }]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('""x""'));
});
