// Đăng nhập, phân quyền, sảnh, tự lưu và đồng bộ.
// Dùng chung các biến và hàm của phan-bo.js và dem-khach.js ($, esc, ids, model, guest, ...).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence,
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction,
  onSnapshot, query, orderBy, limit, where, arrayUnion, arrayRemove, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Bộ nhớ đệm giúp nhập tiếp khi mất mạng; có mạng lại thì tự gửi lên.
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const PAGE = 100;
const FIELDS = ids.filter((k) => k !== 'venue');
const HALL_NUM = { pax: [1, 50, 10], bar: [0, 3, 2], belt: [0, 2, 1], wash: [0, 2, 1], special: [0, 20, 1], care: [0, 20, 0] };

let me = null; // { email, name, role, halls }
let halls = new Map();
let users = [];
let usersReady = false;
let hallsReady = false;

const isMain = () => me?.role === 'main';
const isKitchen = () => me?.role === 'kitchen';
const kitchenRef = (hid,eid) => doc(db,'halls',hid,'kitchenEvents',eid);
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
  const busy = sync.pending || dirty.size > 0 || swaps > 0;
  const s = !navigator.onLine ? 'offline' : busy ? 'saving' : 'ok';
  el.dataset.s = s;
  el.textContent = s === 'offline' ? (busy ? 'Mất mạng, sẽ gửi sau' : 'Mất mạng') : s === 'saving' ? 'Đang lưu' : 'Đã lưu';
}
addEventListener('online', showSync);
addEventListener('offline', showSync);

/* ---------- Màn hình ---------- */
const VIEWS = ['vLoading', 'vLogin', 'vProblem', 'vHome', 'vHall', 'vUsers', 'vEvent'];
function show(id) {
  VIEWS.forEach((v) => ($(v).hidden = v !== id));
  const nav = id === 'vUsers' ? 'users' : 'home';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === nav));
}
function problem(text) {
  $('problemText').textContent = text;
  show('vProblem');
}

let route = { hid: null, eid: null, page: 'home' };
function readRoute() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'phan-quyen') return { page: 'users', hid: null, eid: null };
  if (p[0] === 'sanh' && p[1]) return { page: p[2] === 'tiec' && p[3] ? 'event' : 'hall', hid: p[1], eid: p[3] || null };
  return { page: 'home', hid: null, eid: null };
}
addEventListener('hashchange', go);

function go() {
  if (!me) return;
  const next = readRoute();
  if(openEvent.eid && next.eid!==openEvent.eid && guestDrafts.size && !confirm('Có bàn chưa lưu. Rời tiệc và bỏ dữ liệu đang nhập?')) {location.hash='#/sanh/'+openEvent.hid+'/tiec/'+openEvent.eid;return;}
  if (next.eid !== openEvent.eid || next.hid !== openEvent.hid) closeEvent();
  if (next.page !== 'hall' || next.hid !== openHall.hid) closeHall();
  route = next;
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
  if (sync.pending && !confirm('Còn thay đổi chưa gửi lên được. Đăng xuất bây giờ sẽ mất các thay đổi đó. Vẫn đăng xuất?')) return;
  stopAll();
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
  closeEvent();
  closeHall();
  unsubs.forEach((f) => f());
  hallUnsubs.forEach((f) => f());
  unsubs = [];
  hallUnsubs = new Map();
}

onAuthStateChanged(auth, async (user) => {
  stopAll();
  me = null;
  halls = new Map();
  hallsReady = false;
  $('me').hidden = $('topNav').hidden = !user;
  if (!user) return show('vLogin');
  show('vLoading');
  const email = user.email.toLowerCase();
  const profile = { name: user.displayName || '', photo: user.photoURL || '', lastLogin: serverTimestamp() };
  try {
    const snap = await getDoc(userRef(email));
    if (snap.exists()) updateDoc(userRef(email), profile).catch(console.warn);
    else {
      const base = { email, halls: [], ...profile };
      // Luật Firestore chỉ cho email admin chính tạo vai trò "main"; người khác rơi xuống "sub".
      try {
        await setDoc(userRef(email), { ...base, role: 'main' });
      } catch (e) {
        if (e.code !== 'permission-denied') throw e;
        await setDoc(userRef(email), { ...base, role: 'sub' });
      }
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
  unsubs.push(onSnapshot(userRef(email), (s) => applyMe(user, email, s.data()), (e) => problem(explain(e))));
});

let watching = null;
function applyMe(user, email, d) {
  const before = me?.role;
  me = { email, name: user.displayName || email, role: d?.role || 'sub', halls: d?.halls || [] };
  $('meName').textContent = me.name;
  $('meRole').textContent = isMain() ? 'Admin chính' : isKitchen() ? 'Bếp · chỉ xem' : 'Admin phụ';
  $('navUsers').hidden = $('btnAddHall').hidden = $('btnEditHall').hidden = !isMain();
  $('btnAddEvent').hidden = isKitchen();
  if (before !== me.role || watching !== email) {
    if(before && before!==me.role){closeEvent();closeHall();}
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
  if (isMain()) {
    if (hallUnsubs.has('*')) return;
    hallUnsubs.set('*', onSnapshot(collection(db, 'halls'), (q) => {
      halls = new Map(q.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      hallsReady = true;
      hallsChanged();
    }, fail));
    hallUnsubs.set('users', onSnapshot(collection(db, 'users'), (q) => {
      users = q.docs.map((d) => ({ email: d.id, name: '', halls: [], ...d.data() }));
      usersReady = true;
      const wait = users.filter(isPending).length;
      $('pendingBadge').hidden = !wait;
      $('pendingBadge').textContent = wait;
      if (route.page === 'users') drawUsers();
      if (openEvent.eid && isMain()) drawGuestScope();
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
  if (openEvent.eid && halls.has(openEvent.hid)) {
    $('venue').value = halls.get(openEvent.hid).name;
    return drawEventHead();
  }
  go();
}

/* ---------- Danh sách sảnh ---------- */
function drawHome() {
  const list = [...halls.values()].sort(byName);
  $('homeNote').textContent = list.length ? (isMain() ? `${list.length} sảnh` : `Bạn được giao ${list.length} sảnh`) : '';
  if (!hallsReady) return ($('hallCards').innerHTML = '<div class="empty">Đang tải…</div>');
  if (!list.length)
    return ($('hallCards').innerHTML = isMain()
      ? '<div class="empty"><b>Chưa có sảnh nào.</b><br>Bấm “Thêm sảnh” để nhập tên và dãy bàn.</div>'
      : `<div class="empty"><b>Bạn chưa được giao sảnh nào.</b><br>Gửi Gmail <b>${esc(me.email)}</b> cho admin chính. Khi được giao, sảnh sẽ tự hiện ở đây.</div>`);
  $('hallCards').innerHTML = list
    .map((h) => {
      let tables = '?';
      try {
        tables = sumTables(h.layout);
      } catch {}
      const who = users.filter((u) => u.role !== 'main' && u.halls.includes(h.id)).map((u) => u.name || u.email);
      return `<a class="card" href="#/sanh/${h.id}"><h2>${esc(h.name)}</h2>${miniPlan(h.layout)}<p class="hint">${tables} bàn · ${esc(h.pax)} khách/bàn${isMain() ? '<br>Phụ trách: ' + (esc(who.join(', ')) || 'chưa giao') : ''}</p></a>`;
    })
    .join('');
}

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
  editing = h;
  setHallMode('one');
  $('hallTabs').hidden = !!h;
  $('btnDelHall').hidden = !h;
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
    const batch = writeBatch(db);
    if (editing) batch.update(hallRef(editing.id), { ...list[0], ...stamp() });
    else list.forEach((h) => batch.set(doc(collection(db, 'halls')), { ...h, createdAt: serverTimestamp(), ...stamp() }));
    await batch.commit();
    $('dlgHall').close();
    toast(editing ? 'Đã lưu sảnh.' : `Đã thêm ${list.length} sảnh.`);
  } catch (e) {
    $('hallError').textContent = explain(e);
  }
  $('btnSaveHall').disabled = false;
};
$('btnDelHall').onclick = async () => {
  const h = editing;
  if (prompt(`Xóa sảnh sẽ xóa luôn mọi tiệc trong sảnh, không khôi phục được.\nGõ tên sảnh “${h.name}” để xác nhận:`)?.trim() !== h.name) return;
  $('btnDelHall').disabled = true;
  try {
    for (;;) {
      const q = await getDocs(query(collection(db, 'halls', h.id, 'events'), limit(200)));
      if (q.empty) break;
      const batch = writeBatch(db);
      q.docs.forEach((d) => {batch.delete(d.ref);batch.delete(kitchenRef(h.id,d.id));});
      await batch.commit();
    }
    const batch = writeBatch(db);
    const holders = await getDocs(query(collection(db, 'users'), where('halls', 'array-contains', h.id)));
    holders.docs.forEach((d) => batch.update(d.ref, { halls: arrayRemove(h.id) }));
    batch.delete(hallRef(h.id));
    await batch.commit();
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
  openHall.stop = onSnapshot(query(collection(db, 'halls', hid, isKitchen()?'kitchenEvents':'events'), orderBy('f.date', 'desc'), limit(openHall.size)), (q) => {
    $('btnMore').hidden = q.size < openHall.size;
    $('eventList').innerHTML =
      q.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.f.date + b.f.time).localeCompare(a.f.date + a.f.time))
        .map((e) => `<a class="item" href="#/sanh/${hid}/tiec/${e.id}"><time>${esc(showDate(e.f.date))} ${esc(e.f.time)}</time><b>${esc(e.f.event || 'Chưa đặt tên')}</b><small>${isKitchen()?(e.locked?'Đã chốt':'Tạm tính'):(e.plan?'Đã xếp sơ đồ':'Chưa xếp sơ đồ')}</small></a>`)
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
  const h = halls.get(route.hid);
  const f = { event: '', date: today(), time: '18:00', menu: 'portion', drink: 'Tiger, Pepsi, nước tinh khiết', duration: '2.5 giờ', layout: h.layout, reserve: '0', allow: 'no', staff: '', femaleStaff: '', maleStaff: '', leaders: '' };
  for (const k in HALL_NUM) f[k] = String(h[k]);
  const ref = doc(collection(db, 'halls', h.id, 'events'));
  setDoc(ref, { f, plan: null, guest: null, createdAt: serverTimestamp(), ...stamp() }).catch(fail);
  location.hash = `#/sanh/${h.id}/tiec/${ref.id}`;
  focusName = true;
};

/* ---------- Một tiệc: tự lưu và đồng bộ ---------- */
const openEvent = { hid: null, eid: null, stop: null, data: null, plan: undefined };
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
  model = selected = guest = null; guestDrafts.clear(); guestMeta={};
  sync.pending = false;
  showSync();
}
function startEvent() {
  const { hid, eid } = route;
  if (openEvent.eid === eid) return show('vEvent');
  Object.assign(openEvent, { hid, eid, data: null, plan: undefined });
  show('vLoading');
  if(isKitchen()){
    $('tabStaff').hidden=$('tabGuest').hidden=$('btnDelEvent').hidden=$('tabKitchen').hidden=true;
    $('backHall').href='#/sanh/'+hid;$('backHall').textContent='‹ '+(halls.get(hid)?.name||'Sảnh');
    $('staffTab').hidden=$('guestTab').hidden=true;$('kitchenTab').hidden=false;
    openEvent.stop=onSnapshot(kitchenRef(hid,eid),(s)=>{if(!s.exists())return problem('Chưa có dữ liệu bếp.');const d=s.data();$('eventTitle').textContent=d.f.event;$('eventBy').textContent='Chế độ bếp · chỉ xem'; kitchenRender({...d,title:[d.f.event,halls.get(hid)?.name,d.f.date,d.f.time].filter(Boolean).join(' · ')});show('vEvent');},fail);return;
  }
  $('tabStaff').hidden=$('tabGuest').hidden=$('tabKitchen').hidden=false;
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
  sync.pending = s.metadata.hasPendingWrites;
  if (first) {
    $('venue').value = halls.get(openEvent.hid)?.name || '';
    selected = null;
    guestApply(null);
    tab(false);
  }
  for (const k of FIELDS) {
    if (!first && dirty.has('f.' + k)) continue;
    const el = $(k);
    const v = String(d.f[k] ?? '');
    if (el.value === v) continue;
    const at = document.activeElement === el && el.tagName === 'TEXTAREA' ? el.selectionStart : null;
    el.value = v;
    if (at !== null) el.setSelectionRange(at, at);
  }
  applyPlan();
  guestApply(d.guest || null, {ready: Number.isInteger(d.guestRevision), revision:d.guestRevision, locked:!!d.guestLocked,lockedBy:d.guestLockedBy,admin:isMain(),canEdit:key=>WPGuest.allowed(d,me.email,isMain(),key)});
  applyOperationPermissions();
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
  render(); checkPlanStale();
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
  if (!openEvent.eid || isKitchen() || !canEditPlan()) return;
  dirty.set(path, value);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 500);
  showSync();
}
// Chỉ gửi đúng những ô vừa sửa, nên hai máy sửa hai ô khác nhau không mất dữ liệu của nhau.
function flush() {
  clearTimeout(saveTimer);
  if (!dirty.size || !openEvent.eid) return;
  const patch = { ...Object.fromEntries(dirty), ...stamp() };
  dirty.clear();
  sync.pending = true;
  const promise=updateDoc(eventRef(openEvent.hid, openEvent.eid), patch);
  promise.catch(fail); showSync();return promise;
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

for (const k of FIELDS)
  $(k).addEventListener('input', () => {
    queue('f.' + k, $(k).value);
    if (['event', 'date', 'time', 'drink', 'duration'].includes(k) && model) render();
    if (['event', 'date', 'time', 'pax', 'layout'].includes(k)) guestUpdate();
    checkPlanStale();
    if (k === 'event') drawEventHead();
  });
$('btnDemo').onclick = () => {
  const names = ['staff', 'femaleStaff', 'maleStaff', 'leaders'];
  if (names.some((k) => $(k).value.trim()) && !confirm('Danh sách nhân sự đang có sẽ bị thay bằng dữ liệu mẫu. Tiếp tục?')) return;
  demo();
  names.forEach((k) => queue('f.' + k, $(k).value));
};

window.onField = queue;
window.onPlan = async () => {
  if(!canEditPlan())return;
  const {hid,eid}=openEvent, expected=openEvent.data?.plan??null, payload=JSON.stringify(model),ref=eventRef(hid,eid);
  swaps++;showSync();
  try{await flush();await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||(snap.data().plan??null)!==expected)throw Error('VERSION_CONFLICT: Sơ đồ đã đổi, vui lòng xếp lại.');tx.update(ref,{plan:payload,...stamp()});});}
  catch(e){fail(e);}finally{swaps--;if(openEvent.hid===hid&&openEvent.eid===eid){openEvent.plan=undefined;applyPlan();}showSync();}
};
// Đổi chỗ chạy trên bản mới nhất của máy chủ để hai người đổi cùng lúc không làm mất hay trùng nhân sự.
window.onSwap = (from, to, expect) => {
  if(!canEditPlan())return;
  const { hid, eid } = openEvent;
  const ref = eventRef(hid, eid);
  const expectedPlan=openEvent.data?.plan??null;
  swaps++;
  showSync();
  swapQueue = swapQueue
    .then(() =>
      runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if((s.data()?.plan??null)!==expectedPlan)throw Error('moved');
        const m = JSON.parse(s.data()?.plan || 'null');
        const name = (id) => (id < 0 ? m?.unused[-id - 1] : m?.slots[id]?.p)?.name ?? null;
        if (!m || name(from) !== expect[0] || name(to) !== expect[1]) throw Error('moved');
        swapIn(m, from, to);
        tx.update(ref, { plan: JSON.stringify(m), ...stamp() });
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
  if (!confirm(`Xóa tiệc “${$('event').value || 'chưa đặt tên'}” trên mọi thiết bị? Không khôi phục được.`)) return;
  dirty.clear();
  closeEvent();
  const batch=writeBatch(db);batch.delete(eventRef(hid,eid));batch.delete(kitchenRef(hid,eid));batch.commit().then(()=>toast('Đã xóa tiệc.'),fail);
  location.hash = '#/sanh/' + hid;
};

/* ---------- Phân quyền ---------- */
const isPending = (u) => u.role !== 'main' && !u.halls.length;
function drawUsers() {
  if (!usersReady) return ($('userList').innerHTML = '<div class="empty">Đang tải…</div>');
  const list = [...users].sort((a, b) => isPending(b) - isPending(a) || (b.role === 'main') - (a.role === 'main') || a.email.localeCompare(b.email));
  const hallList = [...halls.values()].sort(byName);
  $('userList').innerHTML = list
    .map((u) => {
      const self = u.email === me.email;
      const chips =
        u.role === 'main'
          ? '<p class="hint">Vào được tất cả sảnh.</p>'
          : hallList.length
            ? `<div class="chips">${hallList.map((h) => `<label class="chip"><input type="checkbox" data-hall="${h.id}" ${u.halls.includes(h.id) ? 'checked' : ''}>${esc(h.name)}</label>`).join('')}</div>`
            : '<p class="hint">Chưa có sảnh để giao. Hãy thêm sảnh trước.</p>';
      return `<div class="item user ${isPending(u) ? 'pending' : ''}" data-email="${esc(u.email)}"><div class="row"><div class="id"><b>${esc(u.name || u.email)}</b><small>${esc(u.email)}${u.lastLogin ? '' : ' · chưa đăng nhập'}${isPending(u) ? ' · chưa giao sảnh' : ''}</small></div>${
        self
          ? '<small>Bạn · Admin chính</small>'
          : `<div class="row"><select data-role aria-label="Vai trò"><option value="sub">Admin phụ</option><option value="main" ${u.role === 'main' ? 'selected' : ''}>Admin chính</option><option value="kitchen" ${u.role === 'kitchen' ? 'selected' : ''}>Bếp · chỉ xem</option></select><button class="secondary danger" data-del>Xóa</button></div>`
      }</div>${chips}</div>`;
    })
    .join('');
}
$('userList').addEventListener('change', (ev) => {
  const email = ev.target.closest('[data-email]').dataset.email;
  const t = ev.target;
  let patch;
  if (t.dataset.hall) patch = { halls: t.checked ? arrayUnion(t.dataset.hall) : arrayRemove(t.dataset.hall) };
  else {
    if (t.value === 'main' && !confirm(`${email} sẽ xem được mọi sảnh và phân quyền được cho người khác. Tiếp tục?`)) return drawUsers();
    patch = { role: t.value };
  }
  updateDoc(userRef(email), patch).catch((e) => {
    fail(e);
    drawUsers();
  });
});
$('userList').addEventListener('click', (ev) => {
  if (!('del' in ev.target.dataset)) return;
  const email = ev.target.closest('[data-email]').dataset.email;
  if (confirm(`Xóa ${email} khỏi danh sách? Người này mất quyền ở mọi sảnh ngay.`)) deleteDoc(userRef(email)).catch(fail);
});
$('formUser').onsubmit = async (ev) => {
  ev.preventDefault();
  const email = $('newEmail').value.trim().toLowerCase();
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return toast('Email không hợp lệ.');
  if (users.some((u) => u.email === email)) return toast('Người này đã có trong danh sách.');
  try {
    await setDoc(userRef(email), { email, name: '', photo: '', role: 'sub', halls: [] });
    $('newEmail').value = '';
    toast('Đã thêm. Hãy bật sảnh cho người này.');
  } catch (e) {
    fail(e);
  }
};


/* ---------- V2.2: quyền đếm theo dãy, giao dịch từng bàn, Dashboard bếp ---------- */
function canEditPlan(){
  const d=openEvent.data;
  return !!me&&!isKitchen()&&(isMain()||(!d?.guestAccessConfigured)||d?.guestLeader===me?.email);
}
function checkPlanStale(){
  let stale=false;
  if(model)try{stale=!model.inputSignature || model.inputSignature!==staffSignature() || !WPGuest.compatible({n:model.lanes.map(l=>l.cells.length),left:model.lanes.filter(l=>l.side===0).length},parseLayout($('layout').value));}catch{stale=true;}
  $('planStale').hidden=!stale;
}
function applyOperationPermissions(){
  const d=openEvent.data;if(!d)return;
  const can=canEditPlan();
  $('staffTab').querySelectorAll('input,select,textarea,button').forEach(el=>{el.disabled=!can;});
  $('venue').readOnly=true;
  // Once a count has been initialized the table IDs are frozen for the event.
  for(const k of ['layout','reserve','event','date','time'])$(k).disabled=!can||Number.isInteger(d.guestRevision);
  $('btnDelEvent').hidden=!isMain();
  $('guestScope').hidden=!isMain()||!Number.isInteger(d.guestRevision);
  if(isMain()&&!$('guestScope').hidden)drawGuestScope();
  checkPlanStale();
}
window.guestError=fail;
function requireCountDoc(d){
  if(!d||!Number.isInteger(d.guestRevision)||!d.guest)throw Error('Admin chính cần thiết lập đếm khách.');
}
function requireOpenCount(d){requireCountDoc(d);if(d.guestLocked)throw Error('Số liệu đã chốt.');if(!WPGuest.compatible(d.guest,parseLayout(d.f.layout)))throw Error('Layout không khớp.');}
function summaryOf(d,g,revision,locked,hid){
  return {f:{event:d.f.event||'',date:d.f.date||'',time:d.f.time||''},guest:g,revision,locked,updatedAt:serverTimestamp()};
}
async function countTransaction(transform){
  const {hid,eid}=openEvent;if(!hid||!eid)throw Error('Chưa chọn sự kiện.');
  if(!navigator.onLine)throw Error('Cần có kết nối mạng để xác nhận phiên bản.');
  const ref=eventRef(hid,eid), kr=kitchenRef(hid,eid);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref);if(!snap.exists())throw Error('Không tìm thấy sự kiện.');
    const d=snap.data();const patch=transform(d);if(!patch)return;
    const g=patch.guest??d.guest, rev=patch.guestRevision, locked=patch.guestLocked??d.guestLocked??false;
    tx.update(ref,{...patch,...stamp()});
    tx.set(kr,summaryOf(d,g,rev,locked,hid));
  });
}
window.onGuestInit=async()=>{
  if(!isMain())return;
  try{
    await flush();
    await countTransaction(d=>{
      if(Number.isInteger(d.guestRevision))return null;
      const sides=parseLayout(d.f.layout);
      const g=d.guest ? structuredClone(d.guest) : {n:sides.flat(),left:sides[0].length,k:{},t:{}};
      if(!WPGuest.compatible(g,sides))throw Error('Sơ đồ đếm khách cũ khác layout. Không tự xóa dữ liệu. Hãy khôi phục cấu hình đúng với sơ đồ cũ trước khi bật.');
      for(const key of WPGuest.keys(g)){const c=WPGuest.cell(g,key);WPGuest.validateCell(c);g.t[key]={m:c.m,c:c.c,dp:c.dp,v:c.v};}
      for(let i=0;i<g.n.length;i++){if(g.k[i]&&!['F2','F3'].includes(g.k[i]))throw Error('Bếp cũ không phải F2 hoặc F3. Cần xử lý trước khi bật.');if(!g.k[i])g.k[i]=i<g.left?'F3':'F2';}
      if(!d.guest){const reserve=Number(d.f.reserve||0);if(!Number.isInteger(reserve)||reserve<0||reserve>WPGuest.keys(g).length)throw Error('Số bàn dự phòng không hợp lệ.');if(reserve)for(const key of WPGuest.keys(g).slice(-reserve))g.t[key].dp=true;}
      return {guest:g,guestKeys:WPGuest.keys(g),guestRevision:1,guestLocked:false,guestLastCell:'',guestAccessConfigured:false,guestAccess:{},guestLeader:''};
    });toast('Đã bật đếm khách theo phiên bản.');
  }catch(e){fail(e);}
};
window.onGuestSave=(key,expected,patch)=>countTransaction(d=>{
  requireOpenCount(d);
  if(!(isMain()||d.guestLeader===me.email||(!d.guestAccessConfigured)||WPGuest.allowed(d,me.email,false,key)))throw Error('Không thuộc khu vực phụ trách.');
  const next=WPGuest.change(d.guest,key,expected,patch);
  const g={...d.guest,t:{...d.guest.t,[key]:next}};
  return {guest:g,guestRevision:d.guestRevision+1,guestLastCell:key};
});
window.onGuestKitchen=async(i,k)=>{
  if(!isMain())return;
  try{await countTransaction(d=>{requireOpenCount(d);if(!['F2','F3'].includes(k)||i<0||i>=d.guest.n.length)throw Error('Bếp không hợp lệ.');return {guest:{...d.guest,k:{...d.guest.k,[i]:k}},guestRevision:d.guestRevision+1,guestLastCell:''};});}catch(e){fail(e);guestRender();}
};
$('guestConfirm').onclick=async()=>{
  if(!isMain()||guestDrafts.size)return toast('Lưu hết bàn đang nhập trước.');
  if(!confirm('Chốt số lượng khách chính thức để báo bếp? Toàn bộ bàn sẽ bị khóa.'))return;
  try{await countTransaction(d=>{requireOpenCount(d);const t=WPGuest.totals(d.guest);if(t.done!==t.open)throw Error('Còn bàn chưa đếm đủ. Nhập 0 nếu không có khách.');return {guestLocked:true,guestLockedBy:me.email,guestRevision:d.guestRevision+1,guestLastCell:''};});toast('Đã chốt số khách.');}catch(e){fail(e);}
};
$('guestReopen').onclick=async()=>{
  if(!isMain()||!confirm('Mở khóa để điều chỉnh số khách? Bếp sẽ thấy số liệu tạm tính.'))return;
  try{await countTransaction(d=>{requireCountDoc(d);if(!d.guestLocked)throw Error('Số khách chưa chốt.');return {guestLocked:false,guestLockedBy:'',guestRevision:d.guestRevision+1,guestLastCell:''};});}catch(e){fail(e);}
};
let scopeSignature='';
function drawGuestScope(){
  const d=openEvent.data;if(!d?.guest||!isMain())return;
  const candidates=users.filter(u=>u.role==='sub'&&u.halls.includes(openEvent.hid));
  const sig=JSON.stringify([openEvent.eid,d.guestAccess,d.guestLeader,d.guestAccessConfigured,candidates.map(u=>u.email)]);
  if(sig===scopeSignature)return;scopeSignature=sig;
  $('guestScopeRows').innerHTML='<label>Quản lý chính<select id="guestLeader"><option value="">Không chọn</option>'+candidates.map(u=>`<option value="${esc(u.email)}" ${d.guestLeader===u.email?'selected':''}>${esc(u.name||u.email)}</option>`).join('')+'</select></label>'+candidates.map(u=>`<label>${esc(u.name||u.email)} · dãy phụ trách<input data-scope="${esc(u.email)}" placeholder="VD: 1,2,3" value="${esc([...new Set((d.guestAccess?.[u.email]||[]).map(k=>Number(k.split('_')[0])+1))].join(','))}"></label>`).join('')+'<p class="hint">Lưu phân quyền sẽ giới hạn admin phụ chưa được giao dãy ở chế độ chỉ xem đếm khách.</p>';
};
$('guestScopeSave').onclick=async()=>{
  if(!isMain())return;
  const d=openEvent.data,access={},leader=$('guestLeader')?.value||'',taken=new Set();
  try{
    for(const el of $('guestScopeRows').querySelectorAll('[data-scope]')){
      const rows=el.value.trim()?el.value.split(',').map(s=>Number(s.trim())):[];
      if(rows.some(i=>!Number.isInteger(i)||i<1||i>d.guest.n.length))throw Error('Dãy không hợp lệ.');
      if(el.dataset.scope!==leader)for(const i of rows){if(taken.has(i))throw Error('Một dãy chỉ giao một quản lý.');taken.add(i);}
      access[el.dataset.scope]=WPGuest.keys(d.guest).filter(k=>rows.includes(Number(k.split('_')[0])+1));
    }
    await countTransaction(latest=>{requireCountDoc(latest);if(latest.guestRevision!==d.guestRevision)throw Error('VERSION_CONFLICT: Vui lòng tải lại trước khi phân quyền.');return {guestAccessConfigured:true,guestAccess:access,guestLeader:leader,guestRevision:latest.guestRevision+1,guestLastCell:''};});toast('Đã lưu phân quyền theo dãy.');
  }catch(e){fail(e);}
};

window.staffCanEdit=()=>canEditPlan()&&!swaps;

addEventListener('beforeunload',e=>{if(guestDrafts.size){e.preventDefault();e.returnValue='';}});
