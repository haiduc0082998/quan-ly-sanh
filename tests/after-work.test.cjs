const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {AFTER_TASKS,afterRoster,afterRow,afterNext,afterAssigned,afterLabel,afterPersonSex}=require('../JS/after-work.js');
test('12 unique tasks, TRẢ HOA defaults to ALL and remains overridable',()=>{
 assert.equal(AFTER_TASKS.length,12);assert.equal(new Set(AFTER_TASKS.map(t=>t.id)).size,12);
 assert.equal(AFTER_TASKS.filter(t=>t.all).length,1);
 assert.equal(afterRow('tra_hoa').all,true);assert.equal(afterRow('quet_ban').all,false);
 assert.equal(afterRow('tra_hoa',{tra_hoa:{all:false,people:[]}}).all,false);
});
test('roster uses real party names, normalizes grades, deduplicates and sorts',()=>{
 const p=afterRoster({femaleStaff:'Ngọc Anh - A\nMai - Fulltime\nDung - C\nLỗi',maleStaff:'Huy - B\nNam - 5H',staff:'Ngọc Anh;Nữ;CL;A\nHuy;Nam;B',leaders:'Mr Đức'});
 assert.equal(p.length,5);assert.deepEqual(p.map(x=>x.label),['MAI – FULL','NGỌC ANH – A','DUNG – C','NAM – 5H','HUY – B']);
});
test('multi-select, duplicate prevention, remove, ALL and switching back',()=>{
 const [a,b]=afterRoster({femaleStaff:'Mai - A\nHoa - B'});
 let r=afterNext(afterRow('quet_ban'),'add',a);
 r=afterNext(r,'add',b);r=afterNext(r,'add',a);assert.equal(r.people.length,2);
 assert.equal(afterNext(r,'remove',a.id).people.length,1);
 r=afterNext(r,'all');assert.equal(r.all,true);assert.deepEqual(r.people,[]);
 r=afterNext(r,'add',b);assert.equal(r.all,false);assert.equal(afterLabel(r),b.label);
 assert.equal(afterAssigned(afterNext(r,'clear')),false);
});
test('snapshot, pending local patch, reset and read-only guard',()=>{
 const calls=[],ctx={window:{checklistCanEdit:()=>true,onAfterWorkChange:(id,row)=>calls.push([id,row])},module:{exports:{}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../JS/after-work.js'),'utf8'),ctx);
 vm.runInContext("afterWrite('quet_ban','all');afterApply({tra_hoa:{all:false,people:[]}},p=>p==='afterWork.quet_ban')",ctx);
 assert.equal(vm.runInContext("afterRow('quet_ban').all",ctx),true);
 assert.equal(vm.runInContext("afterRow('tra_hoa').all",ctx),false);
 ctx.window.checklistCanEdit=()=>false;
 vm.runInContext("afterWrite('quet_ban','clear')",ctx);assert.equal(calls.length,1);
 vm.runInContext("afterReset()",ctx);assert.equal(vm.runInContext("afterRow('quet_ban').all",ctx),false);
 assert.equal(vm.runInContext("afterRow('tra_hoa').all",ctx),true);
});
test('app, navigation and print use isolated afterWork field',()=>{
 const a=fs.readFileSync(path.join(__dirname,'../JS/app.js'),'utf8');
 const d=fs.readFileSync(path.join(__dirname,'../JS/dem-khach.js'),'utf8');
 const h=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const p=fs.readFileSync(path.join(__dirname,'../JS/print-center.js'),'utf8');
 assert.match(a,/queue\('afterWork\.'\+id/);assert.match(a,/afterApply\(d\.afterWork/);assert.match(a,/afterReset\(\)/);
 assert.match(h,/id="tabChecklist"[\s\S]*id="tabAfterWork"[\s\S]*id="tabCL"/);
 assert.match(d,/section !== 'after'/);assert.match(p,/kind==='after'\?afterWorkPages/);
});
test('gender groups are dynamic, combine with individuals and never duplicate a group member',()=>{
 const [a,b,c]=afterRoster({femaleStaff:'Mai - A\nHoa - B',maleStaff:'Nam - C'});
 let r=afterNext(afterRow('quet_ban'),'group','Nữ');
 assert.deepEqual(r.groups,['Nữ']);assert.ok(afterAssigned(r));assert.match(afterLabel(r),/ALL NỮ/);
 r=afterNext(r,'add',a);assert.equal(r.people.length,0);
 r=afterNext(r,'add',c);assert.equal(r.people.length,1);assert.match(afterLabel(r),/NAM – C/);
 r=afterNext(r,'group','Nam');assert.equal(r.all,true);assert.deepEqual(r.people,[]);
 r=afterNext(r,'group','Nam');assert.equal(r.all,false);assert.deepEqual(r.groups,['Nam']);
 r=afterNext(r,'removeGroup','Nam');assert.equal(afterAssigned(r),false);
 r=afterNext(afterNext(afterRow('quet_ban'),'add',b),'group','Nữ');assert.equal(r.people.length,0);
});
test('V21.8 existing employee survives but manager is excluded without mutating stored data',()=>{
 const [p]=afterRoster({maleStaff:'Bình - B'});
 const manager={id:JSON.stringify(['MR ĐỨC','LEAD','Quản lý']),label:'MR ĐỨC – LEAD'};
 const raw={quet_ban:{all:false,people:[p,manager]}};
 const row=afterRow('quet_ban',raw);
 assert.equal(afterPersonSex(manager),'');assert.equal(raw.quet_ban.people.length,2);assert.equal(row.people.length,1);assert.equal(row.people[0].id,p.id);
 assert.equal(afterNext(row,'add',manager).people.length,1);
 assert.equal(afterRoster({staff:'Đức;Nam;LEAD',leaders:'Đức'}).length,0);
 assert.match(afterLabel(afterRow('tra_hoa')),/nam và nữ/);
});
test('gender group survives a Firestore snapshot',()=>{
 const state={quet_ban:{all:false,groups:['Nam'],people:[{id:JSON.stringify(['MAI','A','Nữ']),label:'MAI – A'}]}};
 const row=afterRow('quet_ban',state);
 assert.deepEqual(row.groups,['Nam']);assert.equal(row.people.length,1);assert.match(afterLabel(row),/ALL NAM/);
});
