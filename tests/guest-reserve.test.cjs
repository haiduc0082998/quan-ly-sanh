const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function fixture() {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, {value: '', textContent: '', innerHTML: '', dataset: {}, hidden: false, checked: false, querySelectorAll: () => []});
    return elements.get(id);
  };
  const writes = [];
  const ctx = vm.createContext({
    $: el, esc: String, num: () => 10, parseLayout: () => [[2], [2]],
    window: {onFields: p => writes.push(JSON.parse(JSON.stringify(p))), onField: (p, v) => writes.push({[p]: v})},
    Date: {now: () => 1000},
    Blob, URL: {createObjectURL: b => {ctx.csvBlob = b; return 'blob:test'}, revokeObjectURL: () => {}},
    document: {createElement: () => ({click() {}})},
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../JS/dem-khach.js'), 'utf8'), ctx);
  const run = code => vm.runInContext(code, ctx);
  const state = () => JSON.parse(run('JSON.stringify(guest)'));
  run('guest = guestBlank(); guestRender()');
  return {el, writes, run, state, ctx};
}

test('tick across sides in click order, including rapid clicks', () => {
  const {run, el, writes, state} = fixture();
  run("guestSet(1,1,'dp',true); guestSet(0,0,'dp',true); guestSet(1,0,'dp',true)");
  assert.equal(el('gt1_1').textContent, 'Tăng 01');
  assert.equal(el('gt0_0').textContent, 'Tăng 02');
  assert.equal(el('gt1_0').textContent, 'Tăng 03');
  assert.equal(el('gc1_1').dataset.state, 'reserve');
  assert.match(el('guestTotals').innerHTML, /DP chưa mở: 3/);
  assert.equal(writes.length, 3);
  assert.deepEqual(writes[0], {'guest.t.1_1.dp':true, 'guest.t.1_1.dpOrder':1000});
  assert.ok(state().t['1_0'].dpOrder > state().t['0_0'].dpOrder);
});

test('uncheck compacts numbers; recheck appends; repeated true is a no-op', () => {
  const {run, el, writes} = fixture();
  run("guestSet(1,1,'dp',true); guestSet(0,0,'dp',true); guestSet(1,0,'dp',true)");
  run("guestSet(0,0,'dp',false)");
  assert.equal(el('gt1_0').textContent, 'Tăng 02');
  assert.equal(el('gt0_0').textContent, 'Chưa đủ dữ liệu');
  run("guestSet(0,0,'dp',true); guestSet(0,0,'dp',true)");
  assert.equal(el('gt0_0').textContent, 'Tăng 03');
  assert.equal(writes.length, 5);
});

test('snapshot reload preserves order; protect both DP fields while pending', () => {
  const {run, el, state} = fixture();
  run("guestSet(1,1,'dp',true); guestSet(0,0,'dp',true)");
  const saved = JSON.stringify(state());
  run('guest = null; guestApply(' + saved + ', () => false)');
  assert.equal(el('gt1_1').textContent, 'Tăng 01');
  assert.equal(el('gt0_0').textContent, 'Tăng 02');
  run("guestSet(0,0,'dp',false)");
  run('guestApply(' + saved + ", p => p === 'guest.t.0_0.dp')");
  assert.equal(el('gt0_0').textContent, 'Chưa đủ dữ liệu');
  assert.equal(state().t['0_0'].dpOrder, 0);
  assert.equal(el('gd0_0').checked, false);
});

test('legacy and equal timestamps have deterministic fallback', () => {
  const {run, el} = fixture();
  run("guest.t = {'1_1':{dp:true,dpOrder:12},'0_0':{dp:true},'1_0':{dp:true,dpOrder:12}}; guestUpdate()");
  assert.equal(el('gt0_0').textContent, 'Tăng 01');
  assert.equal(el('gt1_0').textContent, 'Tăng 02');
  assert.equal(el('gt1_1').textContent, 'Tăng 03');
});

test('count, warning and share remain unchanged for active tables; DP is excluded', () => {
  const {run, el} = fixture();
  run("guestSet(0,0,'m',9); guestSet(0,0,'c',2); guestSet(1,1,'m',7); guestSet(1,1,'c',0)");
  assert.equal(el('gc0_0').dataset.state, 'warning11');
  assert.match(el('guestTotals').innerHTML, /MẶN 16 · CHAY 2 · TỔNG 18/);
  assert.match(el('guestTotals').innerHTML, /TỔNG HAI BÊN: 2 BÀN/);
  run("guestSet(0,0,'dp',true)");
  assert.match(el('guestTotals').innerHTML, /MẶN 7 · CHAY 0 · TỔNG 7/);
  assert.match(el('guestTotals').innerHTML, /TỔNG HAI BÊN: 1 BÀN/);
  run("guestSet(0,0,'dp',false)");
  assert.equal(el('gc0_0').dataset.state, 'warning11');
  assert.match(el('guestTotals').innerHTML, /MẶN 16 · CHAY 2 · TỔNG 18/);
});

test('rendered controls and CSV expose the same reserve number', async () => {
  const {run, el, ctx} = fixture();
  assert.match(el('guestGrid').innerHTML, /id="gd1_1" type="checkbox"[^>]*onchange="guestSet\(1,1,'dp',this.checked\)"/);
  assert.match(el('guestGrid').innerHTML, /<small id="gt1_1"><\/small>/);
  run("guestSet(1,1,'dp',true); guestSet(0,0,'dp',true); guestCSV()");
  const csv = await ctx.csvBlob.text();
  assert.match(csv, /"1","1","F3","","","","Tăng 02"/);
  assert.match(csv, /"2","2","F2","","","","Tăng 01"/);
});


test('new guest grid blocks early clicks until persistence has completed', async () => {
  const {run, el, ctx, writes}=fixture();
  let finish;
  ctx.window.onGuestInit=()=>new Promise(r=>finish=r);
  run('guest = null');
  const pending=run('guestInit()');
  assert.equal(el('gd0_0').disabled,true);
  run("guestSet(0,0,'dp',true)");
  assert.equal(writes.length,0);
  finish();
  await pending;
  assert.equal(el('gd0_0').disabled,false);
  run("guestSet(0,0,'dp',true)");
  assert.equal(el('gt0_0').textContent,'Tăng 01');
  assert.equal(writes.length,1);
});

test('late init cannot overwrite another event after navigation', async () => {
  const {run, ctx, state}=fixture();
  let finish;
  ctx.window.onGuestInit=()=>new Promise(r=>finish=r);
  run('guest = null');
  const pending=run('guestInit()');
  run("guestCancelInit(); guest=null; guestApply({n:[3,3],left:1,k:{},t:{}},()=>false)");
  finish({n:[2,2],left:1,k:{},t:{}});
  await pending;
  assert.deepEqual(state().n,[3,3]);
});
