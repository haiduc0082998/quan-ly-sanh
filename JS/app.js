import {bcns} from './bcns.mjs?v=23.9.6';
// Đăng nhập, phân quyền, sảnh, tự lưu và đồng bộ.
// Dùng chung các biến và hàm của phan-bo.js và dem-khach.js ($, esc, ids, model, guest, ...).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence,
  Bytes, collection, doc, getDoc, getDocFromServer, getDocs, setDoc, updateDoc, writeBatch, runTransaction,
  onSnapshot, query, orderBy, limit, where, arrayUnion, arrayRemove, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { attendanceRoster } from './attendance-core.mjs?v=23.9.6';
import { eventMetrics, aggregateDashboard, csvText } from './dashboard-core.mjs?v=23.5';
import { firebaseConfig } from './firebase-config.js';
import { createDailyChecklist } from './daily-checklist.mjs?v=24.0';
import { dailyItemIds, validDailyDate } from './daily-checklist-data.mjs?v=24.0';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Bộ nhớ đệm giúp nhập tiếp khi mất mạng; có mạng lại thì tự gửi lên.
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const PAGE = 100;
const FIELDS = [...ids.filter((k) => k !== 'venue'), 'officialM', 'officialC','officialChild','childMenu','bcnsFemale','bcnsMale','bcnsQL','bcnsBep','bcnsKT','bcnsShift','bcnsDP'];
const HALL_NUM = { pax: [1, 50, 10], bar: [0, 4, 2], belt: [0, 2, 1], wash: [0, 2, 1], special: [0, 20, 1], care: [0, 20, 0] };

let me = null; // { email, name, role, halls }
let halls = new Map();
let users = [];
let usersReady = false;
let hallsReady = false;

const OWNER_EMAILS = new Set(['haiduct552@gmail.com', 'minhtam422@gmail.com']);
const ownerEmail = email => OWNER_EMAILS.has(email);
const isOwner = () => !!me && ownerEmail(me.email);
const isMain = () => isOwner() || me?.role === 'main';
const isDeveloperViewer = () => !isOwner() && me?.role === 'developer-viewer';
// Checklist theo ngày là công việc chung tại cơ sở, không thuộc một tiệc riêng.
const canDailyWrite = () => !!me && (isMain() || (!isDeveloperViewer() && me.role==='sub' && (me.halls?.length||0)>0));
const canDailyRead = () => canDailyWrite() || isDeveloperViewer();
let dailyChecklist = null;
function getDailyChecklist(){return dailyChecklist ||= createDailyChecklist({
  canWrite:canDailyWrite,
  syncChanged:()=>showSync(),
  explain:e=>e?.code==='permission-denied'
    ? 'Không thể truy cập checklist. Quản trị viên cần kiểm tra quyền tài khoản và Publish Firestore Rules V24.0.'
    : 'Không đồng bộ được checklist: '+(e?.message||'Vui lòng thử lại.'),
  subscribe(day,receive,failed){
    if(!canDailyRead()||!validDailyDate(day)){failed({code:'permission-denied'});return ()=>{};}
    return onSnapshot(collection(db,'dailyChecklist',day,'items'),{includeMetadataChanges:true},snap=>{
      const data=Object.fromEntries(snap.docs.filter(d=>dailyItemIds.has(d.id)).map(d=>[d.id,d.data({serverTimestamps:'estimate'})]));
      receive(data,snap.metadata);
    },failed);
  },
  async write(day,id,{status,note}){
    if(!auth.currentUser||!canDailyWrite()||!validDailyDate(day)||!dailyItemIds.has(id))throw {code:'permission-denied'};
    const ref=doc(db,'dailyChecklist',day,'items',id);
    const actor=actorNow();
    const patch={};
    if(status==='pass'||status==='fail')Object.assign(patch,{status,checkedAt:serverTimestamp(),checkedBy:actor.actorName,checkedEmail:actor.actorEmail,checkedUid:actor.actorUid});
    if(note!==undefined)Object.assign(patch,{note:String(note).slice(0,500),noteUpdatedAt:serverTimestamp(),noteUpdatedEmail:actor.actorEmail,noteUpdatedUid:actor.actorUid});
    if(status==='pass'||status==='fail')return setDoc(ref,patch,{merge:true});
    if(note!==undefined)return updateDoc(ref,patch);
  }
});}
let ownerDev=false;
const canDeveloper=()=>isDeveloperViewer()||(isOwner()&&ownerDev);
// Technical credentials are never staff-assignment candidates. They remain visible
// in the separate account/security inventory so access is not concealed.
const isOperationalAccount=u=>!!u && !ownerEmail(u.email) && u.role!=='developer-viewer' && u.accountType!=='technical';
const isTechnicalAccount=u=>!!u && !isOperationalAccount(u);
function drawOwnerDev(){
 const panel=$('ownerDevPanel');if(panel)panel.hidden=!isOwner();
 const nav=$('navDeveloper');if(nav)nav.hidden=!canDeveloper();
 if(isOwner())$('meRole').textContent=ownerDev?'Chủ sở hữu – Developer':'Chủ sở hữu';
 const status=$('ownerDevStatus');if(status)status.textContent=ownerDev?'Đã bật Developer · Đã đồng bộ Firebase':'Chưa bật Developer';
 const off=$('ownerDevOff');if(off)off.hidden=!ownerDev;
}
window.wpReadOnly = isDeveloperViewer;
let auditEnabled = true;
const auditActions = {
  'hall.create':'Tạo sảnh','hall.update':'Sửa sảnh','hall.delete':'Xóa sảnh',
  'event.create':'Tạo tiệc','event.update':'Cập nhật tiệc','event.delete':'Xóa tiệc',
  'user.create':'Thêm tài khoản','user.update':'Phân quyền tài khoản','user.delete':'Xóa tài khoản','login':'Đăng nhập'
};
function actorNow() {
  const u=auth.currentUser;
  return {actorEmail:u?.email?.toLowerCase()||'',actorUid:u?.uid||'',actorName:(u?.displayName||u?.email||'').slice(0,200)};
}
function auditEntry(ref, action, fields=[], label='', actor=actorNow()) {
  const parts=ref.path.split('/');
  return {...actor,at:serverTimestamp(),action,target:parts.join('~'),
    hallId:parts[0]==='halls'?parts[1]:'',eventId:parts[2]==='events'?parts[3]:'',
    label:String(label||ref.id).slice(0,250),fields:fields.slice(0,100)};
}
function addAudit(writer, ref, action, fields=[], label='', actor=actorNow()) {
  if(!auditEnabled)return;
  const entry=auditEntry(ref,action,fields,label,actor);
  const log=doc(collection(db,'auditLogs'));
  writer.set(log,entry);
  writer.set(doc(db,'auditHeads',entry.target),{logId:log.id,actorEmail:entry.actorEmail,actorUid:entry.actorUid,at:entry.at,action});
}
function auditSet(writer,ref,data,action,label,actor) {
  writer.set(ref,data);addAudit(writer,ref,action,Object.keys(data),label,actor);
}
function auditUpdate(writer,ref,patch,action,label,actor) {
  writer.update(ref,patch);addAudit(writer,ref,action,Object.keys(patch).filter(k=>k!=='updatedAt'&&k!=='updatedBy'),label,actor);
}
function auditDelete(writer,ref,action,label,actor) {
  writer.delete(ref);addAudit(writer,ref,action,[],label,actor);
}
function commitUpdate(ref,patch,action,label) {
  const batch=writeBatch(db);auditUpdate(batch,ref,patch,action,label);return batch.commit();
}
async function detectAudit() {
  try {await getDocFromServer(doc(db,'system','audit-v215'));auditEnabled=true;}
  catch(e){auditEnabled=e.code!=='permission-denied';}
}
function auditLogin(user, technical = false) {
  if(!auditEnabled)return;
  const entry=auditEntry(technical ? doc(db,'developerAccess',user.uid) : userRef(user.email.toLowerCase()),'login',[],technical ? 'Developer Viewer · '+user.email : user.email);
  return setDoc(doc(collection(db,'auditLogs')),entry);
}
const eventLabel = () => [halls.get(openEvent.hid)?.name,$('event').value].filter(Boolean).join(' · ');

const byName = (a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true });
const userRef = (email) => doc(db, 'users', email);
const hallRef = (id) => doc(db, 'halls', id);
const eventRef = (hid, eid) => doc(db, 'halls', hid, 'events', eid);

/* ---------- Tiện ích ---------- */
let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4500);
}
function explain(e) {
  console.error(e);
  if (e?.code === 'permission-denied') return 'Bạn không có quyền làm việc này.';
  if (e?.code === 'unavailable' || !navigator.onLine) return 'Đang mất mạng. Hãy thử lại khi có mạng.';
  return 'Có lỗi: ' + (e?.message || e);
}
const fail = (e) => toast(explain(e));
const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: me?.name || me?.email || '' });
const sumTables = (layout) => parseLayout(layout).flat().reduce((a, b) => a + b, 0);
function showDate(d) {
  return d ? d.split('-').reverse().join('/') : 'Chưa có ngày';
}
function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function miniPlan(layout) {
  try {
    const side = (s) => s.map((n) => `<i>${'<u></u>'.repeat(n)}</i>`).join('');
    const [a, b] = parseLayout(layout);
    return `<div class="plan" aria-hidden="true">${side(a)}<s></s>${side(b)}</div>`;
  } catch {
    return '';
  }
}

/* ---------- Trạng thái lưu ---------- */
const sync = { pending: false };
function showSync() {
  const el = $('sync');
  if (!me) return (el.textContent = '');
  const busy = sync.pending || dirty.size > 0 || swaps > 0 || dailyChecklist?.hasUnsynced();
  const s = !navigator.onLine ? 'offline' : busy ? 'saving' : 'ok';
  el.dataset.s = s;
  el.textContent = s === 'offline' ? (busy ? 'Mất mạng, sẽ gửi sau' : 'Mất mạng') : s === 'saving' ? 'Đang lưu' : 'Đã lưu';
}
addEventListener('online', showSync);
addEventListener('offline', showSync);

/* ---------- Màn hình ---------- */
const VIEWS = ['vLoading', 'vLogin', 'vProblem', 'vHome', 'vHall', 'vUsers', 'vEvent', 'vAudit', 'vDeveloper', 'vDashboard', 'vDailyChecklist'];
function show(id) {
  if(id!=='vDailyChecklist'&&!$('vDailyChecklist').hidden)dailyChecklist?.close();
  if (id !== 'vDashboard' && dashboardStops.length) clearDashboard();
  VIEWS.forEach((v) => ($(v).hidden = v !== id));
  const nav = id === 'vUsers' ? 'users' : id === 'vAudit' ? 'audit' : id === 'vDeveloper' ? 'developer' : 'home';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === nav));
}
function problem(text) {
  $('problemText').textContent = text;
  show('vProblem');
}

let route = { hid: null, eid: null, page: 'home' };
function readRoute() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'checklist') return {page:'daily-checklist',hid:null,eid:null,day:validDailyDate(p[1])?p[1]:''};
  if (p[0] === 'dashboard') return { page: 'dashboard', hid: null, eid: null };
  if (p[0] === 'lich-su') return { page: 'audit', hid: null, eid: null };
  if (p[0] === 'developer') return { page: 'developer', hid: null, eid: null };
  if (p[0] === 'phan-quyen') return { page: 'users', hid: null, eid: null };
  if (p[0] === 'sanh' && p[1]) return { page: p[2] === 'tiec' && p[3] ? 'event' : 'hall', hid: p[1], eid: p[3] || null, checklist: p[4] === 'checklist', conveyor: p[4] === 'conveyor' };
  return { page: 'home', hid: null, eid: null };
}
addEventListener('hashchange', go);

function go() {
  if (!me) return;
  const next = readRoute();
  if(route.page==='daily-checklist'&&next.page!=='daily-checklist'&&canDailyRead()&&dailyChecklist&&!dailyChecklist.confirmLeave()){location.hash='#/checklist'+(route.day?'/'+route.day:'');return;}
  if (next.eid !== openEvent.eid || next.hid !== openEvent.hid) closeEvent();
  if (next.page !== 'hall' || next.hid !== openHall.hid) closeHall();
  route = next;
  if(route.page==='daily-checklist'){
    if(!canDailyRead()){location.hash='#/';return;}
    show('vDailyChecklist');getDailyChecklist().open(route.day);return;
  }
  if (route.page === 'dashboard') {
    if (!isMain() || isDeveloperViewer()) { clearDashboard(); location.hash = '#/'; return; }
    if (!hallsReady) return show('vLoading');
    show('vDashboard'); openDashboard(); return;
  }
  if (route.page === 'developer') {
    if (!canDeveloper()) return (location.hash = '#/');
    show('vDeveloper');
    window.wpDeveloperConsoleInit?.({
      email:me.email,uid:auth.currentUser?.uid||'',role:isOwner()?'Chủ sở hữu – Developer':me.role,enabled:true,owner:isOwner(),build:'WP SMART F&B V23.4 · Management Dashboard',
      updates:{
        async list(){if(!canDeveloper())throw Error('Không có quyền Developer.');const q=await getDocs(query(collection(db,'developerUpdates'),orderBy('createdAt','desc'),limit(50)));return q.docs.map(x=>({id:x.id,...x.data()}));},
        async create(item){if(!isOwner()||!ownerDev)throw Error('Chỉ Chủ sở hữu – Developer được đăng cập nhật.');
          const ref=doc(collection(db,'developerUpdates'));const batch=writeBatch(db);
          auditSet(batch,ref,{title:item.title,summary:item.summary,version:item.version,branch:item.branch,commitSha:item.commitSha,status:'review',notes:'',createdBy:me.email,createdAt:serverTimestamp(),updatedBy:me.email,updatedAt:serverTimestamp()},'developer.create',item.title);
          await batch.commit();return ref.id;},
        async decide(id,status){if(!isOwner()||!ownerDev)throw Error('Chỉ Chủ sở hữu – Developer được phê duyệt.');
          if(!['approved','rejected'].includes(status))throw Error('Trạng thái không hợp lệ.');
          const ref=doc(db,'developerUpdates',id);const snap=await getDocFromServer(ref);
          if(!snap.exists()||!['draft','review'].includes(snap.data().status))throw Error('Bản cập nhật không còn chờ duyệt.');
          const patch={status,updatedBy:me.email,updatedAt:serverTimestamp()};
          patch[status==='approved'?'approvedBy':'rejectedBy']=me.email;
          patch[status==='approved'?'approvedAt':'rejectedAt']=serverTimestamp();
          await commitUpdate(ref,patch,'developer.update',id+' '+status);
        }
      },
      async health(){if(!canDeveloper()||!auth.currentUser)throw Error('Không có quyền Developer.');
        const start=performance.now();
        const marker=await getDocFromServer(doc(db,'system','audit-v215'));
        const latency=Math.round(performance.now()-start);
        const data={firebase:'Truy cập thành công · '+latency+' ms',auditMarker:marker.exists()?'Hiện hữu':'Không có tài liệu marker',halls:'—',users:'—'};
        if(isOwner()){const [hs,us]=await Promise.all([getDocs(collection(db,'halls')),getDocs(collection(db,'users'))]);data.halls=hs.size;data.users=us.size;}
        return data;},
      check:async()=>{
        if(!canDeveloper()||!auth.currentUser)throw Error('Quyền Developer không còn hiệu lực.');
        if(isOwner()){
          await getDocFromServer(userRef(me.email));
          return 'Firebase: kết nối thành công · Chủ sở hữu – Developer · TEST chỉ trong trình duyệt; quyền LIVE không thay đổi.';
        }
        const docRef=doc(db,'developerAccess',auth.currentUser.uid);
        const access=await getDocFromServer(docRef);
        let ok=access.exists()&&access.data().enabled===true&&access.data().email===me.email;
        if(!access.exists()) {
          const profile=await getDocFromServer(userRef(me.email));
          ok=profile.exists()&&profile.data().role==='developer-viewer';
        }
        if(!ok)throw Error('Quyền Developer đã bị thu hồi hoặc không khớp Firebase.');
        let auditState='không xác định';
        try{await getDocFromServer(doc(db,'system','audit-v215'));auditState='có thể đọc marker';}
        catch(e){auditState=e.code||'không thể đọc';}
        return 'Firebase: kết nối thành công · Quyền Developer: hợp lệ · Audit marker: '+auditState+' · Môi trường: LIVE chỉ xem (TEST chỉ trong trình duyệt).';
      }
    });
    return;
  }
  if (route.page === 'audit') {
    if (!isOwner()) return (location.hash = '#/');
    show('vAudit'); loadDeveloperAccess(); return loadAudit();
  }
  if (route.page === 'users') {
    if (!isMain()) return (location.hash = '#/');
    show('vUsers');
    return drawUsers();
  }
  if (route.hid) {
    if (!hallsReady && !halls.has(route.hid)) return show('vLoading');
    if (!halls.has(route.hid)) {
      toast('Sảnh này không còn hoặc bạn không có quyền vào.');
      return (location.hash = '#/');
    }
    if (route.page === 'event') return startEvent();
    return startHall();
  }
  show('vHome');
  drawHome();
}

/* ---------- Đăng nhập ---------- */
$('btnGoogle').onclick = async () => {
  $('loginError').textContent = '';
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    console.error(e);
    $('loginError').textContent =
      {
        'auth/popup-closed-by-user': '',
        'auth/cancelled-popup-request': '',
        'auth/popup-blocked': 'Trình duyệt đang chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên rồi bấm lại.',
        'auth/unauthorized-domain': `Tên miền ${location.hostname} chưa được thêm vào Firebase (Authentication → Settings → Authorized domains).`,
        'auth/operation-not-allowed': 'Đăng nhập Google chưa được bật trong Firebase (Authentication → Sign-in method).',
        'auth/configuration-not-found': 'Authentication chưa được bật trong Firebase.',
        'auth/network-request-failed': 'Không có mạng. Hãy thử lại.',
      }[e.code] ?? 'Không đăng nhập được. Nếu đang mở trong Zalo hoặc Facebook, hãy mở trang bằng Chrome hoặc Safari.';
  }
};
$('btnLogout').onclick = async () => {
  flush();
  if ((sync.pending || dailyChecklist?.hasUnsynced()) && !confirm('Còn thay đổi chưa gửi lên được. Đăng xuất bây giờ sẽ mất các thay đổi đó. Vẫn đăng xuất?')) return;
  stopAll();
  window.clForgetGoogleToken();
  await signOut(auth);
  // Xóa dữ liệu đệm để người dùng máy sau không xem được.
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (e) {
    console.warn(e);
  }
  location.hash = '#/';
  location.reload();
};

let unsubs = [];
let hallUnsubs = new Map();
function stopAll() {
  dailyChecklist?.close();
  clearDashboard();
  window.clReset?.(true);
  closeEvent();
  closeHall();
  unsubs.forEach((f) => f());
  hallUnsubs.forEach((f) => f());
  unsubs = [];
  hallUnsubs = new Map();
}

onAuthStateChanged(auth, async (user) => {
  ownerDev=false; window.wpDeveloperConsoleReset?.();
  stopAll();
  auditRequest++;auditRows=[];auditLimit=100;$('auditList').innerHTML='';$('auditStatus').textContent='';$('auditCount').textContent='';$('auditSetup').hidden=true;
  me = null;
  halls = new Map();
  hallsReady = false;
  $('me').hidden = $('topNav').hidden = !user;
  if (!user) return show('vLogin');
  show('vLoading');
  const email = user.email.toLowerCase();
  await detectAudit();
  if(auth.currentUser?.uid!==user.uid)return;
  const technicalRef = doc(db,'developerAccess',user.uid);
  if (!ownerEmail(email)) {
    try {
      const access = await getDocFromServer(technicalRef);
      if (auth.currentUser?.uid !== user.uid) return;
      if (access.exists()) {
        if (access.data().enabled !== true || access.data().email !== email) return problem('Tài khoản kỹ thuật chưa được cấp quyền hoặc đã bị khóa.');
        if (!auditEnabled) return problem('Cần bật nhật ký bảo mật trước khi mở Developer Viewer.');
        await auditLogin(user,true);
        if (auth.currentUser?.uid !== user.uid) return;
        applyMe(user,email,{role:'developer-viewer',halls:[]});
        unsubs.push(onSnapshot(technicalRef,{includeMetadataChanges:true},s=>{
          if (!s.metadata.fromCache && (!s.exists() || s.data().enabled !== true || s.data().email !== email)) {
            stopAll();me=null;halls.clear();problem('Quyền Developer Viewer đã bị thu hồi.');signOut(auth).catch(console.warn);
          }
        },e=>{stopAll();me=null;problem(explain(e));}));
        return;
      }
    } catch(e) {
      // Older Rules or offline login: never grant technical access based on cached credentials.
      if(e.code !== 'permission-denied') return problem(explain(e));
    }
  }
  const profile = { name: user.displayName || '', photo: user.photoURL || '', lastLogin: serverTimestamp() };
  try {
    const snap = await getDoc(userRef(email));
    if (snap.exists()) {
      if (snap.data().role !== 'developer-viewer' || ownerEmail(email)) updateDoc(userRef(email), profile).catch(console.warn);
    }
    else {
      const base = { email, halls: [], ...profile };
      // Quyền chủ sở hữu do Rules quyết định, không dựa vào tài liệu hồ sơ.
      await setDoc(userRef(email), { ...base, role: 'sub' });
    }
  } catch (e) {
    console.error(e);
    if (e.code !== 'unavailable')
      return problem(
        e.code === 'permission-denied'
          ? 'Firestore đang từ chối truy cập. Hãy dán nội dung tệp firestore.rules vào Firebase (Firestore Database → Rules) rồi bấm Publish.'
          : 'Không kết nối được Firestore. Kiểm tra dự án đã tạo Firestore Database chưa. ' + (e.message || '')
      );
  }
  if(auth.currentUser?.uid!==user.uid)return;
  auditLogin(user)?.catch(e=>console.warn('audit login',e));
  unsubs.push(onSnapshot(userRef(email), (s) => applyMe(user, email, s.data()), (e) => problem(explain(e))));
});

let watching = null;
function applyMe(user, email, d) {
  const before = me?.role;
  const nextRole = ownerEmail(email) ? 'main' : (d?.role || 'sub');
  if (before && before !== nextRole && (before === 'developer-viewer' || nextRole === 'developer-viewer')) {
    dirty.clear();stopAll();me=null;halls.clear();
    problem('Quyền tài khoản đã thay đổi. Vui lòng đăng nhập lại.');
    signOut(auth).catch(console.warn);
    return;
  }
  me = { email, name: user.displayName || email, role: nextRole, halls: d?.halls || [] };
  const previousOwnerDev=ownerDev;
  ownerDev=isOwner() && d?.developerEnabled===true;
  if(previousOwnerDev && !ownerDev)window.wpDeveloperConsoleReset?.();
  $('meName').textContent = me.name;
  $('meRole').textContent = isOwner() ? 'Chủ sở hữu' : isMain() ? 'Admin chính' : isDeveloperViewer() ? 'Developer · chỉ xem' : 'Admin phụ';
  $('btnAddEvent').hidden = isDeveloperViewer();
  $('viewerNote').hidden = !isDeveloperViewer();
  $('navAudit').hidden = !isOwner();
  drawOwnerDev();
  $('btnDelEvent').hidden = !isOwner();
  $('btnDelHall').hidden = !isOwner() || !editing;
  $('auditSetup').hidden = !isOwner() || auditEnabled;
  $('navUsers').hidden = $('btnAddHall').hidden = $('btnEditHall').hidden = !isMain();
  if (before !== me.role || watching !== email) {
    watching = email;
    hallUnsubs.forEach((f) => f());
    hallUnsubs = new Map();
    halls = new Map();
    hallsReady = false;
  }
  watchHalls();
  showSync();
  go();
}

// Admin chính nghe toàn bộ sảnh. Admin phụ chỉ nghe từng sảnh được giao.
function watchHalls() {
  if (isMain() || isDeveloperViewer()) {
    if (hallUnsubs.has('*')) return;
    hallUnsubs.set('*', onSnapshot(collection(db, 'halls'), (q) => {
      halls = new Map(q.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      hallsReady = true;
      hallsChanged();
    }, fail));
    if (isDeveloperViewer()) return;
    hallUnsubs.set('users', onSnapshot(collection(db, 'users'), (q) => {
      users = q.docs.map((d) => ({ email: d.id, name: '', halls: [], ...d.data() }));
      usersReady = true;
      const wait = users.filter(isPending).length;
      $('pendingBadge').hidden = !wait;
      $('pendingBadge').textContent = wait;
      if (route.page === 'users') drawUsers();
      if (route.page === 'home') drawHome();
    }, fail));
    return;
  }
  const want = new Set(me.halls);
  for (const [id, stop] of hallUnsubs)
    if (!want.has(id)) {
      stop();
      hallUnsubs.delete(id);
      halls.delete(id);
    }
  const seen = new Set(halls.keys());
  const done = (id) => {
    seen.add(id);
    hallsReady = [...want].every((x) => seen.has(x));
    hallsChanged();
  };
  for (const id of want)
    if (!hallUnsubs.has(id))
      hallUnsubs.set(id, onSnapshot(hallRef(id), (s) => {
        if (s.exists()) halls.set(id, { id, ...s.data() });
        else halls.delete(id);
        done(id);
      }, (e) => {
        console.warn(e);
        halls.delete(id);
        hallUnsubs.delete(id);
        done(id);
      }));
  if (!want.size) hallsReady = true;
}
function hallsChanged() {
  if (route.page === 'users') return drawUsers();
  if (route.page === 'audit' || route.page === 'developer') return;
  if (openEvent.eid && halls.has(openEvent.hid)) {
    $('venue').value = halls.get(openEvent.hid).name;
    return drawEventHead();
  }
  go();
}

/* ---------- Danh sách sảnh ---------- */
function drawHome() {
  $('dailyHomeLink').hidden=!canDailyRead();
  const list = [...halls.values()].sort(byName);
  $('homeNote').textContent = list.length ? (isMain() ? `${list.length} sảnh` : `Bạn được giao ${list.length} sảnh`) : '';
  if (!hallsReady) return ($('hallCards').innerHTML = '<div class="empty">Đang tải…</div>');
  if (!list.length && !isMain())
    return ($('hallCards').innerHTML = isMain()
      ? '<div class="empty"><b>Chưa có sảnh nào.</b><br>Bấm “Thêm sảnh” để nhập tên và dãy bàn.</div>'
      : `<div class="empty"><b>Bạn chưa được giao sảnh nào.</b><br>Gửi Gmail <b>${esc(me.email)}</b> cho admin chính. Khi được giao, sảnh sẽ tự hiện ở đây.</div>`);
  $('hallCards').innerHTML = list
    .map((h) => {
      let tables = '?';
      try {
        tables = sumTables(h.layout);
      } catch {}
      const who = users.filter((u) => isOperationalAccount(u) && u.role === 'sub' && (u.halls||[]).includes(h.id)).map((u) => u.name || u.email);
      return `<a class="card" href="#/sanh/${h.id}"><h2>${esc(h.name)}</h2>${miniPlan(h.layout)}<p class="hint">${tables} bàn · ${esc(h.pax)} khách/bàn${isMain() ? '<br>Phụ trách: ' + (esc(who.join(', ')) || 'chưa giao') : ''}</p></a>`;
    })
    .join('') + (isMain() && !isDeveloperViewer()
      ? '<a class="card dash" href="#/dashboard"><h2>📊 Dashboard</h2><p class="hint">Báo cáo ngày · ca · sảnh<br>Nhân sự · Bàn · Khách</p></a>' : '');
}

/* ---------- Management Dashboard — Firestore read-only ---------- */
let dashboardStops = [], dashboardToken = 0, dashboardRows = [], dashboardReady = false;
const canDashboard = () => !!auth.currentUser && isMain() && !isDeveloperViewer() && route.page === 'dashboard';
function clearDashboard() {
  dashboardToken++;
  for (const stop of dashboardStops) stop();
  dashboardStops = [];
  dashboardRows = [];
  dashboardReady = false;
  $('dashStats').innerHTML = $('dashRows').innerHTML = '';
  $('dashStatus').textContent = '';
  $('dashExport').disabled = true;
}
function openDashboard() {
  if (!canDashboard()) return clearDashboard();
  if (!$('dashDate').value)
    $('dashDate').value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const select = $('dashHall'), selected = select.value;
  select.innerHTML = '<option value="">Tất cả sảnh</option>' + [...halls.values()].sort(byName)
    .map(h => '<option value="' + esc(h.id) + '">' + esc(h.name) + '</option>').join('');
  if (halls.has(selected)) select.value = selected;
  loadDashboard();
}
async function loadDashboard() {
  clearDashboard();
  if (!canDashboard()) return;
  const date = $('dashDate').value, chosenHall = $('dashHall').value, token = dashboardToken;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $('dashStatus').textContent = 'Hãy chọn ngày hợp lệ.'; return; }
  if (!navigator.onLine) { $('dashStatus').textContent = 'Cần kết nối mạng để xác minh quyền và tải báo cáo mới nhất.'; return; }
  $('dashStatus').textContent = 'Đang kiểm tra quyền và tải dữ liệu từ máy chủ…';
  try {
    // Prevent stale local role cache from granting the report after a revocation.
    if (!isOwner()) {
      const profile = await getDocFromServer(userRef(me.email));
      if (!profile.exists() || profile.data().role !== 'main') throw Error('Tài khoản không còn quyền Admin chính.');
    }
    if (token !== dashboardToken || !canDashboard()) return;
    const selected = [...halls.values()].filter(h => !chosenHall || h.id === chosenHall);
    const results = new Map();
    if (!selected.length) { dashboardReady = true; renderDashboard(); return; }
    for (const hall of selected) {
      const stop = onSnapshot(
        query(collection(db, 'halls', hall.id, 'events'), where('f.date', '==', date)),
        { includeMetadataChanges: true },
        snapshot => {
          if (token !== dashboardToken || !canDashboard()) return;
          results.set(hall.id, {
            confirmed: !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites,
            rows: snapshot.docs.map(d => {
              const e = d.data();
              return {
                hallName: hall.name, eventName: e.f?.event || 'Tiệc chưa đặt tên',
                date, time: e.f?.time || '', ...eventMetrics(e)
              };
            })
          });
          dashboardRows = [...results.values()].flatMap(x => x.rows);
          dashboardReady = results.size === selected.length && [...results.values()].every(x => x.confirmed);
          renderDashboard();
        },
        error => {
          if (token !== dashboardToken) return;
          clearDashboard();
          $('dashStatus').textContent = 'Lỗi tải dữ liệu báo cáo: ' + explain(error);
        }
      );
      dashboardStops.push(stop);
    }
  } catch (error) {
    if (token !== dashboardToken) return;
    clearDashboard();
    $('dashStatus').textContent = 'Không thể xem báo cáo: ' + (error.message || explain(error));
  }
}
function dashboardFilteredRows() {
  const shift = $('dashShift').value;
  return dashboardRows.filter(row => shift === 'all' || row.shift === shift)
    .sort((a, b) => a.time.localeCompare(b.time) || a.hallName.localeCompare(b.hallName, 'vi'));
}
function renderDashboard() {
  if (!canDashboard()) return clearDashboard();
  const rows = dashboardFilteredRows(), sum = aggregateDashboard(rows);
  const display = value => value == null ? '—' : Number(value).toLocaleString('vi-VN');
  const total = (a, b) => a == null || b == null ? null : a + b;
  const stats = [
    ['Tổng lượt nhân sự', sum.staff, sum.staffMissing],
    ['Danh sách điểm danh',sum.attendanceExpected],['Đã điểm danh',sum.attendanceChecked],['Chưa điểm danh',sum.attendanceMissing],
    ['Tổng số bàn (layout)', sum.tables, sum.tablesMissing],
    ['Bàn đang mở', sum.openTables, sum.openTablesMissing],
    ['Nhân sự / bàn', sum.staffMissing || sum.tablesMissing || !sum.tables ? null : (sum.staff / sum.tables).toFixed(2).replace('.', ','), 0],
    ['Tổng số tiệc', sum.events, 0],
    ['Khách mặn thực tế', sum.m, sum.mMissing],
    ['Khách chay thực tế', sum.c, sum.cMissing],
    ['Khách mặn chính thức', sum.officialM, sum.officialMMissing],
    ['Khách chay chính thức', sum.officialC, sum.officialCMissing],
    ['Tổng khách thực tế', total(sum.m, sum.c), Math.max(sum.mMissing, sum.cMissing)],
    ['Tổng khách chính thức', total(sum.officialM, sum.officialC), Math.max(sum.officialMMissing, sum.officialCMissing)]
  ];
  $('dashStats').innerHTML = stats.map(([label, value, missing]) =>
    '<div class="panel"><small>' + esc(label) + '</small><h2 style="margin:8px 0">' +
    (value === null ? '—' : (typeof value === 'string' ? esc(value) : display(value))) + '</h2>' +
    (missing ? '<small class="hint">Thiếu dữ liệu ' + missing + ' tiệc</small>' : '') + '</div>').join('');
  const missingTime = dashboardRows.filter(x => x.shift === 'unknown').length;
  $('dashStatus').textContent = (dashboardReady ? 'Đã tải đủ từ máy chủ' : 'Đang đồng bộ / số liệu tạm thời') +
    ' · ' + rows.length + ' tiệc' + (missingTime ? ' · ' + missingTime + ' tiệc chưa có giờ (chỉ tính trong Cả ngày)' : '');
  $('dashRows').innerHTML = rows.map(row =>
    '<tr>' + [row.hallName, row.eventName, row.time || 'Chưa có giờ', display(row.staff),
      display(row.tables), display(row.openTables), display(row.m), display(row.c),
      display(row.officialM), display(row.officialC), (row.doneTables == null ? '—' : row.doneTables + '/' + row.openTables)]
      .map(value => '<td>' + esc(value) + '</td>').join('') + '</tr>').join('');
  $('dashExport').disabled = !dashboardReady || !rows.length;
}
$('dashDate').onchange = loadDashboard;
$('dashHall').onchange = loadDashboard;
$('dashShift').onchange = renderDashboard;
$('dashRefresh').onclick = loadDashboard;
$('dashExport').onclick = () => {
  if (!canDashboard() || !dashboardReady) return;
  const date = $('dashDate').value, rows = dashboardFilteredRows();
  const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = 'WP_Dashboard_' + date + '.csv';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ---------- Thêm và sửa sảnh ---------- */
let editing = null;
let hallMode = 'one';
function setHallMode(mode) {
  hallMode = mode;
  $('hallOne').hidden = mode !== 'one';
  $('hallMany').hidden = mode !== 'many';
  document.querySelectorAll('#hallTabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('hallError').textContent = '';
}
document.querySelectorAll('#hallTabs button').forEach((b) => (b.onclick = () => setHallMode(b.dataset.mode)));
function openHallForm(h) {
  if(!isMain())return toast('Bạn không có quyền tạo hoặc sửa sảnh.');
  editing = h;
  setHallMode('one');
  $('hallTabs').hidden = !!h;
  $('btnDelHall').hidden = !h || !isOwner();
  $('dlgHallTitle').textContent = h ? 'Sửa sảnh' : 'Thêm sảnh';
  $('h_name').value = h?.name || '';
  $('h_layout').value = h?.layout || '5-6-6-5 | 5-6-6-5';
  for (const k in HALL_NUM) $('h_' + k).value = h?.[k] ?? HALL_NUM[k][2];
  $('h_bulk').value = '';
  $('h_bulkPreview').innerHTML = '';
  previewLayout();
  $('dlgHall').showModal();
}
$('btnAddHall').onclick = () => openHallForm(null);
$('btnEditHall').onclick = () => openHallForm(halls.get(route.hid));
$('btnCancelHall').onclick = () => $('dlgHall').close();
$('h_layout').oninput = previewLayout;
function previewLayout() {
  let note;
  try {
    note = `<p class="hint">${sumTables($('h_layout').value)} bàn</p>`;
  } catch (e) {
    note = `<p class="hint">${esc(e.message)}</p>`;
  }
  $('h_preview').innerHTML = miniPlan($('h_layout').value) + note;
}

function checkHall(raw, taken) {
  const name = raw.name.trim();
  if (!name) throw Error('Chưa có tên sảnh.');
  if (name.length > 60) throw Error('Tên sảnh dài quá 60 ký tự.');
  if (taken.has(name.toLowerCase())) throw Error(`Đã có sảnh tên ${name}.`);
  const out = { name, layout: raw.layout.trim() };
  parseLayout(out.layout);
  for (const [k, [min, max, def]] of Object.entries(HALL_NUM)) {
    const text = String(raw[k] ?? '').trim();
    const n = text === '' ? def : Number(text);
    if (!Number.isInteger(n) || n < min || n > max) throw Error(`“${text}” không hợp lệ: ${{ pax: 'khách/bàn', bar: 'bar', belt: 'băng chuyền', wash: 'lau mâm', special: 'menu đặc biệt', care: 'Take Care' }[k]} phải từ ${min} đến ${max}.`);
    out[k] = n;
  }
  taken.add(name.toLowerCase());
  return out;
}
const takenNames = () => new Set([...halls.values()].filter((h) => h.id !== editing?.id).map((h) => h.name.toLowerCase()));
function readBulk() {
  const taken = takenNames();
  return $('h_bulk')
    .value.split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const [name = '', layout = '', bar, belt, wash, pax] = line.split(';');
      try {
        return { hall: checkHall({ name, layout, bar, belt, wash, pax }, taken) };
      } catch (e) {
        return { error: `${name.trim() || 'Dòng trống tên'}: ${e.message}` };
      }
    });
}
$('h_bulk').oninput = () => {
  $('h_bulkPreview').innerHTML =
    '<ul class="bulk">' + readBulk().map((r) => (r.error ? `<li class="bad">✕ ${esc(r.error)}</li>` : `<li>✓ ${esc(r.hall.name)}: ${sumTables(r.hall.layout)} bàn</li>`)).join('') + '</ul>';
};
$('formHall').oninput = () => ($('hallError').textContent = '');
$('formHall').onsubmit = async (ev) => {
  ev.preventDefault();
  if(!isMain())return toast('Bạn không có quyền tạo hoặc sửa sảnh.');
  $('hallError').textContent = '';
  let list;
  try {
    if (hallMode === 'many') {
      const rows = readBulk();
      if (!rows.length) throw Error('Chưa nhập sảnh nào.');
      if (rows.length > 100) throw Error('Mỗi lần thêm tối đa 100 sảnh.');
      const bad = rows.find((r) => r.error);
      if (bad) throw Error(bad.error);
      list = rows.map((r) => r.hall);
    } else {
      const raw = { name: $('h_name').value, layout: $('h_layout').value };
      for (const k in HALL_NUM) raw[k] = $('h_' + k).value;
      list = [checkHall(raw, takenNames())];
    }
  } catch (e) {
    return ($('hallError').textContent = e.message);
  }
  $('btnSaveHall').disabled = true;
  try {
    if (editing) await commitUpdate(hallRef(editing.id), {...list[0],...stamp()},'hall.update',list[0].name);
    else {
      // Keep each batch below Firestore Rules' document-access limit.
      for(let i=0;i<list.length;i+=4) {
        const batch=writeBatch(db);
        list.slice(i,i+4).forEach(h=>auditSet(batch,doc(collection(db,'halls')),{...h,createdAt:serverTimestamp(),...stamp()},'hall.create',h.name));
        await batch.commit();
      }
    }
    $('dlgHall').close();
    toast(editing ? 'Đã lưu sảnh.' : `Đã thêm ${list.length} sảnh.`);
  } catch (e) {
    $('hallError').textContent = explain(e);
  }
  $('btnSaveHall').disabled = false;
};
$('btnDelHall').onclick = async () => {
  const h = editing;
  if(!isOwner() || !h)return toast('Chỉ chủ sở hữu được xóa sảnh.');
  if(!auditEnabled)return toast('Cần cập nhật Firestore Rules V21.5 trước khi xóa.');
  if (prompt(`Xóa sảnh sẽ xóa luôn mọi tiệc trong sảnh, không khôi phục được.\nGõ tên sảnh “${h.name}” để xác nhận:`)?.trim() !== h.name) return;
  $('btnDelHall').disabled = true;
  try {
    for (;;) {
      const q = await getDocs(query(collection(db, 'halls', h.id, 'events'), limit(4)));
      if (q.empty) break;
      for(const d of q.docs)await deleteEventWithBeo(d.ref,h.name+' · '+(d.data().f?.event||d.id));
    }
    const holders = await getDocs(query(collection(db, 'users'), where('halls', 'array-contains', h.id)));
    for(let i=0;i<holders.docs.length;i+=4){
      const batch=writeBatch(db);
      holders.docs.slice(i,i+4).forEach(d=>auditUpdate(batch,d.ref,{halls:arrayRemove(h.id)},'user.update',d.id));
      await batch.commit();
    }
    const batch=writeBatch(db);auditDelete(batch,hallRef(h.id),'hall.delete',h.name);await batch.commit();
    $('dlgHall').close();
    toast('Đã xóa sảnh ' + h.name + '.');
  } catch (e) {
    $('hallError').textContent = explain(e);
  }
  $('btnDelHall').disabled = false;
};

/* ---------- Danh sách tiệc của một sảnh ---------- */
const openHall = { hid: null, stop: null, size: PAGE };
function closeHall() {
  openHall.stop?.();
  Object.assign(openHall, { hid: null, stop: null, size: PAGE });
}
function startHall() {
  const h = halls.get(route.hid);
  $('hallName').textContent = h.name;
  $('hallInfo').textContent = `${h.layout} · ${h.pax} khách/bàn`;
  show('vHall');
  if (openHall.hid === h.id) return;
  closeHall();
  openHall.hid = h.id;
  $('eventList').innerHTML = '<div class="empty">Đang tải…</div>';
  listenEvents();
}
function listenEvents() {
  openHall.stop?.();
  const hid = openHall.hid;
  openHall.stop = onSnapshot(query(collection(db, 'halls', hid, 'events'), orderBy('f.date', 'desc'), limit(openHall.size)), (q) => {
    $('btnMore').hidden = q.size < openHall.size;
    $('eventList').innerHTML =
      q.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.f.date + b.f.time).localeCompare(a.f.date + a.f.time))
        .map((e) => {
          const url = '#/sanh/' + hid + '/tiec/' + e.id;
          const stats = checkStats(undefined, e.checklist || {});
          return `<div class="event-entry"><a class="item" href="${esc(url)}"><time>${esc(showDate(e.f.date))} ${esc(e.f.time)}</time><b>${esc(e.f.event || 'Chưa đặt tên')}</b><small class="plan-state ${e.plan ? 'ok' : ''}">${e.plan ? 'Đã xếp sơ đồ' : 'Chưa xếp sơ đồ'}</small></a><a class="event-check" href="${esc(url)}/checklist">Checklist <span>${stats.resolved}/${stats.total}</span></a></div>`;
        })
        .join('') || '<div class="empty"><b>Chưa có tiệc nào trong sảnh này.</b><br>Bấm “Tạo tiệc mới” để bắt đầu.</div>';
  }, (e) => {
    if (e.code !== 'permission-denied') fail(e);
  });
}
$('btnMore').onclick = () => {
  openHall.size += PAGE;
  listenEvents();
};
$('btnAddEvent').onclick = () => {
  if (isDeveloperViewer()) return;
  const h = halls.get(route.hid);
  const f = { event: '', date: today(), time: '18:00', menu: 'portion', drink: 'Tiger, Pepsi, nước tinh khiết', duration: '2.5 giờ', doorDrink: 'false', layout: h.layout, reserve: '0', allow: 'no', staff: '', femaleStaff: '', maleStaff: '', leaders: '' };
  for (const k in HALL_NUM) f[k] = String(h[k]);
  const ref = doc(collection(db, 'halls', h.id, 'events'));
  const batch=writeBatch(db);auditSet(batch,ref,{ f, plan: null, guest: null, checklist: { tasks: {}, people: {}, custom: {} }, afterWork: {}, createdAt: serverTimestamp(), ...stamp() },'event.create',h.name+' · Tiệc mới');batch.commit().catch(fail);
  location.hash = `#/sanh/${h.id}/tiec/${ref.id}`;
  focusName = true;
};

/* ---------- Một tiệc: tự lưu và đồng bộ ---------- */
const openEvent = { hid: null, eid: null, stop: null, data: null, plan: undefined };
// Google Sheets access uses the same signed-in Google account, never a public link.
// The token is returned to CL module memory only, not stored in Firestore/localStorage.
window.clAccessAllowed = () => !!(me && auth.currentUser && openEvent.eid && halls.has(openEvent.hid) && (isMain() || isDeveloperViewer() || me.halls.includes(openEvent.hid)));
// BEO content is separate from the realtime event document. The active
// metadata and its chunks are committed atomically; no public download URL.
window.beoCanRead=window.clAccessAllowed;
window.beoCanEdit=()=>window.beoCanRead()&&!isDeveloperViewer();

/* V22.8 — Append-only conveyor receipts.
   Each tap is a separate Firestore document; concurrent devices never overwrite counts.
   An undo writes a deterministic 'undo_<receiptId>' document and preserves the original. */
const conveyorCollection=()=>collection(db,'halls',openEvent.hid,'events',openEvent.eid,'conveyorReceipts');
const conveyorSession=()=>openEvent.hid+'/'+openEvent.eid;
window.wpConveyorAPI={
 canRead:()=>window.clAccessAllowed(),
 canTap:()=>window.clAccessAllowed()&&!isDeveloperViewer(),
 canConfigure:()=>window.clAccessAllowed()&&!isDeveloperViewer()&&isMain(),
 canUndo:r=>window.wpConveyorAPI.canTap()&&(isMain()||r?.actorUid===auth.currentUser?.uid),
 eventKey:()=>openEvent.eid?conveyorSession():'',
 eventData:()=>openEvent.data,
 watch:(onData,onError)=>{
   if(!window.clAccessAllowed())throw Error('Bạn không có quyền xem băng chuyền.');
   const current=conveyorSession();
   return onSnapshot(conveyorCollection(),{includeMetadataChanges:true},snap=>{
     if(conveyorSession()!==current)return;
     onData(snap.docs.map(x=>({id:x.id,...x.data(),pending:x.metadata.hasPendingWrites})),snap.metadata);
   },onError);
 },
 tap:(input)=>{
   if(!window.wpConveyorAPI.canTap()||!navigator.onLine)throw Error('Cần có quyền và kết nối mạng.');
   if(!openEvent.data)throw Error('Chưa tải dữ liệu tiệc.');
   const validId=input.dishId==='share'||/^d(?:[1-9]|1[0-9]|20)$/.test(input.dishId);
   const valid=validId&&['F2','F3','ALL'].includes(input.kitchen)&&['send','receive'].includes(input.side)
     &&['m','c','all'].includes(input.diet)&&['tray','partial'].includes(input.kind)
     &&Number.isInteger(input.units)&&Number.isInteger(input.capacity);
   if(!valid)throw Error('Dữ liệu đếm mâm không hợp lệ.');
   const current=conveyorSession(),uid=auth.currentUser.uid,ref=doc(conveyorCollection());
   const done=setDoc(ref,{
     action:'count',...input,
     actorEmail:actorNow().actorEmail,actorUid:uid,at:serverTimestamp()
   }).then(()=>{if(conveyorSession()!==current)throw Error('Tiệc đã thay đổi trong lúc gửi.');});
   return {id:ref.id,done};
 },
 undo:async originalId=>{
   if(!window.wpConveyorAPI.canTap()||!navigator.onLine)throw Error('Cần có quyền và kết nối mạng.');
   if(!/^[A-Za-z0-9]{20}$/.test(originalId))throw Error('Mã lượt đếm không hợp lệ.');
   const current=conveyorSession(),uid=auth.currentUser.uid,col=conveyorCollection();
   const original=await getDocFromServer(doc(col,originalId));
   if(!original.exists()||original.data().action!=='count')throw Error('Không tìm thấy lượt đếm.');
   if(original.data().actorUid!==uid&&!isMain())throw Error('Chỉ được hoàn tác lượt đếm của mình.');
   if(conveyorSession()!==current)throw Error('Tiệc đã thay đổi.');
   await setDoc(doc(col,'undo_'+originalId),{
     action:'undo',originalId,actorUid:uid,actorEmail:actorNow().actorEmail,at:serverTimestamp()
   });
 },
 configure:async data=>{
   if(!window.wpConveyorAPI.canConfigure()||!navigator.onLine)throw Error('Chỉ quản lý có quyền được lưu cấu hình.');
   const ds=data?.dishes;
   if(!ds||typeof ds!=='object'||Object.keys(ds).length<1||Object.keys(ds).length>20)
     throw Error('Danh sách món phải có 1–20 món.');
   for(const [id,d] of Object.entries(ds)){
     if(!/^d(?:[1-9]|1[0-9]|20)$/.test(id)||typeof d?.name!=='string'||!d.name.trim()||d.name.length>70
       ||!Number.isInteger(d.capacity)||d.capacity<4||d.capacity>11)throw Error('Tên hoặc số phần/mâm không hợp lệ.');
   }
   const current=conveyorSession();
   const ref=eventRef(openEvent.hid,openEvent.eid);
   const user=auth.currentUser;
   const token=await user.getIdTokenResult(true);
   if(conveyorSession()!==current||auth.currentUser?.uid!==user.uid)throw Error('Phiên đăng nhập đã thay đổi.');
   if(token.claims.email_verified!==true)throw Error('Email chưa được xác minh.');
   if(!isOwner()){
     const profile=await getDocFromServer(userRef(user.email.toLowerCase()));
     if(!profile.exists()||profile.data().role!=='main')throw Error('Firebase chưa xác nhận quyền Admin chính.');
     const technical=await getDocFromServer(doc(db,'developerAccess',user.uid));
     if(technical.exists())throw Error('Tài khoản kỹ thuật không được lưu menu.');
   }
   if(conveyorSession()!==current||auth.currentUser?.uid!==user.uid)throw Error('Phiên đăng nhập đã thay đổi.');
   if(!auditEnabled)throw Error('Nhật ký bảo mật chưa sẵn sàng. Cần kiểm tra Firebase Rules.');
   const clean=Object.fromEntries(Object.entries(ds).map(([id,d])=>[id,{name:d.name.trim(),capacity:d.capacity}]));
   try{await commitUpdate(ref,{conveyor:{dishes:clean},...stamp()},'event.update',eventLabel()+' · Cấu hình băng chuyền');}
   catch(e){if(e.code==='permission-denied')throw Error('Firebase từ chối ghi menu dù đã xác nhận quyền. Kiểm tra Rules LIVE và nhật ký bảo mật (V23.9.7).');throw e;}
   const confirmed=await getDocFromServer(ref);
   if(conveyorSession()!==current)throw Error('Tiệc đã thay đổi.');
   const saved=confirmed.data()?.conveyor?.dishes;
   if(!saved||Object.keys(saved).length!==Object.keys(ds).length||Object.entries(ds).some(([id,d])=>saved[id]?.name!==d.name.trim()||saved[id]?.capacity!==d.capacity))throw Error('Menu trên máy chủ không khớp; hãy tải lại và kiểm tra.');
   return confirmed.data();
 }
};

const beoPartRef=(ref,i)=>doc(ref,'beoChunks','p'+i);
const validBeoCount=m=>beoValidMeta(m)?m.chunks:0;
window.beoSave=async ({meta,chunks},expectedRev)=>{
  if(!window.beoCanEdit()||!auditEnabled)throw Error('Cần quyền chỉnh sửa tiệc và Firestore Rules V22.0.');
  if(!navigator.onLine)throw Error('Cần kết nối mạng để tải BEO lên.');
  if(!beoValidMeta(meta)||chunks.length!==meta.chunks)throw Error('Tệp BEO không hợp lệ.');
  const {hid,eid}=openEvent,uid=auth.currentUser.uid,ref=eventRef(hid,eid),label=eventLabel(),actor=actorNow();
  const saved={...meta,uploadedBy:actor.actorName,uploadedEmail:actor.actorEmail,uploadedUid:actor.actorUid,uploadedAt:serverTimestamp()};
  flush();
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(!snap.exists())throw Error('Tiệc không còn tồn tại.');
    if(auth.currentUser?.uid!==uid||openEvent.hid!==hid||openEvent.eid!==eid||!window.beoCanEdit())throw Error('Phiên hoặc tiệc đã thay đổi.');
    const previous=snap.data().beo;
    if((previous?.rev||null)!==expectedRev)throw Error('BEO vừa được người khác cập nhật. Mở lại tab và thử lại.');
    for(let i=0;i<chunks.length;i++)tx.set(beoPartRef(ref,i),{rev:meta.rev,index:i,bytes:Bytes.fromUint8Array(chunks[i])});
    for(let i=chunks.length;i<validBeoCount(previous);i++)tx.delete(beoPartRef(ref,i));
    auditUpdate(tx,ref,{beo:saved,...stamp()},'event.update',label,actor);
  });
  return {...meta,uploadedBy:actor.actorName,uploadedEmail:actor.actorEmail,uploadedUid:actor.actorUid};
};
window.beoLoad=async expected=>{
  if(!window.beoCanRead())throw Error('Bạn không có quyền xem BEO của tiệc này.');
  const {hid,eid}=openEvent,uid=auth.currentUser.uid,ref=eventRef(hid,eid);
  const same=()=>auth.currentUser?.uid===uid&&openEvent.eid===eid&&openEvent.hid===hid&&window.beoCanRead();
  const snap=await getDocFromServer(ref),meta=snap.data()?.beo;
  if(!same()||!beoValidMeta(meta)||meta.rev!==expected.rev)throw Error('BEO hoặc tiệc đã thay đổi. Vui lòng mở lại.');
  const parts=await Promise.all(Array.from({length:meta.chunks},(_,i)=>getDocFromServer(beoPartRef(ref,i))));
  if(!same())throw Error('Phiên hoặc tiệc đã thay đổi.');
  const binary=parts.map((s,i)=>{
    const d=s.data();if(!d||d.rev!==meta.rev||d.index!==i||!d.bytes?.toUint8Array)throw Error('BEO vừa thay đổi hoặc chưa đầy đủ. Vui lòng mở lại.');
    return d.bytes.toUint8Array();
  });
  const bytes=await beoJoin(meta,binary);
  if(!same())throw Error('Phiên hoặc tiệc đã thay đổi.');
  return bytes;
};
// Delete PDF chunks together with their owning event. The existing owner-only
// deletion and audit checks remain in place, even if upload races a deletion.
async function deleteEventWithBeo(ref,label){
  const actor=actorNow();
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);if(!snap.exists())return;
    for(let i=0;i<validBeoCount(snap.data().beo);i++)tx.delete(beoPartRef(ref,i));
    auditDelete(tx,ref,'event.delete',label,actor);
  });
}
// Quyền đọc Google Sheet: cấp một lần, dùng lại cho mọi tiệc trong khoảng 55 phút
// (mã của Google hết hạn sau 1 giờ). Giữ trong sessionStorage nên tải lại trang không phải cấp lại;
// đóng tab hoặc đăng xuất thì mất. Hết hạn thì cửa sổ Google chỉ chọn tài khoản, không hỏi lại quyền.
const CL_TOKEN_KEY = 'wpClGoogleToken';
function clCachedToken(uid) {
  try {
    const t = JSON.parse(sessionStorage.getItem(CL_TOKEN_KEY) || 'null');
    if (t && t.uid === uid && t.exp > Date.now() + 60000 && t.token) return t.token;
  } catch {}
  return '';
}
window.clForgetGoogleToken = () => { try { sessionStorage.removeItem(CL_TOKEN_KEY); } catch {} };
window.clGetGoogleToken = async () => {
  const user = auth.currentUser, eid = openEvent.eid;
  if (!user || !window.clAccessAllowed()) throw Error('Bạn không còn quyền ở tiệc này.');
  const cached = clCachedToken(user.uid);
  if (cached) return cached;
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/spreadsheets.readonly');
  provider.setCustomParameters({ login_hint:user.email });
  const result = await reauthenticateWithPopup(user, provider);
  if (auth.currentUser?.uid !== user.uid || openEvent.eid !== eid || !window.clAccessAllowed()) throw Error('Phiên hoặc tiệc đã thay đổi. Vui lòng thử lại.');
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken || '';
  if (token) try { sessionStorage.setItem(CL_TOKEN_KEY, JSON.stringify({ uid: user.uid, token, exp: Date.now() + 55 * 60000 })); } catch {}
  return token;
};
let focusName = false;
const dirty = new Map(); // đường dẫn trường -> giá trị chưa gửi
let saveTimer;
let swaps = 0;
let swapQueue = Promise.resolve();

function closeEvent() {
  if (!openEvent.eid) return;
  flush();
  openEvent.stop?.();
  Object.assign(openEvent, { hid: null, eid: null, stop: null, data: null, plan: undefined });
  guestCancelInit();
  window.wpConveyorClose?.();
  $('attendanceRows').innerHTML='';$('attendanceStats').textContent='';
  window.clReset?.();
  checkReset();
  afterReset();
  beoReset();
  model = selected = guest = null;
  sync.pending = false;
  showSync();
}
function startEvent() {
  const { hid, eid } = route;
  if (openEvent.eid === eid) { if(route.conveyor)tab('conveyor');return show('vEvent'); }
  Object.assign(openEvent, { hid, eid, data: null, plan: undefined });
  show('vLoading');
  openEvent.stop = onSnapshot(eventRef(hid, eid), { includeMetadataChanges: true }, (s) => {
    if (!s.exists()) {
      if (s.metadata.fromCache && navigator.onLine) return; // chờ máy chủ trả lời
      dirty.clear();
      toast('Tiệc này đã bị xóa.');
      return (location.hash = '#/sanh/' + hid);
    }
    applyEvent(s);
  }, (e) => {
    dirty.clear();
    if (e.code !== 'permission-denied') fail(e);
    else toast('Bạn không còn quyền ở sảnh này.');
    location.hash = '#/';
  });
}
function applyEvent(s) {
  const first = !openEvent.data;
  const d = s.data({ serverTimestamps: 'estimate' });
  openEvent.data = d;
  window.wpConveyorApplyEvent?.(d);
  sync.pending = s.metadata.hasPendingWrites;
  if (first) {
    $('venue').value = halls.get(openEvent.hid)?.name || '';
    selected = null;
    guestApply(null);
    checkReset();
    afterReset();
    beoReset();
    tab(route.conveyor ? 'conveyor' : route.checklist ? 'checklist' : false);
  }
  for (const k of FIELDS) {
    if (!first && dirty.has('f.' + k)) continue;
    const el = $(k);
    const v = String(d.f[k] ?? '');
    if (el.type === 'checkbox') { el.checked = v === 'true'; continue; }
    if (el.value === v) continue;
    const at = document.activeElement === el && el.tagName === 'TEXTAREA' ? el.selectionStart : null;
    el.value = v;
    if (at !== null) el.setSelectionRange(at, at);
  }
  syncOfficialChildField();
  applyPlan();
  renderBCNS();
  window.wpAttendanceRender?.();
  guestApply(d.guest ? { n: d.guest.n, left: d.guest.left, k: { ...d.guest.k }, t: { ...d.guest.t } } : null, (p) => dirty.has(p));
  checkApply(d.checklist, (p) => dirty.has(p));
  afterApply(d.afterWork, (p) => dirty.has(p));
  beoApply(d.beo);
  if (!isDeveloperViewer() && !$('guestTab').hidden && !d.guest && !first && !guestInitializing) guestInit();
  lockViewerControls();
  drawEventHead();
  showSync();
  if (first) {
    show('vEvent');
    if (focusName) $('event').focus();
    focusName = false;
  }
}
function applyPlan() {
  if (swaps || !openEvent.data) return; // đang gửi đổi chỗ, đợi xong mới lấy bản máy chủ
  const plan = openEvent.data.plan || null;
  if (plan !== openEvent.plan) {
    openEvent.plan = plan;
    if (plan !== (model && JSON.stringify(model))) {
      model = plan ? JSON.parse(plan) : null;
      selected = null;
    }
  }
  render();
}
function drawEventHead() {
  const d = openEvent.data;
  if (!d) return;
  $('eventTitle').textContent = $('event').value || 'Tiệc chưa đặt tên';
  $('backHall').href = '#/sanh/' + openEvent.hid;
  $('backHall').textContent = '‹ ' + $('venue').value;
  const t = d.updatedAt?.toDate?.();
  $('eventBy').textContent = t ? `Sửa lần cuối: ${d.updatedBy || ''}, ${t.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : '';
}

function queue(path, value) {
  queueFields({ [path]: value });
}
function queueFields(patch) {
  if (!openEvent.eid || isDeveloperViewer()) return;
  for (const [path, value] of Object.entries(patch)) dirty.set(path, value);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 500);
  showSync();
}
// Chỉ gửi đúng những ô vừa sửa, nên hai máy sửa hai ô khác nhau không mất dữ liệu của nhau.
function flush() {
  clearTimeout(saveTimer);
  if (isDeveloperViewer()) { dirty.clear(); return; }
  if (!dirty.size || !openEvent.eid) return;
  const patch = { ...Object.fromEntries(dirty), ...stamp() };
  dirty.clear();
  sync.pending = true;
  commitUpdate(eventRef(openEvent.hid, openEvent.eid),patch,'event.update',eventLabel()).catch(fail);
  showSync();
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

function syncOfficialChildField() {
  $('officialChildField').hidden = !$('childMenu').checked;
}

for (const k of FIELDS)
  $(k).addEventListener($(k).type === 'checkbox' ? 'change' : 'input', () => {
    if (['officialM','officialC','officialChild','bcnsFemale','bcnsMale','bcnsDP'].includes(k) && $(k).value !== '' && (!Number.isSafeInteger(Number($(k).value)) || Number($(k).value)<0)) return;
    queue('f.' + k, $(k).type === 'checkbox' ? String($(k).checked) : $(k).value);
    if (['event', 'date', 'time', 'drink', 'duration'].includes(k) && model) render();
    if (k === 'childMenu') {
      syncOfficialChildField();
      guestRender();
    }
    if (['event', 'date', 'time', 'pax', 'layout', 'officialM', 'officialC', 'officialChild'].includes(k)) guestUpdate();
    if (k === 'event') drawEventHead();
    renderBCNS();
  });
function renderBCNS(){
 const f=Object.fromEntries([...FIELDS,'venue'].map(k=>[k,$(k).value]));
 const b=bcns(f);
 $('bcnsPreview').value=b.report;
 $('bcnsStatus').textContent=b.totals.map((n,i)=>(i?'Nam':'Nữ')+': '+n+'/'+(b.targets[i]??'—')+(b.targets[i]==null?'':n===b.targets[i]?' · Đủ':n<b.targets[i]?' · Thiếu '+(b.targets[i]-n):' · Dư '+(n-b.targets[i]))).join(' | ')+(b.warnings.length?' | '+b.warnings.join('; '):'');
}
$('bcnsCopy').onclick=async()=>{renderBCNS();try{await navigator.clipboard.writeText($('bcnsPreview').value);$('bcnsCopyStatus').textContent='Đã sao chép BCNS.';}catch{$('bcnsPreview').select();$('bcnsCopyStatus').textContent='Hãy sao chép nội dung đã chọn.';}};
$('btnDemo').onclick = () => {
  if (isDeveloperViewer()) return;
  const names = ['staff', 'femaleStaff', 'maleStaff', 'leaders'];
  if (names.some((k) => $(k).value.trim()) && !confirm('Danh sách nhân sự đang có sẽ bị thay bằng dữ liệu mẫu. Tiếp tục?')) return;
  demo();
  names.forEach((k) => queue('f.' + k, $(k).value));renderBCNS();
};

const attendanceBusy=new Set();
window.wpAttendanceRender=()=>{
 const d=openEvent.data;if(!d)return;
 const rows=attendanceRoster(d.f,d.attendance),count=rows.filter(x=>x.checked).length;
 $('attendanceStats').textContent='Danh sách: '+rows.length+' · Đã điểm danh: '+count+' · Chưa điểm danh: '+(rows.length-count);
 const search=$('attendanceSearch').value.toLocaleLowerCase('vi'),filter=$('attendanceFilter').value;
 $('attendanceRows').innerHTML=rows.filter(x=>x.name.toLocaleLowerCase('vi').includes(search)&&(filter==='all'||x.checked===(filter==='yes'))).map(x=>'<label class="attendance-row"><input type="checkbox" data-attendance="'+esc(x.key)+'" '+(x.checked?'checked ':'')+(!window.clAccessAllowed()||isDeveloperViewer()||attendanceBusy.has(openEvent.hid+'/'+openEvent.eid+'/'+x.key)?'disabled':'')+'><span><b>'+esc(x.name)+'</b><small>'+esc(x.sex+' · '+x.grade)+'</small></span></label>').join('')||'<p class="hint">Không có nhân viên phù hợp.</p>';
};
$('attendanceSearch').oninput=window.wpAttendanceRender;
$('attendanceFilter').onchange=window.wpAttendanceRender;
$('attendanceRows').onchange=async e=>{
 const key=e.target.dataset.attendance;if(!key||!window.clAccessAllowed()||isDeveloperViewer())return;
 const {hid,eid,data}=openEvent,session=hid+'/'+eid+'/'+key;
 if(!attendanceRoster(data.f,data.attendance).some(x=>x.key===key)||attendanceBusy.has(session))return;
 const checked=e.target.checked;attendanceBusy.add(session);e.target.disabled=true;
 try{await commitUpdate(eventRef(hid,eid),{['attendance.'+key]:checked,...stamp()},'event.update',eventLabel());}
 catch(err){toast(explain(err));}
 finally{attendanceBusy.delete(session);if(openEvent.hid===hid&&openEvent.eid===eid)window.wpAttendanceRender();}
};
window.onField = queue;
window.onFields = queueFields;
window.checklistCanEdit = () => !!(me && openEvent.eid && !isDeveloperViewer() && halls.has(openEvent.hid));
window.checklistActor = () => ({ name: me?.name || me?.email || '', email: me?.email || '' });
// Separate the audit actor from automatic staffing eligibility.
window.wpChecklistActorEligible = actor => !!actor?.email && !ownerEmail(actor.email.toLowerCase()) && !isDeveloperViewer() && !users.some(u=>u.email===actor.email && !isOperationalAccount(u));
window.onAfterWorkChange = (id,row) => {
  if (!window.checklistCanEdit() || !AFTER_TASKS.some(t=>t.id===id)) return;
  queue('afterWork.'+id,{...row,updatedBy:me.name||me.email||'',updatedAt:serverTimestamp()});
  flush();
};
window.onChecklistChange = (patch) => {
  if (!window.checklistCanEdit()) return;
  // A task is one atomic field; completion/creation timestamps come from Firestore.
  const stamped = {};
  for (const [path, value] of Object.entries(patch)) {
    stamped[path] = path.startsWith('checklist.tasks.') ? {
      ...value,
      updatedAt: serverTimestamp(),
      resolvedAt: value.status === 'done' || value.status === 'na' ? serverTimestamp() : null,
    } : path.startsWith('checklist.custom.') ? {...value,createdAt:serverTimestamp()} : value;
  }
  queueFields(stamped);
  // Make checkmarks durable in Firestore's persistent local cache immediately.
  flush();
};
window.onPlan = (previous) => {
  if(typeof previous==='string'&&openEvent.eid&&!isDeveloperViewer()){
    try{localStorage.setItem('wpAllocationBackup:'+openEvent.hid+'/'+openEvent.eid,previous);}catch(e){console.warn('Không lưu được bản sao cục bộ',e);}
  }
  queue('plan', JSON.stringify(model));
  // Giữ sơ đồ vừa xếp trên màn hình cho tới khi bản này được ghi.
  flush();
};
window.restoreAllocation=()=>{
  if(!openEvent.eid||isDeveloperViewer())return;
  try{
    const previous=localStorage.getItem('wpAllocationBackup:'+openEvent.hid+'/'+openEvent.eid);
    if(!previous)return alert('Chưa có bản sao sơ đồ trước trên thiết bị này.');
    const restored=JSON.parse(previous);
    if(!Array.isArray(restored.slots)||!Array.isArray(restored.lanes))throw Error('Bản sao không hợp lệ.');
    if(!confirm('Khôi phục sơ đồ trước? Sơ đồ hiện tại sẽ được lưu làm bản sao cục bộ.'))return;
    const current=model?JSON.stringify(model):null;model=restored;selected=null;render();window.onPlan(current);
  }catch(e){alert(e.message);}
};
window.onGuestInit = (g, replace, choice, expected) => {
  if (isDeveloperViewer()) return Promise.reject(Error('Chế độ chỉ xem.'));
  if(!openEvent.eid)return Promise.reject(Error('Chưa mở tiệc.'));
  const ref = eventRef(openEvent.hid, openEvent.eid), label=eventLabel(), actor=actorNow();
  // Save previously edited cells first; the following transaction reads the latest data.
  flush();
  return runTransaction(db, async (tx) => {
    const s=await tx.get(ref);
    if(!s.exists())throw Error('Tiệc không còn tồn tại.');
    const existing=s.data().guest;
    if(existing&&!replace)return existing;
    if(replace&&(!existing||!guestSame(existing,expected)))throw Error('Layout vừa được thay đổi trên thiết bị khác. Hãy mở lại sơ đồ.');
    const next=choice==='keep'?preserveGuestLayout(existing,g):g;
    auditUpdate(tx,ref,{guest:next,...stamp()},'event.update',label,actor);
    return next;
  });
};
// Đổi chỗ chạy trên bản mới nhất của máy chủ để hai người đổi cùng lúc không làm mất hay trùng nhân sự.
window.onSwap = (from, to, expect) => {
  if (isDeveloperViewer()) return;
  const { hid, eid } = openEvent;
  const ref = eventRef(hid, eid), label=eventLabel(), actor=actorNow();
  swaps++;
  showSync();
  swapQueue = swapQueue
    .then(() =>
      runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        const m = JSON.parse(s.data()?.plan || 'null');
        const name = (id) => (id < 0 ? m?.unused[-id - 1] : m?.slots[id]?.p)?.name ?? null;
        if (!m || name(from) !== expect[0] || name(to) !== expect[1]) throw Error('moved');
        swapIn(m, from, to);
        auditUpdate(tx,ref,{plan:JSON.stringify(m),...stamp()},'event.update',label,actor);
      })
    )
    .catch((e) => toast(e.message === 'moved' ? 'Vị trí này vừa được người khác đổi. Sơ đồ đã cập nhật, hãy chọn lại.' : navigator.onLine ? explain(e) : 'Đang mất mạng nên chưa đổi được vị trí.'))
    .finally(() => {
      swaps--;
      if (openEvent.eid === eid && !swaps) {
        openEvent.plan = undefined;
        applyPlan();
      }
      showSync();
    });
};
$('btnDelEvent').onclick = () => {
  const { hid, eid } = openEvent;
  if(!isOwner() || !eid)return toast('Chỉ chủ sở hữu được xóa tiệc.');
  if(!auditEnabled)return toast('Cần cập nhật Firestore Rules V21.5 trước khi xóa.');
  if (!confirm(`Xóa tiệc “${$('event').value || 'chưa đặt tên'}” trên mọi thiết bị? Không khôi phục được.`)) return;
  const label=eventLabel();
  $('btnDelEvent').disabled=true;
  deleteEventWithBeo(eventRef(hid,eid),label).then(()=>{
    dirty.clear();closeEvent();toast('Đã xóa tiệc.');location.hash='#/sanh/'+hid;
  },fail).finally(()=>$('btnDelEvent').disabled=false);
};

/* ---------- Phân quyền ---------- */
const isPending = (u) => isOperationalAccount(u) && u.role === 'sub' && !(u.halls||[]).length;
function drawUsers() {
  if (!usersReady) return ($('userList').innerHTML = '<div class="empty">Đang tải…</div>');
  const list = [...users].sort((a, b) => isPending(b) - isPending(a) || (b.role === 'main') - (a.role === 'main') || a.email.localeCompare(b.email));
  const operationalAccounts=list.filter(isOperationalAccount);
  const technicalAccounts=list.filter(isTechnicalAccount);
  const hallList = [...halls.values()].sort(byName);
  const renderAccount = (u) => {
      const self = u.email === me.email, owner=ownerEmail(u.email), viewer=!owner && u.role==='developer-viewer';
      const chips =
        viewer ? '<p class="hint">Xem tất cả sảnh và tiệc. Không sửa dữ liệu; chỉ quản trị quyền trong Firebase.</p>'
        : owner || u.role === 'main'
          ? '<p class="hint">Vào được tất cả sảnh. '+(owner?'Được xóa sảnh, tiệc và xem lịch sử.':'Không được xóa sảnh hoặc tiệc.')+'</p>'
          : hallList.length
            ? `<div class="chips">${hallList.map((h) => `<label class="chip"><input type="checkbox" data-hall="${h.id}" ${u.halls.includes(h.id) ? 'checked' : ''}>${esc(h.name)}</label>`).join('')}</div>`
            : '<p class="hint">Chưa có sảnh để giao. Hãy thêm sảnh trước.</p>';
      return `<div class="item user ${isPending(u) ? 'pending' : ''}" data-email="${esc(u.email)}"><div class="row"><div class="id"><b>${esc(u.name || u.email)}</b><small>${esc(u.email)}${u.lastLogin ? '' : ' · chưa đăng nhập'}${isPending(u) ? ' · chưa giao sảnh' : ''}</small></div>${
        owner
          ? '<small>'+ (self?'Bạn · ':'')+'Chủ sở hữu</small>'
          : viewer
          ? '<small>Developer · chỉ xem</small>'
          : self
          ? '<small>Bạn · Admin chính</small>'
          : `<div class="row"><select data-role aria-label="Vai trò"><option value="sub">Admin phụ</option><option value="main" ${u.role === 'main' ? 'selected' : ''}>Admin chính</option></select><button class="secondary danger" data-del>Xóa</button></div>`
      }</div>${chips}</div>`;
    };
  $('userList').innerHTML = '<section class="account-group" aria-label="Tài khoản vận hành"><h2>Tài khoản vận hành</h2><p class="hint">Chỉ tài khoản điều phối sảnh và tiệc; không bao gồm Chủ sở hữu hoặc Developer.</p>'
    + (operationalAccounts.map(renderAccount).join('') || '<p class="hint">Chưa có tài khoản vận hành.</p>')
    + '</section><section class="account-group" aria-label="Tài khoản quản trị và kỹ thuật"><h2>Tài khoản quản trị và kỹ thuật</h2><p class="hint">Không thuộc mạng lưới nhân sự tiệc. Vẫn được quản lý và kiểm toán quyền truy cập.</p>'
    + (technicalAccounts.map(renderAccount).join('') || '<p class="hint">Chưa có tài khoản kỹ thuật.</p>')
    + '</section>';
}
$('userList').addEventListener('change', (ev) => {
  const email = ev.target.closest('[data-email]').dataset.email;
  if(!isMain() || ownerEmail(email) || users.some(u=>u.email===email&&u.role==='developer-viewer'))return drawUsers();
  const t = ev.target;
  let patch;
  if (t.dataset.hall) patch = { halls: t.checked ? arrayUnion(t.dataset.hall) : arrayRemove(t.dataset.hall) };
  else {
    if (t.value === 'main' && !confirm(`${email} sẽ xem được mọi sảnh và phân quyền được cho người khác. Tiếp tục?`)) return drawUsers();
    if(!['main','sub'].includes(t.value))return drawUsers();
    patch = { role: t.value };
  }
  commitUpdate(userRef(email),patch,'user.update',email).catch((e) => {
    fail(e);
    drawUsers();
  });
});
$('userList').addEventListener('click', (ev) => {
  if (!('del' in ev.target.dataset)) return;
  const email = ev.target.closest('[data-email]').dataset.email;
  if(!isMain() || ownerEmail(email) || users.some(u=>u.email===email&&u.role==='developer-viewer'))return;
  if(confirm(`Xóa ${email} khỏi danh sách? Người này mất quyền ở mọi sảnh ngay.`)){const batch=writeBatch(db);auditDelete(batch,userRef(email),'user.delete',email);batch.commit().catch(fail);}
});
$('formUser').onsubmit = async (ev) => {
  ev.preventDefault();
  if(!isMain())return;
  const email = $('newEmail').value.trim().toLowerCase();
  if(ownerEmail(email)&&!isOwner())return toast('Tài khoản chủ sở hữu được bảo vệ.');
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return toast('Email không hợp lệ.');
  if (users.some((u) => u.email === email)) return toast('Người này đã có trong danh sách.');
  try {
    const batch=writeBatch(db);auditSet(batch,userRef(email),{email,name:'',photo:'',role:'sub',halls:[]},'user.create',email);await batch.commit();
    $('newEmail').value = '';
    toast('Đã thêm. Hãy bật sảnh cho người này.');
  } catch (e) {
    fail(e);
  }
};






/* ---------- Nhật ký hoạt động — chỉ chủ sở hữu ---------- */
let auditRows=[],auditLimit=100,auditRequest=0;
const auditField = p => {
  if(typeof p!=='string')return '';
  p=p.slice(0,300);
  if(p==='plan')return 'Sơ đồ nhân sự';
  if(p==='guest')return 'Khởi tạo sơ đồ đếm khách';
  if(p.startsWith('guest.t.')){const [i,j]=p.split('.')[2].split('_');return 'D'+(+i+1)+' B'+(+j+1)+' · '+({m:'Mặn',c:'Chay',dp:'Dự phòng',dpOrder:'Thứ tự tăng'}[p.split('.')[3]]||'Đếm khách');}
  if(p.startsWith('guest.k.'))return 'Bếp dãy '+(+p.split('.')[2]+1);
  if(p.startsWith('checklist.custom.'))return 'Thêm hạng mục checklist · '+p.split('.')[2];
  if(p==='beo')return 'BEO · Tải lên / thay PDF';
  if(p==='conveyor')return 'Bếp & Băng chuyền · Cấu hình món';
  if(p.startsWith('afterWork.'))return 'Sau tiệc · '+(AFTER_TASKS.find(t=>t.id===p.split('.')[1])?.title||p.split('.')[1]);
  if(p.startsWith('checklist.tasks.'))return 'Checklist · '+(typeof CHECK_TASKS!=='undefined' ? (CHECK_TASKS.find(t=>t.id===p.split('.')[2])?.text||CHECK_TASKS.find(t=>t.id===p.split('.')[2])?.label||p.split('.')[2]) : p.split('.')[2]);
  if(p.startsWith('checklist.people.'))return 'Nhân sự checklist';
  return ({'f.event':'Tên tiệc','f.date':'Ngày','f.time':'Giờ','f.layout':'Layout','f.femaleStaff':'Nhân sự nữ','f.maleStaff':'Nhân sự nam','f.leaders':'Trưởng nhóm','role':'Vai trò','halls':'Sảnh được giao'}[p]||p);
};
function drawAudit() {
  if(!isOwner()||route.page!=='audit')return;
  const term=$('auditSearch').value.trim().toLocaleLowerCase('vi'),action=$('auditAction').value;
  const scope=$('auditScope')?.value||'all';
  const rows=auditRows.filter(x=>(scope==='all'||(scope==='security'?x.action==='login'||x.action.startsWith('user.'):x.action.startsWith('hall.')||x.action.startsWith('event.')))&&(!action||x.action===action)&&(!term||[x.actorName,x.actorEmail,x.label,x.hallId,x.eventId,auditActions[x.action]].join(' ').toLocaleLowerCase('vi').includes(term)));
  $('auditCount').textContent=rows.length+' / '+auditRows.length+' nhật ký đã tải';
  $('auditList').innerHTML=rows.map(x=>{
    const time=x.at?.toDate?.();
    const date=time?time.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false}):'Đang đồng bộ';
    const fields=(Array.isArray(x.fields)?x.fields:[]).map(auditField).filter(Boolean).join(' · ');
    return '<article class="audit-item"><div class="audit-top"><b>'+esc(auditActions[x.action]||x.action)+'</b><time>'+esc(date)+'</time></div><div>'+esc(x.label||x.target)+'</div><small>'+esc(x.actorName||x.actorEmail)+' · '+esc(x.actorEmail)+'</small>'+(fields?'<p class="hint">'+esc(fields)+'</p>':'')+'</article>';
  }).join('')||'<div class="empty">Chưa có nhật ký phù hợp.</div>';
}
async function loadAudit(){
  if(!isOwner())return;
  const token=++auditRequest;
  $('auditStatus').textContent='Đang tải…';
  if(!auditEnabled){$('auditMore').hidden=true;$('auditCount').textContent='';$('auditStatus').textContent='Chưa bật Firestore Rules V21.5. Nhật ký chỉ bắt đầu sau khi bật Rules.';$('auditList').innerHTML='';return;}
  try{
    const q=await getDocs(query(collection(db,'auditLogs'),orderBy('at','desc'),limit(auditLimit)));
    if(token!==auditRequest||!isOwner()||route.page!=='audit')return;
    auditRows=q.docs.map(d=>d.data());$('auditMore').hidden=q.size<auditLimit;
    $('auditStatus').textContent=q.metadata.fromCache?'Đang hiển thị dữ liệu đệm.':'Mới nhất trước · giờ Việt Nam';
    drawAudit();
  }catch(e){if(token===auditRequest)$('auditStatus').textContent=explain(e);}
}
$('auditSearch').oninput=drawAudit;
$('auditAction').onchange=drawAudit;
$('auditScope').onchange=drawAudit;
$('auditReload').onclick=()=>{auditLimit=100;loadAudit();};
$('auditMore').onclick=()=>{auditLimit+=100;loadAudit();};

/* Developer Viewer: read-only controls, while navigation and filters remain available. */
function lockViewerControls() {
  if(typeof beoRender==='function')beoRender();
  if(isDeveloperViewer()&&typeof afterRender==='function')afterRender();
  if(!isDeveloperViewer()) return;
  for(const el of document.querySelectorAll('#staffTab input,#staffTab select,#staffTab textarea,#guestTab input,#guestTab select,#checkTasks input,#checkTasks select,#checkTasks button,#checkBulkOwner,#checkBulkBtn,#checkAddName,#checkAddRole,#checkAddBtn,#checkNewTaskBtn,#checkNewTaskForm input,#checkNewTaskForm select,#checkNewTaskForm textarea,#checkNewTaskForm button')) {
    if(!el.disabled) el.disabled=true;
  }
  for(const el of document.querySelectorAll('#staffTab button,#guestTab button')) {
    if(!el.hidden) el.hidden=true;
  }
  for(const el of document.querySelectorAll('#result [draggable="true"]')) el.draggable=false;
}
const viewerObserver = new MutationObserver(lockViewerControls);
for(const id of ['result','guestGrid','guestKitchen','checkTasks','checkBulkOwner']) viewerObserver.observe($(id),{childList:true,subtree:true});
for(const type of ['click','dragstart','drop','keydown']) document.addEventListener(type,e=>{
  if(isDeveloperViewer() && e.target.closest?.('#result')) { e.preventDefault();e.stopImmediatePropagation(); }
},true);
// The existing owner-only security view lists technical grants separately from business users.
async function loadDeveloperAccess() {
  if(!isOwner()) return;
  const el=$('developerAccessList');el.textContent='Đang tải…';
  try {
    const [q,p]=await Promise.all([getDocs(collection(db,'developerAccess')),getDocs(query(collection(db,'users'),where('role','==','developer-viewer')))]);
    if(!isOwner())return;
    const rows = q.docs.map(d=>({email:d.data().email||d.id,status:d.data().enabled===true?'Cấp quyền từ developerAccess':'Đã khóa'}));
    for(const d of p.docs) if(!ownerEmail(d.id))rows.push({email:d.id,status:'Cấp quyền từ role'});
    el.innerHTML=rows.map(d=>'<div class="item"><b>'+esc(d.email)+'</b><small>'+esc(d.status)+'</small></div>').join('')||'<p class="hint">Chưa có tài khoản kỹ thuật.</p>';
  } catch(e) {el.textContent=explain(e);}
}

// Developer mode is an owner-only, audited preference on the existing Firebase profile.
// The activation phrase is a UI convenience, never an authentication credential.
const ownerDevForm=$('ownerDevForm');
const ownerDevInput=$('ownerDevCode');
if(ownerDevInput)ownerDevInput.addEventListener('input',()=>{
 const oldStart=ownerDevInput.selectionStart,oldEnd=ownerDevInput.selectionEnd;
 ownerDevInput.value=ownerDevInput.value.toUpperCase();
 if(oldStart!==null&&oldEnd!==null)ownerDevInput.setSelectionRange(oldStart,oldEnd);
});
async function persistOwnerDeveloper(enabled){
 if(!isOwner()||!auth.currentUser)return;
 if(!auditEnabled)return toast('Nhật ký bảo mật chưa sẵn sàng. Không thể lưu quyền Developer.');
 const button=$('ownerDevSubmit'),off=$('ownerDevOff'),status=$('ownerDevStatus');
 if(button)button.disabled=true;
 if(off)off.disabled=true;
 if(status)status.textContent='Đang lưu vào Firebase…';
 try{
   // Audit and profile change are committed together. A Firestore failure does not
   // enable a local-only mode that would be lost at the next login.
   await commitUpdate(userRef(me.email),{developerEnabled:enabled},'user.update',me.email+' · Developer '+(enabled?'enabled':'disabled'));
   // onSnapshot applies the server-backed value; this also updates immediately.
   // The realtime profile listener is the source of truth, including on reload.
   if(enabled)location.hash='#/developer';
   else if(route.page==='developer')location.hash='#/phan-quyen';
 }catch(e){drawOwnerDev();fail(e);}
 finally{if(button)button.disabled=false;if(off)off.disabled=false;}
}
if(ownerDevForm)ownerDevForm.onsubmit=async e=>{
 e.preventDefault();if(!isOwner())return;
 const valid=ownerDevInput.value.trim().toUpperCase()==='THD-ACCESSDEV';
 ownerDevInput.value='';
 if(!valid){$('ownerDevStatus').textContent='Mã không đúng.';return;}
 await persistOwnerDeveloper(true);
};
const ownerDevOff=$('ownerDevOff');
if(ownerDevOff)ownerDevOff.onclick=()=>persistOwnerDeveloper(false);
