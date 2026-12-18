/* CL check-in: read-only source, pure parsing and Google Sheets requests. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.CLData=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const SHEET_ID='1mNF7KsL1QlaBWVAi7hQVHxaA4z5iYlHIjo2cotwwP2A', GID=997637143;
  const BASE='https://sheets.googleapis.com/v4/spreadsheets/'+SHEET_ID;
  // Source: B date, C name, E gender, J phone, K rank, L hall, O shift.
  const clean=v=>String(v??'').trim().replace(/\s+/g,' ');
  const fold=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toUpperCase();
  const hallKey=v=>fold(v).replace(/[\s._-]+/g,'');
  function dateKey(v){
    const s=clean(v).replace(/^'+/,'');
    let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y,mo,d;
    if(m){[,y,mo,d]=m;}else{
      m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
      if(!m)return '';[,d,mo,y]=m;
    }
    const dt=new Date(Date.UTC(+y,+mo-1,+d));
    if(+y<1900||dt.getUTCFullYear()!==+y||dt.getUTCMonth()!==+mo-1||dt.getUTCDate()!==+d)return '';
    return [y,mo.padStart(2,'0'),d.padStart(2,'0')].join('-');
  }
  function gender(v){
    const x=fold(v);
    if(x==='NU'||x==='FEMALE'||x==='F')return 'Nữ';
    if(x==='NAM'||x==='MALE'||x==='M')return 'Nam';
    return clean(v)||'Chưa rõ';
  }
  function phone(v){
    const source=clean(v),digits=source.replace(/[\s().-]/g,'');
    let n=digits;
    if(/^\+84[1-9]\d{8}$/.test(n))n='0'+n.slice(3);
    else if(/^84[1-9]\d{8}$/.test(n))n='0'+n.slice(2);
    else if(/^[1-9]\d{8}$/.test(n))n='0'+n;
    return /^0\d{9,10}$/.test(n)?{display:n,href:'tel:'+n}:{display:source,href:''};
  }
  const shortName=name=>clean(name).split(' ').slice(-2).join(' ').normalize('NFC').toLocaleUpperCase('vi-VN');
  const rank=v=>clean(v).toUpperCase();
  const sexOrder=v=>v==='Nữ'?0:v==='Nam'?1:2;
  const rankOrder=v=>({A:0,B:1,C:2})[v]??3;
  function selectRows(cols,filters){
    const date=dateKey(filters.date),hall=hallKey(filters.hall),shift=fold(filters.shift);
    if(!date||!hall||!['SANG','CHIEU','DEM'].includes(shift))throw Error('Chọn đủ ngày, sảnh và ca hợp lệ.');
    const [dates,halls,shifts]=cols;
    return dates.flatMap((v,i)=>dateKey(v)===date&&hallKey(halls[i])===hall&&fold(shifts[i])===shift?[i+2]:[]);
  }
  function groupRows(rows){
    const groups=[];
    for(const r of rows){
      const last=groups[groups.length-1];
      if(last&&r===last[1]+1)last[1]=r;
      else groups.push([r,r]);
    }
    return groups;
  }
  function normalizeRows(raw){
    const seen=new Set(),out=[];
    for(const x of raw){
      const name=clean(x.name);if(!name)continue;
      const g=gender(x.gender),p=phone(x.phone),r=rank(x.rank);
      const row={name,gender:g,phone:p.display,tel:p.href,rank:r,short:shortName(name)+' - '+(r||'CHƯA HẠNG')};
      // Only collapse exact repeated entries; don't merge namesakes with different phone/rank.
      const key=JSON.stringify([fold(name),g,p.display,r]);
      if(seen.has(key))continue;
      seen.add(key);out.push(row);
    }
    return out.sort((a,b)=>sexOrder(a.gender)-sexOrder(b.gender)||rankOrder(a.rank)-rankOrder(b.rank));
  }
  function hallChoices(values){
    const seen=new Set(),out=[];
    for(const v of values){const s=clean(v),key=hallKey(s);if(s&&!seen.has(key)){seen.add(key);out.push(s);}}
    return out.sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
  }
  function apiError(status,body){
    const reason=(body?.error?.details||[]).map(x=>x.reason).join(' ')+' '+(body?.error?.errors||[]).map(x=>x.reason).join(' ');
    const msg=String(body?.error?.message||'');
    const e=new Error(status===401?'Phiên Google Sheet đã hết hạn. Bấm kết nối lại.':
      /SERVICE_DISABLED|accessNotConfigured/i.test(reason)||/has not been used|API.*disabled/i.test(msg)?'Google Sheets API chưa bật trong dự án Firebase vanhanhtiec. Báo chủ sở hữu bật API.':
      /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(reason)?'Chưa cấp quyền chỉ đọc Google Sheets. Bấm kết nối lại và đồng ý cấp quyền.':
      status===403?'Google từ chối đọc file. Kiểm tra quyền xem Sheet và tài khoản Google đang dùng.':
      status===404?'Không tìm thấy file Google Sheet hoặc tài khoản chưa được chia sẻ.':
      status===429?'Google Sheets đang giới hạn lượt truy cập. Hãy thử lại sau.':
      status>=500?'Google Sheets tạm thời không phản hồi. Hãy thử lại.':'Không đọc được Google Sheet (HTTP '+status+').');
    e.status=status;e.scope=/ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(reason);return e;
  }
  async function request(token,path,params,signal,fetcher=fetch){
    const u=new URL(BASE+path);for(const [k,v] of params)u.searchParams.append(k,v);
    let res;
    try{res=await fetcher(u.toString(),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});}
    catch(e){if(e?.name==='AbortError')throw e;throw Error('Không kết nối được Google Sheets. Kiểm tra mạng và thử lại.');}
    let data;
    try{data=await res.json();}catch(e){if(e?.name==='AbortError')throw e;throw Error('Google Sheets trả dữ liệu không hợp lệ.');}
    if(!res.ok)throw apiError(res.status,data);
    return data;
  }
  async function batch(token,title,ranges,signal,fetcher){
    const prefix="'"+title.replace(/'/g,"''")+"'!";
    const result=await request(token,'/values:batchGet',[
      ['majorDimension','COLUMNS'],['valueRenderOption','FORMATTED_VALUE'],...ranges.map(r=>['ranges',prefix+r])
    ],signal,fetcher);
    if(!Array.isArray(result.valueRanges)||result.valueRanges.length!==ranges.length)throw Error('Cấu trúc nguồn Sheet không đúng. Báo chủ sở hữu kiểm tra.');
    return result.valueRanges.map(r=>r.values||[]);
  }
  async function index(token,signal,fetcher){
    const meta=await request(token,'',[['fields','sheets(properties(sheetId,title))']],signal,fetcher);
    const sheet=meta.sheets?.find(s=>s.properties?.sheetId===GID)?.properties;
    if(!sheet?.title)throw Error('Không tìm thấy tab dữ liệu CL (gid '+GID+').');
    const data=await batch(token,sheet.title,['B2:B','L2:L','O2:O'],signal,fetcher);
    const cols=data.map(c=>c[0]||[]);
    // Explicit schema guard: if data exists but all date values are unparseable, don't silently show zero.
    if(cols[0].some(clean)&&!cols[0].some(dateKey))throw Error('Không nhận diện được cột B là ngày. Cần kiểm tra cấu trúc Sheet.');
    if(cols[2].some(clean)&&!cols[2].some(v=>['SANG','CHIEU','DEM'].includes(fold(v))))throw Error('Không nhận diện được cột O là ca. Cần kiểm tra cấu trúc Sheet.');
    return {title:sheet.title,cols,halls:hallChoices(cols[1])};
  }
  async function read(token,idx,filters,signal,fetcher){
    const groups=groupRows(selectRows(idx.cols,filters)),raw=[];
    // Fetch only matched rows, name, gender, phone, rank and revalidate criteria. No CCCD / timestamps / unrelated fields.
    for(let i=0;i<groups.length;i+=20){
      const pack=groups.slice(i,i+20);
      const ranges=pack.flatMap(([s,e])=>['B'+s+':C'+e,'E'+s+':E'+e,'J'+s+':L'+e,'O'+s+':O'+e]);
      const data=await batch(token,idx.title,ranges,signal,fetcher);
      for(let j=0;j<pack.length;j++){
        const [s,e]=pack[j], [datesNames,sex,info,shifts]=data.slice(j*4,j*4+4);
        // Check criteria again in the read: new check-ins or row moves may occur after index().
        for(let n=0;n<=e-s;n++){
          if(dateKey(datesNames[0]?.[n])!==dateKey(filters.date)||hallKey(info[2]?.[n])!==hallKey(filters.hall)||fold(shifts[0]?.[n])!==fold(filters.shift))continue;
          raw.push({name:datesNames[1]?.[n],gender:sex[0]?.[n],phone:info[0]?.[n],rank:info[1]?.[n]});
        }
      }
    }
    return normalizeRows(raw);
  }
  return {SHEET_ID,GID,clean,fold,hallKey,dateKey,gender,phone,shortName,normalizeRows,selectRows,groupRows,hallChoices,index,read};
});
