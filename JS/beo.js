// V22.0 — private BEO PDF, one current revision per event.
const BEO_MAX=5*1024*1024,BEO_CHUNK=768*1024;
function beoPDF(bytes){
  return bytes instanceof Uint8Array&&bytes.length>8&&
    bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
}
function beoValidMeta(m){
  return !!m&&typeof m.rev==='string'&&/^[a-zA-Z0-9-]{16,64}$/.test(m.rev)&&
    typeof m.name==='string'&&m.name.length>4&&m.name.length<=200&&/\.pdf$/i.test(m.name)&&
    Number.isInteger(m.size)&&m.size>0&&m.size<=BEO_MAX&&
    Number.isInteger(m.chunks)&&m.chunks===Math.ceil(m.size/BEO_CHUNK)&&
    typeof m.sha256==='string'&&/^[a-f0-9]{64}$/.test(m.sha256);
}
async function beoHash(bytes){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
function beoPieces(bytes){
  if(!beoPDF(bytes)||bytes.length>BEO_MAX)throw Error('Chỉ nhận PDF hợp lệ, tối đa 5 MB.');
  const a=[];for(let i=0;i<bytes.length;i+=BEO_CHUNK)a.push(bytes.slice(i,i+BEO_CHUNK));return a;
}
async function beoPrepare(file){
  if(!file||!file.size||file.size>BEO_MAX||!/\.pdf$/i.test(file.name))throw Error('Chọn file PDF, dung lượng tối đa 5 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const chunks=beoPieces(bytes);
  const name=(file.name.replace(/[\x00-\x1f\x7f]/g,'').trim().replace(/\.pdf$/i,'').slice(0,196)||'BEO')+'.pdf';
  const meta={rev:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),name,size:bytes.length,chunks:chunks.length,sha256:await beoHash(bytes)};
  if(!beoValidMeta(meta))throw Error('Thông tin PDF không hợp lệ.');
  return {meta,chunks};
}
async function beoJoin(meta,parts){
  if(!beoValidMeta(meta)||parts.length!==meta.chunks)throw Error('Tệp BEO chưa đầy đủ. Hãy mở lại.');
  const data=new Uint8Array(meta.size);
  let at=0;
  for(let i=0;i<parts.length;i++){
    const p=parts[i],expected=Math.min(BEO_CHUNK,meta.size-at);
    if(!(p instanceof Uint8Array)||p.length!==expected)throw Error('Tệp BEO không đầy đủ. Hãy mở lại.');
    data.set(p,at);at+=p.length;
  }
  if(!beoPDF(data)||await beoHash(data)!==meta.sha256)throw Error('Tệp BEO không toàn vẹn. Hãy mở lại.');
  return data;
}
function beoSize(n){return n<1024*1024?Math.max(1,Math.round(n/1024))+' KB':(n/1024/1024).toFixed(1)+' MB';}
let beoMeta=null,beoGeneration=0,beoBusy=false,beoViewEpoch=0,beoPageEpoch=0;
let beoLoading=null,beoDoc=null,beoURL='',beoPage=1,beoZoom=1,beoPageTask=null;
const beoEl=id=>typeof document!=='undefined'?document.getElementById(id):null;
function beoMsg(message,error=false){
  const e=beoEl('beoStatus');if(e){e.textContent=message;e.classList.toggle('beo-error',error);}
}
function beoViewerMsg(message){const e=beoEl('beoViewerStatus');if(e)e.textContent=message;}
function beoError(e){
  if(e?.code==='permission-denied')return 'Chưa có quyền lưu/xem BEO. Kiểm tra Firestore Rules V22.0 và quyền sảnh.';
  if(e?.code==='unavailable'||typeof navigator!=='undefined'&&!navigator.onLine)return 'Mất kết nối. Vui lòng thử lại khi có mạng.';
  return e?.message||'Không thể xử lý BEO. Vui lòng thử lại.';
}
function beoRender(){
  if(!beoEl('beoTab'))return;
  const edit=window.beoCanEdit?.()===true;
  beoEl('beoUpload').hidden=!edit;beoEl('beoUpload').disabled=beoBusy;
  beoEl('beoUpload').textContent=beoMeta?'Thay BEO PDF':'Tải lên BEO PDF';
  beoEl('beoFileName').textContent=beoMeta?.name||'Chưa có BEO';
  beoEl('beoFileDetail').textContent=beoMeta?'PDF · '+beoSize(beoMeta.size)+(beoMeta.uploadedBy?' · '+beoMeta.uploadedBy:''):'Tải file PDF để các thành viên cùng xem.';
  beoEl('beoEmpty').hidden=!!beoMeta;
  beoEl('beoOpen').hidden=!beoMeta;beoEl('beoOpen').disabled=beoBusy;
  const tab=beoEl('tabBEO');if(tab)tab.classList.toggle('beo-ready',!!beoMeta);
}
function beoApply(raw){
  const m=beoValidMeta(raw)?raw:null;
  if(beoMeta?.rev!==m?.rev&&beoEl('beoViewer')?.open){
    beoCloseViewer();beoMsg('BEO vừa được cập nhật. Nhấn xem để mở bản mới.');
  }
  beoMeta=m;beoRender();
}
function beoReset(){
  beoGeneration++;beoBusy=false;beoMeta=null;beoCloseViewer();
  if(beoEl('beoFile'))beoEl('beoFile').value='';
  beoMsg('');beoRender();
}
async function beoUploadChosen(file){
  if(!file||beoBusy||window.beoCanEdit?.()!==true)return;
  if(beoMeta&&!confirm('Thay BEO hiện tại bằng file mới? Các thành viên sẽ xem bản mới sau khi lưu thành công.'))return;
  const generation=beoGeneration,expectedRev=beoMeta?.rev||null;
  beoBusy=true;beoRender();beoMsg('Đang kiểm tra PDF…');
  try{
    const prepared=await beoPrepare(file);
    if(generation!==beoGeneration||window.beoCanEdit?.()!==true)return;
    beoMsg('Đang lưu BEO. Vui lòng đợi…');
    const saved=await window.beoSave(prepared,expectedRev);
    if(generation!==beoGeneration)return;
    beoApply(saved);beoMsg('Đã lưu. Thành viên có quyền vào tiệc có thể xem ngay.');
  }catch(e){if(generation===beoGeneration)beoMsg(beoError(e),true);}
  finally{if(generation===beoGeneration){beoBusy=false;beoRender();}}
}
function beoCloseViewer(){
  beoViewEpoch++;beoPageEpoch++;
  try{beoPageTask?.cancel();}catch{}beoPageTask=null;
  if(beoLoading){try{Promise.resolve(beoLoading.destroy()).catch(()=>{});}catch{}}beoLoading=null;beoDoc=null;
  if(beoURL){URL.revokeObjectURL(beoURL);beoURL='';}
  const viewer=beoEl('beoViewer');
  if(viewer?.open)viewer.close();
  const canvas=beoEl('beoCanvas');if(canvas)canvas.replaceChildren();
  const native=beoEl('beoNative');if(native){native.hidden=true;native.removeAttribute('href');}
}
function beoPageControls(){
  const count=beoDoc?.numPages||0;
  beoEl('beoPrev').disabled=!count||beoPage<=1;
  beoEl('beoNext').disabled=!count||beoPage>=count;
  beoEl('beoPageNum').textContent=count?'Trang '+beoPage+'/'+count:'Đang mở…';
  beoEl('beoZoomOut').disabled=!count||beoZoom<=.75;
  beoEl('beoZoomIn').disabled=!count||beoZoom>=2.5;
  beoEl('beoFit').disabled=!count;
}
async function beoDrawPage(){
  if(!beoDoc)return;
  const doc=beoDoc,viewEpoch=beoViewEpoch,pageEpoch=++beoPageEpoch,pageNumber=beoPage,zoom=beoZoom;
  try{beoPageTask?.cancel();}catch{}beoPageTask=null;
  beoPageControls();beoViewerMsg('Đang hiển thị trang '+pageNumber+'…');
  try{
    const page=await doc.getPage(pageNumber);
    if(viewEpoch!==beoViewEpoch||pageEpoch!==beoPageEpoch)return;
    const base=page.getViewport({scale:1}),pane=beoEl('beoCanvas');
    const width=Math.max(220,pane.clientWidth-20),scale=width/base.width*zoom;
    const view=page.getViewport({scale});
    const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(10000000/(view.width*view.height)),4096/Math.max(view.width,view.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(view.width*ratio));canvas.height=Math.max(1,Math.floor(view.height*ratio));
    canvas.style.width=view.width+'px';canvas.style.height=view.height+'px';
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','BEO trang '+pageNumber+' trên '+doc.numPages);
    const task=page.render({canvasContext:canvas.getContext('2d'),viewport:view,transform:[ratio,0,0,ratio,0,0]});
    beoPageTask=task;await task.promise;
    if(viewEpoch!==beoViewEpoch||pageEpoch!==beoPageEpoch)return;
    pane.replaceChildren(canvas);pane.scrollTop=0;beoViewerMsg('');
    beoPageTask=null;
  }catch(e){if(viewEpoch===beoViewEpoch&&pageEpoch===beoPageEpoch)beoViewerMsg('Không thể hiển thị trang. Dùng Mở PDF trực tiếp hoặc thử lại.');}
}
async function beoOpenViewer(){
  if(!beoMeta||beoBusy||window.beoCanRead?.()!==true)return;
  const meta=beoMeta,generation=beoGeneration;
  beoCloseViewer();const epoch=beoViewEpoch;
  const viewer=beoEl('beoViewer');beoEl('beoViewerTitle').textContent=meta.name;
  beoPage=1;beoZoom=1;beoPageControls();viewer.showModal();beoViewerMsg('Đang mở BEO…');
  try{
    const data=await window.beoLoad(meta);
    if(epoch!==beoViewEpoch||generation!==beoGeneration)return;
    beoURL=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
    const native=beoEl('beoNative');native.href=beoURL;native.hidden=false;
    // PDF.js is served from our GitHub Pages artifact; no PDF data is sent to another site.
    const base=new URL('./vendor/pdfjs/',document.baseURI);
    const pdf=await import(new URL('legacy/build/pdf.min.mjs',base).href);
    if(epoch!==beoViewEpoch)return;
    pdf.GlobalWorkerOptions.workerSrc=new URL('legacy/build/pdf.worker.min.mjs',base).href;
    const task=pdf.getDocument({data:data.slice(),cMapUrl:new URL('cmaps/',base).href,cMapPacked:true,
      standardFontDataUrl:new URL('standard_fonts/',base).href,wasmUrl:new URL('wasm/',base).href,iccUrl:new URL('iccs/',base).href,isEvalSupported:false});
    beoLoading=task;const doc=await task.promise;
    if(epoch!==beoViewEpoch){doc.destroy().catch(()=>{});return;}
    beoDoc=doc;beoPageControls();await beoDrawPage();
  }catch(e){
    if(epoch===beoViewEpoch)beoViewerMsg(beoURL?'Trình xem tích hợp chưa mở được. Nhấn Mở PDF trực tiếp để xem trong trình duyệt.':beoError(e));
  }
}
if(typeof document!=='undefined'&&beoEl('beoUpload')){
  beoEl('beoUpload').onclick=()=>beoEl('beoFile').click();
  beoEl('beoFile').onchange=e=>{const f=e.target.files?.[0];e.target.value='';beoUploadChosen(f);};
  beoEl('beoOpen').onclick=beoOpenViewer;
  beoEl('beoClose').onclick=beoCloseViewer;
  beoEl('beoViewer').addEventListener('cancel',e=>{e.preventDefault();beoCloseViewer();});
  beoEl('beoPrev').onclick=()=>{if(beoPage>1){beoPage--;beoDrawPage();}};
  beoEl('beoNext').onclick=()=>{if(beoDoc&&beoPage<beoDoc.numPages){beoPage++;beoDrawPage();}};
  beoEl('beoZoomIn').onclick=()=>{beoZoom=Math.min(2.5,beoZoom+.25);beoDrawPage();};
  beoEl('beoZoomOut').onclick=()=>{beoZoom=Math.max(.75,beoZoom-.25);beoDrawPage();};
  beoEl('beoFit').onclick=()=>{beoZoom=1;beoDrawPage();};
}
if(typeof module!=='undefined')module.exports={BEO_MAX,BEO_CHUNK,beoPDF,beoValidMeta,beoHash,beoPieces,beoPrepare,beoJoin};
