const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {jpegPDF,wrap}=require('../JS/print-center.js');
test('PDF is a real multi-page A4 landscape file with correct byte offsets',async()=>{
 const images=[{width:1684,height:1191,data:Uint8Array.from([255,216,255,217])},{width:1684,height:1191,data:Uint8Array.from([255,216,255,217])}];
 const pdf=jpegPDF(images),b=Buffer.from(await pdf.arrayBuffer()),s=b.toString('latin1');
 assert.equal(pdf.type,'application/pdf');assert.match(s,/^%PDF-1.4/);assert.match(s,/\/Count 2/);assert.equal((s.match(/\/MediaBox \[0 0 841\.89 595\.28\]/g)||[]).length,2);
 const start=Number(s.match(/startxref\n(\d+)/)[1]);assert.equal(s.slice(start,start+4),'xref');
 const offsets=s.slice(start).split('\n').slice(3,3+8);
 offsets.forEach((l,i)=>{const offset=Number(l.slice(0,10));assert.ok(s.slice(offset).startsWith((i+1)+' 0 obj'));});
});
test('invalid or missing pages rejected',()=>{assert.throws(()=>jpegPDF([]));assert.throws(()=>jpegPDF([{width:0,height:1,data:[1]}]));});
test('wrap Vietnamese accents and long words without dropping text',()=>{
 const c={measureText:s=>({width:[...s].length*10})};const s='Đặng Nguyễn 1234567890123456789';
 const rows=wrap(c,s,80);assert.ok(rows.every(x=>[...x].length<=8));assert.equal(rows.join('').replace(/\s/g,''),s.replace(/\s/g,''));
});
test('all three tabs use the same preview; only direct button calls print',()=>{
 for(const file of ['index.html','checklist-demo.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const key of ['staff','guest','checklist'])assert.ok(html.includes("wpPrintOpen('"+key+"')"));
 assert.match(html,/id="printCenter"/);assert.doesNotMatch(html,/window\.print\(/);
 }
 const js=fs.readFileSync(path.join(__dirname,'../JS/print-center.js'),'utf8');
 assert.equal((js.match(/window\.print\(/g)||[]).length,1);
 assert.match(js,/\$\('printNow'\)\.onclick=/);
 assert.doesNotMatch(js,/fetch\(|onField\(|onFields\(|updateDoc\(/);
});
