const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../JS/app.js'),'utf8');
const rules=fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8');
function harness(){
 const nodes=new Map(),writes=[];
 const el=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,value:'',dataset:{},addEventListener(){},classList:{toggle(){}},setAttribute(){}});return nodes.get(id);};
 const auth={currentUser:{email:'minhtam422@gmail.com',uid:'uid1',displayName:'Owner'}};
 let i=0;
 const ctx={console,window:{},MutationObserver:class { observe(){} disconnect(){} },document:{querySelectorAll:()=>[],addEventListener(){}},addEventListener(){},location:{hash:'#/'},navigator:{onLine:true},
  $:el,ids:[],firebaseConfig:{},initializeApp:()=>({}),getAuth:()=>auth,initializeFirestore:()=>({}),persistentLocalCache:()=>({}),persistentMultipleTabManager:()=>({}),onAuthStateChanged(){},
  collection:(_, ...p)=>({path:p.join('/')}),doc:(d,...p)=>{const key=p.length?p.join('/'):d.path+'/id'+(++i);return {path:key,id:key.split('/').at(-1)};},serverTimestamp:()=>({server:true}),setTimeout,clearTimeout};
 vm.createContext(ctx);vm.runInContext(app.replace(/^import[\s\S]*?;\s*$/gm,''),ctx);
 const run=s=>vm.runInContext(s,ctx);
 ctx.writer={set:(ref,data)=>writes.push(['set',ref.path,data]),update:(ref,data)=>writes.push(['update',ref.path,data]),delete:ref=>writes.push(['delete',ref.path])};
 return {run,writes,ctx,el};
}
test('two fixed owners independent of stored role, main and sub not owners',()=>{
 const {run}=harness();
 for(const email of ['haiduct552@gmail.com','minhtam422@gmail.com']){run(`me={email:'${email}',role:'sub'}`);assert.equal(run('isOwner() && isMain()'),true);}
 run("me={email:'other@example.test',role:'main'}");assert.equal(run('isMain()'),true);assert.equal(run('isOwner()'),false);
 run("me={email:'other@example.test',role:'sub'}");assert.equal(run('isMain()'),false);assert.equal(run('isOwner()'),false);
});
test('event update and audit writes share writer, authenticated actor and target',()=>{
 const {run,writes}=harness();
 run("auditUpdate(writer,eventRef('h','e'),{'guest.t.0_0.m':8,updatedAt:serverTimestamp()},'event.update','Hall · Event')");
 assert.equal(writes.length,3);
 assert.equal(writes[0][1],'halls/h/events/e');
 assert.match(writes[1][1],/^auditLogs\//);
 assert.equal(writes[1][2].actorEmail,'minhtam422@gmail.com');
 assert.equal(writes[1][2].actorUid,'uid1');
 assert.equal(writes[1][2].target,'halls~h~events~e');
 assert.deepEqual(Array.from(writes[1][2].fields),['guest.t.0_0.m']);
 assert.equal(writes[2][1],'auditHeads/halls~h~events~e');
 assert.equal(writes[2][2].logId,writes[1][1].split('/')[1]);
});
test('delete audit uses same atomic writer and no data snapshot',()=>{
 const {run,writes}=harness();run("auditDelete(writer,hallRef('hall1'),'hall.delete','Hall 1')");
 assert.equal(writes[0][0],'delete');assert.equal(writes[1][2].action,'hall.delete');assert.equal(writes[2][1],'auditHeads/halls~hall1');
});
test('pre-Publish compatibility does not send denied log writes',()=>{
 const {run,writes}=harness();run("auditEnabled=false;auditUpdate(writer,eventRef('h','e'),{'f.event':'x'},'event.update','x')");assert.equal(writes.length,1);
});
test('server rules restrict hall/event deletion to owners and logs are immutable',()=>{
 assert.match(rules,/allow delete: if isRoot\(\) && audited\('halls~' \+ hallId, 'hall.delete'\)/);
 assert.match(rules,/allow delete: if isRoot\(\) && audited\('halls~' \+ hallId \+ '~events~' \+ eventId, 'event.delete'\)/);
 assert.match(rules,/match \/auditLogs\/\{logId\} \{\s*allow read: if isRoot\(\);\s*allow create: if validLog\(request.resource.data\) && \(!technicalAccount\(\) \|\| request.resource.data.action == 'login'\);\s*allow update, delete: if false;/);
 assert.match(rules,/haiduct552@gmail.com', 'minhtam422@gmail.com/);
 assert.match(rules,/head.at == request.time/);
 assert.match(rules,/!exists\(\/databases\/\$\(database\)\/documents\/auditLogs/);
});
test('nonowner cannot delete via UI handlers even before Rules publish',()=>{
 const {run,el,writes}=harness();run("me={email:'other@example.test',role:'main'};editing={id:'h',name:'Hall'};openEvent.hid='h';openEvent.eid='e'");
 el('btnDelHall').onclick();el('btnDelEvent').onclick();assert.equal(writes.length,0);assert.match(el('toast').textContent,/Chỉ chủ sở hữu/);
});

test('Developer Viewer is not an admin and cannot queue changes',()=>{
 const {run,writes}=harness();
 run("me={email:'viewer@example.test',role:'developer-viewer'};openEvent.hid='hall1';openEvent.eid='event1';queueFields({'f.event':'changed'});flush()");
 assert.equal(run('isDeveloperViewer()'),true);
 assert.equal(run('isOwner() || isMain()'),false);
 assert.equal(run('dirty.size'),0);
 assert.equal(writes.length,0);
});
test('Developer grants are Firebase-admin-only, and developer writes are blocked by rules',()=>{
 assert.match(rules,/match \/developerAccess\/\{uid\} \{[\s\S]*?allow list: if isRoot\(\);\s*allow create, update, delete: if false;/);
 assert.match(rules,/function canHall\(hallId\) \{ return isDeveloperViewer\(\) \|\| canOperateHall\(hallId\); \}/);
 assert.match(rules,/function canOperateHall\(hallId\) \{[\s\S]*?!technicalAccount\(\)/);
 assert.match(rules,/allow create: if canOperateHall\(hallId\) && audited/);
 assert.match(rules,/allow update: if canOperateHall\(hallId\) && audited/);
 assert.match(rules,/allow create, update: if signedIn\(\) && !technicalAccount\(\)/);
});

test('profile role grants read-only access and is protected from web changes',()=>{
 assert.match(rules,/function profileTechnicalAccount\(\) \{[\s\S]*?get\(myPath\(\)\).data.role == 'developer-viewer'/);
 assert.match(rules,/allow update: if \(isMain\(\)[\s\S]*?resource.data.role != 'developer-viewer'/);
 assert.match(rules,/allow delete: if isMain\(\) && !ownerEmail\(userEmail\)[\s\S]*?resource.data.role != 'developer-viewer'/);
 const {run}=harness();run("me={email:'viewer@example.test',role:'developer-viewer'}");assert.equal(run('isDeveloperViewer() && !isMain()'),true);
});
