/* WP SMART F&B V22.4 — Developer testing console.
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
function initialize(api){
 context=api;renderContext();renderRole();renderEvents();renderLogs();
 if($('devConsoleBound'))return;
 const marker=document.createElement('span');marker.id='devConsoleBound';marker.hidden=true;$('vDeveloper').append(marker);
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
  const body=JSON.stringify({version:'22.4',exportedAt:new Date().toISOString(),flags:state.flags,roleSimulation:state.role,events:state.events,logs:state.logs},null,2);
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
