// Thuật toán phân bổ nhân sự và sơ đồ bàn (từ bản V2.1).
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let model = null,
  selected = null;
const ids = [
  'event',
  'venue',
  'date',
  'time',
  'pax',
  'menu',
  'drink',
  'doorDrink',
  'duration',
  'layout',
  'bar',
  'belt',
  'wash',
  'special',
  'care',
  'reserve',
  'allow',
  'staff',
  'femaleStaff',
  'maleStaff',
  'leaders',
];
const num = (id) => Math.max(0, Math.floor(Number($(id).value) || 0));
function demo() {
  let f = [
      'Anh Thư',
      'Ngọc Lan',
      'Thúy Linh',
      'Bảo Ngọc',
      'Phương Anh',
      'Khả Nhi',
      'Mai Trâm',
      'Minh Thư',
      'Yến Nhi',
      'Tuyết Mai',
      'Nhật Trang',
      'Ngọc Trâm',
      'Ngọc Xuyến',
      'Hồng Ân',
      'Thảo Ly',
      'Bảo Trâm',
      'Hải Yến',
      'Thanh Tuyền',
      'Xuân Mai',
      'Hữu Lộc',
      'Hữu Nhân',
      'Minh Tình',
      'Thanh Mai',
      'Ngọc Anh',
      'Hà My',
      'Bảo Anh',
    ],
    m = [
      'Minh Tú',
      'Nhật Hưng',
      'Hữu Phát',
      'Bảo Khang',
      'Xuân Thịnh',
      'Phúc Vinh',
      'Phước Sang',
      'Thanh Giang',
      'Phát Đạt',
      'Bảo Duy',
      'Hoài Thanh',
      'Thiên Nam',
      'Hải Anh',
      'Quốc Anh',
    ];
  $('staff').value = '';
  $('femaleStaff').value = f.map((n, i) => n + ' - ' + ['Fulltime', '5H', 'A', 'SV', 'B', 'C'][i % 6]).join('\n');
  $('maleStaff').value = m.map((n, i) => n + ' - ' + ['Fulltime', '5H', 'A', 'SV', 'B', 'C'][i % 6]).join('\n');
  $('leaders').value = 'Mr. Sơn\nMs. Hiền\nMr. Hào\nMs. Ngân';
}
function parseLayout(text) {
  let raw = String(text)
    .trim()
    .split(/\s*\|\s*|\s+/);
  if (raw.length !== 2 || raw.some((x) => !/^\d+(?:-\d+)*$/.test(x))) throw Error('Nhập hai bên layout, ví dụ 5-6-6-5 | 5-6-6-5');
  let sides = raw.map((x) => x.split('-').map(Number));
  if (sides.flat().some((n) => n < 1 || n > 30) || sides.flat().length > 30)
    throw Error('Mỗi dãy từ 1 đến 30 bàn, tối đa 30 dãy.');
  return sides;
}
function generate() {
  if (!model) return generateFresh();
  const dlg=$('allocationChoice');
  if(!dlg?.showModal)return alert('Trình duyệt chưa hỗ trợ hộp chọn phương án. Không thay đổi sơ đồ cũ.');
  if(!dlg.open){$('allocationKeep').checked=true;dlg.showModal();}
}
function extendLayoutOnly(){
 try{
  if(!model)throw Error('Chưa có sơ đồ nhân sự.');
  if(window.wpReadOnly?.())return;
  const previous=JSON.stringify(model),sides=parseLayout($('layout').value);
  const next=expandAllocation(model,sides);
  next.reserve=num('reserve');
  if(!Number.isInteger(next.reserve)||next.reserve<0||next.reserve>next.total)throw Error('Số bàn dự phòng không hợp lệ.');
  if(next.total===model.total&&next.reserve===model.reserve){alert('Sơ đồ đã khớp layout.');return;}
  model=next;selected=null;render();window.onPlan?.(previous);
 }catch(e){alert(e.message);}
}
function chooseAllocation(){
  const keep=$('allocationKeep').checked;
  $('allocationChoice').close();
  generateFresh(keep);
}
function allocationKey(p){return String(p?.name||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');}
function supplementPlan(old,people,leaderNames,allowMen){
  const next=JSON.parse(JSON.stringify(old));
  const key=allocationKey, incoming=new Map(people.map(p=>[key(p),p]));
  const leaders=new Map(leaderNames.map(name=>[key({name}),{name,type:'LEAD',grade:'',old:true}]));
  for(const k of leaders.keys())if(incoming.has(k))throw Error('Trưởng nhóm trùng danh sách phục vụ: '+leaders.get(k).name);
  const used=new Set(),doorUsed=new Set(),missing=new Set();
  for(const slot of next.slots){if(!slot.p)continue;const k=key(slot.p);used.add(k);if(!(slot.kind==='leader'?leaders:incoming).has(k))missing.add(slot.p.name);}
  for(const slot of next.doorSlots||[]){if(!slot.p)continue;const k=key(slot.p);doorUsed.add(k);if(!incoming.has(k))missing.add(slot.p.name);}
  const pool=people.filter(p=>!used.has(key(p))).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'vi'));
  function fill(slot,test,prefer=()=>true){
    let i=pool.findIndex(p=>test(p)&&prefer(p));if(i<0)i=pool.findIndex(test);
    if(i<0)return;
    slot.p=pool.splice(i,1)[0];used.add(key(slot.p));
  }
  // Never alter an occupied slot, its group, or its table IDs.
  for(const slot of next.slots.filter(s=>!s.p&&s.kind==='leader')){
    const p=[...leaders.values()].find(p=>!used.has(key(p))&&!doorUsed.has(key(p)));if(p){slot.p=p;used.add(key(p));}
  }
  const empty=next.slots.filter(s=>!s.p&&s.kind!=='leader');
  const order=s=>s.priority?0:s.kind==='runner'?1:s.kind==='bar'?2:s.kind==='service'?4:3;
  for(const slot of empty.sort((a,b)=>order(a)-order(b)||a.id-b.id)){
    const test=p=>{
      if(slot.priority&&!p.old)return false;
      if(slot.kind==='service')return p.sex==='F'||next.share||allowMen;
      if(slot.kind==='bar')return p.sex==='M'||slot.label==='BAR 3';
      if(slot.kind==='special')return p.sex==='M'&&['FULL','PT','PARTTIME','5H'].includes(p.type);
      return p.sex==='M'&&(!slot.extra||p.old);
    };
    fill(slot,test,p=>slot.kind==='bar'?(slot.fresh?p.fresh:p.old):slot.kind==='wash'?p.level==='C':slot.kind==='service'&&slot.load===3?p.old:true);
  }
  next.unused=pool;
  // Existing door assignments (including unlocked ones) stay exactly as assigned.
  const doorPool=[...new Map([...next.slots.filter(s=>s.p).map(s=>s.p),...pool].map(p=>[key(p),p])).values()];
  next.doorSlots=next.doorSlots||doorDefinitions(next).map(d=>({...d,p:null,locked:false,kiêm:false}));
  for(const slot of next.doorSlots.filter(s=>!s.p)){
    const p=doorPool.find(p=>incoming.has(key(p))&&!doorUsed.has(key(p))&&doorSlotEligible(p,slot,next));
    if(p){slot.p=p;doorUsed.add(key(p));}
  }
  next.warnings=(next.warnings||[]).filter(w=>!w.startsWith('Bổ sung CL:'));
  for(const name of missing)next.warnings.push('Bổ sung CL: '+name+' không có trong danh sách mới; giữ vị trí cũ, quản lý cần xác minh.');
  refreshDoorWarnings(next);
  next.edited=true;
  return next;
}
function markSupplement(old,next){
 const prior=new Map(old.slots.map(s=>[s.id,s]));
 for(const s of next.slots){const before=prior.get(s.id);if(s.p&&!before?.p)s.addedPerson=allocationKey(s.p);}
}
function expandAllocation(old,sides){
 const next=JSON.parse(JSON.stringify(old));
 for(let side=0;side<2;side++){
  const lanes=next.lanes.filter(l=>l.side===side);
  if(lanes.length!==sides[side].length||lanes.some((l,i)=>l.cells.length>sides[side][i]))throw Error('Giữ sơ đồ chỉ hỗ trợ thêm bàn cuối dãy hiện có. Không tự xóa hoặc đổi dãy.');
  for(let i=0;i<lanes.length;i++){
   const lane=lanes[i];
   while(lane.cells.length<sides[side][i]){
    const label='D'+lane.number+' B'+(lane.cells.length+1),id=next.slots.length;
    const cell={label,ids:[id]};
    next.slots.push({id,label,kind:'service',p:null,side,load:1,group:next.groups.length});
    next.groups.push({cells:[cell],ids:[id]});lane.cells.push(cell);
   }
  }
 }
 next.total=sides.flat().reduce((a,b)=>a+b,0);
 return next;
}
function shareTeamChunks(lanes){
 const chunks=[];
 for(let i=0;i<lanes.length;i+=2){
  const pair=lanes.slice(i,i+2),max=Math.max(...pair.map(l=>l.cells.length));
  for(let start=0;start<max;start+=3){
   const team='D'+pair.map(l=>l.number).join('–')+' · TEAM '+(Math.floor(start/3)+1);
   for(const lane of pair){
    const cells=lane.cells.slice(start,start+3);
    if(cells.length===3){cells.forEach(c=>c.team=team);chunks.push({cells,places:2,depth:start});}
    else for(const c of cells){c.team=team;chunks.push({cells:[c],places:1,depth:start});}
   }
  }
 }
 return chunks.sort((a,b)=>a.depth-b.depth||b.places-a.places);
}
function generateFresh(keep=false) {
  try {
    let sides = parseLayout($('layout').value);
    const maxTables=sides.flat().reduce((a,b)=>a+b,0);
    const limits={pax:[1,50],bar:[0,4],belt:[0,2],wash:[0,2],special:[0,20],care:[0,20],reserve:[0,maxTables]};
    for(const [key,[min,max]] of Object.entries(limits)){
      const value=Number($(key).value);
      if(!Number.isInteger(value)||value<min||value>max)throw Error(key+': nhập số nguyên từ '+min+' đến '+max+'.');
    }
    let people = [],
      seen = new Set(),
      warnings = [];
    let lines = $('staff').value.trim().split(/\n/);
    for (let [id, sex] of [
      ['femaleStaff', 'Nữ'],
      ['maleStaff', 'Nam'],
    ])
      for (let line of $(id).value.split(/\n/)) {
        if (!line.trim()) continue;
        let match = line.trim().match(/^(.+?)\s*[-–—]\s*(Fulltime|Full|5H|SH|SVTT|CLNB|A|SV|B|C|PT|Parttime)\s*$/i);
        if (!match) throw Error('Sai định dạng: ' + line);
        lines.push(match[1].trim() + ';' + sex + ';' + match[2]);
      }
    for (let line of lines) {
      if (!line.trim()) continue;
      let [name, sex, type = '', grade = ''] = line.split(/[;\t]/).map((x) => x.trim());
      if (!name || !sex || !['nam', 'nữ', 'nu', 'm', 'f'].includes(sex.toLowerCase())) throw Error('Sai định dạng: ' + line);
      let key = allocationKey({name});
      if (seen.has(key)) throw Error('Trùng tên: ' + name);
      seen.add(key);
      type = type.toUpperCase();
      grade = grade.toUpperCase();
      if (type === 'FULLTIME') type = 'FULL';
      if (type === 'SH') type = '5H';
      if(type==='SVTT')type='SV';
      if (['A', 'B', 'C'].includes(type)) {
        grade = type;
        type = 'CL';
      }
      let level = ['FULL', '5H', 'SV'].includes(type) ? type : grade || type;
      let rank = ['FULL', '5H', 'A', 'SV', 'B', 'C'].indexOf(level);
      if (rank < 0) rank = 6;
      let old = rank < 5,
        fresh = level === 'C';
      people.push({ name, sex: ['nam', 'm'].includes(sex.toLowerCase()) ? 'M' : 'F', type, grade, level, old, fresh, rank });
    }
    if(keep&&model){
      const currentLayout=sides.map(x=>x.join('-')).join('|');
      const savedLayout=[0,1].map(side=>model.lanes.filter(l=>l.side===side).map(l=>l.cells.length).join('-')).join('|');
      const same=model.share===($('menu').value==='share')&&model.pax===num('pax')&&model.reserve===num('reserve')&&!!model.drinkService===!!$('doorDrink')?.checked&&['bar','belt','wash','special','care'].every(k=>model.slots.filter(s=>s.kind===k).length===num(k));
      if(!same&&currentLayout!==savedLayout){extendLayoutOnly();return;}
      if(!same)throw Error('Cấu hình nhiệm vụ đã thay đổi. Giữ bảng cũ không thể áp dụng an toàn. Hãy khôi phục cấu hình cũ hoặc chọn xếp lại toàn bộ.');
      const names=$('leaders').value.split('\n').map(x=>x.trim()).filter(Boolean);
      const previous=JSON.stringify(model);
      const expanded=expandAllocation(model,sides);
      const next=supplementPlan(expanded,people,names,$('allow').value==='yes');
      next.reserve=num('reserve');
      markSupplement(model,next);model=next;selected=null;render();window.onPlan?.(previous);
      return;
    }
    const previous=model?JSON.stringify(model):null;
    let men = people.filter((p) => p.sex === 'M').sort((a, b) => a.rank - b.rank),
      women = people.filter((p) => p.sex === 'F').sort((a, b) => a.rank - b.rank);
    let slots = [],
      lanes = [],
      groups = [],
      offset = 0;
    function slot(label, kind, p, extra = {}) {
      let s = { id: slots.length, label, kind, p: p || null, ...extra };
      slots.push(s);
      return s.id;
    }
    function take(pool, test = () => true) {
      let i = pool.findIndex(test);
      return i < 0 ? null : pool.splice(i, 1)[0];
    }
    function pick(pool, test) {
      return take(pool, test) || take(pool);
    }
    for (let i = 0; i < num('bar'); i++) {
      let fresh = num('bar') > 1 && i === num('bar') - 1;
      slot(
        'BAR ' + (i + 1),
        'bar',
        pick(men, (p) => (fresh ? p.fresh : p.old)),
        { fresh },
      );
    }
    for (let side = 0; side < 2; side++) {
      let n = sides[side].length,
        start = offset + 1;
      let pairs = [];
      if (n % 2 && side === 0) pairs.push([start++]);
      while (start + 1 <= offset + n) {
        pairs.push([start, start + 1]);
        start += 2;
      }
      if (start <= offset + n) pairs.push([start]);
      let runnerIds = [];
      for (let pair of pairs) {
        for (let j = 0; j < pair.length; j++) {
          runnerIds.push(
            slot(
              'RUNNER D' + pair.join('–'),
              'runner',
              pick(men, (p) => (j === 0 ? p.old : p.fresh)),
              { side },
            ),
          );
        }
      }
      let veg = runnerIds.find((id) => slots[id].p?.old);
      if (veg !== undefined) slots[veg].extra = 'Kiêm CHAY';
      else warnings.push('Nửa sảnh ' + (side + 1) + ': chưa có Runner cứng kiêm Chay.');
      offset += n;
    }
    for (let [id, label] of [
      ['belt', 'BĂNG CHUYỀN'],
      ['wash', 'LAU MÂM'],
      ['special', 'MENU ĐẶC BIỆT'],
      ['care', 'TAKE CARE'],
    ])
      for (let i = 0; i < num(id); i++)
        slot(
          label + ' ' + (i + 1),
          id,
          id === 'special' ? pick(men, (p) => ['FULL', 'PT', 'PARTTIME', '5H'].includes(p.type)) : id === 'wash' ? (take(men,p=>p.level==='C') || take(men)) : take(men),
        );
    // Release Bar 3 male when support is short and women can cover table minimum.
    let tableMinimum = sides.reduce((a, b) => a + Math.ceil(b.reduce((x, y) => x + y, 0) / 2), 0);
    let bar3 = slots.find((s) => s.kind === 'bar' && s.label === 'BAR 3');
    let shortage = slots.some((s) => ['wash', 'runner', 'belt', 'special', 'care'].includes(s.kind) && !s.p);
    if (bar3 && women.length > tableMinimum && (shortage || !bar3.p)) {
      let woman = take(women, (p) => p.fresh) || take(women, (p) => p.old);
      if (woman) {
        let released = bar3.p;
        bar3.p = woman;
        if (released) {
          let wash = slots.find((s) => s.kind === 'wash' && !s.p) || slots.find((s) => s.kind === 'wash');
          if (wash) {
            let previous = wash.p;
            wash.p = released;
            if (previous) men.push(previous);
          } else men.push(released);
        }
        men.sort((a, b) => a.rank - b.rank);
        for (let kind of ['runner', 'belt', 'wash', 'special', 'care'])
          for (let s of slots.filter((s) => s.kind === kind && !s.p)) {
            s.p = kind === 'special' ? pick(men, (p) => ['FULL', 'PT', 'PARTTIME', '5H'].includes(p.type)) : take(men);
          }
        warnings.push('Điều chuyển nữ sang BAR 3; ưu tiên nam được giải phóng cho lau mâm.');
      }
    }
    let share = $('menu').value === 'share',
      total = sides.flat().reduce((a, b) => a + b, 0),
      ideal = sides.reduce((a, b) => a + (share ? b.reduce((n,t)=>n+2*Math.floor(t/3)+t%3,0) : Math.ceil(b.reduce((x,y)=>x+y,0)/2)), 0);
    if (share || $('allow').value === 'yes') while (women.length < ideal && men.length) women.push(take(men));
    const sideCapacity=sides.map(s=>share?s.reduce((n,t)=>n+2*Math.floor(t/3)+t%3,0):Math.ceil(s.reduce((a,b)=>a+b,0)/2));
    let pool = women.sort((a, b) => a.rank - b.rank),
      sideTables = sides.map((s) => s.reduce((a, b) => a + b, 0)),
      counts = sideTables.map((t,i) => Math.min(sideCapacity[i], Math.floor((pool.length * t) / total)));
    while (counts.reduce((a, b) => a + b, 0) < Math.min(pool.length, ideal)) {
      let i = counts.findIndex((c, i) => c < sideCapacity[i]);
      if (i < 0) break;
      counts[i]++;
    }
    let laneNo = 0;
    for (let side = 0; side < 2; side++) {
      let cells = [];
      for (let n of sides[side]) {
        let lane = { number: ++laneNo, side, cells: [] };
        for (let j = 1; j <= n; j++) {
          let c = { label: 'D' + laneNo + ' B' + j, ids: [] };
          lane.cells.push(c);
          cells.push(c);
        }
        lanes.push(lane);
      } // Traverse each lane from alternating ends, so boundary groups join adjacent tables.
      let local = lanes.filter((l) => l.side === side);
      cells = local.flatMap((l, i) => (i % 2 ? [...l.cells].reverse() : l.cells));
      let count = counts[side],
        t = cells.length;
      if (share && side === 1) cells = [...local].reverse().flatMap((l, i) => (i % 2 ? [...l.cells].reverse() : l.cells));
      let specs = [];
      if (share) {
        const chunks=shareTeamChunks(local);
        cells=chunks.flatMap(c=>c.cells);
        let remaining=count;
        specs=chunks.map(c=>{const n=Math.min(c.places,remaining);remaining-=n;return [c.cells.length,c.places,n];});
      } else {
        let left = t,
          n = count;
        while (left > 0) {
          let size = n ? Math.min(2, Math.max(1, Math.ceil(left / n))) : Math.min(2, left);
          specs.push([size, 1, n > 0 ? 1 : 0]);
          left -= size;
          n = Math.max(0, n - 1);
        }
      }
      let idx = 0;
      for (let [size, places, staffCount] of specs) {
        let chunk = cells.slice(idx, idx + size);
        if (!chunk.length) continue;
        let group = { cells: chunk, ids: [] };
        for (let k = 0; k < places; k++) {
          let p = k < staffCount ? (size === 3 ? pick(pool, (p) => p.old) : groups.length % 2 === 0 ? take(pool) : pool.pop()) : null;
          let id = slot(chunk.map((c) => c.label).join(', '), 'service', p, { side, load: chunk.length, group: groups.length });
          group.ids.push(id);
        }
        chunk.forEach((c) => (c.ids = group.ids));
        groups.push(group);
        idx += size;
      }
    }
    // Improve physical compactness without changing group sizes or staffing.
    function distance(a, b) {
      let [x, y] = a.label.match(/\d+/g).map(Number),
        [u, v] = b.label.match(/\d+/g).map(Number);
      return Math.abs(x - u) * 2 + Math.abs(y - v);
    }
    function spread(g) {
      let v = 0;
      if (share) {
        let side = slots[g.ids[0]].side;
        let inner = side === 0 ? sides[0].length : sides[0].length + 1;
        let strength = g.ids.filter((id) => slots[id].p).length;
        for (let c of g.cells) {
          let lane = Number(c.label.match(/^D(\d+)/)[1]);
          v += strength * Math.abs(lane - inner) * 12;
        }
      }
      for (let i = 0; i < g.cells.length; i++)
        for (let j = i + 1; j < g.cells.length; j++) v += distance(g.cells[i], g.cells[j]) ** 2;
      return v;
    }
    for (let pass = 0; !share && pass < 80; pass++) {
      let changed = false;
      for (let i = 0; i < groups.length; i++)
        for (let j = i + 1; j < groups.length; j++) {
          let a = groups[i],
            b = groups[j];
          if (slots[a.ids[0]].side !== slots[b.ids[0]].side) continue;
          let before = spread(a) + spread(b);
          for (let x = 0; x < a.cells.length; x++)
            for (let y = 0; y < b.cells.length; y++) {
              [a.cells[x], b.cells[y]] = [b.cells[y], a.cells[x]];
              let after = spread(a) + spread(b);
              if (after < before) {
                before = after;
                changed = true;
              } else [a.cells[x], b.cells[y]] = [b.cells[y], a.cells[x]];
            }
        }
      if (!changed) break;
    }
    // Close a gap in the last three tables of a lane when its neighbor ends one table earlier.
    if (!share) {
      const groupByCell = new Map(groups.flatMap((group) => group.cells.map((cell) => [cell, group])));
      for (const [index, lane] of lanes.entries()) {
        if (lane.cells.length < 3) continue;
        const [first, middle, last] = lane.cells.slice(-3);
        const withinLane = groupByCell.get(last);
        const acrossLanes = groupByCell.get(middle);
        if (withinLane.cells.length !== 2 || !withinLane.cells.includes(first) || acrossLanes.cells.length !== 2) continue;
        if (!slots[withinLane.ids[0]].p || !slots[acrossLanes.ids[0]].p) continue;
        const neighbor = acrossLanes.cells.find((cell) => cell !== middle);
        const adjacent = [lanes[index - 1], lanes[index + 1]].some(
          (other) => other?.side === lane.side && other.cells.length === lane.cells.length - 1 && other.cells.at(-1) === neighbor,
        );
        if (!adjacent) continue;
        withinLane.cells[withinLane.cells.indexOf(last)] = middle;
        acrossLanes.cells[acrossLanes.cells.indexOf(middle)] = last;
        groupByCell.set(middle, withinLane);
        groupByCell.set(last, acrossLanes);
      }
    }
    for (let g of groups) {
      g.cells.forEach((c) => (c.ids = g.ids));
      g.ids.forEach((id) => (slots[id].label = g.cells.map((c) => c.label).join(', ')));
    }
    // Reserve experienced staff for the first table on each side of the catwalk.
    let priorityCells = [lanes.filter((l) => l.side === 0).at(-1).cells[0], lanes.filter((l) => l.side === 1)[0].cells[0]];
    let priorityGroups = priorityCells.map((c) => groups.find((g) => g.cells.includes(c)));
    let protectedIds = new Set();
    for (let g of priorityGroups) {
      let best = g.ids
        .map((id) => slots[id])
        .filter((s) => s.p?.old)
        .sort((a, b) => a.p.rank - b.p.rank)[0];
      if (best) protectedIds.add(best.id);
    }
    for (let g of priorityGroups) {
      let dest = g.ids.map((id) => slots[id]).find((s) => protectedIds.has(s.id)) || slots[g.ids[0]];
      dest.priority = true;
      protectedIds.add(dest.id);
      let candidates = [
        ...slots.filter((s) => s.kind === 'service' && !protectedIds.has(s.id) && s.p?.old && (!share || dest.p)).map((s) => ({ p: s.p, s })),
        ...pool.filter((p) => p.old).map((p) => ({ p })),
      ].sort((a, b) => a.p.rank - b.p.rank);
      let best = candidates[0];
      if (best && (!dest.p?.old || best.p.rank < dest.p.rank)) {
        let prev = dest.p;
        dest.p = best.p;
        if (best.s) best.s.p = prev;
        else {
          pool.splice(pool.indexOf(best.p), 1);
          if (prev) pool.push(prev);
        }
      }
    }
    priorityCells.forEach((c) => (c.priority = true));
    // Balance service staff across halves and adjacent lane pairs, preserving priority tables.
    const serviceSlots = slots.filter((s) => s.kind === 'service' && s.p);
    const zoneOf = (s) => {
      let lane = Number(groups[s.group].cells[0].label.match(/^D(\d+)/)[1]);
      let start = s.side === 0 ? 1 : sides[0].length + 1;
      return s.side + ':' + Math.floor((lane - start) / 2);
    };
    function balanceScore() {
      let score = 0;
      let all = serviceSlots;
      let avg = all.reduce((a, s) => a + s.p.rank, 0) / Math.max(1, all.length);
      let cRate = all.filter((s) => s.p.fresh).length / Math.max(1, all.length);
      let strongRate = all.filter((s) => s.p.rank <= 2).length / Math.max(1, all.length);
      for (let [key, weight] of [
        [(s) => s.side, 12],
        [zoneOf, 5],
        [(s) => groups[s.group].cells[0].label.split(' ')[0], 2],
      ]) {
        let buckets = new Map();
        for (let s of all) {
          let k = key(s);
          if (!buckets.has(k)) buckets.set(k, []);
          buckets.get(k).push(s);
        }
        for (let a of buckets.values()) {
          let n = a.length,
            r = a.reduce((v, s) => v + s.p.rank, 0),
            c = a.filter((s) => s.p.fresh).length,
            h = a.filter((s) => s.p.rank <= 2).length;
          score += weight * ((r - n * avg) ** 2 / n + (4 * (c - n * cRate) ** 2) / n + (2 * (h - n * strongRate) ** 2) / n);
          if (n >= 2 && c === n) score += weight * 10;
        }
      }
      for (let g of groups) {
        let a = g.ids.map((i) => slots[i]).filter((s) => s.p);
        if (a.length === 2 && a.every((s) => s.p.fresh)) score += 30;
        if (a.length === 1 && g.cells.length === 3 && a[0].p.fresh) score += 20;
      }
      return score;
    }
    let current = balanceScore();
    for (let pass = 0; pass < 100; pass++) {
      let best = current,
        pair = null;
      for (let i = 0; i < serviceSlots.length; i++)
        for (let j = i + 1; j < serviceSlots.length; j++) {
          let a = serviceSlots[i],
            b = serviceSlots[j];
          if (a.priority || b.priority || a.p.rank === b.p.rank) continue;
          [a.p, b.p] = [b.p, a.p];
          let v = balanceScore();
          [a.p, b.p] = [b.p, a.p];
          if (v < best - 1e-8) {
            best = v;
            pair = [a, b];
          }
        }
      if (!pair) break;
      let [a, b] = pair;
      [a.p, b.p] = [b.p, a.p];
      current = best;
    }

    let leaderNames = $('leaders')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
      li = 0;
    for (let side = 0; side < 2; side++) {
      let ls = lanes.filter((l) => l.side === side);
      while (ls.length) {
        let n = ls.length === 4 ? 2 : Math.min(3, ls.length);
        let part = ls.splice(0, n);
        let name = leaderNames[li++];
        if (name && seen.has(name.toLowerCase())) warnings.push('Trưởng nhóm trùng danh sách phục vụ: ' + name);
        slot(
          'TRƯỞNG NHÓM D' + part.map((l) => l.number).join('–'),
          'leader',
          name ? { name, type: 'LEAD', grade: '', old: true } : null,
        );
      }
    }
    // Reserve qualified door personnel before finalizing support allocations.
    // Move them out of lower-priority slots only when no unallocated staff remain.
    model = {
      drinkService: $('doorDrink')?.checked ?? false,
      slots,
      lanes,
      groups,
      warnings,
      total,
      ideal,
      share,
      unused: [...pool, ...men],
      event: $('event').value,
      venue: $('venue').value,
      date: $('date').value,
      time: $('time').value,
      drink: $('drink').value,
      duration: $('duration').value,
      pax: num('pax'),
      reserve: num('reserve'),
    };
    selected = null;
    if(previous){const old=JSON.parse(previous);const existing=new Set([...old.slots,...(old.doorSlots||[])].filter(s=>s.p).map(s=>allocationKey(s.p)));for(const s of model.slots)if(s.p&&!existing.has(allocationKey(s.p)))s.addedPerson=allocationKey(s.p);}
    fillDoorPositions(previous);
  } catch (e) {
    alert(e.message);
  }
}
function getSlot(id, m = model) {
  return id < 0 ? { id, kind: 'unused', p: m.unused[-id - 1] } : m.slots[id];
}
function person(id) {
  let s = getSlot(id),
    p = s.p;
  return `<span class="person ${p ? esc(p.level || p.grade || p.type) : 'missing'} ${selected === id ? 'selected' : ''} ${p&&s.addedPerson===allocationKey(p)?'attendance-added':''}" draggable="${!!p}" ondragstart="dragStart(event,${id})" ondragover="dragOver(event)" ondragleave="this.classList.remove('drop-target')" ondrop="dropStaff(event,${id})" ondragend="dragEnd()" onclick="swap(${id})">${p ? esc(p.name + ' – ' + (p.level || p.grade || p.type)) : 'CHƯA CÓ NV'}${s.extra ? ' · ' + esc(s.extra) : ''}</span>`;
}
let dragId = null;
function dragStart(e, id) {
  e.stopPropagation();
  dragId = id;
  e.dataTransfer.setData('text/plain', String(id));
  e.dataTransfer.effectAllowed = 'move';
}
function dragOver(e) {
  if (dragId === null) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drop-target');
}
function dragEnd() {
  dragId = null;
  document.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target'));
}
function dropStaff(e, id) {
  e.preventDefault();
  e.stopPropagation();
  let from = dragId;
  dragEnd();
  if (from === null || from === id) return;
  selected = from;
  swap(id);
}
function clearSelection() {
  selected = null;
  if (model) render();
}
function allowed(s, p) {
  if (s.kind === 'unused') return true;
  if (s.priority && !p?.old) return false;
  if (!p) return true;
  if (s.kind === 'leader') return p.type === 'LEAD';
  if (p.type === 'LEAD') return false;
  if (s.kind === 'service') return p.sex === 'F' || model.share || $('allow').value === 'yes';
  if (s.kind === 'bar') return p.sex === 'M' || s.label === 'BAR 3';
  return p.sex === 'M' && (!s.extra || p.old);
}
function swap(id) {
  if (selected === null) {
    selected = id;
    render();
    return;
  }
  let from = selected;
  selected = null;
  if (from === id) {
    render();
    return;
  }
  let a = getSlot(from),
    b = getSlot(id);
  if (
    (!allowed(a, b.p) || !allowed(b, a.p)) &&
    !confirm(
      'Điều chuyển này khác quy tắc tự động (giới tính, năng lực hoặc nhiệm vụ). Anh có muốn xác nhận đổi vị trí theo quyết định quản lý không?',
    )
  ) {
    render();
    return;
  }
  let expect = [a.p?.name ?? null, b.p?.name ?? null];
  swapIn(model, from, id);
  render();
  window.onSwap?.(from, id, expect);
}
// Đổi chỗ trên một sơ đồ bất kỳ, dùng chung cho màn hình và cho bản mới nhất trên máy chủ.
function swapIn(m, from, id) {
  let a = getSlot(from, m),
    b = getSlot(id, m),
    ap = a.p,
    bp = b.p;
  m.edited = true;
  if (from < 0 && id < 0) {
    [m.unused[-from - 1], m.unused[-id - 1]] = [bp, ap];
  } else if (from < 0 || id < 0) {
    let u = from < 0 ? from : id,
      slot = from < 0 ? b : a;
    let incoming = m.unused[-u - 1],
      outgoing = slot.p;
    slot.p = incoming || null;
    if (outgoing) {
      if (incoming) m.unused[-u - 1] = outgoing;
      else m.unused.push(outgoing);
    } else m.unused.splice(-u - 1, 1);
  } else {
    a.p = bp;
    b.p = ap;
  }
  if(m.doorSlots) refreshDoorWarnings(m);
}
function render() {
  if (!model) {
    $('result').textContent = 'Nhập dữ liệu và bấm XẾP SƠ ĐỒ.';
    return;
  }
  // Phần đầu sơ đồ luôn theo thông tin sự kiện hiện tại.
  let m = { ...model };
  for (let k of ['event', 'venue', 'date', 'time', 'drink', 'duration']) m[k] = $(k).value;
  let w = [...m.warnings];
  for (let s of m.slots) {
    if (s.p && !allowed(s, s.p)) w.push('Điều chỉnh thủ công ngoài quy tắc: ' + s.label + ' – ' + s.p.name);
    if (s.priority && !s.p?.old) w.push('Bàn ưu tiên sát catwalk thiếu nhân sự cứng: ' + s.label);
    if (!s.p) w.push('Thiếu: ' + s.label);
    else {
      if (!s.p.old && !s.p.fresh && s.kind !== 'leader') w.push('Chưa rõ cũ/mới: ' + s.p.name);
      if (s.kind === 'bar' && (s.fresh ? !s.p.fresh : !s.p.old)) w.push('Bar chưa đúng cơ cấu cũ/mới: ' + s.label);
      if (s.extra && !s.p.old) w.push('Chay cần nhân sự cứng: ' + s.label);
      if (s.kind === 'service' && s.load === 3 && m.groups[s.group].ids.filter((i) => m.slots[i].p).length === 1 && !s.p.old)
        w.push('3 bàn giao nhân sự chưa cứng: ' + s.p.name);
    }
  }
  let assigned = m.slots.filter((s) => s.kind === 'service' && s.p).length;
  let balanceText = [0, 1]
    .map((side) => {
      let a = m.slots.filter((s) => s.kind === 'service' && s.side === side && s.p);
      return (
        (side ? 'Phải' : 'Trái') +
        ': ' +
        a.length +
        ' NV / ' +
        a.filter((s) => s.p.fresh).length +
        ' C / ' +
        a.filter((s) => s.p.rank <= 2).length +
        ' Full–5H–A'
      );
    })
    .join(' | ');
  let html = `<h2 style="text-align:center">${esc(m.event)} · ${esc(m.venue)}</h2><div style="text-align:center">${esc(m.date)} ${esc(m.time)} | ${m.total} bàn (${m.reserve} dự phòng) | ${m.total * m.pax} pax tối đa | ${m.share ? 'SHARE' : 'PORTION'}<br>${esc(m.drink)} · ${esc(m.duration)}</div><div class="summary">Phục vụ bàn: ${assigned}/${m.ideal} nhân viên (${m.share ? '2 nhân viên / 3 bàn' : '1 nhân viên / 2 bàn'})${assigned < m.ideal ? ` · <b class="lack">Thiếu ${m.ideal - assigned}</b>` : ''} · Nam đứng bàn: ${m.slots.filter((s) => s.kind === 'service' && s.p?.sex === 'M').length} · Hỗ trợ: ${m.slots.filter((s) => !['service', 'leader'].includes(s.kind) && s.p).length} · Chưa phân bổ: ${m.unused.length}</div><div class="summary">${esc(balanceText)}</div><div class="hall aligned ${m.share ? 'share' : ''}" style="--print-cols:${m.slots.filter(x=>x.kind==='bar').length>2?'22mm':'0px'} repeat(${m.lanes.filter(l=>l.side===0).length},minmax(0,1fr)) 6mm repeat(${m.lanes.filter(l=>l.side===1).length},minmax(0,1fr)) ${m.slots.filter(x=>x.kind==='bar').length>3?'22mm':'0px'};grid-template-columns: ${m.slots.filter(x=>x.kind==='bar').length>2?'minmax(105px,.85fr)':'0px'} repeat(${m.lanes.filter(l=>l.side===0).length},minmax(var(--lane),1fr)) 36px repeat(${m.lanes.filter(l=>l.side===1).length},minmax(var(--lane),1fr)) ${m.slots.filter(x=>x.kind==='bar').length>3?'minmax(105px,.85fr)':'0px'}">`;
  let left = m.lanes.filter((l) => l.side === 0).length,
    end = m.lanes.length + 3,
    col = (n) => n + 1 + (n > left ? 1 : 0);
  let bars = m.slots.filter((s) => s.kind === 'bar');
  let card = (ss, title, style = '') =>
    `<div class="slot alignedslot" style="${style}"><b>${esc(title)}</b>${ss.map((s) => person(s.id)).join('')}</div>`;
  html += '<div class="stage plan-stage" style="grid-column:'+(col(1)+1)+' / '+Math.max(col(1)+2,col(m.lanes.length))+';grid-row:1">SÂN KHẤU</div>';
  for (let l of m.lanes) {
    html += `<div class="lane" style="grid-column:${col(l.number)};grid-row:2"><h4>DÃY ${l.number}</h4>`;
    for (let c of l.cells)
      html += `<div class="table" style="${c.priority ? 'border:2px solid #b7791f;background:#fff5d6' : ''}">${esc(c.label)}${c.priority ? ' · ƯU TIÊN' : ''}${m.share&&c.team?'<div style="font-size:10px;color:#38684c;font-weight:700;border-bottom:1px solid #9bbda5;margin-bottom:3px">'+esc(c.team)+'</div>':''}${c.ids.map(person).join('')}</div>`;
    html += '</div>';
  }
  html += `<div class="walk" style="grid-column:${left + 2};grid-row:2 / 6">CATWALK · CỬA CHÍNH</div>`;
  for(let side=0;side<2;side++){
 const first=bars[side],extra=bars.filter((x,i)=>i>=2&&i%2===side);
 if(first)html+=card([first],first.label,'grid-column:'+col(side?m.lanes.length:1)+';grid-row:1');
 if(extra.length)html+='<div class="barrail extra-bars" style="grid-column:'+(side?end:1)+';grid-row:2">'+extra.map(x=>card([x],x.label)).join('')+'</div>';
 }
  for (let kind of ['leader', 'runner']) {
    let grouped = new Map();
    for (let s of m.slots.filter((s) => s.kind === kind)) {
      if (!grouped.has(s.label)) grouped.set(s.label, []);
      grouped.get(s.label).push(s);
    }
    for (let [label, ss] of grouped) {
      let nums = label.match(/\d+/g).map(Number);
      if(kind==='leader'){
        const first=nums[0], last=nums.at(-1);
        const beverages=(m.doorSlots||[]).filter(d=>d.role==='drink'&&Number(d.key.split('-')[1])>=first&&Number(d.key.split('-')[1])<=last);
        let beverageHtml=beverages.map(d=>'<div class="beverage-in-lead"><b>'+esc(d.label)+'</b><span class="person '+(d.p?'':'missing')+'">'+(d.p?esc(d.p.name+' – '+d.p.level+(d.kiêm?' · KIÊM':'')):'CHƯA CÓ NV')+'</span></div>').join('');
        html+='<div class="leader-with-drink" style="grid-column:'+col(first)+' / '+(col(last)+1)+';grid-row:3">'+beverageHtml+card(ss,label)+'</div>';
      }else html += card(ss,label,'grid-column:'+col(nums[0])+' / '+(col(nums.at(-1))+1)+';grid-row:4');

    }
  }
  for(let side=0;side<2;side++){
    const lanes=m.lanes.filter(l=>l.side===side);
    if(!lanes.length)continue;
    const role=side===0?'greeting':'ceremony';
    const crew=(m.doorSlots||[]).filter(d=>d.role===role);
    const names=crew.map(d=>'<div class="door-direct-edit">'+doorStaffSelector(d,m)+'</div>').join('');
    const title=side===0?'NHÂN SỰ ĐÓN KHÁCH':'NHÂN SỰ MỞ CỬA LÀM LỄ';
    html+='<div class="door-summary-card" style="grid-column:'+col(lanes[0].number)+' / '+(col(lanes.at(-1).number)+1)+';grid-row:6"><b>'+title+'</b><div class="door-crew-list">'+names+'</div></div>';
  }
  for(let side=0;side<2;side++){
    const ls=m.lanes.filter(l=>l.side===side);
    const ss=m.slots.filter(x=>['belt','wash','special','care'].includes(x.kind)&&(Number(x.label.match(/\d+$/)?.[0])-1)%2===side);
    if(ss.length)html+='<div class="sideextras" style="grid-column:'+col(ls[0].number)+' / '+(col(ls.at(-1).number)+1)+';grid-row:5">'+ss.map(x=>card([x],x.label)).join('')+'</div>';
  }
  html += '</div>';
  html += '<details class="door-editor"><summary>CHỈNH SỬA ĐÓN KHÁCH (4 NỮ) / MỞ CỬA LÀM LỄ (2 NAM)</summary>'+renderDoorPositions(m)+'</details>';
  html += `<p class="hint">Tên lặp trên các bàn cùng cụm là nhiệm vụ chung, không phải phân bổ trùng.</p><div class="warning">${esc(w.join('\n') || 'Không phát hiện thiếu vị trí theo kiểm tra cơ bản.')}</div><div class="unused-panel"><b>NHÂN SỰ CHƯA PHÂN BỔ (${m.unused.length})</b><p class="hint">Kéo từng tên vào vị trí trống hoặc tên cần thay thế. Người bị thay sẽ trở về đây.</p><div class="unused-list">${m.unused.map((p, i) => person(-i - 1)).join('') || 'Không'}</div></div>`;
  $('result').innerHTML = html;
}
function exportCSV() {
  if (!model) return alert('Chưa có sơ đồ');
  let q = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  let csv =
    '\ufeff' +
    [
      ['Vị trí', 'Tên', 'Giới tính', 'Loại', 'Hạng', 'Kiêm nhiệm'],
      ...model.slots.map((s) => [s.label, s.p?.name, s.p?.sex, s.p?.type, s.p?.grade, s.extra]),
      ...(model.doorSlots||[]).map(s=>[s.label+' '+s.side,s.p?.name,s.p?.sex,s.p?.type,s.p?.grade,s.kiêm?'Kiêm':'']),
    ]
      .map((r) => r.map(q).join(','))
      .join('\r\n');
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'WP_Staff_Allocation.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}


// Additional door and beverage assignments shown on the same hall plan.
// Uses existing unused staff pool: staff already assigned to tables/runners cannot be reused.
function doorEligible(p,role,m=model){
 if(!p)return false;
 if(role==='ceremony')return p.sex==='M'&&!(m?.slots||[]).some(x=>x.p?.name===p.name&&['belt','wash'].includes(x.kind));
 if(role==='greeting')return p.sex==='F';
 return true;
}
function doorDefinitions(m){
 const defs=[];
 for(let i=1;i<=4;i++)defs.push({key:'greeting-TRÁI-'+i,role:'greeting',side:'TRÁI',label:'ĐÓN KHÁCH '+i});
 for(let i=1;i<=2;i++)defs.push({key:'ceremony-PHẢI-'+i,role:'ceremony',side:'PHẢI',label:'MỞ CỬA LÀM LỄ '+i});
 if(m.drinkService)for(let i=1;i<=m.lanes.length;i+=2)defs.push({key:'drink-'+i,role:'drink',side:'',label:'RÓT RƯỢU, NƯỚC D'+i+'–'+Math.min(m.lanes.length,i+1)});
 return defs;
}
function doorSlotEligible(p,slot,m=model){
 return doorEligible(p,slot.role,m)&&(slot.role!=='greeting'||(Number(slot.key.split('-').at(-1))<=2?p.old===true:p.level==='C'));
}
function refreshDoorWarnings(m){
 m.warnings=m.warnings.filter(w=>!w.startsWith('Thiếu nhân sự đón khách')&&!w.startsWith('Thiếu nhân sự mở cửa làm lễ')&&!w.startsWith('Thiếu nhân sự ĐÓN KHÁCH')&&!w.startsWith('Thiếu nhân sự MỞ CỬA LÀM LỄ')&&!w.startsWith('Thiếu nhân sự RÓT RƯỢU')&&!w.startsWith('Kiêm nhiệm không hợp lệ:'));
 const occupied=new Set();
 for(const slot of m.doorSlots||[]){
  if(!slot.p){m.warnings.push('Thiếu nhân sự '+slot.label+' ('+slot.side+'); không thay bằng người sai điều kiện.');continue;}
  if(!doorSlotEligible(slot.p,slot,m)||occupied.has(slot.p.name))m.warnings.push('Kiêm nhiệm không hợp lệ: '+slot.label+' – '+slot.p.name+'; hãy kiểm tra và chọn lại.');
  occupied.add(slot.p.name);
  slot.kiêm=slot.role!=='drink'||m.slots.some(x=>x.p?.name===slot.p.name);
 }
}
function fillDoorPositions(previous=null){
 if(!model){alert('Bạn cần bấm XẾP SƠ ĐỒ trước.');return;}
 model.drinkService=$('doorDrink')?.checked??false;
 const old=new Map((model.doorSlots||[]).map(s=>[s.key,s]));
 const primary=model.slots.filter(s=>s.p).map(s=>s.p);
 const pool=[...new Map([...primary,...model.unused].map(p=>[p.name,p])).values()].filter(p=>p.sex==='M'||p.sex==='F');
 const used=new Set();
 model.doorSlots=doorDefinitions(model).map(d=>({...d,p:null,locked:false,kiêm:false}));
 // Hold every valid manual lock BEFORE finding candidates for unlocked positions.
 for(const slot of model.doorSlots){
  const prev=old.get(slot.key),p=pool.find(x=>x.name===prev?.p?.name);
  if(prev?.locked&&p&&!used.has(p.name)&&doorSlotEligible(p,slot,model)){slot.p=p;slot.locked=true;used.add(p.name);}
 }
 for(const slot of model.doorSlots.filter(x=>!x.p)){
  const list=pool.filter(p=>!used.has(p.name)&&doorSlotEligible(p,slot,model)).sort((a,b)=>{
   const score=x=>(primary.some(y=>y.name===x.name)?0:20)+(x.rank??99);
   return score(a)-score(b)||a.name.localeCompare(b.name,'vi');
  });
  if(list.length){slot.p=list[0];used.add(slot.p.name);}
 }
 refreshDoorWarnings(model);
 model.edited=true;render();window.onPlan?.(previous);
}
function assignDoor(key,value){
 if(!model)return;
 const slot=model.doorSlots?.find(x=>x.key===key);
 if(!slot)return;
 const pool=[...model.unused,...model.slots.filter(x=>x.p).map(x=>x.p)];
 const person=pool.find(p=>p.name===value);
 const valid=p=>doorSlotEligible(p,slot,model);
 if(value&&(!person||!valid(person))){alert('Không đúng giới tính, hạng hoặc vị trí đang phụ trách băng chuyền/lau mâm.');render();return;}
 const other=model.doorSlots.find(x=>x!==slot&&x.p?.name===value);
 if(other){
   if(!slot.p||!doorSlotEligible(slot.p,other,model)){
     alert('Nhân viên đã có nhiệm vụ cửa khác. Hãy chọn người chưa được phân công hoặc đổi vị trí phù hợp.');render();return;
   }
   other.p=slot.p;other.locked=true;
 }
 slot.p=value?person:null;
 slot.locked=!!slot.p;refreshDoorWarnings(model);
 model.edited=true;render();window.onPlan?.();
}
function toggleDoorLock(key){
 const s=model?.doorSlots?.find(x=>x.key===key);if(!s)return;
 s.locked=!s.locked;model.edited=true;render();window.onPlan?.();
}
function doorStaffSelector(s,m){
 const people=[...new Map([...m.slots.filter(x=>x.p).map(x=>x.p),...m.unused].filter(p=>doorSlotEligible(p,s,m)).map(p=>[p.name,p])).values()];
 const invalid=s.p&&!people.some(p=>p.name===s.p.name)?'<option selected value="'+esc(s.p.name)+'">'+esc(s.p.name+' – CẦN KIỂM TRA')+'</option>':'';
 const opts=people.map(p=>'<option value="'+esc(p.name)+'" '+(s.p?.name===p.name?'selected':'')+'>'+esc(p.name+' – '+p.level)+'</option>').join('');
 return '<select class="door-staff-select" aria-label="'+esc(s.label)+'" onchange="assignDoor(\''+s.key+'\',this.value)"><option value="">— CHỌN NHÂN SỰ —</option>'+invalid+opts+'</select>';
}
function renderDoorPositions(m){
 const slots=(m.doorSlots||[]);
 return '<section class="door-positions"><div class="door-head"><h3>THAY ĐỔI NHÂN SỰ KIÊM NHIỆM</h3><button type="button" onclick="fillDoorPositions()">XẾP LẠI (GIỮ TÊN ĐÃ CHỐT)</button></div><div class="door-edit-grid">'+slots.map(s=>'<div class="door-edit-row"><b>'+esc(s.label)+'</b>'+doorStaffSelector(s,m)+'</div>').join('')+'</div></section>';
}

