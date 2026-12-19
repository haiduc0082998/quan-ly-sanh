/* WP SMART F&B V22.8 — Developer testing console.
   Test-only data and events stay in this browser session; never modify production Firestore. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const state={role:'developer-viewer',flags:{mockBeo:false,strictReadOnly:true},logs:[],events:[]};
const roles={
 'developer-viewer':{label:'Developer · chỉ xem',read:true,edit:false,delete:false,audit:false},
 main:{label:'Admin chính (mô phỏng)',read:true,edit:true,delete:false,audit:false},
 sub:{label:'Admin phụ (mô phỏng)',read:'Sảnh được giao',edit:'Sảnh được giao',delete:false,audit:false},
 owner:{label:'Chủ sở hữu (mô phỏng)',read:true,edit:true,delete:true,audit:true}
};
let context=null;
function txt(id,value){const el=$(id);if(el)el.textContent=String(value);}
function log(action,detail){state.logs.unshift({at:new Date().toISOString(),action,detail});renderLogs();}
function renderLogs(){
 const target=$('devTestLog');if(!target)return;target.replaceChildren();
 for(const item of state.logs.slice(0,50)){
  const div=document.createElement('div');div.className='dev-record';
  const b=document.createElement('b');b.textContent=item.action;
  const small=document.createElement('small');small.textContent=' · '+new Date(item.at).toLocaleString('vi-VN')+' · '+item.detail;
  div.append(b,small);target.append(div);
 }
 if(!state.logs.length)txt('devTestLog','Chưa có nhật ký TEST trong phiên này.');
}
function renderRole(){
 const r=roles[state.role];txt('devRoleResult',r.label+' — Xem: '+(r.read===true?'Có':r.read)+' · Sửa: '+(r.edit===true?'Có':r.edit===false?'Không':r.edit)+' · Xóa: '+(r.delete?'Có':'Không')+' · Xem audit LIVE: '+(r.audit?'Có':'Không')+'.');
}
function renderEvents(){
 const box=$('devMockList');if(!box)return;box.replaceChildren();
 for(const e of state.events){const li=document.createElement('li');li.textContent=e.name+' · '+e.hall+' · '+e.time;box.append(li);}
 if(!state.events.length)txt('devMockList','Chưa có dữ liệu giả lập.');
}
function diag(text){txt('devDiagnostic',text);}
function renderContext(){
 if(!context)return;
 txt('devIdentity',context.email+' · UID: '+context.uid);
 txt('devAccountRole',context.role+' · '+(context.enabled?'Quyền Firebase đã xác minh':'Chưa xác minh'));
 txt('devBuild',context.build);
}
const statusLabels={draft:'Bản nháp',review:'Chờ duyệt',approved:'Đã phê duyệt',rejected:'Đã từ chối'};
function lineItem(label,value){
 const div=document.createElement('div');div.className='dev-record';
 const strong=document.createElement('strong');strong.textContent=label+' · ';
 const span=document.createElement('span');span.textContent=String(value);
 div.append(strong,span);return div;
}
async function refreshHealth(){
 if(!context?.health)return;
 txt('devHealthStatus','Đang kiểm tra trực tiếp…');
 const details=$('devHealthDetails');details.replaceChildren();
 const probes=[
  {name:'Firebase',run:async()=>{const d=await context.health();return [d.firebase,'Audit marker: '+d.auditMarker,'Sảnh: '+d.halls,'Tài khoản: '+d.users].join(' · ');}},
  {name:'Website',run:async()=>{const t=performance.now();const response=await fetch(location.pathname+'?health='+Date.now(),{method:'GET',cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return 'HTTP '+response.status+' · '+Math.round(performance.now()-t)+' ms · '+location.host;}},
  {name:'GitHub Actions',run:async()=>{const response=await fetch('https://api.github.com/repos/haiduc0082998/quan-ly-sanh/actions/runs?per_page=1',{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);const d=await response.json();const x=d.workflow_runs?.[0];return x?'Commit '+String(x.head_sha||'').slice(0,8)+' · '+(x.conclusion||x.status)+' · '+x.name:'Chưa có workflow run';}}
 ];
 const results=await Promise.all(probes.map(async p=>{try{return {name:p.name,result:await p.run(),ok:true};}catch(e){return{name:p.name,result:e.message||String(e),ok:false};}}));
 results.forEach(r=>details.append(lineItem((r.ok?'✓ ':'! ')+r.name,r.result)));
 txt('devHealthStatus','Đã kiểm tra lúc '+new Date().toLocaleString('vi-VN')+'. Kết quả từ phía trình duyệt; không thay thế giám sát backend.');
}
function renderUpdates(rows){
 const list=$('devUpdateList');if(!list)return;list.replaceChildren();
 if(!rows.length){list.append(lineItem('Update Center','Chưa có bản cập nhật được đăng.'));return;}
 for(const x of rows){
  const item=document.createElement('article');item.className='item';
  const title=document.createElement('b');title.textContent=x.title||'Không có tiêu đề';
  const desc=document.createElement('p');desc.textContent=[x.version,x.branch,x.summary].filter(Boolean).join(' · ');desc.className='hint';
  const state=document.createElement('small');state.textContent=statusLabels[x.status]||x.status||'Không xác định';
  item.append(title,desc,state);
  if(x.commitSha){const sha=document.createElement('small');sha.textContent=' · SHA: '+x.commitSha;item.append(sha);}
  if(context?.owner && ['review','draft'].includes(x.status)){
   const actions=document.createElement('div');actions.className='row';
   for(const status of ['approved','rejected']){
    const button=document.createElement('button');button.type='button';button.className=status==='rejected'?'secondary danger':'secondary';
    button.textContent=status==='approved'?'Phê duyệt':'Từ chối';
    button.onclick=async()=>{
     if(!confirm((status==='approved'?'Phê duyệt':'Từ chối')+' đề xuất này? Phê duyệt không tự phát hành LIVE.'))return;
     button.disabled=true;
     try{await context.updates.decide(x.id,status);await refreshUpdates();}
     catch(e){txt('devUpdateStatus','Không thể thay đổi: '+(e.message||e));button.disabled=false;}
    };
    actions.append(button);
   }
   item.append(actions);
  }
  list.append(item);
 }
}
async function refreshUpdates(){
 if(!context?.updates)return;
 txt('devUpdateStatus','Đang tải từ Firebase…');
 try{const rows=await context.updates.list();renderUpdates(rows);txt('devUpdateStatus',rows.length+' bản cập nhật · đồng bộ Firestore.');}
 catch(e){txt('devUpdateStatus','Chưa tải được (kiểm tra Rules mới): '+(e.message||e));}
}
function initialize(api){
 context=api;renderContext();renderRole();renderEvents();renderLogs();
 const form=$('devUpdateForm');if(form)form.hidden=!api.owner;
 const prefill=$('devPrefillV228');if(prefill)prefill.hidden=!api.owner;
 refreshHealth();refreshUpdates();
 if($('devConsoleBound'))return;
 const marker=document.createElement('span');marker.id='devConsoleBound';marker.hidden=true;$('vDeveloper').append(marker);
 $('devHealthRefresh').onclick=refreshHealth;
 $('devUpdateRefresh').onclick=refreshUpdates;
 if(prefill)prefill.onclick=()=>{
  if(!context?.owner)return;
  $('devUpdateTitle').value='V22.8 · Kitchen & Conveyor Smart Control';
  $('devUpdateVersion').value='V22.8';
  $('devUpdateBranch').value='feature/v22.8-full-conveyor';
  $('devUpdateCommit').value='';
  $('devUpdateSummary').value='Tab Bếp & Băng chuyền; F2/F3 từ Đếm khách; mâm Share/Portion 4–11; phần lẻ; đếm cảm ứng; Firestore realtime; hai nguồn đếm bếp xuất/F&B nhận; bản ghi bất biến, hoàn tác; Firestore Rules V22.8 yêu cầu quản trị viên xuất bản.';
  $('devUpdateTitle').focus();
  txt('devUpdateStatus','Đã nạp đề xuất. Bấm Đăng cập nhật để ghi Firestore và phê duyệt; chưa tự triển khai Rules.');
 };
 $('devUpdateForm').onsubmit=async e=>{
  e.preventDefault();if(!context?.owner)return;
  const data={title:$('devUpdateTitle').value.trim(),version:$('devUpdateVersion').value.trim(),branch:$('devUpdateBranch').value.trim(),commitSha:$('devUpdateCommit').value.trim(),summary:$('devUpdateSummary').value.trim()};
  if(!data.title||!data.summary)return;
  const btn=$('devUpdateSubmit');btn.disabled=true;txt('devUpdateStatus','Đang lưu bản cập nhật…');
  try{await context.updates.create(data);$('devUpdateForm').reset();await refreshUpdates();}
  catch(err){txt('devUpdateStatus','Không lưu được: '+(err.message||err));}
  finally{btn.disabled=false;}
 };
 $('devRole').addEventListener('change',e=>{state.role=e.target.value;renderRole();log('Mô phỏng vai trò',roles[state.role].label);});
 $('devMockGenerate').onclick=()=>{state.events=[
  {name:'TEST · Lễ cưới mẫu',hall:'NORA',time:'18:00'},
  {name:'TEST · Hội nghị mẫu',hall:'FELIX',time:'11:00'},
  {name:'TEST · Tiệc nội bộ',hall:'OUTSIDE',time:'17:30'}];
  renderEvents();log('Tạo dữ liệu TEST','3 sự kiện giả lập — không ghi Firebase');};
 $('devMockBeo').onchange=e=>{state.flags.mockBeo=e.target.checked;log('Test flag','Mô phỏng BEO: '+(e.target.checked?'bật':'tắt'));};
 $('devStrictReadonly').onchange=e=>{state.flags.strictReadOnly=e.target.checked;log('Test flag','Kiểm thử chỉ xem: '+(e.target.checked?'bật':'tắt'));};
 $('devDiagnostics').onclick=async()=>{
  diag('Đang kiểm tra kết nối và quyền của chính tài khoản…');
  try{const result=await context.check();diag(result);log('Chẩn đoán','Kiểm tra xong');}
  catch(e){diag('Lỗi: '+(e.message||e));log('Chẩn đoán','Thất bại');}
 };
 $('devExportTest').onclick=()=>{
  const body=JSON.stringify({version:'22.7',exportedAt:new Date().toISOString(),flags:state.flags,roleSimulation:state.role,events:state.events,logs:state.logs},null,2);
  const a=document.createElement('a');const url=URL.createObjectURL(new Blob([body],{type:'application/json'}));
  a.href=url;a.download='wp-smart-fb-test-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  log('Xuất TEST','Tải bản JSON của phiên kiểm thử');
 };
 $('devResetTest').onclick=()=>{
  if(!confirm('Xóa dữ liệu và nhật ký TEST trong phiên trình duyệt này? Lịch sử LIVE trên Firebase không bị ảnh hưởng.'))return;
  state.events=[];state.logs=[];state.role='developer-viewer';state.flags={mockBeo:false,strictReadOnly:true};
  $('devRole').value=state.role;$('devMockBeo').checked=false;$('devStrictReadonly').checked=true;
  renderRole();renderEvents();renderLogs();diag('Đã đặt lại phiên TEST. Không xóa bất kỳ lịch sử Firebase nào.');
 };
 renderRole();renderEvents();renderLogs();
}
window.wpDeveloperConsoleReset=()=>{
 context=null;state.events=[];state.logs=[];state.role='developer-viewer';state.flags={mockBeo:false,strictReadOnly:true};
 for(const id of ['devIdentity','devAccountRole','devBuild','devDiagnostic'])txt(id,'');
 if($('devRole'))$('devRole').value=state.role;
 if($('devMockBeo'))$('devMockBeo').checked=false;
 if($('devStrictReadonly'))$('devStrictReadonly').checked=true;
 renderRole();renderEvents();renderLogs();
};
window.wpDeveloperConsoleInit=initialize;
})();
