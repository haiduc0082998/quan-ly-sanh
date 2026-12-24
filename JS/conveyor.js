/* WP SMART F&B V22.8 — Kitchen & Conveyor Touch.
   Count actions are immutable Firestore receipts, undone by a second immutable receipt.
   No guest totals are copied into Firestore: live totals always derive from the guest tab. */
(function(){
'use strict';
const el=id=>document.getElementById(id);
const DEFAULTS=Array.from({length:7},(_,i)=>({id:'d'+(i+1),name:'Món '+(i+1),capacity:6}));
let context='',eventData=null,receipts=[],unsub=null,editing=false,draft=null,lastId='',lastPromise=null,pendingCount=0,snapshotCache=false,snapshotPending=false,serverReady=false,writeErrors=[];
const lastTouch=new Map();
let adjusting=false;
function scopedRows(rows,scope){return rows.filter(r=>(!scope.dishId||r.dishId===scope.dishId)&&(!scope.kitchen||r.kitchen===scope.kitchen)&&(!scope.diet||r.diet===scope.diet)&&(!scope.side||r.side===scope.side));}
function readyToAdjust(){return serverReady&&!snapshotCache&&!snapshotPending&&!pendingCount&&!adjusting&&navigator.onLine;}
function newest(rows){return [...rows].sort((a,b)=>(b.at?.seconds||0)-(a.at?.seconds||0)||(b.at?.nanoseconds||0)-(a.at?.nanoseconds||0)||b.id.localeCompare(a.id))[0];}
const mode=()=>el('conMode')?.value||'portion';
const kitchen=()=>el('conKitchen')?.value||'F2';
const side=()=>el('conSide')?.value||'receive';
const diet=()=>mode()==='share'?'all':el('conDiet')?.value||'m';
const api=()=>window.wpConveyorAPI;
const names={send:'Bếp xuất',receive:'F&B nhận'};
const validDish=d=>d&&typeof d.name==='string'&&d.name.trim().length>0&&d.name.length<=70&&Number.isInteger(d.capacity)&&d.capacity>=4&&d.capacity<=11;
function dishes(){
 const ds=eventData?.conveyor?.dishes;
 if(!ds||typeof ds!=='object')return DEFAULTS.map(x=>({...x}));
 return Object.entries(ds).filter(([id,d])=>/^d(?:[1-9]|1[0-9]|20)$/.test(id)&&validDish(d))
   .sort((a,b)=>Number(a[0].slice(1))-Number(b[0].slice(1)))
   .map(([id,d])=>({id,name:d.name,capacity:d.capacity}));
}
function totals(){
 const sum={F2:{m:0,c:0,share:0},F3:{m:0,c:0,share:0},ALL:{m:0,c:0,share:0}},g=eventData?.guest;
 let done=0,open=0,dp=0;
 if(!g||!Array.isArray(g.n))return {sum,done,open,dp,missing:true};
 const layout=g.n;
 layout.forEach((n,i)=>{
  const k=g.k?.[i]||(i<g.left?'F3':'F2');
  for(let j=0;j<n;j++){
   const t=g.t?.[i+'_'+j]||{};
   if(t.dp){dp++;continue;}
   open++;if(t.m!=null&&t.c!=null)done++;
   if(!['F2','F3'].includes(k))continue;
   const m=Number(t.m)||0,c=Number(t.c)||0;
   sum[k].m+=m;sum[k].c+=c;
   if(m>5)sum[k].share++;
  }
 });
 for(const field of ['m','c','share'])sum.ALL[field]=sum.F2[field]+sum.F3[field];
 return {sum,done,open,dp,missing:false};
}
function activeReceipts(){
 const confirmed=receipts.filter(r=>!r.pending);
 const undone=new Set(confirmed.filter(r=>r.action==='undo').map(r=>r.originalId));
 return confirmed.filter(r=>r.action==='count'&&!undone.has(r.id));
}
function tally(id,k,d,s){
 const rows=activeReceipts().filter(r=>r.dishId===id&&r.kitchen===k&&r.diet===d&&r.side===s);
 return {trays:rows.filter(r=>r.kind==='tray').length,units:rows.reduce((v,r)=>v+(r.units||0),0),partial:rows.filter(r=>r.kind==='partial').reduce((v,r)=>v+(r.units||0),0)};
}
function status(message,error=false){
 const e=el('conStatus');if(!e)return;e.textContent=message;e.classList.toggle('con-error',error);
}
function node(tag,cls,text){
 const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=String(text);return x;
}
function input(tag,value,label){
 const outer=node('label','con-field');outer.append(node('span','',label));
 const e=node(tag);if(value!=null)e.value=value;outer.append(e);return {outer,e};
}
function renderStats(){
 const t=totals(),root=el('conStats');if(!root)return;
 root.replaceChildren();
 for(const k of ['F2','F3','ALL']){
  const x=node('article','con-stat'),v=t.sum[k];
  x.append(node('strong','',k==='ALL'?'Full sảnh':k),node('span','',v.m+' mặn · '+v.c+' chay'),node('span','',v.share+' bàn Share'));
  root.append(x);
 }
 const x=node('article','con-stat');
 x.append(node('strong','',t.missing?'Chưa có sơ đồ đếm khách':'Tiến độ đếm khách'),
   node('span','',t.done+'/'+t.open+' bàn hoàn thành'),node('span','',t.dp+' bàn dự phòng'));
 root.append(x);
 const note=el('conGuestWarning');if(note){
  note.hidden=!t.missing&&t.done>=t.open&&t.open>0;
  note.textContent=t.missing?'Chưa có dữ liệu Đếm khách: không thể xác định chỉ tiêu.':
   'Số khách đang tạm tính ('+t.done+'/'+t.open+' bàn đã đếm đủ). Chỉ tiêu có thể tăng.';
 }
}
function renderCards(){
 const root=el('conCards');if(!root)return;
 const t=totals(),m=mode(),k=kitchen(),s=side(),d=diet();
 root.replaceChildren();
 const options=m==='share'?dishes().map(d=>({...d,capacity:1})):dishes();
 if(m==='share'&&activeReceipts().some(r=>r.dishId==='share'))root.append(node('p','con-diff','Có lượt Share chung từ phiên bản cũ. Xem lịch sử để đối chiếu; không tự gán vào từng món.'));
 const can=api()?.canTap?.()===true && !!eventData?.conveyor?.dishes;
 if(!options.length){root.append(node('p','hint','Chưa có món nào. Quản lý cần lưu cấu hình món.'));return;}
 for(const dish of options){
  const target=t.sum[k][m==='share'?'share':d];
  const sent=tally(dish.id,k,d,'send'),received=tally(dish.id,k,d,'receive');
  const own=s==='send'?sent:received,remain=target-own.units,missing=t.missing;
  const otherAreas=k==='ALL'?['F2','F3']:['ALL'];
  const mixed=activeReceipts().some(r=>r.dishId===dish.id&&r.diet===d&&otherAreas.includes(r.kitchen));
  const card=node('article','con-card');
  card.append(node('h3','',dish.name),node('small','',m==='share'?'1 bàn / mâm':dish.capacity+' phần / mâm · '+(d==='m'?'Khách mặn':'Khách chay')));
  card.append(node('p','con-need','Cần: '+Math.floor(target/dish.capacity)+' mâm nguyên'+(target%dish.capacity?' + '+target%dish.capacity+' phần lẻ':'')));
  const big=node('button','con-touch', '+1 MÂM');
  const blocked=!api()?.canTap?.()?'Tài khoản chưa có quyền thao tác sảnh':!eventData?.conveyor?.dishes?'Menu chưa được lưu':missing?'Chưa có dữ liệu đếm khách':mixed?'Đã đếm ở khu vực khác (Full sảnh / F2 / F3)':!serverReady||snapshotCache?'Chưa xác nhận kết nối Firebase':adjusting?'Đang điều chỉnh số mâm':!navigator.onLine?'Mất kết nối mạng':'';
  big.type='button';big.disabled=!!blocked;
  if(blocked){big.title=blocked;card.append(node('p','con-diff','Tạm khóa: '+blocked));}
  if(serverReady&&!snapshotCache&&!missing&&own.units>=target)big.classList.add(own.units===target?'con-enough':'con-over');
  const count=node('strong','',own.trays+' mâm đã ghi nhận');
  const line=node('span','',own.units+'/'+target+(m==='share'?' bàn':' phần'));
  big.append(count,line);
  const waiting=receipts.filter(r=>r.pending&&r.action==='count'&&r.dishId===dish.id&&r.kitchen===k&&r.diet===d&&r.side===s).length;
  if(waiting)big.append(node('span','','Chờ xác nhận: '+waiting+' lượt'));
  big.onclick=()=>tap(dish.id,dish.capacity,'tray',dish.capacity);
  card.append(big);
  if(m==='portion'){
   const row=node('div','con-partial');
   const select=node('select');select.setAttribute('aria-label','Số phần lẻ cho '+dish.name);
   for(let p=1;p<dish.capacity;p++){const o=node('option','',p+' phần lẻ');o.value=String(p);select.append(o);}
   const btn=node('button','secondary','+ Ghi nhận lẻ');
   btn.type='button';btn.disabled=!!blocked;
   btn.onclick=()=>tap(dish.id,dish.capacity,'partial',Number(select.value));
   row.append(select,btn);card.append(row);
  }
  const verdict=node('p','con-verdict',!serverReady||snapshotCache?'Chưa xác nhận số liệu từ Firebase':missing?'Chưa có chỉ tiêu':remain>0?'THIẾU '+remain+(m==='share'?' bàn':' phần'):remain===0?'ĐÃ ĐỦ':'DƯ '+(-remain)+(m==='share'?' bàn':' phần'));
  verdict.classList.add(remain===0&&!missing?'con-ok':remain<0&&!missing?'con-bad':'con-short');
  card.append(verdict);
  const difference=sent.units-received.units;
  const check=node('p','con-check','Bếp xuất: '+sent.units+' · F&B nhận: '+received.units+' · Chênh lệch: '+difference);
  if(difference!==0)check.classList.add('con-diff');card.append(check);
  if(mixed)card.append(node('p','con-diff','Đã có lượt ghi ở chế độ khu vực khác cho món này. Khóa ghi thêm để tránh đếm trùng. Quản lý cần đối chiếu và hoàn tác các lượt ghi trước khi chuyển chế độ.'));
  const controls=node('div','con-actions');
  const scope={dishId:dish.id,kitchen:k,diet:d,side:s};
  const owned=scopedRows(activeReceipts(),scope).filter(r=>api()?.canUndo?.(r)===true);
  for(const kind of (m==='share'?['tray']:['tray','partial'])){
   const btn=node('button','secondary',kind==='tray'?'−1 mâm':'Hoàn tác phần lẻ cuối');btn.type='button';
   const row=newest(owned.filter(r=>r.kind===kind));btn.disabled=!readyToAdjust()||!row;
   btn.onclick=()=>adjustRows([row],kind==='tray'?'Trừ 1 mâm':'Hoàn tác '+row.units+' phần lẻ',false);controls.append(btn);
  }
  if(api()?.canConfigure?.()===true){const reset=node('button','secondary danger','Reset món này');reset.type='button';reset.disabled=!readyToAdjust()||!scopedRows(activeReceipts(),scope).length;reset.onclick=()=>resetScope(scope,'Reset '+dish.name+' · '+(k==='ALL'?'Full sảnh':k)+' · '+names[s]);controls.append(reset);}
  card.append(controls);root.append(card);
 }
 const undo=el('conUndo');if(undo){
  const valid=lastId&&activeReceipts().some(r=>r.id===lastId);
  undo.disabled=!can||!valid||!readyToAdjust();
 }
}
async function adjustRows(rows,label,admin){
 if(!readyToAdjust()||!rows.length|| (admin&&api()?.canConfigure?.()!==true))return;
 if(!window.confirm(label+' — hoàn tác '+rows.length+' lượt đã xác nhận? Giữ nguyên lịch sử.'))return;
 const key=context;adjusting=true;render();let done=0,failed=0;
 try{for(const row of rows){if(context!==key)break;try{await api().undo(row.id);done++;}catch(e){failed++;writeErrors.push('Hoàn tác '+row.id+': '+(e.message||e));}}if(context===key)status(label+': đã hoàn tác '+done+' lượt'+(failed?', thất bại '+failed+' lượt. Kiểm tra lại trước khi tiếp tục.':'. Các lượt ghi mới sau xác nhận không bị reset.'),!!failed);}
 finally{if(context===key){adjusting=false;render();}}
}
function resetScope(scope,label){return adjustRows(scopedRows(activeReceipts(),scope),label,true);}
function renderHistory(){
 const root=el('conHistory');if(!root)return;root.replaceChildren();
 if(!receipts.length){root.append(node('p','hint','Chưa có lượt ghi nhận nào.'));return;}
 const byId=new Map(receipts.map(x=>[x.id,x]));
 const rows=receipts.filter(r=>!r.pending).sort((a,b)=>(b.at?.seconds||0)-(a.at?.seconds||0)).slice(0,30);
 for(const r of rows){
  const undo=r.action==='undo',original=undo?byId.get(r.originalId):r;
  if(!original)continue;
  const dish=original.dishId==='share'?'Share':dishes().find(x=>x.id===original.dishId)?.name||original.dishId;
  const stamp=r.at?.toDate?.();
  const time=stamp?stamp.toLocaleString('vi-VN'):'Đang đồng bộ';
  const row=node('div','con-receipt');
  row.append(node('strong','',undo?'↶ Hoàn tác · '+dish:'+1 lượt · '+dish));
  row.append(node('span','',(original.kitchen==='ALL'?'Full sảnh':original.kitchen)+' · '+(names[original.side]||original.side)+' · '+(original.kind==='tray'?'Mâm nguyên':'Phần lẻ')+' · '+original.units+' phần/bàn'));
  row.append(node('small','',time+' · '+(r.actorEmail||'Chưa có tài khoản')));
  root.append(row);
 }
}
function renderConfig(){
 const area=el('conConfig');if(!area)return;
 const allowed=api()?.canConfigure?.()===true;
 el('conEdit').hidden=!allowed;
 el('conEdit').textContent=editing?'Đóng thiết lập menu':eventData?.conveyor?.dishes?'Chỉnh sửa menu':'+ Thiết lập menu';
 if(!editing||!allowed){area.hidden=true;return;}
 area.hidden=false;
 const root=el('conSettings');root.replaceChildren();
 for(const dish of draft){
  const r=node('div','con-setting'),n=input('input',dish.name,'Tên món'),c=input('select',String(dish.capacity),'Phần / mâm');
  n.e.maxLength=70;n.e.oninput=()=>dish.name=n.e.value;
  for(let value=4;value<=11;value++){const o=node('option','',value+' phần');o.value=String(value);c.e.append(o);}
  c.e.value=String(dish.capacity);
  const used=activeReceipts().some(x=>x.dishId===dish.id)||receipts.some(x=>x.pending&&x.action==='count'&&x.dishId===dish.id);
  c.outer.hidden=mode()==='share';
  c.e.disabled=used;
  c.e.onchange=()=>dish.capacity=Number(c.e.value);
  const del=node('button','secondary','Xóa');
  del.type='button';del.disabled=used;del.onclick=()=>{draft=draft.filter(x=>x.id!==dish.id);renderConfig();};
  r.append(n.outer,c.outer,del);root.append(r);
 }
 el('conAddDish').disabled=draft.length>=20;
}
function render(){
 const tab=el('conveyorTab');if(!tab||tab.hidden)return;
 renderStats();renderCards();renderHistory();
 for(const id of ['conResetArea','conResetAll']){const b=el(id);if(b){b.hidden=api()?.canConfigure?.()!==true;b.disabled=!readyToAdjust()||!activeReceipts().length;}}
 const dietField=el('conDiet')?.closest('label');if(dietField)dietField.hidden=mode()==='share';
 // Do not rebuild form controls while the kitchen manager is typing.
 if(!editing||!el('conSettings')?.children.length||!api()?.canConfigure?.())renderConfig();
 const counter=el('conConnection');if(counter)counter.textContent=
  !serverReady||snapshotCache?'Chưa xác nhận kết nối Firebase — tạm khóa ghi mâm':
  (pendingCount||snapshotPending)?'Đang chờ Firebase xác nhận · '+pendingCount+' lượt':'Firestore · Đã đồng bộ';
 const err=el('conWriteErrors');if(err){err.hidden=!writeErrors.length;err.textContent=writeErrors.length?'Có '+writeErrors.length+' lượt ghi thất bại trong phiên này. Đối chiếu lịch sử trước khi đếm lại. '+writeErrors.slice(-3).join(' | '):'';}
 const info=el('conConfigInfo');if(info)info.textContent=eventData?.conveyor?.dishes?
  'Đã lưu cấu hình món trên Firebase.':'Chưa lưu cấu hình món: quản lý phải chọn "Lưu cấu hình" trước khi đếm Share hoặc Portion.';
}
async function tap(id,capacity,kind,units){
 if(adjusting||api()?.canTap?.()!==true||totals().missing)return status('Bạn không có quyền hoặc chưa có dữ liệu Đếm khách.',true);
 if(!navigator.onLine||!serverReady||snapshotCache)return status('Chưa có kết nối Firebase xác nhận. Chưa ghi nhận mâm.',true);
 if(!eventData?.conveyor?.dishes)return status('Quản lý cần lưu cấu hình món trước khi bắt đầu.',true);
 const currentArea=kitchen(),currentDiet=diet(),otherAreas=currentArea==='ALL'?['F2','F3']:['ALL'];
 if(activeReceipts().some(r=>r.dishId===id&&r.diet===currentDiet&&otherAreas.includes(r.kitchen)))
  return status('Đã có lượt ghi ở chế độ khu vực khác cho món này. Không thể ghi trùng Full sảnh và F2/F3.',true);
 const touchKey=[context,currentArea,side(),currentDiet,id,kind].join(':');
 const now=Date.now();if(now-(lastTouch.get(touchKey)||0)<280)return status('Đã bỏ qua lần chạm quá nhanh để tránh đếm trùng.');
 lastTouch.set(touchKey,now);
 try{navigator.vibrate?.(35);}catch(_){}
 const key=context,payload={dishId:id,kitchen:currentArea,diet:currentDiet,side:side(),kind,units,capacity};
 pendingCount++;render();
 try{
  const {id:receiptId,done}=api().tap(payload);
  lastId=receiptId;lastPromise=done;
  await done;if(context!==key)return;
  status('✓ Đã lưu '+(kind==='tray'?'mâm nguyên':'phần lẻ')+' cho '+names[payload.side]+'.');
 }catch(e){if(context===key){writeErrors.push(id+' · '+payload.kitchen+' · '+names[payload.side]+': '+(e.message||e));status('Không lưu được: '+(e.message||e),true);}}
 finally{if(context===key){pendingCount=Math.max(0,pendingCount-1);render();}}
}
async function undo(){
 if(!lastId||!api()?.canTap?.()||!readyToAdjust())return;
 const id=lastId,key=context;
 const button=el('conUndo');button.disabled=true;
 try{
  if(lastPromise)await lastPromise;
  await api().undo(id);
  if(context!==key)return;
  lastId='';lastPromise=null;status('Đã hoàn tác bằng bản ghi bất biến.');
 }catch(e){if(context===key)status('Không hoàn tác được: '+(e.message||e),true);}
 finally{render();}
}
async function save(){
 if(!editing||!api()?.canConfigure?.()||!readyToAdjust())return status('Chờ Firebase đồng bộ trước khi lưu cấu hình.',true);
 const out={};
 for(const d of draft){
  if(!/^d(?:[1-9]|1[0-9]|20)$/.test(d.id)||!validDish(d))return status('Tên món hoặc quy cách không hợp lệ.',true);
  out[d.id]={name:d.name.trim(),capacity:d.capacity};
 }
 if(!Object.keys(out).length)return status('Phải có ít nhất một món.',true);
 for(const old of activeReceipts()){
  if(old.dishId==='share')continue;
  if(old.diet==='all'){if(!out[old.dishId])return status('Không thể xóa món Share đã đếm.',true);continue;}
  if(!out[old.dishId]||out[old.dishId].capacity!==old.capacity)
   return status('Không thể xóa/đổi khẩu phần món đã đếm. Chỉ sửa tên hoặc thêm món.',true);
 }
 const btn=el('conSave');btn.disabled=true;
 const key=context;
 try{const confirmed=await api().configure({dishes:out});if(context!==key)return;if(confirmed)eventData=confirmed;editing=false;status('✓ Máy chủ đã xác nhận menu. Nhân viên được phân quyền có thể đếm khi đủ điều kiện.');}
 catch(e){if(context===key)status('Không xác nhận được cấu hình: '+(e.message||e),true);}
 finally{btn.disabled=false;render();}
}
function bind(){
 for(const id of ['conKitchen','conMode','conDiet','conSide'])el(id).onchange=()=>{lastId='';lastPromise=null;if(editing)renderConfig();render();};
 el('conEdit').onclick=()=>{editing=!editing;draft=dishes().map(x=>({...x}));renderConfig();if(editing)el('conConfig')?.scrollIntoView?.({block:'nearest'});};
 el('conAddDish').onclick=()=>{
  const used=new Set(draft.map(d=>d.id));
  const n=Array.from({length:20},(_,i)=>'d'+(i+1)).find(x=>!used.has(x));
  if(!n)return;draft.push({id:n,name:'Món '+n.slice(1),capacity:6});renderConfig();
 };
 el('conSave').onclick=save;
 el('conReconnect').onclick=()=>{close();open();};
 window.addEventListener?.('online',()=>{if(context&&!el('conveyorTab').hidden){close();open();}});
 el('conUndo').onclick=undo;
 el('conResetArea').onclick=()=>resetScope({kitchen:kitchen()},'Reset khu vực '+(kitchen()==='ALL'?'Full sảnh':kitchen())+' · cả Bếp xuất và F&B nhận, mọi món và loại khách');
 el('conResetAll').onclick=()=>resetScope({},'RESET TOÀN TIỆC · mọi khu vực, món, loại khách, Bếp xuất và F&B nhận');
 el('conFullscreen').onclick=()=>{
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else el('conveyorTab')?.requestFullscreen?.().catch(()=>status('Thiết bị không hỗ trợ toàn màn hình.',true));
 };
}
function open(){
 const obj=api();if(!obj?.canRead?.())return;
 const next=obj.eventKey();if(!next)return;
 if(context!==next){
  close();context=next;eventData=obj.eventData();
  el('conMode').value=String(eventData?.f?.menu||'').toLowerCase()==='share'?'share':'portion';
  unsub=obj.watch((rows,meta)=>{
   if(context!==next)return;
   snapshotCache=!!meta.fromCache;snapshotPending=!!meta.hasPendingWrites;
   if(!snapshotCache){serverReady=true;receipts=rows;}else if(!serverReady){receipts=[];}
   render();
  },e=>{if(context!==next)return;serverReady=false;status('Lỗi Firestore: '+(e.message||e),true);render();});
 }
 render();
}
function close(){
 unsub?.();unsub=null;context='';eventData=null;receipts=[];lastId='';lastPromise=null;editing=false;draft=null;pendingCount=0;snapshotCache=false;snapshotPending=false;serverReady=false;writeErrors=[];adjusting=false;lastTouch.clear();
}
window.wpConveyorOpen=open;
window.wpConveyorClose=close;
window.wpConveyorApplyEvent=d=>{eventData=d;if(!el('conveyorTab')?.hidden&&!context)open();else render();};
window.wpConveyorRefresh=render;
window.wpConveyorMath={totals,activeReceipts,tally,dishes,scopedRows};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();