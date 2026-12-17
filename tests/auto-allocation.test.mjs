import {countSlots,makeSlots,allocate,swap} from '../JS/auto-allocation-engine.mjs';
import assert from 'node:assert/strict';
const e=(tables,rows=0,menu='Portion',drinks=false)=>({id:'x',date:'2026-12-16',tables,rows,menu,drinks});
for(const [n,want] of [[10,5],[9,5]])assert.equal(countSlots(n,0).table,want);
assert.equal(countSlots(9,0,'Share').table,6);
assert.equal(countSlots(10,0,'Share').table,7);
assert.equal(countSlots(0,10,'Portion',true).drink,5);
assert.equal(countSlots(0,9,'Portion',true).drink,5);
assert.equal(makeSlots(e(9)).filter(x=>x.role==='Đứng bàn').at(-1).group,'Bàn 9–9');
const staff=[
  ...['M1','M2'].map(id=>({id,name:id,gender:'Nam',grade:'A',active:true})),
  ...['F1','F2'].map(id=>({id,name:id,gender:'Nữ',grade:'FULL',active:true})),
  ...Array.from({length:8},(_,i)=>({id:'C'+i,name:'C'+i,gender:'Nữ',grade:'C',active:true}))
];
const attendance=staff.map(s=>({employeeId:s.id,present:true}));
const input={event:e(10,4),staff,attendance};
const a=allocate(input),b=allocate(input);
assert.deepEqual(a,b,'deterministic allocation');
assert.equal(a.slots.filter(x=>x.role==='Lên món'&&!x.employeeId).length,0);
assert.equal(a.slots.filter(x=>x.role==='Đón khách'&&x.employeeId).length,0,'C cannot greet');
assert.equal(allocate({...input,attendance:[]}).missing,13); // 8 cửa + 5 bàn; chưa bật rượu nước
assert.equal(allocate({...input,event:e(10,4,'Portion',true),attendance:[]}).missing,15);
const locked=a.slots.map(x=>({...x}));locked[0].locked=true;
assert.equal(allocate({...input,previous:locked}).slots[0].employeeId,locked[0].employeeId);
const busy=allocate({...input,busy:[{employeeId:'M1',eventId:'other',start:'00:00',end:'23:59'}]});
assert.equal(busy.slots.filter(x=>x.role==='Làm lễ'&&x.employeeId).length,1);
console.log('Allocation tests passed');

const share=allocate({event:e(6,0,'Share'),staff:[{id:'F',name:'F',gender:'Nữ',grade:'C'}],attendance:[{employeeId:'F',present:true}]});
assert.equal(share.slots.filter(s=>s.role==='Đứng bàn'&&s.employeeId).length,1);
assert.equal(share.slots.filter(s=>s.role==='Đứng bàn'&&s.employeeId)[0].warning,'Chưa có người biết việc');
const invalid=allocate({event:e(2),staff:[{id:'F',name:'F',gender:'Nữ',grade:'UNKNOWN'}],attendance:[{employeeId:'F',present:true}]});
assert.equal(invalid.slots.filter(s=>s.employeeId).length,0);
const twoC=Array.from({length:2},(_,i)=>({id:'X'+i,name:'X'+i,gender:'Nữ',grade:'C'}));
const firstRound=allocate({event:e(6,0,'Share'),staff:twoC,attendance:twoC.map(s=>({employeeId:s.id,present:true}))});
assert.deepEqual(firstRound.slots.filter(s=>s.role==='Đứng bàn'&&s.employeeId).map(s=>s.group),['Bàn 1–3 #1','Bàn 4–6 #1']);
const otherDate=allocate({...input,busy:[{employeeId:'M1',eventId:'other',date:'2026-12-15',start:'00:00',end:'23:59'}]});
assert.equal(otherDate.slots.filter(s=>s.role==='Làm lễ'&&s.employeeId).length,2);
