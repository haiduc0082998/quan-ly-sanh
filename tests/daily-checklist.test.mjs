import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DAILY_AREAS,dailyItems,dailyItemIds,validDailyDate,vietnamNow,dailyStats,checkedLate} from '../JS/daily-checklist-data.mjs';

test('all 88 supplied standards and 11 time windows are separate and stable',()=>{
  assert.deepEqual(DAILY_AREAS.map(a=>[a.groups.length,a.groups.flatMap(g=>g.items).length]),[[3,23],[3,30],[5,35]]);
  assert.deepEqual(DAILY_AREAS.map(a=>a.groups.map(g=>[g.start,g.end,g.items.length])),[
    [['09:00','09:30',14],['14:00','15:00',2],['16:00','16:30',7]],
    [['09:00','09:30',17],['09:30','10:00',3],['16:00','17:00',10]],
    [['09:00','09:30',9],['09:30','11:30',17],['14:00','15:00',5],['15:00','16:00',3],['16:00','17:00',1]]]);
  assert.equal(dailyItems.length,88);
  assert.equal(dailyItemIds.size,88);
  assert(dailyItems.find(i=>i.id==='boh_18a').text.includes('thực đơn'));
  assert(dailyItems.every(i=>i.text.trim().length>0));
});
test('date validation and Vietnamese timezone cross midnight correctly',()=>{
  for(const d of ['2026-02-30','2026-13-01','2026-1-01','2026-00-00','1999-12-31','2100-01-01','../2026-12-30',''])assert.equal(validDailyDate(d),false,d);
  assert(validDailyDate('2024-02-29'));
  assert(validDailyDate('2026-12-30'));
  assert.deepEqual(vietnamNow(new Date('2026-12-29T17:01:00Z')),{day:'2026-12-30',time:'00:01'});
});
test('completion counts both pass and fail; overdue only for unchecked items',()=>{
  const group=DAILY_AREAS[0].groups[0];
  const data={foyer_1:{status:'pass'},foyer_2:{status:'fail'}};
  assert.deepEqual(dailyStats(group.items,data,'2026-12-30',{day:'2026-12-30',time:'10:00'}),
    {total:14,pass:1,fail:1,pending:12,overdue:12,done:2});
  assert.equal(dailyStats(group.items,{},'2026-12-31',{day:'2026-12-30',time:'18:00'}).overdue,0);
  assert.equal(dailyStats(group.items,{},'2026-12-29',{day:'2026-12-30',time:'00:00'}).overdue,14);
});
test('server check time classified relative to scheduled date and group end',()=>{
  const item=dailyItems[0];
  assert.equal(checkedLate(item,'2026-12-30',new Date('2026-12-30T02:10:00Z')),false);
  assert.equal(checkedLate(item,'2026-12-30',new Date('2026-12-30T02:31:00Z')),true);
  assert.equal(checkedLate(item,'2026-12-30',{toDate:()=>new Date('2026-12-31T00:00:00Z')}),true);
});
test('route and dedicated collection integrated without changing event checklist paths',()=>{
  const app=fs.readFileSync(new URL('../JS/app.js',import.meta.url),'utf8');
  const index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const rules=fs.readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(app,/collection\(db,'dailyChecklist',day,'items'\)/);
  assert.match(app,/doc\(db,'dailyChecklist',day,'items',id\)/);
  assert.match(app,/getDailyChecklist\(\)\.open\(route\.day\)/);
  assert.match(index,/href="#\/checklist" id="dailyHomeLink"/);
  assert.match(index,/id="vDailyChecklist"/);
  assert.match(index,/id="checklistTab"/);
  assert.match(rules,/match \/dailyChecklist\/\{day\}\/items\/\{itemId\}/);
  const idPattern=rules.match(/itemId\.matches\('([^']+)'\)/)[1];
  const re=new RegExp(idPattern);
  assert(dailyItems.every(i=>re.test(i.id)));
  for(const id of ['foyer_24','foyer_0','boh_30','boh_19a','ballroom_36','random'])assert(!re.test(id));
  assert.match(rules,/d.checkedAt == request.time/);
  assert.match(rules,/d.noteUpdatedAt == request.time/);
});

test('view workflow: select date, change area, mark fail, save note, and keep dates isolated',async()=>{
  const {createDailyChecklist}=await import('../JS/daily-checklist.mjs');
  const nodes=new Map(),handlers={},data={};
  function el(id){if(!nodes.has(id))nodes.set(id,{hidden:false,innerHTML:'',textContent:'',value:'',querySelectorAll:()=>[],contains:()=>true,addEventListener:(event,fn)=>{handlers[id+':'+event]=fn;}});return nodes.get(id);}
  const oldDoc=globalThis.document,oldLocation=globalThis.location,oldConfirm=globalThis.confirm;
  globalThis.document={getElementById:el,activeElement:null};
  globalThis.location={hash:''};globalThis.confirm=()=>true;
  let receive,writable=true;
  const controller=createDailyChecklist({
    canWrite:()=>writable,explain:e=>String(e),
    subscribe(day,fn){receive=fn;data[day]??={};fn(data[day],{fromCache:false,hasPendingWrites:false});return ()=>{};},
    async write(day,id,{status,note}){
      const r=data[day][id]??={};
      if(status){r.status=status;r.checkedAt=new Date('2026-12-30T02:05:00Z');r.checkedBy='Quản lý';}
      if(note!==undefined)r.note=note;
      receive(data[day],{fromCache:false,hasPendingWrites:false});
    }
  });
  const click=(action,id,status)=>handlers['vDailyChecklist:click']({target:{closest:()=>({dataset:{dailyAction:action,dailyId:id,status}})}});
  try{
    controller.open('');
    assert.equal(el('dailyContent').hidden,true);
    el('dailyDate').value='2026-12-30';
    handlers['dailyDateForm:submit']({preventDefault(){}});
    assert.equal(globalThis.location.hash,'#/checklist/2026-12-30');
    controller.open('2026-12-30');
    assert.match(el('dailyGroups').innerHTML,/cocktail/);
    click('area','boh');assert.match(el('dailyGroups').innerHTML,/boh_18a/);
    click('area','ballroom');assert.match(el('dailyGroups').innerHTML,/ballroom_35/);
    click('area','foyer');
    click('status','foyer_1','fail');
    await new Promise(r=>setImmediate(r));
    assert.equal(data['2026-12-30'].foyer_1.status,'fail');
    assert.match(el('dailyTotals').innerHTML,/1 chưa đạt/);
    handlers['vDailyChecklist:input']({target:{matches:()=>true,dataset:{dailyNote:'foyer_1'},value:'Cần xử lý'}});
    click('note','foyer_1');await new Promise(r=>setImmediate(r));
    assert.equal(data['2026-12-30'].foyer_1.note,'Cần xử lý');
    assert.equal(data['2026-12-30'].foyer_1.checkedAt.toISOString(),'2026-12-30T02:05:00.000Z');
    click('filter','fail');assert.match(el('dailyGroups').innerHTML,/foyer_1"/);assert.doesNotMatch(el('dailyGroups').innerHTML,/foyer_2"/);
    controller.open('2026-12-31');assert.match(el('dailyTotals').innerHTML,/0 chưa đạt/);
    controller.open('2026-12-30');assert.match(el('dailyTotals').innerHTML,/1 chưa đạt/);
    writable=false;controller.refresh();click('status','foyer_2','pass');
    assert.equal(data['2026-12-30'].foyer_2,undefined);
    assert.match(el('dailyAccess').textContent,/Chỉ xem/);
  }finally{controller.close();globalThis.document=oldDoc;globalThis.location=oldLocation;globalThis.confirm=oldConfirm;}
});
