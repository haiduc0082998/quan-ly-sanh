// Đếm khách. Mỗi ô được lưu riêng nên nhiều máy đếm cùng lúc không ghi đè nhau.
// guest = { n: [số bàn từng dãy], left: số dãy bên trái, k: {dãy: bếp}, t: {"dãy_bàn": {m, c, dp, dpOrder}} }
let guest = null, guestInitializing = false, guestInitToken = 0;
function guestCancelInit(){guestInitToken++;guestInitializing=false;}

const guestCell = (i, j) => guest.t[i + '_' + j] || { m: null, c: null, dp: false, dpOrder: 0 };

// dp=true vẫn là bàn dự phòng chưa mở; dpOrder chỉ lưu thứ tự đánh dấu.
// Dữ liệu cũ chưa có thứ tự được xếp trước, theo vị trí bàn trên sơ đồ.
function guestOrder(t) {
  const order = Number(t?.dpOrder);
  return Number.isFinite(order) && order > 0 ? order : 0;
}
function guestNextOrder() {
  let max = 0;
  for (const t of Object.values(guest.t)) if (t.dp) max = Math.max(max, guestOrder(t));
  return Math.max(Date.now(), max + 1);
}
const guestKitchenOf = (i) => guest.k[i] || (i < guest.left ? 'F3' : 'F2');

function tab(g) {
  const section = g === 'attendance' ? 'attendance' : g === 'conveyor' ? 'conveyor' : g === 'beo' ? 'beo' : g === 'after' ? 'after' : g === 'cl' ? 'cl' : g === 'checklist' ? 'checklist' : g === true ? 'guest' : 'staff';
  $('attendanceTab').hidden=section!=='attendance';
  $('tabAttendance').setAttribute('aria-pressed',String(section==='attendance'));
  if(section==='attendance')window.wpAttendanceRender?.();
  $('staffTab').hidden = section !== 'staff';
  $('guestTab').hidden = section !== 'guest';
  const checklist = $('checklistTab');
  if (checklist) checklist.hidden = section !== 'checklist';
  const after = $('afterWorkTab');
  if (after) after.hidden = section !== 'after';
  $('tabAfterWork')?.setAttribute('aria-pressed', String(section === 'after'));
  if (section === 'after' && typeof afterRender === 'function') afterRender();
  const beo = $('beoTab');
  if(beo)beo.hidden=section!=='beo';
  $('tabBEO')?.setAttribute('aria-pressed',String(section==='beo'));
  if(section==='beo'&&typeof beoRender==='function')beoRender();
  const conveyor = $('conveyorTab');
  if(conveyor)conveyor.hidden=section!=='conveyor';
  $('tabConveyor')?.setAttribute('aria-pressed',String(section==='conveyor'));
  if(section==='conveyor')window.wpConveyorOpen?.();
  const cl = $('clTab');
  if (cl) cl.hidden = section !== 'cl';
  $('tabCL')?.setAttribute('aria-pressed', String(section === 'cl'));
  if (section === 'cl' && typeof window.clOpen === 'function') window.clOpen();
  $('tabStaff').setAttribute('aria-pressed', String(section === 'staff'));
  $('tabGuest').setAttribute('aria-pressed', String(section === 'guest'));
  $('tabChecklist')?.setAttribute('aria-pressed', String(section === 'checklist'));
  if (section === 'guest' && !guest && !window.wpReadOnly?.()) guestInit();
  if (section === 'checklist' && typeof checkRender === 'function') checkRender();
}

function guestBlank() {
  let sides = parseLayout($('layout').value);
  return { n: sides.flat(), left: sides[0].length, k: {}, t: {} };
}

function guestSame(a, b) {
  return !!a && !!b && a.left === b.left && a.n.join() === b.n.join();
}

function preserveGuestLayout(old,fresh){
 if(!old)return fresh;
 if(old.left!==fresh.left||old.n.length!==fresh.n.length||old.n.some((n,i)=>n>fresh.n[i]))throw Error('Giữ dữ liệu chỉ hỗ trợ thêm bàn cuối dãy hiện có. Không tự xóa hoặc đổi dãy.');
 return {...fresh,k:{...old.k},t:{...old.t}};
}
function chooseGuestLayout(){
 const dlg=$('guestLayoutChoice');
 return new Promise(resolve=>{
  dlg.returnValue='cancel';
  dlg.addEventListener('close',()=>resolve(dlg.returnValue),{once:true});
  dlg.showModal();
 });
}
async function guestInit() {
  if(window.wpReadOnly?.())return;
  if(guestInitializing)return;
  let old=guest,token=++guestInitToken;
  try {
    const fresh=guestBlank();
    if(guestSame(old,fresh))return guestRender();
    guestInitializing=true;
    const choice=old?await chooseGuestLayout():'new';
    if(token!==guestInitToken)return;
    if(choice==='cancel'){guestInitializing=false;return;}
    if(choice==='reset'&&!confirm('Xóa toàn bộ số khách đã nhập trên mọi thiết bị?')){guestInitializing=false;return;}
    if(choice==='keep')preserveGuestLayout(old,fresh);
    guest=fresh;guestRender();
    // Wait for initial document/transaction BEFORE letting cells write nested fields.
    const saved=await window.onGuestInit?.(fresh,!!old,choice,old);
    if(token!==guestInitToken)return;
    guest=saved||fresh;
    guestInitializing=false;guestRender();
  } catch(e) {
    if(token!==guestInitToken)return;
    guestInitializing=false;guest=old;
    if(old)guestRender();else guestApply(null);
    alert(e.message||'Không thể chuẩn bị sơ đồ đếm khách. Hãy thử lại.');
  }
}
// Nhận số liệu từ máy khác. busy(path) = ô đang gõ dở trên máy này, không đè lên.
let guestRenderedChildren=false;
const guestChildren=()=>!!$('childMenu')?.checked;
const guestFields=()=>guestChildren()?['m','c','child']:['m','c'];
function guestApply(g, busy = () => false) {
  if(guestInitializing)return;
  let old = guest;
  guest = g;
  if (!g) {
    $('guestGrid').innerHTML = $('guestKitchen').innerHTML = $('guestTotals').innerHTML = '';
    return;
  }
  if (!guestSame(old, g) || !$('gc0_0')) return guestRender();
  const redraw = guestChildren() !== guestRenderedChildren;
  g.n.forEach((n, i) => {
    let path = 'guest.k.' + i;
    if (busy(path)) g.k[i] = old.k[i];
    else if ($('gk' + i).value !== guestKitchenOf(i)) $('gk' + i).value = guestKitchenOf(i);
    for (let j = 0; j < n; j++) {
      let id = i + '_' + j,
        t = { ...guestCell(i, j) };
      for (const a of ['m', 'c','child']) if (busy(`guest.t.${id}.${a}`)) t[a] = old.t[id]?.[a] ?? null;
      // Trạng thái DP và thứ tự là một cặp, không lấy nửa cũ nửa mới.
      if (busy(`guest.t.${id}.dp`) || busy(`guest.t.${id}.dpOrder`)) {
        t.dp = !!old.t[id]?.dp;
        t.dpOrder = guestOrder(old.t[id]);
      }
      g.t[id] = t;
      for (let a of redraw ? [] : guestFields()) {
        let el = $('gi' + a + id),
          v = t[a] == null ? '' : String(t[a]);
        if (el.value !== v) el.value = v;
      }
      $('gd' + id).checked = !!t.dp;
    }
  });
  if(redraw) return guestRender();
  guestUpdate();
}

function guestRender() {
  let g = guest;
  if (!g) return;
  guestRenderedChildren=guestChildren();
  $('guestKitchen').innerHTML = g.n
    .map((n, i) => `<label>Bếp dãy ${i + 1}<input id="gk${i}" value="${esc(guestKitchenOf(i))}" onchange="guestKitchenEdit(${i},this)"></label>`)
    .join('');
  let rows = Math.max(...g.n),
    col = (i) => i + 1 + (i >= g.left ? 1 : 0);
  let h = `<div class="stage">SÂN KHẤU</div><div class="ggrid" style="grid-template-columns:repeat(${g.left},minmax(90px,1fr)) 30px repeat(${g.n.length - g.left},minmax(90px,1fr))"><div class="gwalk" style="grid-column:${g.left + 1};grid-row:1 / ${rows + 2}">CATWALK</div>`;
  g.n.forEach((n, i) => {
    h += `<div class="ghead" style="grid-column:${col(i)};grid-row:1">DÃY ${i + 1}</div>`;
    for (let j = 0; j < n; j++) {
      let t = guestCell(i, j),
        id = i + '_' + j,
        box = (a, label) =>
          `<label>${label}<input id="gi${a}${id}" type="number" inputmode="numeric" min="0" step="1" value="${t[a] ?? ''}" oninput="guestEdit(${i},${j},'${a}',this)"></label>`;
      h += `<div class="gcell" id="gc${id}" style="grid-column:${col(i)};grid-row:${j + 2}"><b class="wp-guest-table-title">BÀN ${j + 1}</b>${box('m', 'Mặn')}${guestChildren()?'<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px;align-items:start">'+box('c','Chay')+box('child','Trẻ em')+'</div>':box('c','Chay')}<label><input class="dp" id="gd${id}" type="checkbox" ${t.dp ? 'checked' : ''} onchange="guestSet(${i},${j},'dp',this.checked)"> DP chưa mở</label><small id="gt${id}"></small></div>`;
    }
  });
  $('guestGrid').innerHTML = h + '</div>';
  guestUpdate();
}

function guestSet(i, j, a, v) {
  if(guestInitializing||!guest)return;
  const id = i + '_' + j;
  const prev = guestCell(i, j);
  const path = `guest.t.${id}`;
  if (a === 'dp') {
    v = !!v;
    if (!!prev.dp === v) return;
    const order = v ? guestNextOrder() : 0;
    guest.t[id] = { ...prev, dp: v, dpOrder: order };
    guestUpdate();
    // Ghi hai trường cùng một lần; vẫn tương thích app.js cũ.
    const patch = { [path + '.dp']: v, [path + '.dpOrder']: order };
    if (window.onFields) window.onFields(patch);
    else for (const [p, value] of Object.entries(patch)) window.onField?.(p, value);
    return;
  }
  guest.t[id] = { ...prev, [a]: v };
  guestUpdate();
  window.onField?.(path + '.' + a, v);
}

function guestEdit(i, j, a, el) {
  let v = el.value === '' ? null : Math.max(0, Math.floor(Number(el.value) || 0));
  if (v !== null && Number(el.value) !== v) el.value = v;
  guestSet(i, j, a, v);
}

function guestKitchenEdit(i, el) {
  if(guestInitializing||!guest)return;
  let v = el.value.trim() || 'Chưa chọn';
  el.value = guest.k[i] = v;
  guestUpdate();
  window.onField?.('guest.k.' + i, v);
}

function guestReserveRanks() {
  const rows = [];
  guest.n.forEach((n, i) => {
    for (let j = 0; j < n; j++) {
      const t = guestCell(i, j);
      if (t.dp) rows.push({ id: i + '_' + j, i, j, order: guestOrder(t) });
    }
  });
  // Dùng vị trí làm tiêu chí phụ nếu hai thiết bị ghi cùng một mốc thời gian.
  rows.sort((a, b) => a.order - b.order || a.i - b.i || a.j - b.j);
  return new Map(rows.map(({ id }, i) => [id, 'Tăng ' + String(i + 1).padStart(2, '0')]));
}
function guestOfficialCompare(actual, raw, kind) {
  const n = Number(raw);
  if (raw == null || String(raw).trim() === '' || !Number.isSafeInteger(n) || n < 0) return {line: actual+' khách '+kind+' / Chưa nhập chính thức',status:'Chưa nhập',color:'#334155',bg:'#e2e8f0'};
  const diff = actual-n;
  return {line:actual+'/'+n+' khách '+kind+' chính thức',status:diff===0?'Đủ khách '+kind:(diff<0?'Dư ':'Tăng ')+Math.abs(diff)+' khách '+kind,color:diff<0?'#991b1b':diff>0?'#166534':'#334155',bg:diff<0?'#fee2e2':diff>0?'#dcfce7':'#e2e8f0'};
}
function guestOfficialRows(totals) {
  const fields = [['m', 'officialM', 'mặn'], ['c', 'officialC', 'chay']];
  if (guestChildren()) fields.push(['child', 'officialChild', 'trẻ em']);
  return fields.map(([key,id,kind])=>guestOfficialCompare(totals[key],$(id)?.value,kind));
}
function guestOfficialHTML(totals) {
  return '<div style="margin-top:8px">'+guestOfficialRows(totals).map(r=>'<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:5px 0"><b>'+esc(r.line)+'</b><span style="padding:3px 7px;border-radius:4px;font-weight:700;color:'+r.color+';background:'+r.bg+'">'+esc(r.status)+'</span></div>').join('')+(totals.done<totals.open?'<small>Chênh lệch tạm tính – chưa đếm đủ bàn.</small>':'')+'</div>';
}
function guestUpdate() {
  if (!guest) return;
  $('guestTitle').textContent = ['event', 'venue', 'date', 'time'].map((k) => $(k).value).filter(Boolean).join(' · ');
  let stale = true;
  try {
    stale = !guestSame(guest, guestBlank());
  } catch (e) {}
  $('guestStale').hidden = !stale;
  const reserveRanks = guestReserveRanks();
  let totals = { m: 0, c: 0, child:0, done: 0, open: 0, dp: 0 },
    kitchens = new Map(),
    shareSides = [0, 0],
    pax = num('pax');
  guest.n.forEach((n, i) => {
    let name = guestKitchenOf(i);
    if (!kitchens.has(name)) kitchens.set(name, { m: 0, c: 0, child:0, share: 0 });
    let k = kitchens.get(name);
    for (let j = 0; j < n; j++) {
      let t = guestCell(i, j),
        sum = (t.m || 0) + (t.c || 0) + (guestChildren()?(t.child||0):0),
        done = t.m != null && t.c != null && (!guestChildren() || t.child != null),
        some = t.m != null || t.c != null || (guestChildren()&&t.child!=null),
        el = $('gc' + i + '_' + j);
      el.dataset.state = t.dp ? 'reserve' : sum >= 11 ? 'warning11' : pax > 0 && Number(t.m) === pax ? 'full' : done && sum > pax ? 'over' : some ? 'partial' : 'empty';
      el.querySelectorAll('input[type=number]').forEach((x) => (x.disabled = guestInitializing || !!t.dp));
      $('gd'+i+'_'+j).disabled=guestInitializing;
      $('gk'+i).disabled=guestInitializing;
      $('gt' + i + '_' + j).textContent = t.dp ? reserveRanks.get(i + '_' + j) : sum >= 11 ? 'Tổng: ' + sum + ' · CẢNH BÁO 11+ PAX' + (done ? '' : ' · Chưa đủ dữ liệu') : done ? 'Tổng: ' + sum : 'Chưa đủ dữ liệu';
      if (t.dp) {
        totals.dp++;
        continue;
      }
      totals.open++;
      if (Number(t.m) > 5) { k.share++; shareSides[i < guest.left ? 0 : 1]++; }
      if (done) totals.done++;
      for (let a of guestFields()) {
        totals[a] += t[a] || 0;
        k[a] += t[a] || 0;
      }
    }
  });
  const f2 = kitchens.get('F2') || {m:0,c:0,share:0};
  const f3 = kitchens.get('F3') || {m:0,c:0,share:0};
  const m = f2.m + f3.m, c = f2.c + f3.c;
  $('guestTotals').innerHTML =
    (guestInitializing ? '<p class="notice" role="status">Đang chuẩn bị sơ đồ, vui lòng chờ kết nối lưu xong…</p>' : '') +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px;align-items:start">' +
    '<div>' +
    `<b>MẶN ${totals.m} · CHAY ${totals.c}${guestChildren()?' · TRẺ EM '+totals.child:''} · TỔNG ${totals.m + totals.c + totals.child}</b><br>Đã đếm đủ: ${totals.done}/${totals.open} bàn · DP chưa mở: ${totals.dp}<br>` +
    [...kitchens].map(([k,v]) => `BẾP ${esc(k)}: ${v.m} mặn · ${v.c} chay${guestChildren()?' · '+v.child+' trẻ em':''} · Tổng ${v.m+v.c+(v.child||0)}`).join('<br>') +
    `<br><b>F2 + F3: ${m} mặn · ${c} chay ${guestChildren()?' · '+((f2.child||0)+(f3.child||0))+' trẻ em':''} · TỔNG ${m+c+(f2.child||0)+(f3.child||0)}</b>` + guestOfficialHTML(totals) + '</div>' +
    '<div style="border:1px solid #b5c6d4;border-radius:6px;padding:8px 12px;background:#f5f9fc">' +
    `<b>ĐẾM BÀN SHARE</b><br>BẾP F3: ${f3.share} bàn · BẾP F2: ${f2.share} bàn<br>TRÁI: ${shareSides[0]} bàn · PHẢI: ${shareSides[1]} bàn<br><b style="font-size:1.25em">TỔNG HAI BÊN: ${shareSides[0]+shareSides[1]} BÀN</b><br><small>F2 + F3: ${f2.share+f3.share} bàn · Từ 6 khách mặn/bàn</small></div></div>`;

}

function guestCSV() {
  if (!guest) return;
  const reserveRanks = guestReserveRanks();
  let rows = [['Sự kiện', 'Sảnh', 'Ngày', 'Giờ', 'Dãy', 'Bàn', 'Bếp', 'Mặn', 'Chay', ...(guestChildren()?['Trẻ em']:[]), 'Tổng', 'Trạng thái']],
    info = ['event', 'venue', 'date', 'time'].map((k) => $(k).value);
  guest.n.forEach((n, i) => {
    for (let j = 0; j < n; j++) {
      let t = guestCell(i, j),
        done = t.m != null && t.c != null && (!guestChildren() || t.child != null);
      rows.push([...info, i + 1, j + 1, guestKitchenOf(i), t.dp ? '' : t.m, t.dp ? '' : t.c, ...(guestChildren()?[t.dp?'':t.child]:[]), t.dp || !done ? '' : t.m + t.c+(guestChildren()?(t.child||0):0), t.dp ? reserveRanks.get(i+'_'+j) : done ? 'Đã đếm' : 'Chưa đủ dữ liệu']);
    }
  });
  let q = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = 'WP_Guest_Count.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}



