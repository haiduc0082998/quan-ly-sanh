const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {BEO_MAX,BEO_CHUNK,beoPDF,beoHash,beoPieces,beoPrepare,beoJoin,beoValidMeta}=require('../JS/beo.js');
const pdf=(size=120)=>{const a=new Uint8Array(size);a.set(new TextEncoder().encode('%PDF-1.4\n'));return a;};
test('PDF validation and bounded chunks; max file fits seven Firestore documents',()=>{
 assert.equal(BEO_CHUNK,786432);assert.equal(BEO_MAX,5242880);
 const bytes=pdf(BEO_MAX),parts=beoPieces(bytes);
 assert.equal(parts.length,7);assert.equal(parts[0].length,BEO_CHUNK);assert.equal(parts.reduce((n,p)=>n+p.length,0),BEO_MAX);
 assert.throws(()=>beoPieces(pdf(BEO_MAX+1)));assert.throws(()=>beoPieces(new Uint8Array(100)));assert.equal(beoPDF(pdf()),true);
});
test('prepare and reconstruct exact bytes; reject truncated, reordered or corrupted content',async()=>{
 const bytes=pdf(BEO_CHUNK+123),f=new File([bytes],'BEO-Đám cưới.pdf',{type:'application/pdf'});
 const p=await beoPrepare(f);assert.ok(beoValidMeta(p.meta));assert.equal(p.meta.chunks,2);
 assert.deepEqual(await beoJoin(p.meta,p.chunks),bytes);
 assert.equal(p.meta.sha256,await beoHash(bytes));
 await assert.rejects(beoJoin(p.meta,[p.chunks[0]]));await assert.rejects(beoJoin(p.meta,[p.chunks[1],p.chunks[0]]));
 const damaged=p.chunks[0].slice();damaged[200]=99;
 await assert.rejects(beoJoin(p.meta,[damaged,p.chunks[1]]),/toàn vẹn/);
 await assert.rejects(beoPrepare(new File([bytes],'test.jpg')));
 await assert.rejects(beoPrepare(new File([new Uint8Array(500)],'bad.pdf')));
});
test('metadata limits and stale/mixed revisions',async()=>{
 const p=await beoPrepare(new File([pdf()],'BEO.pdf'));
 for(const meta of [{...p.meta,size:BEO_MAX+1},{...p.meta,chunks:0},{...p.meta,rev:'bad'},{...p.meta,sha256:'x'}])assert.equal(beoValidMeta(meta),false);
});
test('BEO tab, authenticated chunk reads and transaction-based audited publish',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../JS/app.js'),'utf8');
 const js=fs.readFileSync(path.join(__dirname,'../JS/beo.js'),'utf8');
 const rules=fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 assert.match(html,/id="tabCL"[\s\S]*id="tabBEO"/);
 assert.match(html,/id="beoFile" type="file" accept="application\/pdf,.pdf"/);
 assert.match(app,/tx\.set\(beoPartRef\(ref,i\)/);assert.match(app,/auditUpdate\(tx,ref,\{beo:saved/);
 assert.match(app,/getDocFromServer\(beoPartRef\(ref,i\)\)/);assert.match(app,/previous\?\.rev\|\|null\)!==expectedRev/);
 assert.match(app,/!window\.beoCanRead\(\)/);assert.match(app,/window\.beoCanRead\(\)&&!isDeveloperViewer\(\)/);
 assert.match(app,/deleteEventWithBeo/);assert.match(rules,/allow get: if canHall\(hallId\) && exists\(eventPath\(\)\) && activePart/);
 assert.match(rules,/allow create, update: if canOperateHall\(hallId\) && validPart/);
 assert.match(rules,/allow list: if false/);assert.match(rules,/m\.uploadedAt == request\.time/);
 assert.match(js,/isEvalSupported:false/);assert.match(js,/URL\.revokeObjectURL/);assert.doesNotMatch(js,/getDownloadURL/);
});
