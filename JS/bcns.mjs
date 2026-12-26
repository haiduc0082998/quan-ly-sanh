export function bcns(f){
 const types=['FULL','5H','SVTT','CLNB','CL A','CL B','CL C','KHÁC'],counts=types.map(()=>[0,0]),seen=new Set(),warnings=[];
 const add=(name,sex,type,grade='')=>{
 const key=name.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
 if(!key||!['nữ','nu','f','nam','m'].includes(sex.toLowerCase())){warnings.push('Dòng không hợp lệ: '+name);return;}
 if(seen.has(key)){warnings.push('Trùng tên: '+name);return;}seen.add(key);
 let t=type.toUpperCase().trim(),g=grade.toUpperCase().trim();
 if(t==='FULLTIME')t='FULL';if(t==='SH')t='5H';if(t==='SV')t='SVTT';if(t==='CL')t=g;
 if(['A','B','C'].includes(t))t='CL '+t;
 let i=types.indexOf(t);if(i<0){i=7;warnings.push('Chưa phân loại: '+name+' ('+type+')');}
 counts[i][['nam','m'].includes(sex.toLowerCase())?1:0]++;
 };
 for(const [field,sex] of [['femaleStaff','Nữ'],['maleStaff','Nam']])for(const line of String(f[field]||'').split(/\n/)){if(!line.trim())continue;const m=line.trim().match(/^(.+?)\s*[-–—]\s*(Fulltime|Full|5H|SH|SVTT|SV|CLNB|CL\s*[ABC]|A|B|C|PT|Parttime)$/i);if(m)add(m[1],sex,m[2].replace(/^CL\s*([ABC])$/i,'$1'));else warnings.push('Sai định dạng: '+line);}
 for(const line of String(f.staff||'').split(/\n/)){if(!line.trim())continue;const [n,s,t='',g='']=line.split(/[;\t]/).map(x=>x.trim());if(n&&s)add(n,s,t,g);else warnings.push('Sai định dạng: '+line);}
 const totals=counts.reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0]);
 const targets=[f.bcnsFemale,f.bcnsMale].map(x=>String(x??'').trim()!==''&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null);
 const shift=f.bcnsShift||(f.time?Number(f.time.split(':')[0])<11?'SÁNG':Number(f.time.split(':')[0])<15?'TRƯA':Number(f.time.split(':')[0])<18?'CHIỀU':'TỐI':'—');
 const report=['BCNS SK: '+(f.event||'—'),'NGÀY: '+(f.date||'').split('-').reverse().join('.'),'SẢNH: '+(f.venue||'—')+' - BUỔI '+shift,'SLK: '+(f.officialM||'—')+' PAX MẶN'+(Number(f.officialC)>0?' - '+f.officialC+' PAX CHAY':'')+' - '+(f.bcnsDP||'—')+' DP','QL IC: '+(f.bcnsQL||''),'Bếp IC: '+(f.bcnsBep||''),'Kĩ thuật IC: '+(f.bcnsKT||''),...types.flatMap((t,i)=>i===7&&!counts[i].some(Boolean)?[]:[t+': '+(counts[i].some(Boolean)?counts[i].join(' - '):'')]),'Total : '+totals.map((n,i)=>n+'/'+(targets[i]??'—')).join(' - ')].join('\n');
 return {report,counts,totals,targets,warnings};
}
