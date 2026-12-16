/* Pure guest-count domain logic; shared by UI, transactions and tests. */
(function(root){
  const keys = g => g.n.flatMap((n,i)=>Array.from({length:n},(_,j)=>`${i}_${j}`));
  const cell = (g,key) => ({m:null,c:null,dp:false,v:0,...g.t[key]});
  const compatible = (g,sides) => !!g && g.left===sides[0].length && g.n.join()===sides.flat().join();
  function totals(g){
    const out={m:0,c:0,done:0,open:0,dp:0,kitchens:{F2:{m:0,c:0,done:0,open:0,dp:0},F3:{m:0,c:0,done:0,open:0,dp:0}}};
    if(!g)return out;
    for(const key of keys(g)){
      const i=Number(key.split('_')[0]), k=g.k[i]||(i<g.left?'F3':'F2'), t=cell(g,key);
      const bucket=out.kitchens[k]||(out.kitchens[k]={m:0,c:0,done:0,open:0,dp:0});
      for(const x of [out,bucket]){
        if(t.dp){x.dp++;continue;}
        x.open++; if(t.m!==null&&t.c!==null)x.done++;
        x.m+=t.m??0;x.c+=t.c??0;
      }
    }return out;
  }
  function validateCell(next){
    if(typeof next.dp!=='boolean'||!['m','c'].every(k=>next[k]===null||Number.isInteger(next[k])&&next[k]>=0&&next[k]<=999))throw Error('Số khách phải là số nguyên từ 0 đến 999 hoặc bỏ trống.');
  }
  function change(g,key,expected,patch){
    if(!keys(g).includes(key))throw Error('Bàn không tồn tại.');
    const old=cell(g,key);if(old.v!==expected)throw Error('VERSION_CONFLICT: Bàn đã được người khác cập nhật.');
    const next={...old,...patch,v:old.v+1};validateCell(next);
    if(old.dp&&next.dp&&(old.m!==next.m||old.c!==next.c))throw Error('Hãy mở bàn dự phòng trước khi nhập khách.');
    return next;
  }
  function allowed(d,email,isMain,key){return isMain || !d.guestAccessConfigured || d.guestLeader===email || (d.guestAccess?.[email]||[]).includes(key);}
  root.WPGuest={keys,cell,compatible,totals,change,allowed,validateCell};
})(typeof module==='object' ? module.exports : window);
