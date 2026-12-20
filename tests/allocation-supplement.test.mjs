import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('../JS/phan-bo.js',import.meta.url),'utf8');
test('Supplement preserves occupied slots, table grouping, manual door assignments and missing people',()=>{
 const p=(name)=>({name,sex:'F',type:'CL',grade:'A',level:'A',old:true,rank:2});
 const old={slots:[{id:0,kind:'service',p:p('Old'),group:0},{id:1,kind:'service',p:null,group:1}],groups:[{ids:[0],cells:[{label:'D1 B1'}]},{ids:[1],cells:[{label:'D1 B2'}]}],lanes:[],doorSlots:[{key:'drink-1',role:'drink',p:p('Old'),locked:false}],unused:[],warnings:[],share:false};
 const sandbox={old,people:[p('New')],document:{getElementById(){return null}}};
 const result=runInNewContext(src+'\nsupplementPlan(old,people,[],false)',sandbox);
 assert.equal(result.slots[0].p.name,'Old');assert.equal(result.slots[1].p.name,'New');assert.equal(result.doorSlots[0].p.name,'Old');assert.equal(JSON.stringify(result.groups),JSON.stringify(old.groups));assert.ok(result.warnings.some(w=>w.includes('Old')));assert.equal(old.slots[1].p,null);
});
