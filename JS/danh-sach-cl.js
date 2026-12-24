/* Per-event CL list. Data and OAuth token live only in this page's memory. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id), D=window.CLData;
  const defaults=['Felix 1','Felix 2','Felix 3','Nora 1','Nora 2','Nora 3','Outside','Castor','Papyrus','Foyer','Vow'];
  let token='',rows=[],ready=false,request=null,serial=0,busy=false,connected=false;
  const demo=()=>window.CL_DEMO===true;
  const filters=()=>({date:el('clDate').value,hall:el('clHall').value,shift:el('clShift').value});
  const status=(message,error=false)=>{el('clStatus').textContent=message;el('clStatus').classList.toggle('cl-error',error);};
  function setOptions(extra=[],selected=el('clHall').value){
    const all=new Map();
    for(const v of [...defaults,...extra])all.set(D.hallKey(v),v);
    const options=[...all.entries()].sort((a,b)=>a[1].localeCompare(b[1],'vi',{numeric:true}));
    const select=el('clHall');select.replaceChildren(new Option('Chọn sảnh',''));
    for(const [,v] of options)select.add(new Option(v,v));
    const match=options.find(([key])=>key===D.hallKey(selected));
    select.value=match?match[1]:'';
  }
  function buttons(){
    el('clConnect').disabled=busy;
    el('clFind').disabled=busy;
    el('clConnect').textContent=demo()?'Nạp sảnh mẫu':connected?'Đã kết nối · Làm mới sảnh':'Kết nối Google Sheet';
    el('clFind').textContent=busy?'Đang xử lý…':'Lấy danh sách CL';
    const female=rows.filter(r=>r.gender==='Nữ'),male=rows.filter(r=>r.gender==='Nam');
    el('clCopyFemale').disabled=!female.length||busy;el('clCopyMale').disabled=!male.length||busy;
    el('clCopyAll').disabled=!rows.length||busy;
  }
  function render(){
    const tbody=el('clRows');tbody.replaceChildren();
    for(const [i,r] of rows.entries()){
      const tr=document.createElement('tr');
      for(const val of [i+1,r.name,r.phone||'—',r.gender,r.short]){
        const td=document.createElement('td');td.textContent=val;tr.append(td);
      }
      if(r.tel&&!demo()){
        const a=document.createElement('a');a.href=r.tel;a.textContent=r.phone;a.setAttribute('aria-label','Gọi '+r.name+' '+r.phone);tr.children[2].replaceChildren(a);
      }
      tr.dataset.rank=r.rank;tr.dataset.gender=r.gender;tbody.append(tr);
    }
    const n=rows.filter(r=>r.gender==='Nữ').length,m=rows.filter(r=>r.gender==='Nam').length;
    el('clTotal').textContent=rows.length;el('clFemale').textContent=n;el('clMale').textContent=m;
    el('clOther').textContent=rows.length-n-m;
    el('clOtherWrap').hidden=rows.length===n+m;
    el('clResults').hidden=!rows.length;
    el('clCopyText').value='';el('clCopyFallback').hidden=true;
    buttons();
  }
  function cancel(){
    serial++;request?.abort();request=null;busy=false;
  }
  function clear(){rows=[];render();}
  function reset(forget=false){
    cancel();ready=false;clear();
    if(forget){token='';connected=false;}
    setOptions();
    el('clDate').value='';el('clShift').value='';el('clHall').value='';
    status('Chọn ngày, sảnh và ca để lấy danh sách CL.');
    buttons();
  }
  function open(){
    if(!ready){
      ready=true;
      el('clDate').value=D.dateKey(el('date')?.value)||'';
      setOptions([],el('venue')?.value||'');
      el('clShift').value='';
      status(demo()?'Dữ liệu minh họa, không đọc Google Sheet thật.':'Chọn ngày, sảnh và ca để lấy danh sách. Lần đầu cần cấp quyền chỉ đọc Google Sheets.');
    }
    buttons();
  }
  async function authorize(){
    if(!window.clGetGoogleToken)throw Error('Chưa đăng nhập WP SMART F&B.');
    const t=await window.clGetGoogleToken();
    if(!t)throw Error('Google chưa cấp quyền đọc Sheet.');
    return t;
  }
  function sourceDemo(){
    return [
      {name:'Nguyễn Minh Anh',gender:'Nữ',rank:'C',phone:'09••••••••'},
      {name:'Trần Ngọc Linh',gender:'Nữ',rank:'A',phone:'09••••••••'},
      {name:'Lê Khánh Vy',gender:'Nữ',rank:'B',phone:'09••••••••'},
      {name:'Phạm Quốc Huy',gender:'Nam',rank:'B',phone:'09••••••••'},
      {name:'Võ Đức Minh',gender:'Nam',rank:'A',phone:'09••••••••'},
      {name:'Đỗ Hoàng Nam',gender:'Nam',rank:'C',phone:'09••••••••'}
    ];
  }
  async function run(onlyConnect){
    if(busy)return;
    const f=filters();
    if(!onlyConnect&&(!D.dateKey(f.date)||!f.hall||!f.shift))return status('Bạn cần chọn đủ ngày, sảnh và ca.',true);
    cancel();clear();busy=true;
    const id=serial,controller=new AbortController();request=controller;
    buttons();status('Đang kết nối Google Sheet…');
    const fresh=()=>id===serial&&!controller.signal.aborted;
    try{
      if(demo()){
        connected=true;setOptions(defaults,f.hall);
        if(!onlyConnect){rows=D.normalizeRows(f.date==='2026-12-18'&&D.hallKey(f.hall)==='FELIX1'&&D.fold(f.shift)==='CHIEU'?sourceDemo():[]);render();status(rows.length?'Dữ liệu minh họa · '+rows.length+' nhân sự mẫu.':'Không có dữ liệu mẫu cho lựa chọn này. Thử 18.12.2026 · Felix 1 · Chiều.');}
        else status('Đã nạp các sảnh mẫu.');
        return;
      }
      if(typeof window.clAccessAllowed!=='function'||!window.clAccessAllowed())throw Error('Bạn không còn quyền ở tiệc này.');
      if(!token){
        const t=await authorize();if(!fresh())return;token=t;
      }
      const idx=await D.index(token,controller.signal);
      if(!fresh())return;
      connected=true;setOptions(idx.halls,f.hall);
      if(onlyConnect){status('Đã kết nối Google Sheet. Chọn ngày, sảnh, ca và bấm lấy danh sách.');return;}
      const result=await D.read(token,idx,f,controller.signal);
      if(!fresh())return;
      if(!window.clAccessAllowed())throw Error('Bạn không còn quyền ở tiệc này.');
      rows=result;render();
      const date=f.date.split('-').reverse().join('.');
      status(result.length?'Đã lấy '+result.length+' CL · '+date+' · '+f.hall+' · '+f.shift+'.':'Không có CL khớp '+date+' · '+f.hall+' · '+f.shift+'. Kiểm tra ngày và sảnh trong Google Sheet.');
    }catch(e){
      if(!fresh())return;
      if(e.status===401||e.status===403||e.scope){token='';connected=false;window.clForgetGoogleToken?.();}
      const msg={
        'auth/popup-blocked':'Trình duyệt chặn cửa sổ Google. Mở web bằng Safari hoặc Chrome, cho phép cửa sổ bật lên rồi thử lại.',
        'auth/popup-closed-by-user':'Bạn đã đóng cửa sổ Google. Bấm kết nối lại.',
        'auth/cancelled-popup-request':'Đã hủy kết nối Google. Bấm lại để kết nối.',
        'auth/user-mismatch':'Hãy cấp quyền bằng chính tài khoản Google đang đăng nhập WP SMART F&B.',
        'auth/network-request-failed':'Mất kết nối mạng. Hãy thử lại.'
      }[e.code]||e.message||'Không kết nối được Google Sheet.';
      status(msg,true);
    }finally{
      if(fresh()){busy=false;request=null;buttons();}
    }
  }
  async function copy(group){
    const list=rows.filter(r=>!group||r.gender===group).map(r=>r.short).join('\n');
    if(!list)return;
    const id=serial;
    try{
      if(!navigator.clipboard?.writeText)throw Error('clipboard');
      await navigator.clipboard.writeText(list);
      if(id===serial)status('Đã sao chép '+list.split('\n').length+' tên - hạng. Dán vào danh sách nhân sự tương ứng.');
    }catch(e){
      if(id!==serial)return;
      el('clCopyFallback').hidden=false;el('clCopyText').value=list;el('clCopyText').focus();el('clCopyText').select();
      status('Hãy nhấn giữ để sao chép danh sách trong ô bên dưới.');
    }
  }
  el('clForm').addEventListener('submit',e=>{e.preventDefault();run(false);});
  el('clConnect').addEventListener('click',()=>run(true));
  el('clCopyFemale').addEventListener('click',()=>copy('Nữ'));
  el('clCopyMale').addEventListener('click',()=>copy('Nam'));
  el('clCopyAll').addEventListener('click',()=>copy(''));
  for(const id of ['clDate','clHall','clShift'])el(id).addEventListener('change',()=>{
    cancel();clear();status('Bấm lấy danh sách CL để cập nhật kết quả theo lựa chọn mới.');
  });
  window.clOpen=open;window.clReset=reset;
  reset(true);
})();
