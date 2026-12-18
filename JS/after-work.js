// V21.9 – after-party assignments; one atomic field per task.
const AFTER_TASKS = Object.freeze([
  {
    "id": "quet_ban",
    "title": "QUÉT BÀN",
    "description": "Thời điểm: Khách bàn tiệc ra về\nCông cụ: Mâm tròn + Công Cụ Quét Bàn\nQuét rác trên bàn tiệc vào mâm tròn -> đổ rác\nNote: Gom lại cover đũa",
    "all": false
  },
  {
    "id": "nguyen_vat_lieu",
    "title": "NGUYÊN VẬT LIỆU",
    "description": "Thời điểm: Mời xong món tráng miệng\nSử dụng mâm tròn gom các NVL bao gồm: Menu, Muối, Tăm, Tiêu, Khăn giấy, Cover Đũa.\nDi chuyển ra khu vực trống vệ sinh và kiểm đếm số lượng.",
    "all": false
  },
  {
    "id": "gom_khan",
    "title": "GOM KHĂN",
    "description": "Thời điểm: Sau khi dùng xong món chính cuối cùng.\nGom khăn nằm trên lưng ghế hoặc các khu vực khách đã ra về. Lặp lại công việc đến khi đã gom hết khăn ăn.\nTập trung 1 khu vực kiểm đếm số lượng.",
    "all": false
  },
  {
    "id": "don_bar",
    "title": "DỌN QUẦY BAR",
    "description": "Thời điểm: Lên món tráng miệng\nHỗ trợ quầy bar dọn vỏ két bia, nước ngọt, nước suối.\nDọn bàn quầy bar\nƯớp thêm bia theo kế hoạch.",
    "all": false
  },
  {
    "id": "rut_ly",
    "title": "RÚT LY",
    "description": "Thời điểm: Khách ra về 50%\nChuẩn bị CCDC đổ nước và rack ly không\nLót thảm theo đúng tiêu chuẩn\nĐổ nước và úp ly vào rack\nChuyển rack ly dơ về HS tầng 5",
    "all": false
  },
  {
    "id": "thay_khan",
    "title": "THAY KHĂN TIM, TẤM NHỰA",
    "description": "Thời điểm: Mặt bàn sau khi dọn sạch 100%\nSau khi toàn bộ CCDC dơ được clear sạch trên bàn",
    "all": false
  },
  {
    "id": "rua_jug",
    "title": "RỬA JUG NƯỚC",
    "description": "Thời điểm: Sau khi lên món tráng miệng\nGom hết toàn bộ xô Jug nước ra ngoài bồn nước BOH.\nTiến hành súc rửa bằng hóa chất vệ sinh chuyên dụng hoặc nước lọc.",
    "all": false
  },
  {
    "id": "tra_chen",
    "title": "TRẢ CHÉN (TRẢ CCDC & LY DƠ)",
    "description": "Thời điểm: Sau khi khách ra về 50%\nGom hết toàn bộ Minibar về đầu dãy bàn.\nTiến hành gom hết CCDC còn dư trong Minibar, Tủ hậu cần\nPhân riêng từng loại CCDC ra cont riêng\nHoàn trả về HS tầng 5",
    "all": false
  },
  {
    "id": "quet_sanh",
    "title": "QUÉT SẢNH",
    "description": "Thời điểm: Khách tiệc ra về 100%\nDi chuyển ra ngoài khu vực Hậu Cần lấy 1 bộ Chổi + Ki hốt rác quét kim tuyến hoặc rác lớn có thể nhìn thấy.",
    "all": false
  },
  {
    "id": "say_mam",
    "title": "SẤY MÂM",
    "description": "Thời điểm: 14h30 & 21h30\nTập trung ngoài BOH sảnh tiệc, di chuyển mâm lên tầng 5.\nSấy theo hướng dẫn của bộ phận HS",
    "all": false
  },
  {
    "id": "lau_mat_go",
    "title": "LAU & GOM MẶT GỖ, VÒNG XOAY",
    "description": "Thời điểm: Dọn sạch mặt bàn 50%\nChuẩn bị Chai xịt và khăn\nLau sạch toàn bộ mặt gỗ, vòng xoay và gom về góc trên bên trái sảnh",
    "all": false
  },
  {
    "id": "tra_hoa",
    "title": "TRẢ HOA",
    "description": "Thời điểm: 22h00\nMỗi bạn đem theo 02 bình hoa di chuyển xuống WM (Tầng 2) sau đó thay đồng phục và ra về",
    "all": true
  }
]);
let afterState={},afterSignature='';

function afterRoster(fields=null){
  const val=k=>String(fields?.[k]??(typeof $==='function'?$(k)?.value:'')??'');
  const people=new Map();
  const add=(name,grade,sex)=>{
    name=String(name||'').trim().replace(/\s+/g,' ').normalize('NFC').toLocaleUpperCase('vi');
    grade=String(grade||'').trim().toUpperCase();
    if(grade==='FULLTIME')grade='FULL';
    if(grade==='SH')grade='5H';
    if(grade==='PARTTIME')grade='PT';
    if(!name||!['Nam','Nữ'].includes(sex)||/^(LEAD|LEADER|MANAGER|QUẢN LÝ|QL)$/.test(grade))return;
    const id=JSON.stringify([name,grade,sex]);
    people.set(id,{id,name,grade,sex,label:name+(grade?' – '+grade:'')});
  };
  for(const [field,sex] of [['femaleStaff','Nữ'],['maleStaff','Nam']])
    for(const line of val(field).split(/\r?\n/)){
      const m=line.trim().match(/^(.+?)\s*[-–—]\s*(Fulltime|Full|5H|SH|A|SV|B|C|PT|Parttime)\s*$/i);
      if(m)add(m[1],m[2],sex);
    }
  for(const line of val('staff').split(/\r?\n/)){
    const [name,sex='',type='',grade='']=line.split(/[;\t]/).map(s=>s.trim());
    if(/^(nam|m|nữ|nu|f)$/i.test(sex))add(name,/^(FULLTIME|FULL|5H|SH|SV|A|B|C|PT|PARTTIME)$/i.test(type)?type:grade||type,/^(nam|m)$/i.test(sex)?'Nam':'Nữ');
  }
  const ranks=['FULL','5H','A','B','C','SV','PT'];
  const rank=p=>{const n=ranks.indexOf(p.grade);return n<0?99:n;};
  const gender=p=>p.sex==='Nữ'?0:p.sex==='Nam'?1:2;
  return [...people.values()].sort((a,b)=>gender(a)-gender(b)||rank(a)-rank(b)||a.name.localeCompare(b.name,'vi'));
}
// Employee identity and gender are encoded in V21.8 IDs. Historic manager
// assignments are excluded from this module without migrating the event document.
function afterPersonSex(p){
  try{
    const [name,grade,sex]=JSON.parse(p.id);
    return typeof name==='string'&&name.trim()&&typeof grade==='string'&&
      !/^(LEAD|LEADER|MANAGER|QUẢN LÝ|QL)$/i.test(grade)&&['Nam','Nữ'].includes(sex)?sex:'';
  }catch{return '';}
}
const AFTER_GROUPS=['Nữ','Nam'];
function afterNormalize(raw={}){
  const groups=AFTER_GROUPS.filter(sex=>Array.isArray(raw.groups)&&raw.groups.includes(sex));
  if(raw.all===true||groups.length===2)return {all:true,groups:[],people:[]};
  const people=Array.isArray(raw.people)?raw.people.filter(p=>p&&typeof p.id==='string'&&typeof p.label==='string'&&afterPersonSex(p)&&!groups.includes(afterPersonSex(p))):[];
  return {all:false,groups,people:[...new Map(people.map(p=>[p.id,{id:p.id,label:p.label}])).values()]};
}
function afterRow(id,state=afterState){
  const t=AFTER_TASKS.find(t=>t.id===id);
  return afterNormalize(t?(state[id]||{all:t.all}):{});
}
function afterNext(row,action,person){
  row=afterNormalize(row);
  if(action==='all')return afterNormalize({all:true});
  if(action==='clear')return afterNormalize();
  if(action==='group'&&AFTER_GROUPS.includes(person)){
    return afterNormalize({groups:[...row.groups,person],people:row.people});
  }
  if(action==='removeGroup')return afterNormalize({...row,groups:row.groups.filter(sex=>sex!==person)});
  if(action==='remove')return afterNormalize({...row,people:row.people.filter(p=>p.id!==person)});
  if(action==='add'&&person&&typeof person.id==='string'&&afterPersonSex(person)){
    return afterNormalize({groups:row.groups,people:[...row.people,{id:person.id,label:person.label}]});
  }
  return row;
}
function afterReset(){afterState={};afterSignature='';}
function afterApply(raw,busy=()=>false){
  const next={};
  for(const t of AFTER_TASKS){
    if(busy('afterWork.'+t.id)&&afterState[t.id])next[t.id]=afterState[t.id];
    else if(raw?.[t.id])next[t.id]=raw[t.id];
  }
  afterState=next;afterRender();
}
function afterCanEdit(){return typeof window!=='undefined'&&!window.wpReadOnly?.()&&(window.checklistCanEdit?.()??true);}
function afterWrite(id,action,person){
  if(!afterCanEdit()||!AFTER_TASKS.some(t=>t.id===id))return;
  const row=afterNext(afterRow(id),action,person);afterState[id]=row;
  window.onAfterWorkChange?.(id,row);
  afterRender();
}
function afterAssigned(row){return row.all||row.groups.length>0||row.people.length>0;}
function afterGroupLabel(sex){return 'ALL '+sex.toLocaleUpperCase('vi')+' – Tất cả nhân viên '+sex.toLocaleLowerCase('vi');}
function afterLabels(row){
  return row.all?['ALL – Tất cả nhân viên nam và nữ']:[...row.groups.map(afterGroupLabel),...row.people.map(p=>p.label)];
}
function afterLabel(row,separator='\n'){return afterLabels(row).join(separator)||'Chưa phân công';}
function afterRender(){
  if(typeof $!=='function')return;
  const tab=$('afterWorkTab'),root=$('afterWorkTasks');if(!tab||tab.hidden||!root)return;
  const roster=afterRoster(),editable=afterCanEdit(),rows=AFTER_TASKS.map(t=>afterRow(t.id));
  const signature=JSON.stringify([roster,editable,rows]);if(signature===afterSignature)return;afterSignature=signature;
  $('afterWorkSummary').textContent=rows.filter(afterAssigned).length+'/'+AFTER_TASKS.length+' công việc đã phân công · '+roster.length+' nhân viên · '+roster.filter(p=>p.sex==='Nữ').length+' nữ · '+roster.filter(p=>p.sex==='Nam').length+' nam';
  const create=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;return el;};
  const fragment=document.createDocumentFragment();
  AFTER_TASKS.forEach((t,i)=>{
    const row=rows[i],card=create('article','after-card'+(afterAssigned(row)?' assigned':''));
    card.append(create('h3','',t.title));
    const [timing,...detail]=t.description.split('\n');
    card.append(create('p','after-timing',timing),create('p','after-detail',detail.join('\n')));
    const label=create('label','after-label','Nhân viên phụ trách');
    const selected=create('div','after-chips');
    const chips=row.all?[{id:'ALL',label:afterLabels(row)[0],action:'clear'}]:[...row.groups.map(sex=>({id:sex,label:afterGroupLabel(sex),action:'removeGroup'})),...row.people.map(p=>({...p,action:'remove'}))];
    if(!chips.length)selected.append(create('span','hint','Chưa phân công'));
    for(const p of chips){
      const chip=create('span','after-chip',p.label);
      if(editable){const b=create('button','after-remove','×');b.type='button';b.setAttribute('aria-label','Bỏ '+p.label);b.onclick=()=>afterWrite(t.id,p.action,p.id);chip.append(b);}
      selected.append(chip);
    }
    card.append(selected);
    if(editable){
      const sel=create('select','after-select');sel.id='after-select-'+t.id;
      label.htmlFor=sel.id;card.insertBefore(label,selected);
      const option=(v,txt,disabled=false)=>{const o=create('option','',txt);o.value=v;o.disabled=disabled;return o;};
      sel.append(option('','+ Chọn nhân viên phụ trách'),option('ALL','ALL – Tất cả nhân viên',row.all),
        ...AFTER_GROUPS.map(sex=>option('GROUP:'+sex,afterGroupLabel(sex),row.groups.includes(sex))));
      for(const sex of AFTER_GROUPS){
        const group=create('optgroup');group.label='Nhân viên '+sex.toLocaleLowerCase('vi');
        for(const p of roster.filter(p=>p.sex===sex))group.append(option(p.id,p.label,row.groups.includes(sex)||row.people.some(x=>x.id===p.id)));
        if(group.children.length)sel.append(group);
      }
      sel.onchange=()=>{const v=sel.value;sel.value='';if(v==='ALL')afterWrite(t.id,'all');else if(v.startsWith('GROUP:'))afterWrite(t.id,'group',v.slice(6));else {const p=roster.find(p=>p.id===v);if(p)afterWrite(t.id,'add',p);}};
      card.append(sel);
      if(!roster.length)card.append(create('p','hint','Nhập danh sách nhân sự trong tab Phân bổ nhân sự để chọn tên.'));
    }else card.insertBefore(label,selected);
    fragment.append(card);
  });
  root.replaceChildren(fragment);
}
if(typeof module!=='undefined')module.exports={AFTER_TASKS,afterRoster,afterRow,afterNext,afterAssigned,afterLabel,afterNormalize,afterPersonSex};
