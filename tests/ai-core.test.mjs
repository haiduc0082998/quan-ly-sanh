import assert from 'node:assert/strict';
import { normalizeStaff } from '../JS/ai-core.mjs';
const r = normalizeStaff({
  female: [{ name: ' Lan ', grade: 'full' }, { name: 'Trâm', grade: 'sinh viên' }, { name: 'Mai', grade: 'X' }, { name: 'lan', grade: 'A' }],
  male: [{ name: 'Tú;1', grade: '5h' }, { name: '', grade: 'A' }],
  leaders: ['Mr Sơn', { name: 'Ms Hiền' }],
  unclear: ['Bảo: không rõ giới tính'],
});
assert.deepEqual(r.female, ['Lan - Fulltime', 'Trâm - SV']);
assert.deepEqual(r.male, ['Tú 1 - 5H']);
assert.deepEqual(r.leaders, ['Mr Sơn', 'Ms Hiền']);
assert.equal(r.unclear.length, 2);
assert.deepEqual(normalizeStaff(null), { female: [], male: [], leaders: [], unclear: [] });
console.log('ai-core ok');
