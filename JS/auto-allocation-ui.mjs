import {allocate,eligible,countSlots} from './auto-allocation-engine.mjs?v=20';
const $=id=>document.getElementById(id);
let result=null,finalized=false,allocatedEvent=null;
const fieldIds=['name','date','tables','rows','menu','drinks','staff'];
$('date').value=new Date().toLocaleDateString('en-CA');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function readStaff(){
 const staff=[],attendance=[],errors=[],ids=new Set();
 $('staff').value.split(/\r?\n/).filter(x=>x.trim()).forEach((line,i)=>{
  const [id,name,gender,grade,present]=line.split(';').map(x=>x?.trim());
  if(!id||!name||!['Nam','Nữ'].includes(gender)||!['FULL','5H','A','B','C'].includes(grade)||!['có','không'].includes(present?.toLowerCase())||ids.has(id)){
   errors.push('Dòng '+(i+1)+' sai dữ liệu hoặc trùng mã');return;
  }
  ids.add(id);staff.push({id,name,gender,grade,active:true});
  attendance.push({employeeId:id,present:present?.toLowerCase()==='có'});
 });
 return {staff,attendance,errors};
}
const event=()=>({id:'draft',name:$('name').value,date:$('date').value,tables:+$('tables').value,rows:+$('rows').value,menu:$('menu').value,drinks:$('drinks').checked});
function refreshCounts(){
 const e=event(),c=countSlots(e.tables,e.rows,e.menu,e.drinks);
 $('counts').textContent=`Cửa: ${c.door} vị trí · Đứng bàn: ${c.table} người · Rượu nước: ${c.drink} người`;
}
function save(){try{sessionStorage.setItem('wp-auto-draft-v20',JSON.stringify({event:event(),staff:$('staff').value,result,finalized,allocatedEvent}));}catch{$('notice').textContent='Không lưu được bản nháp trên thiết bị.';}}
function eventValid(e){return e.name.trim()&&e.date&&Number.isInteger(e.tables)&&e.tables>=1&&e.tables<=900&&Number.isInteger(e.rows)&&e.rows>=1&&e.rows<=30;}
function configChanged(){const e=event();return !allocatedEvent||['tables','rows','menu','drinks','date','name'].some(k=>e[k]!==allocatedEvent[k])||$('staff').value!==allocatedEvent.staff;}
function revalidate(){
 const {staff,attendance}=readStaff(),locks=new Map(result.slots.map(s=>[s.id,s.locked]));
 const check=allocate({event:event(),staff,attendance,previous:result.slots.map(s=>({...s,locked:true}))});
 check.slots.forEach(s=>{s.locked=locks.get(s.id)||false;if(!s.employeeId)s.reason='Chưa phân bổ';});
 result=check;
}
function render(){
 const {staff,attendance}=readStaff();const present=new Set(attendance.filter(x=>x.present).map(x=>x.employeeId));
 $('board').innerHTML='';
 for(const id of fieldIds)$(id).disabled=finalized;
 $('run').disabled=finalized;$('finalize').disabled=finalized||!result||configChanged();$('reopen').disabled=!finalized;$('export').disabled=!result||configChanged();
 $('status').textContent=finalized?'Đã chốt (bản lưu tạm trên thiết bị)':'Nháp (chưa đồng bộ)';
 if(!result)return;
 $('summary').textContent=`Bảng phân bổ · Thiếu ${result.slots.filter(s=>!s.employeeId).length} vị trí`;
 for(const slot of result.slots){
  const line=document.createElement('div');
  line.className='slot '+(!slot.employeeId?'missing':slot.warning?'warning':'');
  const title=document.createElement('b');title.textContent=slot.role+(slot.side?' · '+slot.side:'');
  const group=document.createElement('span');group.className='group';group.textContent=slot.group||'—';
  const select=document.createElement('select');select.disabled=finalized||slot.locked||configChanged();
  select.add(new Option(slot.reason||'— Chưa phân bổ —',''));
  for(const s of staff.filter(s=>present.has(s.id)&&eligible(s,slot))){
   const places=result.slots.filter(x=>x!==slot&&x.employeeId===s.id).map(x=>x.role+' '+(x.side||x.group));
   const o=new Option(s.name+' - '+s.grade+(places.length?' · '+places.join(', '):''),s.id);select.add(o);
  }
  if(slot.employeeId&&!Array.from(select.options).some(o=>o.value===slot.employeeId)){
   const s=staff.find(x=>x.id===slot.employeeId);select.add(new Option((s?.name||slot.employeeId)+' (cần kiểm tra)',slot.employeeId));
  }
  select.value=slot.employeeId||'';
  select.onchange=()=>{
   if(finalized||configChanged())return render();
   const id=select.value,person=staff.find(x=>x.id===id),oldPerson=staff.find(x=>x.id===slot.employeeId);
   if(id&&(!present.has(id)||!eligible(person,slot)))return render();
   const others=result.slots.filter(x=>x!==slot&&x.employeeId===id);
   if(others.length){
    const door=x=>['Làm lễ','Lên món','Đón khách'].includes(x.role);
    const mayShare=others.length===1&&(door(others[0])&&slot.role==='Rượu nước'||door(slot)&&others[0].role==='Rượu nước');
    if(!mayShare){
     const other=others[0];
     if(others.length!==1||other.locked||!oldPerson||!present.has(oldPerson.id)||!eligible(oldPerson,other)||!confirm('Đổi chỗ với '+other.role+'?')){ $('notice').textContent='Không đổi được: vị trí đã khóa hoặc không đúng điều kiện.';return render();}
     other.employeeId=oldPerson.id;other.locked=true;
    }
   }
   slot.employeeId=id||null;slot.locked=!!id;revalidate();save();render();
  };
  const lock=document.createElement('button');lock.textContent=slot.locked?'🔒':'🔓';lock.disabled=finalized||configChanged();
  lock.onclick=()=>{slot.locked=!slot.locked;save();render()};
  line.append(title,group,select,lock);
  if(slot.warning||slot.reason){const small=document.createElement('small');small.textContent=slot.warning||slot.reason;line.append(small)}
  if(slot.secondary){const kiem=document.createElement('span');kiem.textContent='Kiêm';line.append(kiem)}
  $('board').append(line);
 }

}
$('run').onclick=()=>{
 if(finalized)return;
 if(!eventValid(event())){$('notice').textContent='Kiểm tra tên, ngày, số bàn (1–900) và số dãy (1–30).';return;}
 if(result&&configChanged()&&!confirm('Thông tin hoặc danh sách đã thay đổi. Phân bổ lại các ô chưa khóa?'))return;
 const {staff,attendance,errors}=readStaff();
 if(errors.length){$('notice').textContent=errors.join('; ');return}
 if(!attendance.some(x=>x.present)){$('notice').textContent='Chưa có nhân viên đi làm';return}
 const old=result?.slots||[];
 result=allocate({event:event(),staff,attendance,previous:old});
 allocatedEvent={...event(),staff:$('staff').value};
 $('notice').textContent=result.missing?'Còn thiếu '+result.missing+' vị trí; không xếp sai điều kiện.':'Đã phân bổ đủ vị trí.';
 save();render();
};
$('finalize').onclick=()=>{if(!result||configChanged())return;if(!confirm('Chốt bảng phân công?'))return;finalized=true;save();render()};
$('reopen').onclick=()=>{if(!confirm('Mở chốt bảng phân công?'))return;finalized=false;save();render()};
$('reset').onclick=()=>{if(!confirm('Xóa bản phân công đang lưu trên thiết bị?'))return;result=null;finalized=false;allocatedEvent=null;try{sessionStorage.removeItem('wp-auto-draft-v20');}catch{}$('board').replaceChildren();$('summary').textContent='Bảng phân bổ';$('notice').textContent='Đã xóa bản nháp';render()};
$('export').onclick=()=>{
 if(!result||configChanged())return;
 const {staff}=readStaff();
 const rows=result.slots.map(s=>{const p=staff.find(x=>x.id===s.employeeId);return [s.role+(s.side?' · '+s.side:''),s.group||'—',(p?.name||'CHƯA PHÂN BỔ')+(p?' - '+p.grade:''),s.warning||s.reason||(s.secondary?'Kiêm':'')];});
 const width=1150,rowHeight=40,height=132+rows.length*rowHeight;
 const xmlEscape=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
 const label=(v,x,y,size=16,color='#17334b')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-family="Arial,sans-serif">'+xmlEscape(v)+'</text>';
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="white"/>';
 svg+=label('WP SMART F&B — BẢNG PHÂN BỔ NHÂN SỰ',24,40,26)+label(event().name+' · '+event().date+' · '+event().menu,24,72,17);
 svg+='<rect x="16" y="92" width="1118" height="36" fill="#17334b"/>';
 for(const [v,x] of [['Vị trí',26],['Bàn / dãy',250],['Nhân viên',500],['Ghi chú',850]])svg+=label(v,x,116,15,'#ffffff');
 rows.forEach((row,i)=>{const y=132+i*rowHeight;if(i%2===0)svg+='<rect x="16" y="'+y+'" width="1118" height="'+rowHeight+'" fill="#edf2f6"/>';
 row.forEach((v,j)=>svg+=label(v,[26,250,500,850][j],y+25,14,j===3&&v?'#b42318':'#17334b'));});
 svg+='</svg>';
 const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='bang-phan-bo-'+event().date+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 $('notice').textContent='Đã xuất bảng phân công dạng ảnh SVG.';
};
for(const id of fieldIds)$(id).addEventListener('change',()=>{refreshCounts();if(result&&!finalized)$('notice').textContent='Thông tin thay đổi. Bấm Tự động phân bổ để cập nhật.';save();render();});
try{const saved=JSON.parse(sessionStorage.getItem('wp-auto-draft-v20')||'null');if(saved){result=saved.result;finalized=!!saved.finalized;allocatedEvent=saved.allocatedEvent;for(const [k,v] of Object.entries(saved.event||{}))if(fieldIds.includes(k))$(k).type==='checkbox'?$(k).checked=v:$(k).value=v;if(typeof saved.staff==='string')$('staff').value=saved.staff;}}catch{}
refreshCounts();render();
