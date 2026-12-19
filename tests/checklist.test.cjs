const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../JS',name),'utf8');
function fixture(){
  const els=new Map(),writes=[];
  const el=id=>{if(!els.has(id))els.set(id,{value:'',hidden:false,textContent:'',innerHTML:'',dataset:{},addEventListener(){},setAttribute(k,v){this[k]=v;}});return els.get(id);};
  const ctx=vm.createContext({crypto:require('node:crypto').webcrypto,$:el,esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),window:{checklistActor:()=>({name:'Quản lý A',email:'a@example.test'}),onChecklistChange:p=>writes.push(JSON.parse(JSON.stringify(p)))},confirm:()=>true,console,Blob,URL,setTimeout});
  vm.runInContext(src('checklist.js'),ctx);
  const run=code=>vm.runInContext(code,ctx),read=code=>JSON.parse(run('JSON.stringify('+code+')'));
  el('leaders').value='Quản lý A\nQuản lý B';
  return {el,writes,run,read,ctx};
}
test('32 fixed checklist tasks, all phases and zones, seven conditional items',()=>{
  const {read}=fixture(),tasks=read('CHECK_TASKS');
  assert.equal(tasks.length,32);assert.equal(new Set(tasks.map(t=>t.id)).size,32);
  for(const [phase,n] of [['before',13],['during',10],['after',9]]){
    const t=tasks.filter(t=>t.phase===phase);assert.equal(t.length,n);assert.equal(new Set(t.map(t=>t.zone)).size,3);
  }
  assert.equal(tasks.filter(t=>t.optional).length,7);
  assert.equal(read('checkStats()').pending,32);
});
test('incharge candidates include leaders and Fulltime only; normalize Vietnamese duplicates',()=>{
  const {el,read}=fixture();
  el('leaders').value='Quản lý A\n  Đặng Thị Mai ';
  el('femaleStaff').value='Đặng Thị Mai – Fulltime\nNguyễn Lan - Fulltime\nThời Vụ - A';
  el('maleStaff').value='Minh Đức - Full\nSinh Viên - SV';
  el('staff').value='Hoàng An;Nam;Fulltime;\nCase B;Nữ;CL;B\nSai;khác;Fulltime;';
  const p=read('checkRoster()');assert.deepEqual(p.map(x=>x.name).sort(),['Quản lý A','Đặng Thị Mai','Nguyễn Lan','Minh Đức','Hoàng An'].sort());
  assert.equal(p.find(x=>x.name==='Đặng Thị Mai').role,'Quản lý');
});
test('cannot check without an incharge; check and uncheck persist independent audit',()=>{
  const {read,run,writes}=fixture();
  assert.throws(()=>run("checkStatusChange(CHECK_BY_ID.get('b_f01'),checkRow('b_f01'),'done')"),/Chọn quản lý/);
  run("checkAssign('b_f01','Quản lý A'); checkSet('b_f01','done')");
  let row=read("checkRow('b_f01')");assert.equal(row.owner,'Quản lý A');assert.equal(row.status,'done');assert.equal(row.resolvedBy,'Quản lý A');assert.equal(row.resolvedEmail,'a@example.test');assert.ok(row.resolvedAt>0);
  assert.equal(read('checkStats()').resolved,1);
  run("checkSet('b_f01','pending')");row=read("checkRow('b_f01')");assert.equal(row.resolvedAt,null);assert.equal(row.resolvedBy,'');assert.equal(row.status,'pending');
  assert.equal(writes.length,3);assert.deepEqual(Object.keys(writes[1]),['checklist.tasks.b_f01']);
});
test('reassign completed task requires re-completion and clears prior confirmation',()=>{
  const {read,run}=fixture();
  run("checkAssign('b_f01','Quản lý A');checkSet('b_f01','done');checkAssign('b_f01','Quản lý B')");
  const row=read("checkRow('b_f01')");assert.equal(row.owner,'Quản lý B');assert.equal(row.status,'pending');assert.equal(row.resolvedAt,null);
});
test('only conditional tasks may be marked not applicable; NA is not counted as done',()=>{
  const {read,run}=fixture();
  run("checkAssign('b_b02','Quản lý A');checkAssign('b_f01','Quản lý A')");
  assert.throws(()=>run("checkStatusChange(CHECK_BY_ID.get('b_f01'),checkRow('b_f01'),'na')"),/bắt buộc/);
  run("checkSet('b_b02','na')");
  let s=read('checkStats()');assert.equal(s.na,1);assert.equal(s.done,0);assert.equal(s.resolved,1);assert.equal(s.pending,31);
  run("checkSet('b_b02','pending')");assert.equal(read('checkStats()').na,0);
});
test('snapshot sync and event isolation preserve dirty row plus unrelated remote updates',()=>{
  const {read,run,el}=fixture();
  run("checkAssign('b_f01','Quản lý A');checkSet('b_f01','done')");
  run("checkApply({tasks:{b_f02:{owner:'Quản lý B',status:'done'}}},p=>p==='checklist.tasks.b_f01')");
  assert.equal(read("checkRow('b_f01')").status,'done');assert.equal(read("checkRow('b_f02')").status,'done');
  el('checklistTab').hidden=true;run('checkReset();checkApply(null)');assert.equal(read('checkStats()').pending,32);assert.match(el('tabChecklist').textContent,/0\/32/);
});
test('bulk assignment covers only unassigned tasks in chosen phase and preserves prior checks',()=>{
  const {read,run,el,writes}=fixture();
  run("checkAssign('b_f01','Quản lý A');checkSet('b_f01','done')");
  el('checkBulkOwner').value='Quản lý B';run('checkBulkAssign()');
  assert.equal(read("checkRow('b_f01')").status,'done');assert.equal(read("checkRow('b_f01')").owner,'Quản lý A');
  assert.equal(read("checkStats(CHECK_TASKS.filter(t=>t.phase==='before'))").assigned,13);assert.equal(Object.keys(writes.at(-1)).length,12);
  assert.equal(read("checkStats(CHECK_TASKS.filter(t=>t.phase==='during'))").assigned,0);
});
test('extra Fulltime saved to event roster, escape unsafe display, filtering works',()=>{
  const {el,read,run,writes}=fixture();
  el('checkAddName').value='<Tên mới>';el('checkAddRole').value='Fulltime';run('checkAddPerson()');
  assert.equal(read('checkRoster()').find(x=>x.name==='<Tên mới>').role,'Fulltime');
  assert.match(Object.keys(writes.at(-1))[0],/^checklist\.people\.p_/);
  run("checkAssign('b_f01','<Tên mới>');checkSet('b_f01','done');checkFilter='done';checkRender()");
  assert.match(el('checkTasks').innerHTML,/&lt;Tên mới&gt;/);
  assert.match(el('checkTasks').innerHTML,/data-check-tick="b_f01"[^>]+checked/);
  assert.doesNotMatch(el('checkTasks').innerHTML,/data-check-tick="b_f02"/);
});
test('third tab opens without initializing guest; previous tabs still work',()=>{
  const {run,el,ctx}=fixture();
  vm.runInContext(src('dem-khach.js'),ctx);
  run("guestInit=()=>{throw Error('unexpected guest init')};tab('checklist')");
  assert.equal(el('staffTab').hidden,true);assert.equal(el('guestTab').hidden,true);assert.equal(el('checklistTab').hidden,false);
  run('tab(false)');assert.equal(el('staffTab').hidden,false);assert.equal(el('checklistTab').hidden,true);
  run("guest={};tab(true)");assert.equal(el('guestTab').hidden,false);assert.equal(el('checklistTab').hidden,true);
});
test('event list shortcut opens checklist for the selected event, normal links keep staff default',()=>{
 const {run,ctx,el}=fixture();
 const app=src('app.js');
 vm.runInContext(src('dem-khach.js'),ctx);
 vm.runInContext(app.slice(app.indexOf('function readRoute()'),app.indexOf("addEventListener('hashchange'")),ctx);
 ctx.location={hash:'#/sanh/felix/tiec/event1/checklist'};
 assert.equal(run('readRoute().checklist'),true);
 assert.equal(run('readRoute().eid'),'event1');
 const routeCall=app.match(/tab\(route\.conveyor\s*\?\s*'conveyor'\s*:\s*route\.checklist[^;]+;/);
 assert.ok(routeCall,'Event routing must preserve conveyor and checklist selection');
 const open=routeCall[0];
 run('let route=readRoute();'+open);
 assert.equal(el('checklistTab').hidden,false);
 ctx.location.hash='#/sanh/felix/tiec/event1';
 run('route=readRoute();'+open);
 assert.equal(el('staffTab').hidden,false);
 assert.equal(el('checklistTab').hidden,true);
 assert.match(app,/class="event-check" href="\$\{esc\(url\)\}\/checklist"/);
});

test('custom checklist creates per-event definition, no change to 32 built-in tasks',()=>{
  const {run,read,el,writes}=fixture();
  el('checkNewTaskForm').hidden=true;run("checkPhase='during';checkOpenNewTask()");
  assert.equal(el('checkNewTaskPhase').value,'during');
  assert.equal(el('checkNewTaskForm').hidden,false);
  el('checkNewTaskZone').value='BALLROOM';el('checkNewTaskLabel').value='  Kiểm tra bàn quà tặng  ';
  run('checkAddTask()');
  const p=writes.at(-1),path=Object.keys(p)[0],id=path.split('.')[2];
  assert.match(path,/^checklist\.custom\.x_[0-9a-f]{32}$/);
  assert.equal(p[path].label,'Kiểm tra bàn quà tặng');assert.equal(p[path].createdBy,'Quản lý A');
  assert.equal(p[path].phase,'during');assert.equal(p[path].zone,'BALLROOM');
  assert.equal(read('CHECK_TASKS.length'),32);assert.equal(read('checkStats()').total,33);
  assert.equal(read("checkStats(checkTasks().filter(t=>t.phase==='during'))").total,11);
  assert.equal(read("checkRow('"+id+"')").status,'pending');assert.match(el('tabChecklist').textContent,/0\/33/);
  assert.match(el('checkTasks').innerHTML,/Kiểm tra bàn quà tặng/);
  assert.match(el('checkTasks').innerHTML,/Phát sinh/);
  assert.equal(el('checkNewTaskForm').hidden,true);
  run("checkAssign('"+id+"','Quản lý A');checkSet('"+id+"','done')");
  assert.equal(read('checkStats()').done,1);assert.match(el('tabChecklist').textContent,/1\/33/);
  assert.deepEqual(Object.keys(writes.at(-1)),['checklist.tasks.'+id]);
  assert.equal(read("checkTaskById('"+id+"')").label,'Kiểm tra bàn quà tặng');
});
test('custom phases, limits, duplicate validation and mandatory/conditional completion',()=>{
  const {run,read}=fixture();
  assert.throws(()=>run("checkCreateDefinition({phase:'wrong',zone:'FOYER',label:'ABC'})"),/giai đoạn/);
  assert.throws(()=>run("checkCreateDefinition({phase:'before',zone:'',label:'ABC'})"),/khu vực/);
  assert.throws(()=>run("checkCreateDefinition({phase:'before',zone:'FOYER',label:'  '})"),/nội dung/);
  assert.throws(()=>run("checkCreateDefinition({phase:'before',zone:'FOYER',label:'x'.repeat(301)})"),/300/);
  assert.throws(()=>run("checkCreateDefinition({phase:'before',zone:'BOH',label:' briefing NHÂN VIÊN '})"),/đã có/);
  run("let id=checkNewTaskId();checkState.custom[id]=checkCreateDefinition({phase:'after',zone:'BOH',label:'Kiểm tra thiết bị phát sinh'});checkAssign(id,'Quản lý A')");
  assert.throws(()=>run("checkStatusChange(checkTaskById(id),checkRow(id),'na')"),/bắt buộc/);
  assert.throws(()=>run("checkCreateDefinition({phase:'after',zone:'BOH',label:'Kiểm tra thiết bị phát sinh'})"),/đã có/);
  run("let id2=checkNewTaskId();checkState.custom[id2]=checkCreateDefinition({phase:'after',zone:'FOYER',label:'Vật dụng phát sinh',optional:true});checkAssign(id2,'Quản lý A');checkSet(id2,'na')");
  assert.equal(read('checkStats().na'),1);
  run("for(let i=0;i<58;i++){let k=checkNewTaskId();checkState.custom[k]=checkCreateDefinition({phase:'before',zone:'BOH',label:'Hạng mục '+i})}");
  assert.throws(()=>run("checkCreateDefinition({phase:'before',zone:'BOH',label:'Thêm nữa'})"),/60/);
});
test('custom snapshot merges pending definitions and remote tasks, then resets on event change',()=>{
  const {run,read,el}=fixture();
  run("let x=checkNewTaskId(),y=checkNewTaskId();checkState.custom[x]=checkCreateDefinition({phase:'after',zone:'BOH',label:'Máy 1'});checkApply({custom:{[y]:{phase:'after',zone:'FOYER',label:'Máy 2',createdAt:1}},tasks:{[y]:{owner:'Quản lý B',status:'done'}}},p=>p==='checklist.custom.'+x)");
  assert.equal(read('checkCustomTasks().length'),2);
  assert.equal(read('checkStats().total'),34);assert.equal(read('checkStats().resolved'),1);
  assert.equal(read("checkStats(undefined,{custom:{[x]:{phase:'before',zone:'BOH',label:'Tiệc khác'}},tasks:{}}).total"),33);
  run('checkReset();checkApply({tasks:{},people:{}})');assert.equal(read('checkStats().total'),32);
  assert.match(el('tabChecklist').textContent,/0\/32/);
});
test('custom tasks are included in bulk assign and filters; HTML escaped',()=>{
  const {run,read,el,writes}=fixture();
  run("let x=checkNewTaskId();checkState.custom[x]=checkCreateDefinition({phase:'before',zone:'FOYER',label:'<b>Phát sinh</b>'});checkRender()");
  assert.match(el('checkTasks').innerHTML,/&lt;b&gt;Phát sinh&lt;\/b&gt;/);
  el('checkBulkOwner').value='Quản lý A';run('checkBulkAssign()');
  assert.equal(read("checkStats(checkTasks().filter(t=>t.phase==='before')).assigned"),14);
  assert.equal(Object.keys(writes.at(-1)).length,14);
  run("checkSet(x,'done');checkFilter='done';checkRender()");
  assert.match(el('checkTasks').innerHTML,/&lt;b&gt;Phát sinh&lt;\/b&gt;/);
  assert.doesNotMatch(el('checkTasks').innerHTML,/data-check-tick="b_f01"/);
});
test('custom tasks in CSV and printable checklist, no malformed definitions counted',async()=>{
  const {run,read,ctx}=fixture();
  run("let x=checkNewTaskId();checkState.custom[x]=checkCreateDefinition({phase:'after',zone:'BOH',label:'Kiểm tra mới'});checkState.custom.b_f01={phase:'before',zone:'BOH',label:'Thay chuẩn'};checkAssign(x,'Quản lý B');checkSet(x,'done')");
  assert.equal(read('checkStats().total'),33);
  let captured;
  ctx.URL={createObjectURL:b=>{captured=b;return 'blob:sample'},revokeObjectURL(){}};
  ctx.document={createElement:()=>({click(){}})};ctx.setTimeout=()=>{};
  run('checkCSV()');const csv=await captured.text();assert.match(csv,/Kiểm tra mới/);assert.equal(csv.includes('Thay chuẩn'),false);assert.match(csv,/Quản lý B/);
  const print=src('print-center.js');
  const start=print.indexOf('function checklistPages()'),end=print.indexOf('\n}',start)+2;
  ctx.tablePages=(title,sub,headers,widths,rows)=>[{title,rows}];ctx.checklistColor=()=>{};
  vm.runInContext(print.slice(start,end),ctx);
  assert.ok(read('checklistPages()').find(p=>p.title.includes('SAU TIỆC')).rows.some(r=>r.includes('Kiểm tra mới')));
});
test('developer viewer cannot add/assign custom tasks; button hidden',()=>{
  const {ctx,run,read,writes,el}=fixture();
  ctx.window.checklistCanEdit=()=>false;
  el('checkNewTaskPhase').value='after';el('checkNewTaskZone').value='BOH';el('checkNewTaskLabel').value='Không được thêm';
  run("checkRender();checkAddTask();checkAssign('b_f01','Quản lý A');checkSet('b_f01','done')");
  assert.equal(writes.length,0);assert.equal(read('checkStats().total'),32);assert.equal(el('checkNewTaskBtn').hidden,true);
});
