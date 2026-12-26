export const attendanceKey=name=>Array.from(String(name||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi')).map(c=>c.codePointAt(0).toString(16)).join('_');
export function attendanceRoster(f={},saved={}){
 const rows=new Map();
 for(const [field,sex] of [['femaleStaff','Nữ'],['maleStaff','Nam']]){
 for(const line of String(f[field]||'').split(/\n/)){
 const m=line.trim().match(/^(.+?)\s*[-–—]\s*(Fulltime|Full|5H|SH|SVTT|CLNB|A|SV|B|C|PT|Parttime)\s*$/i);
 if(!m)continue;const name=m[1].trim(),key=attendanceKey(name);
 if(key&&!rows.has(key))rows.set(key,{key,name,sex,grade:m[2],checked:saved?.[key]===true});
 }}
 return [...rows.values()].sort((a,b)=>a.name.localeCompare(b.name,'vi'));
}
export function attendanceTotals(f,saved){const rows=attendanceRoster(f,saved);const checked=rows.filter(x=>x.checked).length;return {attendanceExpected:rows.length,attendanceChecked:checked,attendanceMissing:rows.length-checked};}
