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

test('print card retains computed screen colors, including grade and missing slot background',()=>{
 const {parts,blockFor,card}=require('../JS/print-center.js');
 const before=global.getComputedStyle;
 global.getComputedStyle=el=>el.css;
 const mk=(tag,value,color,background,border,person=false)=>({nodeType:1,tagName:tag,textContent:value,childNodes:[],classList:{contains:k=>person&&k==='person'},css:{color,backgroundColor:background,borderTopColor:border,borderTopStyle:'solid'}});
 try{
  const title=mk('H4','DÃY 1','rgb(25,51,74)','rgb(249,232,189)','rgb(0,0,0)');
  const a=mk('SPAN','An – A','rgb(22,101,52)','rgb(243,247,250)','rgb(204,215,223)',true);
  const b=mk('SPAN','Bình – B','rgb(23,88,160)','rgb(243,247,250)','rgb(204,215,223)',true);
  const c=mk('SPAN','Chi – C','rgb(180,83,9)','rgb(243,247,250)','rgb(204,215,223)',true);
  const missing=mk('SPAN','CHƯA CÓ NV','rgb(185,28,28)','rgb(254,226,226)','rgb(204,215,223)',true);
  const root=mk('DIV','','rgb(25,51,74)','rgb(255,245,214)','rgb(183,121,31)');root.childNodes=[title,a,b,c,missing];
  const block=blockFor(root);assert.equal(block.fill,'rgb(255,245,214)');assert.equal(block.stroke,'rgb(183,121,31)');
  assert.equal(parts(title)[0].color,'rgb(25,51,74)');
  const fills=[],texts=[],ctx={measureText:s=>({width:s.length*9}),fillRect(){fills.push(this.fillStyle);},strokeRect(){},fillText(s){texts.push([s,this.fillStyle]);}};
  card(ctx,block.lines,0,0,350,block.fill,true,0,block.stroke);
  assert.ok(fills.includes('rgb(254,226,226)'));assert.ok(fills.includes('rgb(255,245,214)'));
  for(const node of [a,b,c,missing])assert.ok(texts.some(([t,color])=>t===node.textContent&&color===node.css.color));
 }finally{global.getComputedStyle=before;}
});
test('checklist colors reflect completed, conditional and pending states',()=>{
 const {checklistColor}=require('../JS/print-center.js');
 assert.equal(checklistColor(['','','','Đã làm\nTên'],3).fill,'#d0efdd');
 assert.equal(checklistColor(['','','','Không áp dụng'],3).fill,'#e1e6ea');
 assert.equal(checklistColor(['','','','Chưa làm'],3).fill,'#fff0cc');
});
