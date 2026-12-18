// Checklist vận hành tiệc. ID cố định; lưu từng công việc độc lập theo tiệc.
const CHECK_PHASES = [
  {id:'before', title:'TRƯỚC TIỆC'},
  {id:'during', title:'TRONG TIỆC'},
  {id:'after', title:'SAU TIỆC'}
];
const CHECK_ZONES = ['FOYER','BALLROOM','BOH'];
const CHECK_TASKS = Object.freeze([
  ['b_f01','before','FOYER','Giá album, hình, bàn lễ tân, hoa cocktail, bàn cocktail đúng tiêu chuẩn'],
  ['b_f02','before','FOYER','Đón cô dâu, kiểm tra phòng hậu cần đúng tiêu chuẩn, lo phần ăn cho gia đình'],
  ['b_f03','before','FOYER','Kiểm tra vật dụng làm lễ'],
  ['b_b01','before','BALLROOM','Kiểm tra tác phong, đồng phục nhân viên và tiêu chuẩn set up sảnh 1'],
  ['b_b02','before','BALLROOM','Kiểm tra tác phong, đồng phục nhân viên và tiêu chuẩn set up sảnh 2',true],
  ['b_b03','before','BALLROOM','Kiểm tra vệ sinh toàn bộ ballroom, sân khấu, backup ghế, traystand – sảnh 1'],
  ['b_b04','before','BALLROOM','Kiểm tra vệ sinh toàn bộ ballroom, sân khấu, backup ghế, traystand – sảnh 2',true],
  ['b_b05','before','BALLROOM','KIỂM TRA TOÀN BỘ SET UP BÀN TIỆC TRƯỚC 16H'],
  ['b_h01','before','BOH','Kiểm tra đảm bảo vật dụng giao bếp (mâm, rổ bánh mì, ...)'],
  ['b_h02','before','BOH','Kiểm tra khu vực xe mâm, lau mâm, ...'],
  ['b_h03','before','BOH','Kiểm tra đường luồng, BOH ngăn nắp gọn gàng'],
  ['b_h04','before','BOH','Bảo đảm các CCDC không chắn lối thoát hiểm, PCCC'],
  ['b_h05','before','BOH','Briefing nhân viên'],
  ['d_f01','during','FOYER','Kiểm tra foyer luôn gọn gàng, sạch sẽ (gom ly dơ, sắp xếp bàn cocktail, bàn lễ tân gọn gàng)'],
  ['d_f02','during','FOYER','Kiểm tra toilet nam và nữ'],
  ['d_b01','during','BALLROOM','Hỗ trợ ổn định Bố Mẹ & Bé'],
  ['d_b02','during','BALLROOM','Làm lễ sân khấu – TOASTING 06 LY'],
  ['d_b03','during','BALLROOM','Sắp xếp nam bê món round đầu vô sảnh 1'],
  ['d_b04','during','BALLROOM','Kiểm soát số lượng nước quầy bar sảnh 1'],
  ['d_b05','during','BALLROOM','Sắp xếp nam bê món round đầu vô sảnh 2',true],
  ['d_b06','during','BALLROOM','Kiểm soát số lượng nước quầy bar sảnh 2',true],
  ['d_b07','during','BALLROOM','Kiểm tra nhân sự làm lễ đứng cửa'],
  ['d_h01','during','BOH','BÀN TĂNG THÊM (NẾU CÓ) + NHÂN VIÊN',true],
  ['a_f01','after','FOYER','Kiểm tra vật dụng cho gia đình, foyer gọn gàng'],
  ['a_f02','after','FOYER','Hỗ trợ gom hình, bàn tính tiền'],
  ['a_b01','after','BALLROOM','Check out CL'],
  ['a_b02','after','BALLROOM','Trực sau tiệc (nếu có)',true],
  ['a_b03','after','BALLROOM','Kiểm tra số lượng bia, nước còn lại'],
  ['a_b04','after','BALLROOM','Kiểm soát nhân viên và triển khai công việc cuối tiệc – sảnh 1'],
  ['a_b05','after','BALLROOM','Kiểm soát nhân viên và triển khai công việc cuối tiệc – sảnh 2',true],
  ['a_b06','after','BALLROOM','Triển khai điểm clear'],
  ['a_h01','after','BOH','Kiểm tra hậu cần gọn gàng, sạch sẽ']
].map(([id,phase,zone,label,optional=false])=>Object.freeze({id,phase,zone,label,optional})));
const CHECK_BY_ID = new Map(CHECK_TASKS.map(t=>[t.id,t]));
const CHECK_CUSTOM_LIMIT = 60;
const CHECK_CUSTOM_LABEL_MAX = 300;
const CHECK_CUSTOM_ID = /^x_[0-9a-f]{32}$/;
let checkState = {tasks:{},people:{},custom:{}};
let checkPhase = 'before';
let checkFilter = 'all';
let checkOwnerFilter = '';

const checkKey = name => String(name||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi-VN');
const checkName = name => String(name||'').normalize('NFC').trim().replace(/\s+/g,' ');
// Definitions are separate from assignment/completion rows, so row changes cannot erase the task.
const checkCanEdit = () => typeof window.checklistCanEdit !== 'function' || window.checklistCanEdit() === true;
function checkCustomTask(id,raw){
  if(!CHECK_CUSTOM_ID.test(id)||!raw||typeof raw!=='object'||typeof raw.label!=='string')return null;
  const label=checkName(raw.label);
  if(!label||label.length>CHECK_CUSTOM_LABEL_MAX||!CHECK_PHASES.some(p=>p.id===raw.phase)||!CHECK_ZONES.includes(raw.zone))return null;
  return {id,phase:raw.phase,zone:raw.zone,label,optional:raw.optional===true,custom:true,createdAt:raw.createdAt??null};
}
function checkCustomTasks(state=checkState){
  const millis=v=>{const n=v?.toMillis?.()??Number(v);return Number.isFinite(n)?n:0;};
  return Object.entries(state.custom||{}).map(([id,raw])=>checkCustomTask(id,raw)).filter(Boolean)
    .sort((a,b)=>millis(a.createdAt)-millis(b.createdAt)||a.id.localeCompare(b.id));
}
function checkTasks(state=checkState){return [...CHECK_TASKS,...checkCustomTasks(state)];}
function checkTaskById(id,state=checkState){
  return CHECK_BY_ID.get(id)||checkCustomTask(id,state.custom?.[id]);
}
function checkNewTaskId(){
  if(!globalThis.crypto?.getRandomValues)throw Error('Trình duyệt không hỗ trợ tạo mã an toàn. Hãy tải lại bằng Chrome hoặc Safari.');
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  return 'x_'+Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
}
function checkCreateDefinition(input,state=checkState,actor=checkActor(),now=Date.now()){
  const label=checkName(input.label);
  if(!CHECK_PHASES.some(p=>p.id===input.phase))throw Error('Chọn giai đoạn trước, trong hoặc sau tiệc.');
  if(!CHECK_ZONES.includes(input.zone))throw Error('Chọn khu vực FOYER, BALLROOM hoặc BOH.');
  if(!label||label.length>CHECK_CUSTOM_LABEL_MAX)throw Error('Nhập nội dung hạng mục từ 1 đến '+CHECK_CUSTOM_LABEL_MAX+' ký tự.');
  if(!actor.name)throw Error('Chưa xác định được người thao tác.');
  if(checkCustomTasks(state).length>=CHECK_CUSTOM_LIMIT)throw Error('Tiệc đã có '+CHECK_CUSTOM_LIMIT+' hạng mục phát sinh.');
  if(checkTasks(state).some(t=>t.phase===input.phase&&t.zone===input.zone&&checkKey(t.label)===checkKey(label)))throw Error('Hạng mục này đã có trong khu vực và giai đoạn đã chọn.');
  return {label,phase:input.phase,zone:input.zone,optional:input.optional===true,createdBy:actor.name,createdEmail:actor.email,createdAt:now};
}
function checkActor(){
  const a=window.checklistActor?.()||{};
  return {name:checkName(a.name||a.email),email:String(a.email||'')};
}
function checkRow(id,state=checkState){
  const t=state.tasks?.[id]||{};
  const task=checkTaskById(id,state);
  const owner=checkName(t.owner);
  // Invalid/missing owner cannot count as completed. Only conditional tasks can be skipped.
  const status=owner&&(t.status==='done'||(t.status==='na'&&task?.optional))?t.status:'pending';
  return {...t,owner,ownerRole:t.ownerRole||'',status};
}
function checkStats(tasks,state=checkState){
  tasks=tasks??checkTasks(state);
  const n={total:tasks.length,done:0,na:0,pending:0,unassigned:0,assigned:0};
  for(const t of tasks){
    const r=checkRow(t.id,state);
    n[r.status]++;if(r.owner)n.assigned++;else n.unassigned++;
  }
  n.resolved=n.done+n.na;n.percent=n.total?Math.round(n.resolved/n.total*100):0;
  return n;
}
// Candidates: event leaders, Fulltime staff (new and legacy formats), current admin and additional event names.
function checkRoster(state=checkState,fields=null,actor=checkActor()){
  const val=id=>String(fields?.[id]??$(id)?.value??'');
  const people=new Map();
  const add=(name,role)=>{
    name=checkName(name);
    if(!name||name.length>100)return;
    const k=checkKey(name),prev=people.get(k);
    if(!prev||role==='Quản lý')people.set(k,{name,role});
  };
  for(const line of val('leaders').split(/\r?\n/))add(line,'Quản lý');
  for(const id of ['femaleStaff','maleStaff']){
    for(const line of val(id).split(/\r?\n/)){
      const m=line.trim().match(/^(.+?)\s*[-–—]\s*(?:FULLTIME|FULL)\s*$/i);if(m)add(m[1],'Fulltime');
    }
  }
  for(const line of val('staff').split(/\r?\n/)){
    const [name,sex,type='',grade='']=line.split(/[;\t]/).map(x=>x.trim());
    if(name&&/^(?:nam|nữ|nu|m|f)$/i.test(sex)&&(/^(?:FULLTIME|FULL)$/i.test(type)||/^(?:FULLTIME|FULL)$/i.test(grade)))add(name,'Fulltime');
  }
  for(const p of Object.values(state.people))if(p&&['Quản lý','Fulltime'].includes(p.role))add(p.name,p.role);
  if(actor.name && (typeof window.wpChecklistActorEligible !== 'function' || window.wpChecklistActorEligible(actor)))add(actor.name,'Quản lý');
  // Keep historical assignees visible, even if they are removed from the staffing input.
  for(const t of checkTasks(state)){
    const r=checkRow(t.id,state);if(r.owner&&!people.has(checkKey(r.owner)))add(r.owner,r.ownerRole||'Incharge');
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'vi',{numeric:true}));
}
function checkReset(){
  checkState={tasks:{},people:{},custom:{}};checkPhase='before';checkFilter='all';checkOwnerFilter='';
  if($('checkAddName'))$('checkAddName').value='';
  if($('checkBulkOwner'))$('checkBulkOwner').value='';
  checkCloseNewTask();checkNotify('');checkBadge();
}
function checkApply(raw,busy=()=>false){
  const prev=checkState;
  const next={tasks:{...(raw?.tasks||{})},people:{...(raw?.people||{})},custom:{...(raw?.custom||{})}};
  for(const group of ['tasks','people','custom'])for(const key of Object.keys(prev[group])){
    if(busy('checklist.'+group+'.'+key))next[group][key]=prev[group][key];
  }
  checkState=next;checkBadge();
  if($('checklistTab')&&!$('checklistTab').hidden)checkRender();
}
function checkNotify(message){
  const el=$('checkNotice');
  if(el){el.textContent=message;el.hidden=!message;}
}
function checkStamp(row,action,actor=checkActor(),now=Date.now()){
  return {...row,action,updatedBy:actor.name,updatedEmail:actor.email,updatedAt:now};
}
function checkOwnerChange(task,row,person,actor=checkActor(),now=Date.now()){
  if(!task||!actor.name)throw Error('Chưa xác định được người thao tác.');
  const owner=checkName(person?.name),ownerRole=person?.role||'';
  if(checkKey(owner)===checkKey(row.owner))return null;
  return checkStamp({owner,ownerRole,status:'pending',resolvedBy:'',resolvedEmail:'',resolvedAt:null},'assign',actor,now);
}
function checkStatusChange(task,row,status,actor=checkActor(),now=Date.now()){
  if(!task||!actor.name)throw Error('Chưa xác định được người thao tác.');
  if(!['pending','done','na'].includes(status))throw Error('Trạng thái không hợp lệ.');
  if(!row.owner)throw Error('Chọn quản lý / Fulltime incharge trước khi đánh dấu.');
  if(status==='na'&&!task.optional)throw Error('Công việc này bắt buộc thực hiện.');
  if(status===row.status)return null;
  const resolved=status!=='pending';
  return checkStamp({...row,status,resolvedBy:resolved?actor.name:'',resolvedEmail:resolved?actor.email:'',resolvedAt:resolved?now:null},status,actor,now);
}
// All changes to a row are sent as one nested map. Different tasks never overwrite each other.
function checkWrite(updates){
  if(!checkCanEdit())return checkNotify('Bạn đang ở chế độ chỉ xem.');
  if(!Object.keys(updates).length)return;
  for(const [path,value] of Object.entries(updates)){
    const [,group,key]=path.split('.');
    checkState[group][key]=value;
  }
  window.onChecklistChange?.(updates);
  checkRender();
}
function checkAssign(id,name){
  if(!checkCanEdit())return;
  const task=checkTaskById(id),r=checkRow(id);
  if(!task)return;
  const person=name?checkRoster().find(p=>checkKey(p.name)===checkKey(name)):null;
  if(name&&!person){checkNotify('Không tìm thấy người phụ trách.');return checkRender();}
  if(r.status!=='pending'&&checkKey(name)!==checkKey(r.owner)&&!confirm('Đổi incharge sẽ đưa công việc này về chưa thực hiện. Tiếp tục?'))return checkRender();
  try{
    const next=checkOwnerChange(task,r,person);if(next)checkWrite({['checklist.tasks.'+id]:next});
    checkNotify('');
  }catch(e){checkNotify(e.message);checkRender();}
}
function checkSet(id,status){
  if(!checkCanEdit())return;
  const task=checkTaskById(id);if(!task)return;
  const r=checkRow(id);
  try{
    const next=checkStatusChange(task,r,status);if(next)checkWrite({['checklist.tasks.'+id]:next});
    checkNotify('');
  }catch(e){checkNotify(e.message);checkRender();}
}
function checkBulkAssign(){
  if(!checkCanEdit())return;
  const owner=$('checkBulkOwner').value;
  const person=checkRoster().find(p=>checkKey(p.name)===checkKey(owner));
  if(!person)return checkNotify('Chọn incharge để giao việc.');
  const patch={};let count=0;
  try{
    for(const t of checkTasks().filter(t=>t.phase===checkPhase)){
      const r=checkRow(t.id);
      if(!r.owner){patch['checklist.tasks.'+t.id]=checkOwnerChange(t,r,person);count++;}
    }
    checkWrite(patch);
    checkNotify(count?'Đã giao '+count+' công việc chưa có incharge.':'Tất cả công việc của giai đoạn này đã có incharge.');
  }catch(e){checkNotify(e.message);}
}
function checkAddPerson(){
  if(!checkCanEdit())return;
  const input=$('checkAddName'),name=checkName(input.value),role=$('checkAddRole').value;
  if(!name||name.length>100)return checkNotify('Nhập họ tên từ 1–100 ký tự.');
  if(!['Quản lý','Fulltime'].includes(role))return checkNotify('Chọn chức danh.');
  if(checkRoster().some(p=>checkKey(p.name)===checkKey(name)))return checkNotify('Tên này đã có trong danh sách incharge.');
  if(!checkActor().name)return checkNotify('Chưa xác định được người thao tác.');
  const id='p_'+Array.from(checkKey(name)).map(c=>c.codePointAt(0).toString(16)).join('_');
  checkWrite({['checklist.people.'+id]:{name,role}});
  input.value='';checkNotify('Đã thêm '+name+' vào danh sách incharge của tiệc.');
}
function checkCloseNewTask(){
  const form=$('checkNewTaskForm'),button=$('checkNewTaskBtn');
  if(form)form.hidden=true;
  if(button)button.setAttribute('aria-expanded','false');
  if($('checkNewTaskLabel'))$('checkNewTaskLabel').value='';
  if($('checkNewTaskZone'))$('checkNewTaskZone').value='';
  if($('checkNewTaskOptional'))$('checkNewTaskOptional').checked=false;
  if($('checkNewTaskError'))$('checkNewTaskError').textContent='';
}
function checkOpenNewTask(){
  if(!checkCanEdit())return;
  const form=$('checkNewTaskForm');
  if(!form)return;
  if(!form.hidden)return checkCloseNewTask();
  $('checkNewTaskPhase').value=checkPhase;
  $('checkNewTaskZone').value='';
  $('checkNewTaskLabel').value='';
  $('checkNewTaskOptional').checked=false;
  $('checkNewTaskError').textContent='';
  form.hidden=false;$('checkNewTaskBtn').setAttribute('aria-expanded','true');
  $('checkNewTaskLabel').focus?.();checkNotify('');
}
function checkAddTask(){
  if(!checkCanEdit())return checkNotify('Bạn đang ở chế độ chỉ xem.');
  try{
    const def=checkCreateDefinition({phase:$('checkNewTaskPhase').value,zone:$('checkNewTaskZone').value,label:$('checkNewTaskLabel').value,optional:$('checkNewTaskOptional').checked});
    let id=checkNewTaskId();
    while(checkTaskById(id))id=checkNewTaskId();
    checkPhase=def.phase;checkFilter='all';checkOwnerFilter='';
    checkWrite({['checklist.custom.'+id]:def});
    checkCloseNewTask();
    checkNotify('Đã thêm hạng mục phát sinh. Chọn incharge để giao việc.');
  }catch(e){checkNotify(e.message);$('checkNewTaskError').textContent=e.message;}
}
function checkTime(value){
  if(value==null)return '';
  const d=value?.toDate?.()||new Date(value);
  return Number.isFinite(d.getTime())?d.toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}):'';
}
function checkOption(p,selected){
  return '<option value="'+esc(p.name)+'"'+(checkKey(p.name)===checkKey(selected)?' selected':'')+'>'+esc(p.name+' – '+p.role)+'</option>';
}
const checkStateText = status=>status==='done'?'Đã làm':status==='na'?'Không áp dụng':'Chưa làm';
function checkBadge(){
  const el=$('tabChecklist'),all=checkStats();
  if(el)el.textContent='Checklist tiệc ('+all.resolved+'/'+all.total+')';
}
function checkRender(){
  if(!$('checklistTab')||$('checklistTab').hidden)return;
  const people=checkRoster(),all=checkStats(),tasks=checkTasks();
  const add=$('checkNewTaskBtn');if(add)add.hidden=!checkCanEdit();
  if(!checkCanEdit())checkCloseNewTask();
  const phaseTasks=tasks.filter(t=>t.phase===checkPhase);
  const phaseStats=checkStats(phaseTasks);
  const bulk=$('checkBulkOwner'),selected=bulk.value;
  const filter=$('checkOwnerFilter');
  if(checkOwnerFilter&&!people.some(p=>checkKey(p.name)===checkKey(checkOwnerFilter)))checkOwnerFilter='';
  bulk.innerHTML='<option value="">Chọn incharge</option>'+people.map(p=>checkOption(p,selected)).join('');
  filter.innerHTML='<option value="">Tất cả incharge</option>'+people.map(p=>checkOption(p,checkOwnerFilter)).join('');
  $('checkStatusFilter').value=checkFilter;
  $('checkSummary').innerHTML=
    '<div class="check-progress-head"><div><b>'+all.resolved+'/'+all.total+' mục đã xử lý</b><p class="hint">Đã làm '+all.done+' · Không áp dụng '+all.na+' · Chưa làm '+all.pending+' · Chưa giao '+all.unassigned+'</p></div><strong>'+all.percent+'%</strong></div>'+
    '<progress max="'+all.total+'" value="'+all.resolved+'" aria-label="Tiến độ checklist"></progress>';
  checkBadge();
  $('checkPhaseNav').innerHTML=CHECK_PHASES.map(p=>{
    const n=checkStats(tasks.filter(t=>t.phase===p.id));
    return '<button type="button" class="check-phase" data-phase="'+p.id+'" aria-pressed="'+(p.id===checkPhase)+'"><b>'+p.title+'</b><span>'+n.resolved+'/'+n.total+'</span></button>';
  }).join('');
  $('checkBulkLabel').textContent='Giao các mục chưa có incharge ('+phaseStats.unassigned+') trong '+CHECK_PHASES.find(p=>p.id===checkPhase).title.toLowerCase();
  $('checkBulkBtn').disabled=phaseStats.unassigned===0||!people.length;
  const visible=phaseTasks.filter(t=>{
    const r=checkRow(t.id);
    return (!checkOwnerFilter||checkKey(r.owner)===checkKey(checkOwnerFilter))&&
      (checkFilter==='all'||checkFilter==='pending'&&r.status==='pending'||checkFilter==='unassigned'&&!r.owner||checkFilter==='done'&&r.status==='done'||checkFilter==='na'&&r.status==='na');
  });
  $('checkTasks').innerHTML=CHECK_ZONES.map(zone=>{
    const z=visible.filter(t=>t.zone===zone),stats=checkStats(phaseTasks.filter(t=>t.zone===zone));
    if(!z.length)return '';
    return '<section class="check-zone"><h3>'+zone+' <small>'+stats.resolved+'/'+stats.total+' đã xử lý</small></h3><div class="check-task-grid">'+z.map(t=>{
      const r=checkRow(t.id),done=r.status==='done',na=r.status==='na';
      const audit=r.status!=='pending'&&r.resolvedBy
        ? 'Ghi nhận bởi '+r.resolvedBy+(checkTime(r.resolvedAt)?' · '+checkTime(r.resolvedAt):'')
        : r.updatedBy?'Cập nhật bởi '+r.updatedBy+(checkTime(r.updatedAt)?' · '+checkTime(r.updatedAt):''):'';
      return '<article class="check-task check-'+r.status+'" data-task="'+t.id+'">'+
        '<div class="check-task-main"><input class="check-tick" type="checkbox" data-check-tick="'+t.id+'" aria-label="Đã làm: '+esc(t.label)+'" '+(done?'checked ':'')+(na?'disabled ':'')+'><div class="check-copy"><strong>'+esc(t.label)+'</strong>'+
        '<div class="check-meta"><span class="check-state">'+checkStateText(r.status)+'</span>'+(!r.owner?'<span class="check-unassigned">Chưa giao</span>':'')+(t.optional?'<span>Điều kiện</span>':'')+(t.custom?'<span class="check-custom-badge">Phát sinh</span>':'')+'</div>'+
        (audit?'<small class="check-audit">'+esc(audit)+'</small>':'')+'</div></div>'+
        '<div class="check-assignment"><label>Incharge<select data-check-owner="'+t.id+'" aria-label="Incharge: '+esc(t.label)+'"><option value="">Chưa giao</option>'+people.map(p=>checkOption(p,r.owner)).join('')+'</select></label>'+
        (t.optional?'<button type="button" class="secondary check-skip" data-check-skip="'+t.id+'">'+(na?'Bỏ không áp dụng':'Không áp dụng')+'</button>':'')+'</div></article>';
    }).join('')+'</div></section>';
  }).join('')||'<p class="check-empty">Không có công việc phù hợp với bộ lọc.</p>';
  const byOwner=new Map();
  for(const t of tasks){
    const r=checkRow(t.id),k=checkKey(r.owner),previous=byOwner.get(k)||{name:r.owner||'Chưa giao',total:0,done:0,na:0,pending:0};
    previous.total++;previous[r.status]++;byOwner.set(k,previous);
  }
  $('checkByOwner').innerHTML=[...byOwner.values()].sort((a,b)=>b.pending-a.pending||a.name.localeCompare(b.name,'vi')).map(p=>
    '<tr><td>'+esc(p.name)+'</td><td>'+p.total+'</td><td>'+p.done+'</td><td>'+p.na+'</td><td><b class="'+(p.pending?'check-pending-count':'')+'">'+p.pending+'</b></td></tr>').join('');
}
function checkCSV(){
  const header=['Giai đoạn','Khu vực','Công việc','Incharge','Chức danh','Trạng thái','Người ghi nhận','Email ghi nhận','Thời gian ghi nhận','Người cập nhật cuối','Thời gian cập nhật'];
  const rows=checkTasks().map(t=>{
    const r=checkRow(t.id);
    return [CHECK_PHASES.find(p=>p.id===t.phase).title,t.zone,t.label,r.owner,r.ownerRole,checkStateText(r.status),r.resolvedBy,r.resolvedEmail,checkTime(r.resolvedAt),r.updatedBy,checkTime(r.updatedAt)];
  });
  const quote=x=>{let v=String(x??'');if(/^[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
  const blob=new Blob(['\ufeff'+[header,...rows].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download='WP_Checklist_'+($('date')?.value||'tiec')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function checkBind(){
  const root=$('checklistTab');if(!root)return;
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.phase){checkPhase=b.dataset.phase;checkNotify('');checkRender();}
    if(b.dataset.checkSkip){const r=checkRow(b.dataset.checkSkip);checkSet(b.dataset.checkSkip,r.status==='na'?'pending':'na');}
    if(b.id==='checkBulkBtn')checkBulkAssign();
    if(b.id==='checkAddBtn')checkAddPerson();
    if(b.id==='checkNewTaskBtn')checkOpenNewTask();
    if(b.id==='checkNewTaskCancel')checkCloseNewTask();
    if(b.id==='checkExportBtn')checkCSV();
  });
  $('checkNewTaskForm')?.addEventListener('submit',e=>{e.preventDefault();checkAddTask();});
  root.addEventListener('change',e=>{
    const el=e.target;
    if(el.dataset.checkTick)checkSet(el.dataset.checkTick,el.checked?'done':'pending');
    if(el.dataset.checkOwner)checkAssign(el.dataset.checkOwner,el.value);
    if(el.id==='checkStatusFilter'){checkFilter=el.value;checkRender();}
    if(el.id==='checkOwnerFilter'){checkOwnerFilter=el.value;checkRender();}
  });
}
checkBind();
