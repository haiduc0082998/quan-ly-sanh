import {DAILY_AREAS, dailyItems, dailyItemIds, validDailyDate, vietnamNow, dailyStats, timestampDate, checkedLate} from './daily-checklist-data.mjs?v=24.0';
const el=id=>document.getElementById(id);
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate=day=>day.split('-').reverse().join('/');
const timeFmt=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const states={pass:'Đạt',fail:'Chưa đạt',pending:'Chưa kiểm tra'};
const counts=(items,records,day)=>dailyStats(items,records,day);
const areaItems=a=>a.groups.flatMap(g=>g.items);
const pendingKey=(day,id)=>day+'/'+id;

export function createDailyChecklist(api){
  const root=el('vDailyChecklist');
  let day='',area='foyer',filter='all',records={},drafts=new Map(),subscription=null,clock=null;
  let ready=false,serverVerified=false,fromCache=false,hasPending=false,readError='',errorText='',epoch=0,active=false;
  const pending=new Set();
  const dateInput=el('dailyDate');
  const eventHandler=(event)=>{
    const t=event.target.closest('[data-daily-action]');
    if(!t||!root.contains(t))return;
    const action=t.dataset.dailyAction,id=t.dataset.dailyId;
    if(action==='area'&&DAILY_AREAS.some(a=>a.id===id)){area=id;filter='all';render();}
    if(action==='filter'&&['all','pass','fail','pending'].includes(id)){filter=id;render();}
    if(action==='status'&&dailyItemIds.has(id))save(id,t.dataset.status);
    if(action==='note'&&dailyItemIds.has(id))save(id);
    if(action==='today')navigate(vietnamNow().day);
    if(action==='retry')open(day,true);
  };
  function navigate(value){
    if(!validDailyDate(value)){errorText='Vui lòng chọn ngày hợp lệ.';renderStatus();return;}
    if(value===day){render();return;}
    location.hash='#/checklist/'+value;
  }
  el('dailyDateForm').addEventListener('submit',e=>{e.preventDefault();navigate(dateInput.value);});
  root.addEventListener('click',eventHandler);
  root.addEventListener('input',e=>{
    const t=e.target;
    if(!t.matches('[data-daily-note]'))return;
    const id=t.dataset.dailyNote;
    if(t.value===(records[id]?.note||''))drafts.delete(id);else drafts.set(id,t.value);
    const saveButton=el('daily-note-save-'+id);
    if(saveButton)saveButton.disabled=!canWrite()||!records[id]?.status||!drafts.has(id)||pending.has(pendingKey(day,id));
  });
  function canWrite(){return active&&ready&&serverVerified&&!readError&&api.canWrite();}
  function renderStatus(){
    const error=el('dailyError');
    error.hidden=!readError&&!errorText;
    error.textContent=readError||errorText;
    el('dailyRetry').hidden=!readError||!day;
    api.syncChanged?.();
    el('dailySync').textContent=!day?'':readError?'Không đọc được dữ liệu':!ready?'Đang tải dữ liệu…':hasPending||[...pending].some(k=>k.startsWith(day+'/'))?'Đang đồng bộ…':fromCache?'Dữ liệu bộ nhớ đệm · chờ kết nối':'Đã đồng bộ';
  }
  function summary(s){
    return '<span class="daily-stat good">'+s.pass+' đạt</span><span class="daily-stat bad">'+s.fail+' chưa đạt</span><span class="daily-stat">'+s.pending+' chưa kiểm</span>';
  }
  function itemRow(item){
    const data=records[item.id]||{},status=data.status==='pass'||data.status==='fail'?data.status:'pending';
    const key=pendingKey(day,item.id),busy=pending.has(key),locked=!canWrite()||busy;
    const note=drafts.has(item.id)?drafts.get(item.id):data.note||'';
    const time=timestampDate(data.checkedAt);
    const timeLabel=time?timeFmt.format(time):status!=='pending'?'Đang ghi nhận giờ…':'—';
    const late=checkedLate(item,day,data.checkedAt);
    const now=vietnamNow(),overdue=status==='pending'&&(day<now.day||(day===now.day&&now.time>=item.end));
    const disable=locked?' disabled':'';
    return '<article class="daily-item" data-state="'+status+'">'+
      '<div class="daily-standard"><span class="daily-number">'+html(item.number)+'</span><div><b>'+html(item.text)+'</b>'+
      (overdue?'<small class="daily-late">Quá hạn kiểm tra</small>':'')+'</div></div>'+
      '<div class="daily-choice" role="group" aria-label="'+html('Tiêu chuẩn hạng mục '+item.number)+'">'+
        ['pass','fail'].map(s=>'<button type="button" data-daily-action="status" data-daily-id="'+item.id+'" data-status="'+s+'" class="daily-choice-'+s+'" aria-pressed="'+(status===s)+'"'+disable+'>'+states[s]+'</button>').join('')+
        '<small>'+(!ready?'Đang tải':busy?'Đang lưu':states[status])+'</small></div>'+
      '<div class="daily-time"><span>'+html(timeLabel)+'</span>'+
       (data.checkedBy?'<small>'+html(data.checkedBy)+'</small>':'')+(late?'<small class="daily-late">Sau hạn</small>':'')+'</div>'+
      '<div class="daily-note"><label for="daily-note-'+item.id+'" class="daily-mobile-label">Ghi chú</label>'+
      '<textarea id="daily-note-'+item.id+'" data-daily-note="'+item.id+'" maxlength="500" rows="2" placeholder="Ghi chú..." aria-label="'+html('Ghi chú mục '+item.number)+'"'+(!canWrite()?' readonly':'')+'>'+html(note)+'</textarea>'+
      '<button type="button" class="secondary daily-note-save" id="daily-note-save-'+item.id+'" data-daily-action="note" data-daily-id="'+item.id+'"'+(locked||status==='pending'||!drafts.has(item.id)?' disabled':'')+'>Lưu ghi chú</button></div></article>';
  }
  function render(){
    if(!active)return;
    const content=el('dailyContent');
    content.hidden=!day;
    renderStatus();
    if(!day)return;
    const focused=document.activeElement,focusedId=focused?.dataset?.dailyNote,selection=focusedId?[focused.selectionStart,focused.selectionEnd]:null;
    el('dailySelected').textContent='Ngày '+fmtDate(day);
    el('dailyAccess').textContent=api.canWrite()?'':'Chỉ xem · tài khoản không có quyền kiểm tra.';
    if(!ready){
      el('dailyTotals').innerHTML='';
      el('dailyAreas').innerHTML='';
      el('dailyGroups').innerHTML=readError?'':'<div class="panel daily-empty">Đang tải checklist ngày '+html(fmtDate(day))+'…</div>';
      return;
    }
    const total=counts(dailyItems,records,day);
    el('dailyTotals').innerHTML='<div class="daily-total-progress"><div><b>'+total.done+'/'+total.total+'</b> đã kiểm tra</div><progress max="'+total.total+'" value="'+total.done+'"></progress></div>'+
      '<div class="daily-total-counts">'+summary(total)+'<span class="daily-stat warning">'+total.overdue+' quá hạn</span></div>';
    el('dailyAreas').innerHTML=DAILY_AREAS.map(a=>{
      const s=counts(areaItems(a),records,day);
      return '<button type="button" class="daily-area" aria-pressed="'+(area===a.id)+'" data-daily-action="area" data-daily-id="'+a.id+'"><b>'+html(a.name)+'</b><span class="daily-area-count">'+s.done+'/'+s.total+' đã kiểm</span><progress max="'+s.total+'" value="'+s.done+'"></progress><span class="daily-area-stats">'+summary(s)+'</span></button>';
    }).join('');
    const current=DAILY_AREAS.find(a=>a.id===area);
    el('dailyAreaTitle').textContent=current.name;
    el('dailyFilters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dailyId===filter)));
    el('dailyGroups').innerHTML=current.groups.map(g=>{
      const s=counts(g.items,records,day),visible=g.items.filter(i=>filter==='all'||(records[i.id]?.status||'pending')===filter);
      if(!visible.length)return '';
      return '<section class="daily-group"><header class="daily-group-head"><div><b>'+g.start+' – '+g.end+'</b><small>Khoảng thời gian phải hoàn thành</small></div><div><b>'+s.done+'/'+s.total+' đã kiểm</b>'+(s.overdue?'<small class="daily-late">'+s.overdue+' quá hạn</small>':'')+'</div></header>'+
        '<div class="daily-columns"><span>Hạng mục kiểm tra</span><span>Tiêu chuẩn</span><span>Thời gian kiểm tra / Người kiểm tra</span><span>Ghi chú</span></div>'+
        visible.map(itemRow).join('')+'</section>';
    }).join('')||'<div class="panel daily-empty">Không có hạng mục phù hợp bộ lọc.</div>';
    if(focusedId){const n=el('daily-note-'+focusedId);if(n){n.focus({preventScroll:true});n.setSelectionRange(...selection);}}
  }
  async function save(id,status){
    if(!canWrite()||pending.has(pendingKey(day,id)))return;
    if(status&&!['pass','fail'].includes(status))return;
    if(!status&&!records[id]?.status)return;
    const targetDay=day,key=pendingKey(day,id),note=drafts.get(id);
    if(!status&&note===undefined)return;
    pending.add(key);errorText='';render();
    try{
      await api.write(targetDay,id,{status,note});
      if(day===targetDay&&drafts.get(id)===note)drafts.delete(id);
    }catch(e){
      if(day===targetDay&&active)errorText=api.explain(e);
    }finally{
      pending.delete(key);api.syncChanged?.();
      if(active&&day===targetDay)render();
    }
  }
  function close(){
    epoch++;subscription?.();subscription=null;clearInterval(clock);clock=null;
    active=false;day='';records={};drafts.clear();ready=false;serverVerified=false;readError='';errorText='';hasPending=false;
    el('dailyGroups').innerHTML='';el('dailyTotals').innerHTML='';el('dailyAreas').innerHTML='';api.syncChanged?.();
  }
  function open(value,force=false){
    const selected=validDailyDate(value)?value:'';
    if(active&&day===selected&&!force){render();return;}
    if(active&&day!==selected&&drafts.size&&!confirm('Có ghi chú chưa lưu. Bỏ nháp?')){location.hash='#/checklist/'+day;return;}
    const wasActive=active;
    if(!wasActive||day!==selected)area='foyer';
    subscription?.();subscription=null;clearInterval(clock);const token=++epoch;
    active=true;if(day!==selected)drafts.clear();day=selected;filter='all';records={};ready=false;serverVerified=false;fromCache=false;hasPending=false;readError='';errorText='';
    dateInput.value=day||vietnamNow().day;
    render();
    if(!day)return;
    subscription=api.subscribe(day,(data,meta)=>{
      if(token!==epoch)return;
      records=data;ready=true;if(!meta.fromCache)serverVerified=true;fromCache=meta.fromCache;hasPending=meta.hasPendingWrites;readError='';render();
    },e=>{
      if(token!==epoch)return;
      ready=false;readError=api.explain(e);render();
    });
    clock=setInterval(()=>{if(active&&token===epoch)render();},60_000);
  }
  return {open,close,refresh:render,hasUnsynced:()=>pending.size>0||hasPending,confirmLeave:()=>!drafts.size||confirm('Có ghi chú chưa lưu. Rời checklist và bỏ nháp?')};
}
