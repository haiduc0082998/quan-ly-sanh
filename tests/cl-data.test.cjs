const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../JS/cl-data.js');
test('CL date text, apostrophe, dots and invalid dates',()=>{
  assert.equal(D.dateKey("'18.12.2026"),'2026-12-18');
  assert.equal(D.dateKey('18/12/2026'),'2026-12-18');
  assert.equal(D.dateKey('2026-12-18'),'2026-12-18');
  assert.equal(D.dateKey('31.02.2026'),'');
  assert.equal(D.dateKey('18.12.26'),'');
});
test('CL filter matches all three, exact hall not Felix 10, row numbers start at 2',()=>{
  const c=[["'18.12.2026",'18.12.2026','18.12.2026','19.12.2026','18.12.2026','18.12.2026'],
    ['FELIX 1','FELIX 10','felix 1','FELIX 1','NORA 1','FELIX1'],
    ['CHIỀU','CHIỀU','SÁNG','CHIỀU','CHIỀU','chiều']];
  assert.deepEqual(D.selectRows(c,{date:'2026-12-18',hall:'Felix 1',shift:'Chiều'}),[2,7]);
  assert.throws(()=>D.selectRows(c,{date:'2026-12-18',hall:'Felix 1',shift:''}));
});
test('CL filters shift and normalizes accent, case and surrounding spaces',()=>{
  const c=[['19.12.2026','19.12.2026'],[' NORA 3 ','NORA 3'],[' đêm ','SÁNG']];
  assert.deepEqual(D.selectRows(c,{date:'2026-12-19',hall:'Nora 3',shift:'Đêm'}),[2]);
});
test('CL phone preserves leading zero, recovers numeric and international VN format',()=>{
  assert.deepEqual(D.phone('0932342052'),{display:'0932342052',href:'tel:0932342052'});
  assert.equal(D.phone(932342052).display,'0932342052');
  assert.equal(D.phone('+84 932 342 052').href,'tel:0932342052');
  assert.equal(D.phone('javascript:alert(1)').href,'');
  assert.equal(D.phone('').href,'');
});
test('CL short name uppercases last two words while preserving accents and spaces',()=>{
  assert.equal(D.shortName(' Trần  Văn Tâm '),'VĂN TÂM');
  assert.equal(D.shortName('Tâm'),'TÂM');
  assert.equal(D.shortName('Nguyễn Thị Đỗ Mỹ'),'ĐỖ MỸ');
  assert.equal(D.shortName('Lê ngọc ánh'.normalize('NFD')),'NGỌC ÁNH');
});
test('CL sort women first A B C, men A B C, other grades last and stable',()=>{
  const input=[['M C','nam','C'],['N B','NỮ','B'],['N X','nữ','SV'],['M A','NAM','A'],['N A','Nữ','A'],['M B','Nam','B'],['N C','NU','C'],['N A2','Nữ','A']];
  const sorted=D.normalizeRows(input.map(([name,gender,rank])=>({name,gender,rank})));
  assert.deepEqual(sorted.map(r=>r.name),['N A','N A2','N B','N C','N X','M A','M B','M C']);
  assert.equal(sorted[0].short,'N A - A');
});
test('CL dedupe exact entries, preserve namesakes with distinct phones',()=>{
  const x={name:'Trần Văn Tâm',gender:'Nam',rank:'A',phone:'0932342052'};
  assert.equal(D.normalizeRows([x,{...x}, {...x,phone:'0932342053'}, {name:''}]).length,2);
});
test('CL group only contiguous matching rows; hall choices dynamic',()=>{
  assert.deepEqual(D.groupRows([2,3,7,8,9,12]),[[2,3],[7,9],[12,12]]);
  assert.deepEqual(D.hallChoices(['FELIX 1','Felix1','NORA 3','', 'Outside']),['FELIX 1','NORA 3','Outside']);
});
test('CL API uses exact GID, read-only GET headers, only requested columns and rows',async()=>{
  const requests=[];
  const fetcher=async(url,opts)=>{
    let u=new URL(url);requests.push([u,opts]);let data;
    if(!u.pathname.endsWith('batchGet'))data={sheets:[{properties:{sheetId:1,title:'Wrong'}},{properties:{sheetId:D.GID,title:"4. THÔNG TIN CL"}}]};
    else if(requests.length===2)data={valueRanges:[{values:[["'18.12.2026",'18.12.2026','18.12.2026']]},{values:[['FELIX 1','NORA 2','FELIX 1']]},{values:[['CHIỀU','CHIỀU','CHIỀU']]}]};
    else data={valueRanges:[{values:[['18.12.2026'],['TRẦN VĂN TÂM']]},{values:[['NAM']]},{values:[['0932342052'],['A'],['FELIX 1']]},{values:[['CHIỀU']]},{values:[['18.12.2026'],['LÊ MINH ANH']]},{values:[['NỮ']]},{values:[['0900000001'],['B'],['FELIX 1']]},{values:[['CHIỀU']]}]};
    return {ok:true,json:async()=>data};
  };
  const ix=await D.index('mock-token',undefined,fetcher);
  const out=await D.read('mock-token',ix,{date:'2026-12-18',hall:'Felix 1',shift:'Chiều'},undefined,fetcher);
  assert.deepEqual(out.map(r=>r.name),['LÊ MINH ANH','TRẦN VĂN TÂM']);
  assert.equal(out[1].tel,'tel:0932342052');
  assert.deepEqual(requests[1][0].searchParams.getAll('ranges'),["'4. THÔNG TIN CL'!B2:B","'4. THÔNG TIN CL'!L2:L","'4. THÔNG TIN CL'!O2:O"]);
  assert.deepEqual(requests[2][0].searchParams.getAll('ranges'),['B2:C2','E2:E2','J2:L2','O2:O2','B4:C4','E4:E4','J4:L4','O4:O4'].map(x=>"'4. THÔNG TIN CL'!"+x));
  assert.ok(requests.every(([u,o])=>!u.toString().includes('mock-token')&&o.headers.Authorization==='Bearer mock-token'&&!o.method));
});
test('CL empty result makes no personnel request',async()=>{
  const out=await D.read('token',{title:'Sheet',cols:[['18.12.2026'],['FELIX 1'],['SÁNG']]},{date:'2026-12-18',hall:'Felix 1',shift:'Chiều'},undefined,()=>{throw Error('no request expected');});
  assert.deepEqual(out,[]);
});
test('CL API disabled and permission errors are not empty list',async()=>{
  for(const [status,reason,expected] of [[403,'SERVICE_DISABLED',/API chưa bật/],[401,'',/hết hạn/],[403,'ACCESS_TOKEN_SCOPE_INSUFFICIENT',/cấp quyền/],[403,'',/từ chối/]]){
    await assert.rejects(D.index('mock',undefined,async()=>({ok:false,status,json:async()=>({error:{details:[{reason}]}})})),expected);
  }
});
test('CL invalid sheet structure fails clearly',async()=>{
  await assert.rejects(D.index('mock',undefined,async()=>({ok:true,json:async()=>({sheets:[{properties:{sheetId:0,title:'wrong'}}]})})),/Không tìm thấy tab/);
});

test('CL revalidates changed row criteria when source changes between index and read',async()=>{
  const idx={title:'Sheet',cols:[['18.12.2026'],['FELIX 1'],['CHIỀU']]};
  const out=await D.read('mock',idx,{date:'2026-12-18',hall:'Felix 1',shift:'Chiều'},undefined,async()=>({ok:true,json:async()=>({valueRanges:[{values:[['18.12.2026'],['WRONG PERSON']]},{values:[['NỮ']]},{values:[['0932342052'],['A'],['NORA 1']]},{values:[['CHIỀU']]}]})}));
  assert.deepEqual(out,[]);
});

test('CL uppercase short name and grade are identical for display and copy, preserving source name',()=>{
  const rows=D.normalizeRows([{name:'Trần Văn Tâm',gender:'Nam',rank:'a'},{name:'Lê Thị Ánh',gender:'Nữ',rank:'b'},{name:'Phạm Đỗ Minh',gender:'Nam'}]);
  assert.deepEqual(rows.map(r=>r.name),['Lê Thị Ánh','Trần Văn Tâm','Phạm Đỗ Minh']);
  assert.deepEqual(rows.map(r=>r.short),['THỊ ÁNH - B','VĂN TÂM - A','ĐỖ MINH - CHƯA HẠNG']);
});
