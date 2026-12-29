import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source=readFileSync(new URL('../JS/conveyor.js',import.meta.url),'utf8');
function createHarness(eventData){
  const elements=new Map();
  const document={
    readyState:'loading',
    addEventListener(){},
    getElementById(id){
      if(!elements.has(id))elements.set(id,{
        hidden:id==='conveyorTab',value:'',children:[],
        classList:{toggle(){},add(){}},
        replaceChildren(){},append(){},setAttribute(){}
      });
      return elements.get(id);
    }
  };
  const window={};
  runInNewContext(source,{window,document,navigator:{onLine:true}});
  if(eventData)window.wpConveyorApplyEvent(eventData);
  return window;
}
function guestFixture(){
  const g={n:[21,18],left:1,k:{0:'F2',1:'F3'},t:{}};
  for(let j=0;j<21;j++)g.t['0_'+j]={m:j<20?9:14,c:0,dp:false};
  for(let j=0;j<18;j++)g.t['1_'+j]={m:j<17?10:6,c:0,dp:false};
  return g;
}
test('F2/F3 guests and share tray targets derive from guest tab',()=>{
  const window=createHarness({guest:guestFixture()});
  const a=window.wpConveyorMath.totals();
  assert.equal(a.sum.F2.m,194);
  assert.equal(a.sum.F3.m,176);
  assert.equal(a.sum.F2.share,21);
  assert.equal(a.sum.F3.share,18);
  assert.equal(a.done,39);
  assert.equal(a.open,39);
  assert.equal(a.missing,false);
});
test('Guest reserve and vegetarian counts remain isolated',()=>{
  const g=guestFixture();
  g.t['0_0']={m:9,c:1,dp:false};
  g.t['1_0'].dp=true;
  const a=createHarness({guest:g}).wpConveyorMath.totals();
  assert.equal(a.sum.F2.m,194);
  assert.equal(a.sum.F2.c,1);
  assert.equal(a.sum.F3.m,166);
  assert.equal(a.sum.F3.share,17);
  assert.equal(a.open,38);
  assert.equal(a.dp,1);
});
test('Independent counters and append-only undo never change original receipts',()=>{
  const eventData={guest:guestFixture(),f:{menu:'Portion'},conveyor:{dishes:{d1:{name:'Súp',capacity:10}}}};
  const window=createHarness(eventData);
  let receive;
  window.wpConveyorAPI={
    canRead:()=>true,eventKey:()=>'hall/event',eventData:()=>eventData,
    watch:callback=>{receive=callback;return ()=>{};}
  };
  window.wpConveyorOpen();
  const rows=[
    {id:'a',action:'count',dishId:'d1',kitchen:'F2',diet:'m',side:'send',kind:'tray',units:10,capacity:10},
    {id:'b',action:'count',dishId:'d1',kitchen:'F2',diet:'m',side:'send',kind:'partial',units:4,capacity:10},
    {id:'c',action:'count',dishId:'d1',kitchen:'F2',diet:'m',side:'receive',kind:'tray',units:10,capacity:10},
    {id:'d',action:'count',dishId:'d1',kitchen:'F3',diet:'m',side:'receive',kind:'tray',units:10,capacity:10},
    {id:'e',action:'count',dishId:'d1',kitchen:'F3',diet:'m',side:'receive',kind:'partial',units:3,capacity:10},
    {id:'f',action:'count',dishId:'d2',kitchen:'ALL',diet:'m',side:'receive',kind:'tray',units:10,capacity:10}
  ];
  receive(rows,{fromCache:false,hasPendingWrites:false});
  const send=window.wpConveyorMath.tally('d1','F2','m','send');
  assert.equal(send.trays,1);
  assert.equal(send.units,14);
  assert.equal(send.partial,4);
  assert.equal(window.wpConveyorMath.tally('d1','F2','m','receive').units,10);
  const full=window.wpConveyorMath.tally('d1','ALL','m','receive');
  assert.equal(full.trays,2);
  assert.equal(full.units,23);
  assert.equal(full.partial,3);
  assert.equal(window.wpConveyorMath.tally('d1','ALL','m','send').units,14);
  assert.equal(window.wpConveyorMath.tally('d2','ALL','m','receive').units,10);
  receive([...rows,{id:'undo_a',action:'undo',originalId:'a'}],{fromCache:false,hasPendingWrites:false});
  const after=window.wpConveyorMath.tally('d1','F2','m','send');
  assert.equal(after.trays,0);
  assert.equal(after.units,4);
  assert.equal(window.wpConveyorMath.tally('d1','ALL','m','send').units,4);
  assert.equal(rows.length,6);
});
test('No guest data yields a clearly unknown target',()=>{
  const summary=createHarness({guest:null}).wpConveyorMath.totals();
  assert.equal(summary.missing,true);
  assert.equal(summary.sum.F2.share,0);
});
test('Full hall totals and neutral defaults preserve existing configurations',()=>{
 const w=createHarness({guest:guestFixture()});
 assert.equal(w.wpConveyorMath.totals().sum.ALL.m,370);
 assert.equal(w.wpConveyorMath.totals().sum.ALL.share,39);
 assert.equal(w.wpConveyorMath.dishes().length,7);
 assert.equal(w.wpConveyorMath.dishes()[0].name,'Món 1');
 const saved=createHarness({conveyor:{dishes:{d1:{name:'Menu riêng',capacity:10}}}});
 assert.equal(saved.wpConveyorMath.dishes()[0].name,'Menu riêng');
});

test('Share eligibility ignores setup capacity and excludes five guests',()=>{
 const g={n:[5],k:{0:'F2'},t:{}};
 [5,6,9,10,11].forEach((m,i)=>g.t['0_'+i]={m,c:0});
 const w=createHarness({guest:g});
 assert.equal(w.wpConveyorMath.totals().sum.ALL.share,4);
 assert.equal(w.wpConveyorMath.dishes().length,7);
});

test('Pending count and undo do not alter confirmed totals; cache cannot erase server tally',()=>{
 const eventData={guest:guestFixture(),conveyor:{dishes:{d1:{name:'Món 1',capacity:6}}}};
 const w=createHarness(eventData);let receive;
 w.wpConveyorAPI={canRead:()=>true,eventKey:()=>'h/e',eventData:()=>eventData,watch:cb=>{receive=cb;return ()=>{};}};
 w.wpConveyorOpen();
 const a={id:'a',action:'count',dishId:'d1',kitchen:'F2',diet:'all',side:'receive',kind:'tray',units:1,capacity:1};
 const count=()=>w.wpConveyorMath.tally('d1','F2','all','receive').units;
 receive([a],{fromCache:true,hasPendingWrites:false});assert.equal(count(),0);
 receive([{...a,pending:true}],{fromCache:false,hasPendingWrites:true});assert.equal(count(),0);
 receive([],{fromCache:false,hasPendingWrites:false});assert.equal(count(),0);
 receive([a],{fromCache:false,hasPendingWrites:false});assert.equal(count(),1);
 receive([],{fromCache:true,hasPendingWrites:false});assert.equal(count(),1);
 receive([a,{id:'u',action:'undo',originalId:'a',pending:true}],{fromCache:false,hasPendingWrites:true});assert.equal(count(),1);
 receive([a,{id:'u',action:'undo',originalId:'a'}],{fromCache:false,hasPendingWrites:false});assert.equal(count(),0);
});

test('Reset scope isolates dish, kitchen, diet and side; area and event include all matching receipts',()=>{
 const w=createHarness({guest:guestFixture()});const rows=[{dishId:'d1',kitchen:'F2',diet:'m',side:'receive'},{dishId:'d1',kitchen:'F2',diet:'m',side:'send'},{dishId:'d2',kitchen:'F2',diet:'all',side:'receive'},{dishId:'d1',kitchen:'F3',diet:'m',side:'receive'}];
 assert.equal(w.wpConveyorMath.scopedRows(rows,{dishId:'d1',kitchen:'F2',diet:'m',side:'receive'}).length,1);
 assert.equal(w.wpConveyorMath.scopedRows(rows,{kitchen:'F2'}).length,3);
 assert.equal(w.wpConveyorMath.scopedRows(rows,{}).length,4);
});
