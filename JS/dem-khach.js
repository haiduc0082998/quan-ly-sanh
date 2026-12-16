// Guest UI: each table saves as one versioned transaction. Never overwrite an active input on live sync.
let guest = null, guestMeta = {}, guestDrafts = new Map();
const guestCell=(i,j)=>WPGuest.cell(guest,`${i}_${j}`);
const guestKitchenOf=i=>guest.k[i]||(i<guest.left?'F3':'F2');
function tab(g){
  $('staffTab').hidden=g;$('guestTab').hidden=!g;$('kitchenTab').hidden=true;
  $('tabStaff').setAttribute('aria-pressed',String(!g));$('tabGuest').setAttribute('aria-pressed',String(g));$('tabKitchen').setAttribute('aria-pressed','false');
  if(g)guestRender();
}
function kitchenTab(){
  $('staffTab').hidden=$('guestTab').hidden=true;$('kitchenTab').hidden=false;
  $('tabStaff').setAttribute('aria-pressed','false');$('tabGuest').setAttribute('aria-pressed','false');$('tabKitchen').setAttribute('aria-pressed','true');
  kitchenRender();
}
function guestBlank(){const sides=parseLayout($('layout').value);return {n:sides.flat(),left:sides[0].length,k:{},t:{}};}
function guestSame(a,b){return !!a&&!!b&&a.left===b.left&&a.n.join()===b.n.join();}
function guestStale(){try{return !guestSame(guest,guestBlank());}catch{return true;}}
function guestInit(){window.onGuestInit?.();}
function guestApply(g,meta={}){
  if(!g||!guestSame(guest,g))guestDrafts.clear();
  guest=g;guestMeta=meta;
  if(!$('guestTab').hidden)guestRender();else guestUpdate();
  if(!$('kitchenTab').hidden)kitchenRender();
}
function guestCan(key){return !!guestMeta.ready&&!guestMeta.locked&&!guestStale()&&guestMeta.canEdit?.(key);}
function guestDraft(key){if(!guestDrafts.has(key))guestDrafts.set(key,{...WPGuest.cell(guest,key),pending:false});return guestDrafts.get(key);}
function guestInput(key,a,el){let draft=guestDraft(key);draft[a]=el.type==='checkbox'?el.checked:el.value===''?null:Number(el.value);const save=$('gs'+key);if(save)save.disabled=false;const discard=$('gb'+key);if(discard)discard.hidden=false;}
async function guestSave(key){const d=guestDrafts.get(key);if(!d||d.pending||!guestCan(key))return;try{WPGuest.validateCell(d);d.pending=true;guestRender();await window.onGuestSave(key,d.v,{m:d.m,c:d.c,dp:d.dp});guestDrafts.delete(key);}catch(e){d.pending=false;window.guestError?.(e);if(e.message.includes('VERSION_CONFLICT')){d.conflict=true;}}finally{guestRender();}}
function guestDiscard(key){guestDrafts.delete(key);guestRender();}
function guestRender(){
  $('guestInitButton').hidden=!guestMeta.admin||!!guestMeta.ready;
  $('guestConfirm').hidden=!guestMeta.admin||!guestMeta.ready||guestMeta.locked;
  $('guestReopen').hidden=!guestMeta.admin||!guestMeta.ready||!guestMeta.locked;
  if(!guest){$('guestKitchen').innerHTML=$('guestGrid').innerHTML=$('guestTotals').innerHTML='';$('guestState').textContent='Chưa thiết lập đếm khách. Admin chính cần thiết lập trước.';return;}
  const active=document.activeElement?.id;
  // Keep live update from replacing focused field; totals and other cards refresh when focus leaves.
  if(active&&/^gi[mc]/.test(active)&&guestDrafts.size&&guestCan(active.slice(3))){guestUpdate();return;}
  const g=guest;
  $('guestKitchen').innerHTML=g.n.map((_,i)=>`<label>Bếp dãy ${i+1}<select id="gk${i}" ${guestMeta.admin&&guestMeta.ready&&!guestMeta.locked&&!guestStale()?'':'disabled'} onchange="window.onGuestKitchen(${i},this.value)">${['F2','F3'].map(k=>`<option ${guestKitchenOf(i)===k?'selected':''}>${k}</option>`).join('')}</select></label>`).join('');
  const rows=Math.max(...g.n),col=i=>i+1+(i>=g.left?1:0);
  let h=`<div class="stage">SÂN KHẤU</div><div class="ggrid" style="grid-template-columns:repeat(${g.left},minmax(125px,1fr)) 30px repeat(${g.n.length-g.left},minmax(125px,1fr))"><div class="gwalk" style="grid-column:${g.left+1};grid-row:1 / ${rows+2}">CATWALK</div>`;
  g.n.forEach((n,i)=>{h+=`<div class="ghead" style="grid-column:${col(i)};grid-row:1">DÃY ${i+1} · ${esc(guestKitchenOf(i))}</div>`;for(let j=0;j<n;j++){
    const key=`${i}_${j}`,saved=guestCell(i,j),d=guestDrafts.get(key),t=d||saved,can=guestCan(key)&&!d?.pending&&!d?.conflict;
    const field=(a,label)=>`<label>${label}<input id="gi${a}${key}" type="number" inputmode="numeric" min="0" max="999" step="1" value="${esc(t[a]??'')}" ${can&&!t.dp?'':'disabled'} oninput="guestInput('${key}','${a}',this)"></label>`;
    h+=`<div class="gcell" id="gc${key}" style="grid-column:${col(i)};grid-row:${j+2}" data-state="${saved.dp?'reserve':saved.m!==null&&saved.c!==null?'full':'partial'}"><b>Bàn ${j+1}</b><small>${guestCan(key)?'Được nhập':'Chỉ xem'}</small>${field('m','Mặn')}${field('c','Chay')}<label><input class="dp" id="gid${key}" type="checkbox" ${t.dp?'checked':''} ${can?'':'disabled'} onchange="guestInput('${key}','dp',this);window.setTimeout(guestRender,0)"> DP chưa mở</label><small>Đã lưu: ${saved.dp?'DP':saved.m===null||saved.c===null?'Chưa đủ':saved.m+saved.c} · v${saved.v}</small>${(guestCan(key)||d)?`<button id="gs${key}" ${can&&d?'':'disabled'} onclick="guestSave('${key}')">${d?.pending?'Đang lưu':'Lưu bàn'}</button><button id="gb${key}" class="secondary" onclick="guestDiscard('${key}')" ${d?'':'hidden'}>Bỏ nhập</button>`:''}${d?.conflict?'<small class="error">Có dữ liệu mới. Bỏ nhập để tải bản mới.</small>':''}</div>`;
  }});$('guestGrid').innerHTML=h+'</div>';guestUpdate();
}
function guestUpdate(){
  $('guestTitle').textContent=['event','venue','date','time'].map(k=>$(k).value).filter(Boolean).join(' · ');
  $('guestStale').hidden=!guest||!guestStale();
  if(!guest)return;
  const t=WPGuest.totals(guest);
  $('guestState').textContent=guestMeta.locked?'ĐÃ CHỐT · '+(guestMeta.lockedBy||''):!guestMeta.ready?'Dữ liệu cũ, chờ admin bật phiên bản đếm mới.':`Đang đếm · phiên bản ${guestMeta.revision||0} · ${guestDrafts.size} bàn đang nhập chưa lưu`;
  $('guestTotals').innerHTML=`<b>MẶN ${t.m} · CHAY ${t.c} · TỔNG ${t.m+t.c}</b><br>Đã đếm đủ: ${t.done}/${t.open} bàn · DP chưa mở: ${t.dp}<br>`+Object.entries(t.kitchens).map(([k,v])=>`BẾP ${esc(k)}: ${v.m} mặn · ${v.c} chay · Tổng ${v.m+v.c}`).join('<br>');
}
function kitchenRender(summary){
  const t=summary?.guest?WPGuest.totals(summary.guest):(guest&&WPGuest.totals(guest));
  $('kitchenTitle').textContent=summary?.title||['event','venue','date','time'].map(k=>$(k).value).filter(Boolean).join(' · ');
  if(!t){$('kitchenData').textContent='Chưa có dữ liệu đếm khách.';return;}
  const locked=summary?.locked??guestMeta.locked;
  $('kitchenData').innerHTML=`<div class="notice ${locked?'confirmed':''}">${locked?'ĐÃ CHỐT – số liệu chính thức':'TẠM TÍNH – chưa chốt'} · phiên bản ${esc(summary?.revision??guestMeta.revision??0)}</div><div class="kitchen-cards">${Object.entries(t.kitchens).map(([k,v])=>`<article><h2>BẾP ${esc(k)}</h2><div class="kitchen-metrics"><div>Mặn<strong>${esc(v.m)}</strong></div><div>Chay<strong>${esc(v.c)}</strong></div><div>Tổng<strong>${esc(v.m+v.c)}</strong></div></div><p>Đã đếm ${v.done}/${v.open} bàn · DP chưa mở ${v.dp}</p><progress max="${Math.max(1,v.open)}" value="${v.done}"></progress></article>`).join('')}</div><div class="summary">Tổng ${t.m+t.c} khách · ${t.m} mặn · ${t.c} chay · ${t.done}/${t.open} bàn hoàn tất · ${t.dp} DP chưa mở</div>`;
}
function guestCSV(){if(!guest)return;let rows=[['Dãy','Bàn','Bếp','Mặn','Chay','Tổng','Trạng thái','Version']];for(const key of WPGuest.keys(guest)){const [i,j]=key.split('_').map(Number),t=guestCell(i,j);rows.push([i+1,j+1,guestKitchenOf(i),t.dp?'':t.m,t.dp?'':t.c,t.dp||t.m===null||t.c===null?'':t.m+t.c,t.dp?'DP':t.m===null||t.c===null?'Chưa đủ':guestMeta.locked?'Đã chốt':'Tạm tính',t.v]);}const q=x=>'"'+String(x??'').replaceAll('"','""')+'"';const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='WP_Guest_Count.csv';a.click();URL.revokeObjectURL(url);}
