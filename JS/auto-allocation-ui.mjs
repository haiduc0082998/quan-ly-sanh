import {allocate,eligible} from './auto-allocation-engine.mjs';
const $=id=>document.getElementById(id);
let result=null,finalized=false;
$('date').value=new Date().toLocaleDateString('en-CA');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function readStaff(){
 const staff=[],attendance=[],errors=[],ids=new Set();
 $('staff').value.split(/\r?\n/).filter(x=>x.trim()).forEach((line,i)=>{
  const [id,name,gender,grade,present]=line.split(';').map(x=>x?.trim());
  if(!id||!name||!['Nam','Nữ'].includes(gender)||!['FULL','5H','A','B','C'].includes(grade)||ids.has(id)){
   errors.push('Dòng '+(i+1)+' sai dữ liệu hoặc trùng mã');return;
  }
  ids.add(id);staff.push({id,name,gender,grade,active:true});
  attendance.push({employeeId:id,present:present?.toLowerCase()==='có'});
 });
 return {staff,attendance,errors};
}
const event=()=>({id:'draft',name:$('name').value,date:$('date').value,tables:+$('tables').value,rows:+$('rows').value,menu:$('menu').value,drinks:$('drinks').checked});
function refreshCounts(){
 const e=event(),t=e.menu==='Share'?Math.floor(e.tables/3)*2+e.tables%3:Math.ceil(e.tables/2);
 $('counts').textContent=`Cửa: 8 vị trí · Đứng bàn: ${t} người · Rượu nước: ${e.drinks?Math.ceil(e.rows/2):0} người`;
}
function save(){sessionStorage.setItem('wp-auto-draft',JSON.stringify({event:event(),result,finalized}));}
function render(){
 const {staff}=readStaff();
 $('board').innerHTML='';
 if(!result)return;
 $('summary').textContent=`Bảng phân bổ · Thiếu ${result.slots.filter(s=>!s.employeeId).length} vị trí`;
 for(const slot of result.slots){
  const line=document.createElement('div');
  line.className='slot '+(!slot.employeeId?'missing':slot.warning?'warning':'');
  const title=document.createElement('b');title.textContent=slot.role+(slot.side?' · '+slot.side:'');
  const group=document.createElement('span');group.className='group';group.textContent=slot.group||'—';
  const select=document.createElement('select');select.disabled=finalized||slot.locked;
  select.add(new Option(slot.reason||'— Chưa phân bổ —',''));
  for(const s of staff.filter(s=>eligible(s,slot))){
   const o=new Option(s.name+' - '+s.grade,s.id);select.add(o);
  }
  if(slot.employeeId&&!Array.from(select.options).some(o=>o.value===slot.employeeId)){
   const s=staff.find(x=>x.id===slot.employeeId);select.add(new Option((s?.name||slot.employeeId)+' (cần kiểm tra)',slot.employeeId));
  }
  select.value=slot.employeeId||'';
  select.onchange=()=>{
   const id=select.value;
   if(id&&result.slots.some(x=>x!==slot&&x.employeeId===id&&!x.secondary)){
    alert('Nhân viên đã có vị trí. Hãy bỏ phân công vị trí cũ trước.');select.value=slot.employeeId||'';return;
   }
   slot.employeeId=id||null;slot.locked=!!id;slot.reason=id?null:'Chưa phân bổ';save();render();
  };
  const lock=document.createElement('button');lock.textContent=slot.locked?'🔒':'🔓';lock.disabled=finalized;
  lock.onclick=()=>{slot.locked=!slot.locked;save();render()};
  line.append(title,group,select,lock);
  if(slot.warning||slot.reason){const small=document.createElement('small');small.textContent=slot.warning||slot.reason;line.append(small)}
  if(slot.secondary){const kiem=document.createElement('span');kiem.textContent='Kiêm';line.append(kiem)}
  $('board').append(line);
 }
 $('run').disabled=finalized;$('finalize').disabled=finalized;$('reopen').disabled=!finalized;
 $('status').textContent=finalized?'Đã chốt (bản lưu tạm trên thiết bị)':'Nháp (chưa đồng bộ)';
}
$('run').onclick=()=>{
 if(finalized)return;
 const {staff,attendance,errors}=readStaff();
 if(errors.length){$('notice').textContent=errors.join('; ');return}
 if(!attendance.some(x=>x.present)){$('notice').textContent='Chưa có nhân viên đi làm';return}
 const old=result?.slots||[];
 result=allocate({event:event(),staff,attendance,previous:old});
 $('notice').textContent=result.missing?'Còn thiếu '+result.missing+' vị trí; không xếp sai điều kiện.':'Đã phân bổ đủ vị trí.';
 save();render();
};
$('finalize').onclick=()=>{if(!result)return;if(!confirm('Chốt bảng phân công?'))return;finalized=true;save();render()};
$('reopen').onclick=()=>{if(!confirm('Mở chốt bảng phân công?'))return;finalized=false;save();render()};
$('reset').onclick=()=>{if(!confirm('Xóa bản phân công đang lưu trên thiết bị?'))return;result=null;finalized=false;sessionStorage.removeItem('wp-auto-draft');$('board').replaceChildren();$('summary').textContent='Bảng phân bổ';$('notice').textContent='Đã xóa bản nháp';render()};
$('export').onclick=()=>{
 if(!result)return;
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
for(const id of ['tables','rows','menu','drinks'])$(id).addEventListener('change',()=>{refreshCounts();if(result&&!finalized){$('notice').textContent='Thông tin tiệc thay đổi. Bấm Tự động phân bổ để cập nhật.'}});
try{const saved=JSON.parse(sessionStorage.getItem('wp-auto-draft')||'null');if(saved){result=saved.result;finalized=saved.finalized;for(const [k,v] of Object.entries(saved.event||{}))if($(k))$(k).type==='checkbox'?$(k).checked=v:$(k).value=v;}}catch{}
refreshCounts();render();
