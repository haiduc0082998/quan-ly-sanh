// V21.2: private, dependency-free A4 landscape reporting. No network, Firebase writes or auto-print.
(function(){
'use strict';
const W=1684,H=1191,M=42,INK='#17334b',LINE='#bdcbd5';
const enc=new TextEncoder();
function bytes(s){return enc.encode(s);}
function jpegPDF(images){
  if(!images.length)throw Error('Không có trang PDF');
  if(images.some(im=>!im.data?.length||!(im.width>0)||!(im.height>0)))throw Error('Ảnh trang PDF không hợp lệ');
  const parts=[],offsets=[0];let length=0;
  const add=b=>{if(typeof b==='string')b=bytes(b);parts.push(b);length+=b.length;};
  function obj(n,body){offsets[n]=length;add(n+' 0 obj\n');body();add('\nendobj\n');}
  add('%PDF-1.4\n');
  obj(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2,()=>add('<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
  images.forEach((im,i)=>{
    const n=3+i*3;
    obj(n,()=>add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>'));
    obj(n+1,()=>{add('<< /Type /XObject /Subtype /Image /Width '+im.width+' /Height '+im.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.data.length+' >>\nstream\n');add(im.data);add('\nendstream');});
    const stream='q 841.89 0 0 595.28 0 0 cm /Im0 Do Q\n';
    obj(n+2,()=>add('<< /Length '+bytes(stream).length+' >>\nstream\n'+stream+'endstream'));
  });
  const start=length;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(o=>add(String(o).padStart(10,'0')+' 00000 n \n'));
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
function wrap(ctx,value,width,size=22,bold=false){
  ctx.font=(bold?'700 ':'400 ')+size+'px Arial,sans-serif';
  const out=[];
  for (const paragraph of String(value??'').split(/\n/)){
    let line='';
    for(const word of paragraph.split(/\s+/).filter(Boolean)){
      if(line&&ctx.measureText(line+' '+word).width<=width){line+=' '+word;continue;}
      if(line){out.push(line);line='';}
      for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line='';}line+=ch;}
    }
    out.push(line);
  }
  return out;
}
function text(ctx,value,x,y,width,size=22,bold=false,color=INK,align='left'){
  const lines=wrap(ctx,value,width,size,bold);
  ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=align;
  for(const line of lines){ctx.fillText(line,x,y);y+=size*1.26;}
  ctx.textAlign='left';return y;
}
function box(ctx,x,y,w,h,fill='#fff',stroke=LINE){
  ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.strokeRect(x,y,w,h);
}
function page(title,sub=''){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});c.fillStyle='#fff';c.fillRect(0,0,W,H);
  c.fillStyle=INK;c.fillRect(M,M, W-2*M,56);
  text(c,title,M+16,M+10,W-2*M-32,29,true,'#fff');
  let y=text(c,['event','venue','date','time'].map(k=>$(k).value).filter(Boolean).join(' · '),M,M+68,W-2*M,25,true);
  if(sub)y=text(c,sub,M,y+6,W-2*M,20,false);
  return {canvas,c,y:y+14};
}
function footer(p,i,n){text(p.c,'WP SMART F&B · A4 ngang · Trang '+i+'/'+n,W-M,H-34,500,16,false,'#526777','right');}
// Preserve the actual on-screen palette in the exported raster; PDF and preview
// both use this same image, independent of browser background-print settings.
function paint(el,fallback='#fff'){
  if(!el)return {fill:fallback,stroke:LINE,color:INK};
  const cs=getComputedStyle(el);
  const visible=color=>color&&color!=='transparent'&&!/^rgba\(.*[, ]0(?:\.0+)?\)$/.test(color);
  return {fill:visible(cs.backgroundColor)?cs.backgroundColor:fallback,
    stroke:visible(cs.borderTopColor)&&cs.borderTopStyle!=='none'?cs.borderTopColor:LINE,
    color:cs.color||INK};
}
function parts(node){
  if(node.nodeType===3){
    const value=node.textContent.trim();
    return value?[{value,color:paint(node.parentElement).color}]:[];
  }
  if(node.nodeType!==1||node.hidden||['BUTTON','SCRIPT','INPUT'].includes(node.tagName))return [];
  if(node.tagName==='SELECT'||['B','H4','SPAN','SMALL'].includes(node.tagName)){
    const value=(node.tagName==='SELECT'?node.selectedOptions[0]?.textContent||'CHƯA CÓ NV':node.textContent).trim();
    const chip=node.classList.contains('person')||node.tagName==='SELECT';
    const style=paint(node);
    return value?[{value,color:style.color,...(chip?{fill:style.fill,stroke:style.stroke}:{})}]:[];
  }
  return Array.from(node.childNodes).flatMap(parts);
}
function blockFor(el,fallback='#fff'){
  const style=paint(el,fallback);
  return {lines:parts(el),fill:style.fill,stroke:style.stroke};
}
function card(c,lines,x,y,w,fill='#f0f5f8',draw=true,minHeight=0,stroke=LINE){
  const sizes=lines.map((s,i)=>({...s,size:i?20:22,bold:!i}));
  const lineWidth=Math.max(1,w-24);
  const measured=sizes.map(l=>({...l,height:wrap(c,l.value,lineWidth,l.size,l.bold).length*l.size*1.26+3}));
  const h=Math.max(minHeight,18+measured.reduce((a,l)=>a+l.height,0));
  if(draw){
    box(c,x,y,w,h,fill,stroke);let yy=y+8;
    for(const l of measured){
      if(l.fill)box(c,x+4,yy-1,w-8,l.height,l.fill,l.stroke);
      text(c,l.value,x+12,yy,lineWidth,l.size,l.bold,l.color||INK);
      yy+=l.height;
    }
  }
  return h;
}
function planPages(){
  if(!model)throw Error('Hãy xếp sơ đồ trước khi xuất bản in.');
  const hall=$('result').querySelector('.hall.aligned');
  if(!hall)throw Error('Chưa có sơ đồ để in.');
  const summary=Array.from($('result').querySelectorAll(':scope > .summary')).map(e=>e.textContent.trim()).join(' | ');
  const sub=model.total+' bàn · '+model.reserve+' dự phòng · '+(model.share?'SHARE':'PORTION')+' · '+model.pax+' khách/bàn · '+$('drink').value+' · '+$('duration').value+'\n'+summary;
  const p=page('SƠ ĐỒ PHÂN BỔ NHÂN SỰ',sub);
  const N=model.lanes.length+3,left=model.lanes.filter(l=>l.side===0).length;
  const bars=model.slots.filter(s=>s.kind==='bar').length;
  const widths=Array.from({length:N},(_,i)=>i===0?(bars>2?156:0):i===N-1?(bars>3?156:0):i===left+1?48:Math.max(155,Math.floor((W-2*M-48-(bars>2?156:0)-(bars>3?156:0))/model.lanes.length)));
  const starts=[0];widths.forEach(w=>starts.push(starts.at(-1)+w));
  const groups=Array.from({length:6},()=>[]);
  for(const el of hall.children){
    if(el.classList.contains('walk'))continue;
    const row=Number(el.style.gridRow.split('/')[0])-1;
    let [a,b]=el.style.gridColumn.split('/').map(Number);if(!b)b=a+1;
    if(!groups[row]||!a||a<1||b>N+1)continue;
    const w=starts[b-1]-starts[a-1]-6;if(w<30)continue;
    let blocks=el.classList.contains('lane')?Array.from(el.children).map(e=>blockFor(e)):
      el.classList.contains('sideextras')||el.classList.contains('barrail')?Array.from(el.children).map(e=>blockFor(e,'#eef4f8')):
      [blockFor(el,'#eef4f8')];
    blocks=blocks.filter(b=>b.lines.length);
    if(!blocks.length)continue;
    groups[row].push({x:starts[a-1],w,blocks,lane:el.classList.contains('lane'),horizontal:el.classList.contains('sideextras')});
  }
  // Same physical table row has equal height across all lanes.
  const laneHeights=[];
  for(const v of groups[1].filter(v=>v.lane))v.blocks.forEach((b,i)=>{laneHeights[i]=Math.max(laneHeights[i]||0,card(p.c,b.lines,0,0,v.w,b.fill,false));});
  function blockWidth(v){return v.horizontal?(v.w-4*(v.blocks.length-1))/v.blocks.length:v.w;}
  function blockHeight(v,b,i){return card(p.c,b.lines,0,0,blockWidth(v),b.fill,false,v.lane?laneHeights[i]:0)+4;}
  const heights=groups.map(g=>Math.max(0,...g.map(v=>v.horizontal?Math.max(...v.blocks.map((b,i)=>blockHeight(v,b,i))):v.blocks.reduce((h,b,i)=>h+blockHeight(v,b,i),0)))+6);
  const totalH=heights.reduce((a,b)=>a+b,0);
  const scale=Math.min((W-2*M)/starts.at(-1),(H-p.y-52)/totalH,1);
  p.c.save();p.c.translate(M+(W-2*M-starts.at(-1)*scale)/2,p.y);p.c.scale(scale,scale);
  let y=0;
  groups.forEach((g,i)=>{for(const v of g){let yy=y;const bw=blockWidth(v);
      v.blocks.forEach((b,i)=>{const hh=card(p.c,b.lines,v.x+(v.horizontal?i*(bw+4):0),yy,bw,b.fill,true,v.lane?laneHeights[i]:0,b.stroke);if(!v.horizontal)yy+=hh+4;});}
    if(i===1){const x=starts[left+1];const walkStyle=paint(hall.querySelector('.walk'),'#a71e36');box(p.c,x,y,42,heights[i]-6,walkStyle.fill,walkStyle.stroke);p.c.save();p.c.translate(x+9,y+12);p.c.rotate(Math.PI/2);text(p.c,'CATWALK · CỬA CHÍNH',0,0,heights[i]-24,17,true,walkStyle.color);p.c.restore();}y+=heights[i];});
  p.c.restore();
  // Add readable table roster for dense layouts.
  if(scale<0.64){
    const rows=model.lanes.flatMap(l=>l.cells.map(cell=>['Dãy '+l.number,cell.label+(cell.priority?' · ƯU TIÊN':''),cell.ids.map(id=>{const s=model.slots[id];return s?.p?s.p.name+' – '+(s.p.level||s.p.grade||s.p.type||''):'CHƯA CÓ NV';}).join('\n')]));
    return [p,...tablePages('CHI TIẾT NHÂN SỰ ĐỨNG BÀN','Bổ sung bản sơ đồ thu nhỏ',['Dãy','Bàn / cụm','Nhân sự'],[170,320,1110],rows),...tablePages('CHI TIẾT NHÂN SỰ HỖ TRỢ','Bổ sung bản sơ đồ thu nhỏ',['Vị trí','Nhân sự'],[650,950],[...model.slots.filter(s=>s.kind!=='service').map(s=>[s.label,s.p?.name||'CHƯA CÓ NV']),...(model.doorSlots||[]).map(s=>[s.label,s.p?.name||'CHƯA CÓ NV'])])];
  }
  return [p];
}
function tablePages(title,sub,head,widths,rows,cellPaint=()=>null){
  const pages=[];let p,y;const start=()=>{p=page(title,sub);pages.push(p);y=p.y;draw(head,40,true);};
  function draw(row,h,header=false,original=row){let x=M;row.forEach((v,i)=>{const st=header?null:cellPaint(original,i);box(p.c,x,y,widths[i],h,header?'#e1eaf0':st?.fill||'#fff',st?.stroke||LINE);text(p.c,v,x+8,y+8,widths[i]-16,header?20:21,header,st?.color||INK);x+=widths[i];});y+=h;}
  start();
  for(const row of rows){
    const h=Math.max(48,...row.map((v,i)=>wrap(p.c,v,widths[i]-16,21).length*26.46+16));
    if(y+h>H-52)start();
    // Exceptional long text continues onto additional rows; no clipping.
    if(h>H-y-52){const ls=row.map((v,i)=>wrap(p.c,v,widths[i]-16,21));let at=0,n=Math.max(...ls.map(x=>x.length));while(at<n){let k=Math.max(1,Math.floor((H-y-68)/26.46));let len=Math.min(k,n-at);draw(ls.map(x=>x.slice(at,at+len).join('\n')),len*26.46+16,false,row);at+=len;if(at<n)start();}}
    else draw(row,h);
  }
  return pages;
}
function guestPages(){
  if(!guest||guestInitializing)throw Error('Vui lòng chờ sơ đồ đếm khách sẵn sàng.');
  const ranks=guestReserveRanks(),kitchens=new Map(),share=[0,0],tot={m:0,c:0,done:0,dp:0,open:0};
  guest.n.forEach((n,i)=>{
    const k=guestKitchenOf(i),v=kitchens.get(k)||{m:0,c:0,share:0};
    kitchens.set(k,v);
    for(let j=0;j<n;j++){
      const t=guestCell(i,j);if(t.dp){tot.dp++;continue;}
      tot.open++;if(t.m!=null&&t.c!=null)tot.done++;
      v.m+=Number(t.m)||0;v.c+=Number(t.c)||0;tot.m+=Number(t.m)||0;tot.c+=Number(t.c)||0;
      if(Number(t.m)>5){v.share++;share[i<guest.left?0:1]++;}
    }
  });
  const f2=kitchens.get('F2')||{m:0,c:0,share:0},f3=kitchens.get('F3')||{m:0,c:0,share:0};
  const sub='MẶN '+tot.m+' · CHAY '+tot.c+' · TỔNG '+(tot.m+tot.c)+' · Đã đếm '+tot.done+'/'+tot.open+' · DP '+tot.dp+
    '\n'+[...kitchens].map(([k,v])=>k+': '+v.m+' mặn / '+v.c+' chay / '+v.share+' share').join(' | ')+
    '\nF2 + F3: '+(f2.m+f3.m)+' mặn · '+(f2.c+f3.c)+' chay · Tổng '+(f2.m+f3.m+f2.c+f3.c)+' · SHARE trái '+share[0]+' / phải '+share[1]+' / tổng '+(share[0]+share[1])+(!$('guestStale').hidden?'\n⚠ Layout đếm khách chưa khớp layout hiện tại.':'');
  const pages=[];
  for(let start=0;start<guest.n.length;start+=8){
    const end=Math.min(start+8,guest.n.length),max=Math.max(...guest.n.slice(start,end));
    for(let from=0;from<max;from+=8){
      const p=page('SƠ ĐỒ ĐẾM KHÁCH',sub+'\nDãy '+(start+1)+'–'+end+' · Bàn '+(from+1)+'–'+Math.min(max,from+8));pages.push(p);
      const gap=7,walk=start<guest.left&&guest.left<end?32:0,cw=(W-2*M-gap*(end-start-1)-walk)/(end-start),rh=Math.min(95,(H-p.y-95)/Math.min(8,max-from));
      if(rh<62)throw Error('Tên sự kiện hoặc tên bếp quá dài để tạo sơ đồ A4. Vui lòng rút gọn.');
      if(walk){const x=M+(guest.left-start)*(cw+gap)-gap/2;const walkStyle=paint(document.querySelector('#guestGrid .gwalk'),'#a71e36');box(p.c,x,p.y,walk,Math.min(H-p.y-52,43+Math.min(8,max-from)*rh),walkStyle.fill,walkStyle.stroke);p.c.save();p.c.translate(x+6,p.y+10);p.c.rotate(Math.PI/2);text(p.c,'CATWALK',0,0,180,15,true,walkStyle.color);p.c.restore();}
      for(let i=start;i<end;i++){
        const x=M+(i-start)*(cw+gap)+(i>=guest.left?walk:0);const headStyle=paint(document.querySelectorAll('#guestGrid .ghead')[i],'#dfe9ef');box(p.c,x,p.y,cw,38,headStyle.fill,headStyle.stroke);text(p.c,'Dãy '+(i+1)+' · '+guestKitchenOf(i),x+6,p.y+7,cw-12,18,true,headStyle.color);
        for(let j=from;j<Math.min(guest.n[i],from+8);j++){
          const t=guestCell(i,j),sum=(t.m||0)+(t.c||0),done=t.m!=null&&t.c!=null,y=p.y+43+(j-from)*rh;
          const cellStyle=paint($('gc'+i+'_'+j),t.dp?'#ddd':sum>=11?'#fff0a6':done?'#d1e9dc':'#fff');box(p.c,x,y,cw,rh-4,cellStyle.fill,cellStyle.stroke);
          const s=t.dp?'Bàn '+(j+1)+' · '+ranks.get(i+'_'+j):'Bàn '+(j+1)+' · '+(done?'Tổng '+sum:'Chưa đủ')+'\nMặn '+(t.m??'—')+' · Chay '+(t.c??'—')+(sum>=11?'\nCẢNH BÁO 11+ PAX':'');
          text(p.c,s,x+6,y+6,cw-12,Math.min(19,Math.max(13,(rh-10)/4)),true,cellStyle.color);
        }
      }
    }
  }
  return pages;
}
function checklistColor(row,i){
 if(i===2&&row[i]==='Chưa giao')return {fill:'#fff',color:'#b23b30'};
 if(i!==3)return null;
 const state=String(row[i]).split('\n')[0];
 return state==='Đã làm'?{fill:'#d0efdd',color:'#176441'}:state==='Không áp dụng'?{fill:'#e1e6ea',color:'#4e6474'}:{fill:'#fff0cc',color:'#865d05'};
}
// A compact, two-column 12-task form. Measure before drawing so no names
// or instructions are clipped; keep an 8pt-equivalent minimum print font.
function afterWorkLayout(c,rows,width,available){
 const gap=8,pad=10;
 const make=(r,size)=>{
  const blocks=[
   {value:r.title,size:size+2,bold:true,color:INK,gap:3},
   {value:r.timing,size,bold:true,color:'#805311',gap:3},
   {value:r.detail,size,bold:false,color:INK,gap:4},
   {value:'NV: '+r.names,size:size+1,bold:true,color:r.assigned?'#14563e':'#865d05',fill:r.assigned?'#e0f3ec':'#fff2ce',gap:0}
  ];
  for(const b of blocks)b.height=wrap(c,b.value,width-2*pad,b.size,b.bold).length*b.size*1.26;
  return {...r,blocks,height:2*pad+blocks.reduce((h,b)=>h+b.height+b.gap,0)};
 };
 for(let size=21;size>=16;size--){
  const all=rows.map(r=>make(r,size));
  const half=Math.ceil(all.length/2),columns=[all.slice(0,half),all.slice(half)];
  const heights=columns.map(col=>col.reduce((h,r)=>h+r.height,0)+gap*Math.max(0,col.length-1));
  if(Math.max(...heights)<=available)return {columns,heights,size,gap,pad};
 }
 return null;
}
function afterWorkPages(){
 const rows=AFTER_TASKS.map(t=>{
  const r=afterRow(t.id),[timing,...detail]=t.description.split('\n');
  return {title:t.title,timing,detail:detail.join(' · '),names:afterLabel(r,' · '),assigned:afterAssigned(r)};
 });
 const sub=rows.filter(r=>r.assigned).length+'/'+rows.length+' công việc đã phân công · Chỉ nhân viên nam / nữ';
 const title='PHÂN BỔ CÔNG VIỆC SAU TIỆC';
 const p=page(title,sub),gutter=12,w=(W-2*M-gutter)/2,available=H-55-p.y;
 const layout=afterWorkLayout(p.c,rows,w,available);
 if(!layout){
  p.canvas.width=1;p.canvas.height=1;
  return tablePages(title,sub,['Công việc','Nội dung / thời điểm','Nhân viên phụ trách'],[310,800,490],rows.map(r=>[r.title,r.timing+'\n'+r.detail,r.names]),(row,i)=>i===2?{fill:row[2]==='Chưa phân công'?'#fff2ce':'#e0f3ec'}:null);
 }
 const {columns,heights,gap,pad}=layout;
 for(let col=0;col<columns.length;col++){
  let y=p.y,x=M+col*(w+gutter);
  // Equalize the bottom edge of both columns by distributing unused height.
  const extra=Math.max(0,(Math.max(...heights)-heights[col])/Math.max(1,columns[col].length));
  for(const r of columns[col]){
   const h=r.height+extra;
   box(p.c,x,y,w,h,'#fff',LINE);
   let yy=y+pad;
   for(const b of r.blocks){
    if(b.fill){yy=y+h-pad-b.height;box(p.c,x+4,yy-3,w-8,b.height+6,b.fill,'#d3dfd8');}
    text(p.c,b.value,x+pad,yy,w-2*pad,b.size,b.bold,b.color);
    yy+=b.height+b.gap;
   }
   y+=h+gap;
  }
 }
 return [p];
}
function checklistPages(){
 const stats=checkStats(),sub='Đã làm '+stats.done+' · Không áp dụng '+stats.na+' · Chưa làm '+stats.pending+' · Chưa giao '+stats.unassigned+' · Tổng '+stats.total;
 return CHECK_PHASES.flatMap(phase=>tablePages('CHECKLIST · '+phase.title,sub,['Khu vực','Công việc','Incharge','Trạng thái / ghi nhận'],[150,710,300,440],checkTasks().filter(t=>t.phase===phase.id).map(t=>{const r=checkRow(t.id);return [t.zone,t.label,r.owner||'Chưa giao',checkStateText(r.status)+(r.resolvedBy?'\n'+r.resolvedBy+' · '+checkTime(r.resolvedAt):'')];}),checklistColor));
}
let prepared=null;
function close(){const modal=$('printCenter');if(modal.open)modal.close();document.body.classList.remove('print-report-open');$('printSheets').replaceChildren();if(prepared)URL.revokeObjectURL(prepared.url);prepared=null;}
function status(s){$('printStatus').textContent=s;}
function open(kind){
 close();
 try{
  const pages=kind==='staff'?planPages():kind==='guest'?guestPages():kind==='after'?afterWorkPages():checklistPages();
  pages.forEach((p,i)=>footer(p,i+1,pages.length));
  const sheets=$('printSheets'),images=[];
  for(const {canvas} of pages){
    const url=canvas.toDataURL('image/jpeg',.94);if(!url.startsWith('data:image/jpeg;base64,'))throw Error('Thiết bị không tạo được ảnh PDF.');
    const im=document.createElement('img');im.alt='Trang '+(images.length+1);im.src=url;sheets.append(im);
    images.push({width:canvas.width,height:canvas.height,data:Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0))});canvas.width=1;canvas.height=1;
  }
  const blob=jpegPDF(images),name=('WP_'+kind+'_'+($('event').value||'tiec')+'_'+($('date').value||'')).replace(/[\\/:*?"<>|]/g,'_').slice(0,150)+'.pdf';
  prepared={blob,name,url:URL.createObjectURL(blob)};
  const link=$('printDownload');link.href=prepared.url;link.download=name;
  $('printOpenFile').href=prepared.url;
  $('printTitle').textContent='Xem trước · '+pages.length+' trang A4 ngang';
  status(kind==='after'&&pages.length>1?'Danh sách quá dài để in rõ trên một trang A4. PDF được chia trang tự động, không cắt mất nội dung.':'Bản chụp tại thời điểm mở xem trước. Để cập nhật dữ liệu, đóng rồi mở lại.');
  document.body.classList.add('print-report-open');$('printCenter').showModal();
 }catch(e){close();alert(e.message||'Không tạo được bản in.');}
}
async function share(){
 if(!prepared)return;const file=new File([prepared.blob],prepared.name,{type:'application/pdf'});
 try{
  if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:prepared.name});}
  else status('Thiết bị không hỗ trợ chia sẻ file trực tiếp. Nhấn Tải PDF rồi chia sẻ từ Tệp/Downloads.');
 }catch(e){if(e.name!=='AbortError')status('Không thể chia sẻ trực tiếp. Bạn vẫn có thể tải PDF và chia sẻ từ Tệp.');}
}
if(typeof module!=='undefined')module.exports={jpegPDF,wrap,paint,parts,blockFor,card,checklistColor,afterWorkLayout};
if(typeof document!=='undefined'){
 window.wpPrintOpen=open;
 $('printClose').onclick=close;
 $('printCenter').addEventListener('cancel',e=>{e.preventDefault();close();});
 $('printShare').onclick=share;
 $('printNow').onclick=()=>{status('Nếu trình duyệt chặn in, hãy mở PDF bằng nút Mở PDF rồi chọn Chia sẻ → In.');try{window.print();}catch(e){status('Trình duyệt chặn in. Hãy tải hoặc mở PDF để in.');}};
}
})();
