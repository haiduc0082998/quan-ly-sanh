// Pure allocation engine — no DOM or Firebase dependencies.
// Temporary business rules are explicit and can be replaced after approval.
export const DEFAULT_RULES = Object.freeze({
  skilledGrades:['FULL','5H','A'], doorC:false, doorMayServeTables:false,
  doorMayServeDrinks:true, shareRemainder:'per-table', preferBForGreeting:true
});
export const skilled=(s,r=DEFAULT_RULES)=>r.skilledGrades.includes(s.grade);
export const countSlots=(tables,rows,menu='Portion',drinks=false)=>{
  const t=Math.max(0,Math.floor(Number(tables)||0)), d=Math.max(0,Math.floor(Number(rows)||0));
  return {door:8,table:menu==='Share'?Math.floor(t/3)*2+(t%3):Math.ceil(t/2),drink:drinks?Math.ceil(d/2):0};
};
export function makeSlots(event,rules=DEFAULT_RULES){
  const {tables=0,rows=0,menu='Portion',drinks=false}=event, out=[];
  const add=(role,side,group,requiredGender,requiredSkilled=false)=>out.push({
    id:[role,side||'',group||''].join(':'),role,side,group,requiredGender,requiredSkilled,
    employeeId:null,locked:false,reason:null,warning:null,secondary:false
  });
  for(const side of ['Trái','Phải']) add('Làm lễ',side,'','Nam',true);
  for(const side of ['Trái','Phải']) for(let i=1;i<=2;i++) add('Đón khách',side,String(i),'Nữ');
  for(const side of ['Trái','Phải']) add('Lên món',side,'','Nữ',true);
  const t=Math.max(0,Math.floor(Number(tables)||0)), d=Math.max(0,Math.floor(Number(rows)||0));
  if(menu==='Share'){
    for(let start=1;start<=t;start+=3){
      const end=Math.min(t,start+2),n=end-start+1;
      const count=n===3?2:n; // temporary remainder rule
      for(let j=1;j<=count;j++)add('Đứng bàn','',`Bàn ${start}–${end} #${j}`,'Nữ');
    }
  }else for(let start=1;start<=t;start+=2)add('Đứng bàn','',`Bàn ${start}–${Math.min(t,start+1)}`,'Nữ');
  if(drinks)for(let start=1;start<=d;start+=2)add('Rượu nước','',`Dãy ${start}–${Math.min(d,start+1)}`,null);
  return out;
}
const rank={FULL:0,'5H':1,A:2,B:3,C:4};
function sortCandidates(a,b,role,history,rules){
  const priority=s=>{
    if(role==='Đón khách'&&rules.preferBForGreeting)return s.grade==='B'?0:skilled(s,rules)?1:2;
    if(role==='Đứng bàn')return rank[s.grade]??9;
    return 0;
  };
  const h=s=>(history||[]).filter(x=>x.employeeId===s.id&&x.role===role);
  const ac=h(a),bc=h(b);
  return priority(a)-priority(b)||ac.length-bc.length||
    (ac.length?Math.max(...ac.map(x=>Date.parse(x.date)||0)):0)-
    (bc.length?Math.max(...bc.map(x=>Date.parse(x.date)||0)):0)||
    a.name.localeCompare(b.name,'vi')||a.id.localeCompare(b.id);
}
export function eligible(s,slot,rules=DEFAULT_RULES){
  if(!s||s.active===false||!Object.hasOwn(rank,s.grade)||!['Nam','Nữ'].includes(s.gender))return false;
  if(slot.requiredGender&&s.gender!==slot.requiredGender)return false;
  if(slot.requiredSkilled&&!skilled(s,rules))return false;
  if(slot.role==='Đón khách'&&!rules.doorC&&s.grade==='C')return false;
  return true;
}
const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
export function allocate({event,staff=[],attendance=[],previous=[],history=[],busy=[],rules=DEFAULT_RULES}){
  const slots=makeSlots(event,rules),warnings=[];
  const endDate=Date.parse(event.date), startDate=endDate-30*86400000;
  const recentHistory=history.filter(x=>{const d=Date.parse(x.date);return Number.isFinite(d)&&d>=startDate&&d<=endDate;});
  const present=new Set(attendance.filter(x=>x.present===true&&(!x.date||x.date===event.date)).map(x=>x.employeeId));
  const roster=staff.filter(s=>s.active!==false&&present.has(s.id));
  const old=new Map(previous.map(s=>[s.id,s]));
  const used=new Set(),doorUsed=new Set();
  const isBusy=s=>busy.some(b=>b.employeeId===s.id&&b.eventId!==event.id&&(!b.date||!event.date||b.date===event.date)&&
    (!event.start||!event.end||!b.start||!b.end||overlap(event,b)));
  for(const slot of slots){
    const p=old.get(slot.id);
    if(!p?.locked)continue;
    slot.employeeId=p.employeeId||null;slot.locked=true;
    if(slot.employeeId){
      used.add(slot.employeeId);
      if(slot.role!=='Đứng bàn'&&slot.role!=='Rượu nước')doorUsed.add(slot.employeeId);
      const s=staff.find(x=>x.id===slot.employeeId);
      if(!eligible(s,slot,rules)||!present.has(slot.employeeId)||isBusy(s))
        slot.warning='Nhân viên nghỉ, không hợp lệ hoặc trùng lịch';
    }
  }
  const order={'Làm lễ':0,'Lên món':1,'Đón khách':2,'Đứng bàn':3,'Rượu nước':4};
  const queue=slots.filter(s=>!s.locked).sort((a,b)=>order[a.role]-order[b.role]||
    (a.role==='Đón khách'?(Number(a.group)-Number(b.group)):0)||
    (a.role==='Đứng bàn'?((Number(a.group.match(/#(\d+)$/)?.[1])||1)-(Number(b.group.match(/#(\d+)$/)?.[1])||1)):0)||
    (a.side===b.side?0:a.side==='Trái'?-1:b.side==='Trái'?1:0));
  for(const slot of queue){
    const candidates=roster.filter(s=>eligible(s,slot,rules)&&!used.has(s.id)&&!isBusy(s)&&
      !(doorUsed.has(s.id)&&slot.role!=='Rượu nước'));
    candidates.sort((a,b)=>sortCandidates(a,b,slot.role,recentHistory,rules));
    let chosen=candidates[0],secondary=false;
    if(!chosen&&slot.role==='Rượu nước'&&rules.doorMayServeDrinks){
      const doors=slots.filter(x=>x.employeeId&&['Làm lễ','Lên món','Đón khách'].includes(x.role));
      const already=new Set(slots.filter(x=>x.role==='Rượu nước'&&x.employeeId).map(x=>x.employeeId));
      const options=doors.map(x=>roster.find(s=>s.id===x.employeeId)).filter(s=>s&&!already.has(s.id)&&!isBusy(s));
      options.sort((a,b)=>sortCandidates(a,b,slot.role,recentHistory,rules));
      chosen=options[0];secondary=!!chosen;
    }
    if(chosen){
      slot.employeeId=chosen.id;slot.secondary=secondary;
      if(!secondary)used.add(chosen.id);
      if(['Làm lễ','Lên món','Đón khách'].includes(slot.role))doorUsed.add(chosen.id);

    }else slot.reason=slot.requiredSkilled?`Thiếu 1 ${slot.requiredGender==='Nam'?'nam':'nữ'} cứng`:
      slot.requiredGender==='Nữ'?'Thiếu 1 nữ':'Thiếu 1 người';
  }
  // Locked assignments may contain conflicts: preserve them, but surface the problem.
  const owners=new Map();
  for(const slot of slots.filter(x=>x.employeeId)){
    const list=owners.get(slot.employeeId)||[];list.push(slot);owners.set(slot.employeeId,list);
  }
  for(const assignments of owners.values())if(assignments.length>1){
    const door=assignments.filter(x=>['Làm lễ','Lên món','Đón khách'].includes(x.role));
    const drink=assignments.filter(x=>x.role==='Rượu nước');
    const allowed=rules.doorMayServeDrinks&&assignments.length===2&&door.length===1&&drink.length===1;
    if(!allowed)for(const slot of assignments)slot.warning='Trùng nhân viên trong cùng tiệc';
    else drink[0].secondary=true;
  }
  const tableGroups=new Map();
  for(const slot of slots.filter(x=>x.role==='Đứng bàn'&&x.employeeId)){
    const key=slot.group.replace(/ #\d+$/,'');const list=tableGroups.get(key)||[];list.push(slot);tableGroups.set(key,list);
  }
  for(const group of tableGroups.values()) if(group.every(x=>staff.find(s=>s.id===x.employeeId)?.grade==='C'))
    for(const slot of group) if(!slot.warning)slot.warning='Chưa có người biết việc';
  const missing=slots.filter(s=>!s.employeeId).length;
  return {slots,missing,warnings:[...warnings,...slots.filter(s=>s.warning).map(s=>({slotId:s.id,message:s.warning}))],counts:countSlots(event.tables,event.rows,event.menu,event.drinks)};
}
export function swap(slots,aId,bId,staff,rules=DEFAULT_RULES){
  const a=slots.find(x=>x.id===aId),b=slots.find(x=>x.id===bId);
  if(!a||!b||a.locked||b.locked)throw Error('Ô không tồn tại hoặc đã khóa');
  const sa=staff.find(s=>s.id===a.employeeId),sb=staff.find(s=>s.id===b.employeeId);
  if((sb&&!eligible(sb,a,rules))||(sa&&!eligible(sa,b,rules)))throw Error('Không đúng điều kiện vị trí');
  [a.employeeId,b.employeeId]=[b.employeeId,a.employeeId];a.locked=true;b.locked=true;
  return slots;
}

