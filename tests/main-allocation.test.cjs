const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../JS/phan-bo.js'),'utf8');
function fixture(overrides={}){
 const defaults={layout:'6-6-6-6 | 6-6-6-6',pax:'10',bar:'2',belt:'1',wash:'1',special:'0',care:'0',reserve:'2',menu:'portion',allow:'no',event:'TEST',venue:'FELIX',date:'2026-12-17',time:'18:00',drink:'Tiger',duration:'2.5h',staff:'',femaleStaff:'',maleStaff:'',leaders:''};
 const nodes=new Map(),alerts=[];
 const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,innerHTML:'',textContent:''});return nodes.get(id);};
 for(const [k,v] of Object.entries({...defaults,...overrides}))get(k).value=v;
 get('doorDrink').checked=true;
 const ctx=vm.createContext({document:{getElementById:get},window:{onPlan(){}},alert:m=>alerts.push(String(m)),confirm:()=>true});
 vm.runInContext(source,ctx);
 const run=s=>vm.runInContext(s,ctx);
 return {get,run,alerts,state:()=>JSON.parse(run('JSON.stringify(model)'))};
}
function verify(f){
 const m=f.state();assert.ok(m, f.alerts.join(', '));
 const primary=m.slots.filter(s=>s.p&&s.kind!=='leader').map(s=>s.p.name);
 const unused=m.unused.map(p=>p.name);
 assert.equal(new Set([...primary,...unused]).size,primary.length+unused.length,'primary positions + unused contain no duplicates');
 const door=m.doorSlots.filter(s=>s.p).map(s=>s.p.name);assert.equal(new Set(door).size,door.length);
 assert.equal(m.lanes.flatMap(l=>l.cells).length,m.total);
 for(const c of m.lanes.flatMap(l=>l.cells))assert.ok(c.ids.length);
 return m;
}
test('48 tables, Portion, 2 bars, pair runners and priority cells',()=>{
 const f=fixture();f.run('demo(); generate()');const m=verify(f);
 assert.equal(m.slots.filter(x=>x.kind==='service').length,24);
 assert.equal(m.slots.filter(x=>x.kind==='runner').length,8);
 assert.equal(m.slots.filter(x=>x.label==='RUNNER D6–7').length,0); // even half pairs 5–6 and 7–8
 assert.equal(m.slots.filter(x=>x.kind==='bar').length,2);
 assert.equal(m.doorSlots.filter(x=>x.role==='greeting'&&x.p?.level==='C').length,2);
 assert.equal(m.doorSlots.filter(x=>x.role==='ceremony').length,2);
 assert.equal(m.doorSlots.filter(x=>x.role==='drink').length,4);
 assert.match(f.get('result').innerHTML,/CHỈNH SỬA ĐÓN KHÁCH/);
});
test('Share with four bars and five lanes on one side preserves staffing and table count',()=>{
 const f=fixture({layout:'5-6-7-6-5 | 5-6-5',menu:'share',bar:'4',belt:'2',wash:'2'});
 f.run('demo(); generate()');const m=verify(f);
 assert.equal(m.total,45);assert.equal(m.slots.filter(x=>x.kind==='bar').length,4);
 assert.equal(m.slots.filter(x=>x.label==='RUNNER D1').length,1);
 assert.equal(m.slots.filter(x=>x.label==='RUNNER D6–7').length,2);
 assert.match(f.get('result').innerHTML,/BAR 4/);
});
test('lock later greeting before rerun, prevent stealing by earlier slot',()=>{
 const f=fixture();f.run('demo(); generate(); const g2=model.doorSlots.filter(x=>x.role==="greeting")[1]; g2.locked=true; const kept=g2.p.name; fillDoorPositions()');
 assert.equal(f.run('model.doorSlots.filter(x=>x.role==="greeting")[1].p.name'),f.run('kept'));verify(f);
});
test('invalid personnel input and numeric bounds do not overwrite existing plan',()=>{
 const f=fixture();f.run('demo(); generate()');const old=f.state();
 f.get('bar').value='500';f.run('generate()');assert.deepEqual(f.state(),old);
 assert.ok(f.alerts.length);f.get('bar').value='2';f.get('femaleStaff').value='Invalid format';f.run('generate()');assert.deepEqual(f.state(),old);
});
test('swap with unused staff preserves unique primary population',()=>{
 const f=fixture();f.run('demo(); generate()');const m=verify(f);
 if(m.unused.length){f.run('swapIn(model,-1,model.slots.find(s=>s.kind==="service").id)');verify(f);}
});
