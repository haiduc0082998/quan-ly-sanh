// Thuật toán phân bổ nhân sự và sơ đồ bàn (từ bản V2.1).
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let model = null,
  selected = null;
const ids = [
  'event',
  'venue',
  'date',
  'time',
  'pax',
  'menu',
  'drink',
  'doorDrink',
  'duration',
  'layout',
  'bar',
  'belt',
  'wash',
  'special',
  'care',
  'reserve',
  'allow',
  'staff',
  'femaleStaff',
  'maleStaff',
  'leaders',
];
const num = (id) => Math.max(0, Math.floor(Number($(id).value) || 0));
function demo() {
  let f = [
      'Anh Thư',
      'Ngọc Lan',
      'Thúy Linh',
      'Bảo Ngọc',
      'Phương Anh',
      'Khả Nhi',
      'Mai Trâm',
      'Minh Thư',
      'Yến Nhi',
      'Tuyết Mai',
      'Nhật Trang',
      'Ngọc Trâm',
      'Ngọc Xuyến',
      'Hồng Ân',
      'Thảo Ly',
      'Bảo Trâm',
      'Hải Yến',
      'Thanh Tuyền',
      'Xuân Mai',
      'Hữu Lộc',
      'Hữu Nhân',
      'Minh Tình',
      'Thanh Mai',
      'Ngọc Anh',
      'Hà My',
      'Bảo Anh',
    ],
    m = [
      'Minh Tú',
      'Nhật Hưng',
      'Hữu Phát',
      'Bảo Khang',
      'Xuân Thịnh',
      'Phúc Vinh',
      'Phước Sang',
      'Thanh Giang',
      'Phát Đạt',
      'Bảo Duy',
      'Hoài Thanh',
      'Thiên Nam',
      'Hải Anh',
      'Quốc Anh',
    ];
  $('staff').value = '';
  $('femaleStaff').value = f.map((n, i) => n + ' - ' + ['Fulltime', '5H', 'A', 'SV', 'B', 'C'][i % 6]).join('\n');
  $('maleStaff').value = m.map((n, i) => n + ' - ' + ['Fulltime', '5H', 'A', 'SV', 'B', 'C'][i % 6]).join('\n');
  $('leaders').value = 'Mr. Sơn\nMs. Hiền\nMr. Hào\nMs. Ngân';
}
function parseLayout(text) {
  let raw = String(text)
    .trim()
    .split(/\s*\|\s*|\s+/);
  if (raw.length !== 2 || raw.some((x) => !/^\d+(?:-\d+)*$/.test(x))) throw Error('Nhập hai bên layout, ví dụ 5-6-6-5 | 5-6-6-5');
  let sides = raw.map((x) => x.split('-').map(Number));
  if (sides.flat().some((n) => n < 1 || n > 30) || sides.flat().length > 30)
    throw Error('Mỗi dãy từ 1 đến 30 bàn, tối đa 30 dãy.');
  return sides;
}
function generate() {
  if (model?.edited && !confirm('Sơ đồ đang có vị trí đổi tay. Xếp lại sẽ bỏ các thay đổi đó. Tiếp tục?')) return;
  try {
    let sides = parseLayout($('layout').value);
    let people = [],
      seen = new Set(),
      warnings = [];
    let lines = $('staff').value.trim().split(/\n/);
    for (let [id, sex] of [
      ['femaleStaff', 'Nữ'],
      ['maleStaff', 'Nam'],
    ])
      for (let line of $(id).value.split(/\n/)) {
        if (!line.trim()) continue;
        let match = line.trim().match(/^(.+?)\s*[-–—]\s*(Fulltime|Full|5H|SH|A|SV|B|C|PT|Parttime)\s*$/i);
        if (!match) throw Error('Sai định dạng: ' + line);
        lines.push(match[1].trim() + ';' + sex + ';' + match[2]);
      }
    for (let line of lines) {
      if (!line.trim()) continue;
      let [name, sex, type = '', grade = ''] = line.split(/[;\t]/).map((x) => x.trim());
      if (!name || !sex || !['nam', 'nữ', 'nu', 'm', 'f'].includes(sex.toLowerCase())) throw Error('Sai định dạng: ' + line);
      let key = name.toLowerCase();
      if (seen.has(key)) throw Error('Trùng tên: ' + name);
      seen.add(key);
      type = type.toUpperCase();
      grade = grade.toUpperCase();
      if (type === 'FULLTIME') type = 'FULL';
      if (type === 'SH') type = '5H';
      if (['A', 'B', 'C'].includes(type)) {
        grade = type;
        type = 'CL';
      }
      let level = ['FULL', '5H', 'SV'].includes(type) ? type : grade || type;
      let rank = ['FULL', '5H', 'A', 'SV', 'B', 'C'].indexOf(level);
      if (rank < 0) rank = 6;
      let old = rank < 5,
        fresh = level === 'C';
      people.push({ name, sex: ['nam', 'm'].includes(sex.toLowerCase()) ? 'M' : 'F', type, grade, level, old, fresh, rank });
    }
    let men = people.filter((p) => p.sex === 'M').sort((a, b) => a.rank - b.rank),
      women = people.filter((p) => p.sex === 'F').sort((a, b) => a.rank - b.rank);
    let slots = [],
      lanes = [],
      groups = [],
      offset = 0;
    function slot(label, kind, p, extra = {}) {
      let s = { id: slots.length, label, kind, p: p || null, ...extra };
      slots.push(s);
      return s.id;
    }
    function take(pool, test = () => true) {
      let i = pool.findIndex(test);
      return i < 0 ? null : pool.splice(i, 1)[0];
    }
    function pick(pool, test) {
      return take(pool, test) || take(pool);
    }
    for (let i = 0; i < num('bar'); i++) {
      let fresh = num('bar') > 1 && i === num('bar') - 1;
      slot(
        'BAR ' + (i + 1),
        'bar',
        pick(men, (p) => (fresh ? p.fresh : p.old)),
        { fresh },
      );
    }
    for (let side = 0; side < 2; side++) {
      let n = sides[side].length,
        start = offset + 1;
      let pairs = [];
      if (n % 2 && side === 0) pairs.push([start++]);
      while (start + 1 <= offset + n) {
        pairs.push([start, start + 1]);
        start += 2;
      }
      if (start <= offset + n) pairs.push([start]);
      let runnerIds = [];
      for (let pair of pairs) {
        for (let j = 0; j < pair.length; j++) {
          runnerIds.push(
            slot(
              'RUNNER D' + pair.join('–'),
              'runner',
              pick(men, (p) => (j === 0 ? p.old : p.fresh)),
              { side },
            ),
          );
        }
      }
      let veg = runnerIds.find((id) => slots[id].p?.old);
      if (veg !== undefined) slots[veg].extra = 'Kiêm CHAY';
      else warnings.push('Nửa sảnh ' + (side + 1) + ': chưa có Runner cứng kiêm Chay.');
      offset += n;
    }
    for (let [id, label] of [
      ['belt', 'BĂNG CHUYỀN'],
      ['wash', 'LAU MÂM'],
      ['special', 'MENU ĐẶC BIỆT'],
      ['care', 'TAKE CARE'],
    ])
      for (let i = 0; i < num(id); i++)
        slot(
          label + ' ' + (i + 1),
          id,
          id === 'special' ? pick(men, (p) => ['FULL', 'PT', 'PARTTIME', '5H'].includes(p.type)) : take(men),
        );
    // Release Bar 3 male when support is short and women can cover table minimum.
    let tableMinimum = sides.reduce((a, b) => a + Math.ceil(b.reduce((x, y) => x + y, 0) / 2), 0);
    let bar3 = slots.find((s) => s.kind === 'bar' && s.label === 'BAR 3');
    let shortage = slots.some((s) => ['wash', 'runner', 'belt', 'special', 'care'].includes(s.kind) && !s.p);
    if (bar3 && women.length > tableMinimum && (shortage || !bar3.p)) {
      let woman = take(women, (p) => p.fresh) || take(women, (p) => p.old);
      if (woman) {
        let released = bar3.p;
        bar3.p = woman;
        if (released) {
          let wash = slots.find((s) => s.kind === 'wash' && !s.p) || slots.find((s) => s.kind === 'wash');
          if (wash) {
            let previous = wash.p;
            wash.p = released;
            if (previous) men.push(previous);
          } else men.push(released);
        }
        men.sort((a, b) => a.rank - b.rank);
        for (let kind of ['runner', 'belt', 'wash', 'special', 'care'])
          for (let s of slots.filter((s) => s.kind === kind && !s.p)) {
            s.p = kind === 'special' ? pick(men, (p) => ['FULL', 'PT', 'PARTTIME', '5H'].includes(p.type)) : take(men);
          }
        warnings.push('Điều chuyển nữ sang BAR 3; ưu tiên nam được giải phóng cho lau mâm.');
      }
    }
    let share = $('menu').value === 'share',
      total = sides.flat().reduce((a, b) => a + b, 0),
      ideal = sides.reduce((a, b) => a + Math.ceil(b.reduce((x, y) => x + y, 0) * (share ? 2 / 3 : 1 / 2)), 0);
    if (share || $('allow').value === 'yes') while (women.length < ideal && men.length) women.push(take(men));
    let pool = women.sort((a, b) => a.rank - b.rank),
      sideTables = sides.map((s) => s.reduce((a, b) => a + b, 0)),
      counts = sideTables.map((t) => Math.min(Math.ceil(t * (share ? 2 / 3 : 1 / 2)), Math.floor((pool.length * t) / total)));
    while (counts.reduce((a, b) => a + b, 0) < Math.min(pool.length, ideal)) {
      let i = counts.findIndex((c, i) => c < Math.ceil(sideTables[i] * (share ? 2 / 3 : 1 / 2)));
      if (i < 0) break;
      counts[i]++;
    }
    let laneNo = 0;
    for (let side = 0; side < 2; side++) {
      let cells = [];
      for (let n of sides[side]) {
        let lane = { number: ++laneNo, side, cells: [] };
        for (let j = 1; j <= n; j++) {
          let c = { label: 'D' + laneNo + ' B' + j, ids: [] };
          lane.cells.push(c);
          cells.push(c);
        }
        lanes.push(lane);
      } // Traverse each lane from alternating ends, so boundary groups join adjacent tables.
      let local = lanes.filter((l) => l.side === side);
      cells = local.flatMap((l, i) => (i % 2 ? [...l.cells].reverse() : l.cells));
      let count = counts[side],
        t = cells.length;
      if (share && side === 1) cells = [...local].reverse().flatMap((l, i) => (i % 2 ? [...l.cells].reverse() : l.cells));
      let specs = [];
      if (share) {
        // Share: luôn 2 nhân viên / 3 bàn, bàn lẻ còn lại 1 nhân viên / bàn.
        // Thiếu người thì mỗi cụm có 1 người trước rồi mới thêm người thứ hai; chỗ trống hiện là thiếu.
        for (let i = 0; i < t % 3; i++) specs.push([1, 1, 0]);
        for (let i = 0; i < Math.floor(t / 3); i++) specs.push([3, 2, 0]);
        let n = count;
        for (let round = 1; round <= 2; round++)
          for (let i = specs.length - 1; i >= 0 && n > 0; i--)
            if (specs[i][1] >= round) {
              specs[i][2]++;
              n--;
            }
      } else {
        let left = t,
          n = count;
        while (left > 0) {
          let size = n ? Math.min(2, Math.max(1, Math.ceil(left / n))) : Math.min(2, left);
          specs.push([size, 1, n > 0 ? 1 : 0]);
          left -= size;
          n = Math.max(0, n - 1);
        }
      }
      let idx = 0;
      for (let [size, places, staffCount] of specs) {
        let chunk = cells.slice(idx, idx + size);
        if (!chunk.length) continue;
        let group = { cells: chunk, ids: [] };
        for (let k = 0; k < places; k++) {
          let p = k < staffCount ? (size === 3 ? pick(pool, (p) => p.old) : groups.length % 2 === 0 ? take(pool) : pool.pop()) : null;
          let id = slot(chunk.map((c) => c.label).join(', '), 'service', p, { side, load: chunk.length, group: groups.length });
          group.ids.push(id);
        }
        chunk.forEach((c) => (c.ids = group.ids));
        groups.push(group);
        idx += size;
      }
    }
    // Improve physical compactness without changing group sizes or staffing.
    function distance(a, b) {
      let [x, y] = a.label.match(/\d+/g).map(Number),
        [u, v] = b.label.match(/\d+/g).map(Number);
      return Math.abs(x - u) * 2 + Math.abs(y - v);
    }
    function spread(g) {
      let v = 0;
      if (share) {
        let side = slots[g.ids[0]].side;
        let inner = side === 0 ? sides[0].length : sides[0].length + 1;
        let strength = g.ids.filter((id) => slots[id].p).length;
        for (let c of g.cells) {
          let lane = Number(c.label.match(/^D(\d+)/)[1]);
          v += strength * Math.abs(lane - inner) * 12;
        }
      }
      for (let i = 0; i < g.cells.length; i++)
        for (let j = i + 1; j < g.cells.length; j++) v += distance(g.cells[i], g.cells[j]) ** 2;
      return v;
    }
    for (let pass = 0; pass < 80; pass++) {
      let changed = false;
      for (let i = 0; i < groups.length; i++)
        for (let j = i + 1; j < groups.length; j++) {
          let a = groups[i],
            b = groups[j];
          if (slots[a.ids[0]].side !== slots[b.ids[0]].side) continue;
          let before = spread(a) + spread(b);
          for (let x = 0; x < a.cells.length; x++)
            for (let y = 0; y < b.cells.length; y++) {
              [a.cells[x], b.cells[y]] = [b.cells[y], a.cells[x]];
              let after = spread(a) + spread(b);
              if (after < before) {
                before = after;
                changed = true;
              } else [a.cells[x], b.cells[y]] = [b.cells[y], a.cells[x]];
            }
        }
      if (!changed) break;
    }
    for (let g of groups) {
      g.cells.forEach((c) => (c.ids = g.ids));
      g.ids.forEach((id) => (slots[id].label = g.cells.map((c) => c.label).join(', ')));
    }
    // Reserve experienced staff for the first table on each side of the catwalk.
    let priorityCells = [lanes.filter((l) => l.side === 0).at(-1).cells[0], lanes.filter((l) => l.side === 1)[0].cells[0]];
    let priorityGroups = priorityCells.map((c) => groups.find((g) => g.cells.includes(c)));
    let protectedIds = new Set();
    for (let g of priorityGroups) {
      let best = g.ids
        .map((id) => slots[id])
        .filter((s) => s.p?.old)
        .sort((a, b) => a.p.rank - b.p.rank)[0];
      if (best) protectedIds.add(best.id);
    }
    for (let g of priorityGroups) {
      let dest = g.ids.map((id) => slots[id]).find((s) => protectedIds.has(s.id)) || slots[g.ids[0]];
      dest.priority = true;
      protectedIds.add(dest.id);
      let candidates = [
        ...slots.filter((s) => s.kind === 'service' && !protectedIds.has(s.id) && s.p?.old).map((s) => ({ p: s.p, s })),
        ...pool.filter((p) => p.old).map((p) => ({ p })),
      ].sort((a, b) => a.p.rank - b.p.rank);
      let best = candidates[0];
      if (best && (!dest.p?.old || best.p.rank < dest.p.rank)) {
        let prev = dest.p;
        dest.p = best.p;
        if (best.s) best.s.p = prev;
        else {
          pool.splice(pool.indexOf(best.p), 1);
          if (prev) pool.push(prev);
        }
      }
    }
    priorityCells.forEach((c) => (c.priority = true));
    // Balance service staff across halves and adjacent lane pairs, preserving priority tables.
    const serviceSlots = slots.filter((s) => s.kind === 'service' && s.p);
    const zoneOf = (s) => {
      let lane = Number(groups[s.group].cells[0].label.match(/^D(\d+)/)[1]);
      let start = s.side === 0 ? 1 : sides[0].length + 1;
      return s.side + ':' + Math.floor((lane - start) / 2);
    };
    function balanceScore() {
      let score = 0;
      let all = serviceSlots;
      let avg = all.reduce((a, s) => a + s.p.rank, 0) / Math.max(1, all.length);
      let cRate = all.filter((s) => s.p.fresh).length / Math.max(1, all.length);
      let strongRate = all.filter((s) => s.p.rank <= 2).length / Math.max(1, all.length);
      for (let [key, weight] of [
        [(s) => s.side, 12],
        [zoneOf, 5],
        [(s) => groups[s.group].cells[0].label.split(' ')[0], 2],
      ]) {
        let buckets = new Map();
        for (let s of all) {
          let k = key(s);
          if (!buckets.has(k)) buckets.set(k, []);
          buckets.get(k).push(s);
        }
        for (let a of buckets.values()) {
          let n = a.length,
            r = a.reduce((v, s) => v + s.p.rank, 0),
            c = a.filter((s) => s.p.fresh).length,
            h = a.filter((s) => s.p.rank <= 2).length;
          score += weight * ((r - n * avg) ** 2 / n + (4 * (c - n * cRate) ** 2) / n + (2 * (h - n * strongRate) ** 2) / n);
          if (n >= 2 && c === n) score += weight * 10;
        }
      }
      for (let g of groups) {
        let a = g.ids.map((i) => slots[i]).filter((s) => s.p);
        if (a.length === 2 && a.every((s) => s.p.fresh)) score += 30;
        if (a.length === 1 && g.cells.length === 3 && a[0].p.fresh) score += 20;
      }
      return score;
    }
    let current = balanceScore();
    for (let pass = 0; pass < 100; pass++) {
      let best = current,
        pair = null;
      for (let i = 0; i < serviceSlots.length; i++)
        for (let j = i + 1; j < serviceSlots.length; j++) {
          let a = serviceSlots[i],
            b = serviceSlots[j];
          if (a.priority || b.priority || a.p.rank === b.p.rank) continue;
          [a.p, b.p] = [b.p, a.p];
          let v = balanceScore();
          [a.p, b.p] = [b.p, a.p];
          if (v < best - 1e-8) {
            best = v;
            pair = [a, b];
          }
        }
      if (!pair) break;
      let [a, b] = pair;
      [a.p, b.p] = [b.p, a.p];
      current = best;
    }

    let leaderNames = $('leaders')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
      li = 0;
    for (let side = 0; side < 2; side++) {
      let ls = lanes.filter((l) => l.side === side);
      while (ls.length) {
        let n = ls.length === 4 ? 2 : Math.min(3, ls.length);
        let part = ls.splice(0, n);
        let name = leaderNames[li++];
        if (name && seen.has(name.toLowerCase())) warnings.push('Trưởng nhóm trùng danh sách phục vụ: ' + name);
        slot(
          'TRƯỞNG NHÓM D' + part.map((l) => l.number).join('–'),
          'leader',
          name ? { name, type: 'LEAD', grade: '', old: true } : null,
        );
      }
    }
    // Reserve qualified door personnel before finalizing support allocations.
    // Move them out of lower-priority slots only when no unallocated staff remain.
    model = {
      drinkService: $('doorDrink')?.checked ?? false,
      slots,
      lanes,
      groups,
      warnings,
      total,
      ideal,
      share,
      unused: [...pool, ...men],
      event: $('event').value,
      venue: $('venue').value,
      date: $('date').value,
      time: $('time').value,
      drink: $('drink').value,
      duration: $('duration').value,
      pax: num('pax'),
      reserve: num('reserve'),
    };
    selected = null;
    fillDoorPositions();
  } catch (e) {
    alert(e.message);
  }
}
function getSlot(id, m = model) {
  return id < 0 ? { id, kind: 'unused', p: m.unused[-id - 1] } : m.slots[id];
}
function person(id) {
  let s = getSlot(id),
    p = s.p;
  return `<span class="person ${p ? esc(p.level || p.grade || p.type) : 'missing'} ${selected === id ? 'selected' : ''}" draggable="${!!p}" ondragstart="dragStart(event,${id})" ondragover="dragOver(event)" ondragleave="this.classList.remove('drop-target')" ondrop="dropStaff(event,${id})" ondragend="dragEnd()" onclick="swap(${id})">${p ? esc(p.name + ' – ' + (p.level || p.grade || p.type)) : 'CHƯA CÓ NV'}${s.extra ? ' · ' + esc(s.extra) : ''}</span>`;
}
let dragId = null;
function dragStart(e, id) {
  e.stopPropagation();
  dragId = id;
  e.dataTransfer.setData('text/plain', String(id));
  e.dataTransfer.effectAllowed = 'move';
}
function dragOver(e) {
  if (dragId === null) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drop-target');
}
function dragEnd() {
  dragId = null;
  document.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target'));
}
function dropStaff(e, id) {
  e.preventDefault();
  e.stopPropagation();
  let from = dragId;
  dragEnd();
  if (from === null || from === id) return;
  selected = from;
  swap(id);
}
function clearSelection() {
  selected = null;
  if (model) render();
}
function allowed(s, p) {
  if (s.kind === 'unused') return true;
  if (s.priority && !p?.old) return false;
  if (!p) return true;
  if (s.kind === 'leader') return p.type === 'LEAD';
  if (p.type === 'LEAD') return false;
  if (s.kind === 'service') return p.sex === 'F' || model.share || $('allow').value === 'yes';
  if (s.kind === 'bar') return p.sex === 'M' || s.label === 'BAR 3';
  return p.sex === 'M' && (!s.extra || p.old);
}
function swap(id) {
  if (selected === null) {
    selected = id;
    render();
    return;
  }
  let from = selected;
  selected = null;
  if (from === id) {
    render();
    return;
  }
  let a = getSlot(from),
    b = getSlot(id);
  if (
    (!allowed(a, b.p) || !allowed(b, a.p)) &&
    !confirm(
      'Điều chuyển này khác quy tắc tự động (giới tính, năng lực hoặc nhiệm vụ). Anh có muốn xác nhận đổi vị trí theo quyết định quản lý không?',
    )
  ) {
    render();
    return;
  }
  let expect = [a.p?.name ?? null, b.p?.name ?? null];
  swapIn(model, from, id);
  render();
  window.onSwap?.(from, id, expect);
}
// Đổi chỗ trên một sơ đồ bất kỳ, dùng chung cho màn hình và cho bản mới nhất trên máy chủ.
function swapIn(m, from, id) {
  let a = getSlot(from, m),
    b = getSlot(id, m),
    ap = a.p,
    bp = b.p;
  m.edited = true;
  if (from < 0 && id < 0) {
    [m.unused[-from - 1], m.unused[-id - 1]] = [bp, ap];
  } else if (from < 0 || id < 0) {
    let u = from < 0 ? from : id,
      slot = from < 0 ? b : a;
    let incoming = m.unused[-u - 1],
      outgoing = slot.p;
    slot.p = incoming || null;
    if (outgoing) {
      if (incoming) m.unused[-u - 1] = outgoing;
      else m.unused.push(outgoing);
    } else m.unused.splice(-u - 1, 1);
  } else {
    a.p = bp;
    b.p = ap;
  }
}
function render() {
  if (!model) {
    $('result').textContent = 'Nhập dữ liệu và bấm XẾP SƠ ĐỒ.';
    return;
  }
  // Phần đầu sơ đồ luôn theo thông tin sự kiện hiện tại.
  let m = { ...model };
  for (let k of ['event', 'venue', 'date', 'time', 'drink', 'duration']) m[k] = $(k).value;
  let w = [...m.warnings];
  for (let s of m.slots) {
    if (s.p && !allowed(s, s.p)) w.push('Điều chỉnh thủ công ngoài quy tắc: ' + s.label + ' – ' + s.p.name);
    if (s.priority && !s.p?.old) w.push('Bàn ưu tiên sát catwalk thiếu nhân sự cứng: ' + s.label);
    if (!s.p) w.push('Thiếu: ' + s.label);
    else {
      if (!s.p.old && !s.p.fresh && s.kind !== 'leader') w.push('Chưa rõ cũ/mới: ' + s.p.name);
      if (s.kind === 'bar' && (s.fresh ? !s.p.fresh : !s.p.old)) w.push('Bar chưa đúng cơ cấu cũ/mới: ' + s.label);
      if (s.extra && !s.p.old) w.push('Chay cần nhân sự cứng: ' + s.label);
      if (s.kind === 'service' && s.load === 3 && m.groups[s.group].ids.filter((i) => m.slots[i].p).length === 1 && !s.p.old)
        w.push('3 bàn giao nhân sự chưa cứng: ' + s.p.name);
    }
  }
  let assigned = m.slots.filter((s) => s.kind === 'service' && s.p).length;
  let balanceText = [0, 1]
    .map((side) => {
      let a = m.slots.filter((s) => s.kind === 'service' && s.side === side && s.p);
      return (
        (side ? 'Phải' : 'Trái') +
        ': ' +
        a.length +
        ' NV / ' +
        a.filter((s) => s.p.fresh).length +
        ' C / ' +
        a.filter((s) => s.p.rank <= 2).length +
        ' Full–5H–A'
      );
    })
    .join(' | ');
  let html = `<h2 style="text-align:center">${esc(m.event)} · ${esc(m.venue)}</h2><div style="text-align:center">${esc(m.date)} ${esc(m.time)} | ${m.total} bàn (${m.reserve} dự phòng) | ${m.total * m.pax} pax tối đa | ${m.share ? 'SHARE' : 'PORTION'}<br>${esc(m.drink)} · ${esc(m.duration)}</div><div class="summary">Phục vụ bàn: ${assigned}/${m.ideal} nhân viên (${m.share ? '2 nhân viên / 3 bàn' : '1 nhân viên / 2 bàn'})${assigned < m.ideal ? ` · <b class="lack">Thiếu ${m.ideal - assigned}</b>` : ''} · Nam đứng bàn: ${m.slots.filter((s) => s.kind === 'service' && s.p?.sex === 'M').length} · Hỗ trợ: ${m.slots.filter((s) => !['service', 'leader'].includes(s.kind) && s.p).length} · Chưa phân bổ: ${m.unused.length}</div><div class="summary">${esc(balanceText)}</div><div class="stage">SÂN KHẤU</div><div class="hall aligned ${m.share ? 'share' : ''}" style="grid-template-columns: minmax(105px,.85fr) repeat(${m.lanes.filter((l) => l.side === 0).length},minmax(var(--lane),1fr)) 36px repeat(${m.lanes.filter((l) => l.side === 1).length},minmax(var(--lane),1fr)) minmax(105px,.85fr)">`;
  let left = m.lanes.filter((l) => l.side === 0).length,
    end = m.lanes.length + 3,
    col = (n) => n + 1 + (n > left ? 1 : 0);
  let bars = m.slots.filter((s) => s.kind === 'bar');
  let card = (ss, title, style = '') =>
    `<div class="slot alignedslot" style="${style}"><b>${esc(title)}</b>${ss.map((s) => person(s.id)).join('')}</div>`;
  for (let l of m.lanes) {
    html += `<div class="lane" style="grid-column:${col(l.number)};grid-row:1"><h4>DÃY ${l.number}</h4>`;
    for (let c of l.cells)
      html += `<div class="table" style="${c.priority ? 'border:2px solid #b7791f;background:#fff5d6' : ''}">${esc(c.label)}${c.priority ? ' · ƯU TIÊN' : ''}${c.ids.map(person).join('')}</div>`;
    html += '</div>';
  }
  html += `<div class="walk" style="grid-column:${left + 2};grid-row:1 / 6">CATWALK · CỬA CHÍNH</div>`;
  for (let side = 0; side < 2; side++) {
    let bs = bars.filter((s, i) => i % 2 === side);
    html += `<div class="barrail" style="grid-column:${side ? end : 1};grid-row:1">${bs.map((s) => card([s], s.label)).join('')}</div>`;
  }
  for (let kind of ['leader', 'runner']) {
    let grouped = new Map();
    for (let s of m.slots.filter((s) => s.kind === kind)) {
      if (!grouped.has(s.label)) grouped.set(s.label, []);
      grouped.get(s.label).push(s);
    }
    for (let [label, ss] of grouped) {
      let nums = label.match(/\d+/g).map(Number);
      if(kind==='leader'){
        const first=nums[0], last=nums.at(-1);
        const beverages=(m.doorSlots||[]).filter(d=>d.role==='drink'&&Number(d.key.split('-')[1])>=first&&Number(d.key.split('-')[1])<=last);
        let beverageHtml=beverages.map(d=>'<div class="beverage-in-lead"><b>'+esc(d.label)+'</b><span class="person '+(d.p?'':'missing')+'">'+(d.p?esc(d.p.name+' – '+d.p.level+(d.kiêm?' · KIÊM':'')):'CHƯA CÓ NV')+'</span></div>').join('');
        html+='<div class="leader-with-drink" style="grid-column:'+col(first)+' / '+(col(last)+1)+';grid-row:2">'+beverageHtml+card(ss,label)+'</div>';
      }else html += card(ss,label,'grid-column:'+col(nums[0])+' / '+(col(nums.at(-1))+1)+';grid-row:3');

    }
  }
  // Peripheral equipment: each side has its own belt and tray washing positions.
  for(let side=0;side<2;side++){
    const edge=side===0?1:end;
    const sideIndex=side+1;
    const equipment=m.slots.filter(x=>['belt','wash'].includes(x.kind)&&Number(x.label.match(/\\d+$/)?.[0])===sideIndex);
    if(equipment.length)html+='<div class="edge-equipment" style="grid-column:'+edge+';grid-row:3 / 5">'+equipment.map(x=>card([x],x.label)).join('')+'</div>';
  }
  // The final row is reserved for opening doors and welcoming guests.
  for(let side=0;side<2;side++){
    const lanes=m.lanes.filter(l=>l.side===side);
    if(!lanes.length)continue;
    const sideName=side===0?'TRÁI':'PHẢI';
    const roles=[['ceremony','MỞ CỬA LÀM LỄ'],['fooddoor','MỞ CỬA LÊN MÓN'],['greeting','ĐÓN KHÁCH']];
    const tasks=roles.map(([role,title])=>{
      const found=(m.doorSlots||[]).filter(d=>d.side===sideName&&d.role===role);
      const names=found.map(d=>'<span class="person '+(d.p?'':'missing')+'">'+esc(d.p?d.p.name+' – '+d.p.level:'CHƯA CÓ NV')+'</span>').join('');
      return '<div class="door-duty"><b>'+title+'</b><div class="door-duty-names">'+names+'</div></div>';
    }).join('');
    html+='<div class="door-summary-card" style="grid-column:'+col(lanes[0].number)+' / '+(col(lanes.at(-1).number)+1)+';grid-row:5"><b>NHÂN SỰ MỞ CỬA · ĐÓN KHÁCH · '+sideName+'</b><div class="door-summary-tasks">'+tasks+'</div></div>';
  }
  for(let side=0;side<2;side++){
    const ls=m.lanes.filter(l=>l.side===side);
    const ss=m.slots.filter(x=>['special','care'].includes(x.kind)&&(Number(x.label.match(/\\d+$/)?.[0])-1)%2===side);
    if(ss.length)html+='<div class="sideextras" style="grid-column:'+col(ls[0].number)+' / '+(col(ls.at(-1).number)+1)+';grid-row:4">'+ss.map(x=>card([x],x.label)).join('')+'</div>';
  }
  html += '</div>';
  html += '<details class="door-editor"><summary>CHỈNH SỬA NHÂN SỰ CỬA (8 VỊ TRÍ)</summary>'+renderDoorPositions(m)+'</details>';
  html += `<p class="hint">Tên lặp trên các bàn cùng cụm là nhiệm vụ chung, không phải phân bổ trùng.</p><div class="warning">${esc(w.join('\n') || 'Không phát hiện thiếu vị trí theo kiểm tra cơ bản.')}</div><div class="unused-panel"><b>NHÂN SỰ CHƯA PHÂN BỔ (${m.unused.length})</b><p class="hint">Kéo từng tên vào vị trí trống hoặc tên cần thay thế. Người bị thay sẽ trở về đây.</p><div class="unused-list">${m.unused.map((p, i) => person(-i - 1)).join('') || 'Không'}</div></div>`;
  $('result').innerHTML = html;
}
function exportCSV() {
  if (!model) return alert('Chưa có sơ đồ');
  let q = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  let csv =
    '\ufeff' +
    [
      ['Vị trí', 'Tên', 'Giới tính', 'Loại', 'Hạng', 'Kiêm nhiệm'],
      ...model.slots.map((s) => [s.label, s.p?.name, s.p?.sex, s.p?.type, s.p?.grade, s.extra]),
      ...(model.doorSlots||[]).map(s=>[s.label+' '+s.side,s.p?.name,s.p?.sex,s.p?.type,s.p?.grade,s.kiêm?'Kiêm':'']),
    ]
      .map((r) => r.map(q).join(','))
      .join('\r\n');
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'WP_Staff_Allocation.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}


// Additional door and beverage assignments shown on the same hall plan.
// Uses existing unused staff pool: staff already assigned to tables/runners cannot be reused.
function doorEligible(p,role){
 if(!p)return false;
 const skilled=['FULL','5H','A'].includes(p.level);
 if(role==='ceremony')return p.sex==='M'&&skilled;
 if(role==='fooddoor')return p.sex==='F'&&skilled;
 if(role==='greeting')return p.sex==='F'&&p.level!=='C';
 return true;
}
function doorDefinitions(m){
 const defs=[];
 for(const side of ['TRÁI','PHẢI']){
  defs.push({key:'ceremony-'+side,role:'ceremony',side,label:'MỞ CỬA LÀM LỄ'});
  for(let i=1;i<=2;i++)defs.push({key:'greeting-'+side+'-'+i,role:'greeting',side,label:'ĐÓN KHÁCH '+i});
  defs.push({key:'fooddoor-'+side,role:'fooddoor',side,label:'MỞ CỬA LÊN MÓN'});
 }
 if(m.drinkService){
  const total=m.lanes.length;
  for(let i=1;i<=total;i+=2)defs.push({key:'drink-'+i,role:'drink',side:'',label:'RÓT RƯỢU, NƯỚC D'+i+'–'+Math.min(total,i+1)});
 }
 return defs;
}
function fillDoorPositions(){
 if(!model){alert('Bạn cần bấm XẾP SƠ ĐỒ trước khi xếp cửa / rót nước.');return;}
 model.drinkService=$('doorDrink')?.checked??false;
 const old=new Map((model.doorSlots||[]).map(s=>[s.key,s]));
 const defs=doorDefinitions(model);
 // Door assignments are temporary, secondary duties. They never consume staff from primary slots.
 model.doorSlots=defs.map(d=>({...d,p:old.get(d.key)?.p||null,locked:!!old.get(d.key)?.locked,kiêm:d.role!=='drink'}));
 const primary=model.slots.filter(x=>x.p).map(x=>x.p);
 const available=[...primary,...model.unused];
 const usedByRole=new Map();
 for(const s of model.doorSlots)if(s.p){
  if(!usedByRole.has(s.role))usedByRole.set(s.role,new Set());
  usedByRole.get(s.role).add(s.p.name);
 }
 const order={ceremony:0,fooddoor:1,greeting:2,drink:3};
 for(const s of model.doorSlots.filter(x=>!x.locked&&!x.p).sort((a,b)=>order[a.role]-order[b.role])){
  const used=usedByRole.get(s.role)||new Set();
  const eligible=available.filter(p=>doorEligible(p,s.role)&&!used.has(p.name));
  // Reuse an assigned worker for the ceremony, without vacating the table, runner or bar.
  // Prefer unused personnel for drink duty, which can last through service.
  eligible.sort((a,b)=>{
   const assigned=p=>primary.some(x=>x.name===p.name);
   return s.role==='drink'?Number(assigned(a))-Number(assigned(b)):Number(!assigned(a))-Number(!assigned(b));
  });
  const person=eligible[0];
  if(person){s.p=person;s.kiêm=s.role!=='drink';used.add(person.name);usedByRole.set(s.role,used);}
 }
 // Remove warnings from legacy destructive door allocation; preserve actual primary-slot shortages.
 model.warnings=model.warnings.filter(w=>!w.startsWith('Đã chuyển ')&&!w.startsWith('Điều chuyển '));
 model.edited=true;render();window.onPlan?.();
 document.querySelector('#result .door-positions')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function assignDoor(key,value){
 if(!model)return;
 const s=model.doorSlots?.find(x=>x.key===key);if(!s||s.locked)return;
 const person=[...model.unused,...model.slots.filter(x=>x.p).map(x=>x.p)].find(p=>p.name===value);
 if(value&&(!person||!doorEligible(person,s.role)))return alert('Không đúng điều kiện vị trí.');
 if(value&&model.doorSlots.some(x=>x!==s&&x.role===s.role&&x.p?.name===value))
  return alert('Nhân viên đã có nhiệm vụ cùng loại ở vị trí khác.');
 s.p=value?person:null;
 s.kiêm=s.role!=='drink';s.locked=!!s.p;model.edited=true;render();window.onPlan?.();
}
function toggleDoorLock(key){
 const s=model?.doorSlots?.find(x=>x.key===key);if(!s)return;
 s.locked=!s.locked;model.edited=true;render();window.onPlan?.();
}
function renderDoorPositions(m){
 const slots=(m.doorSlots||[]).filter(s=>s.role!=='drink');
 const by=(role,side,n)=>slots.find(s=>s.role===role&&s.side===side&&(role!=='greeting'||s.key.endsWith('-'+n)));
 const choose=(s)=>{
  if(!s)return '<span>—</span>';
  const available=[...m.unused,...m.slots.filter(x=>x.p).map(x=>x.p)].filter(p=>doorEligible(p,s.role));
  if(s.p)available.push(s.p);
  const unique=new Map(available.map(p=>[p.name,p]));
  let html='<div class="door-cell"><span class="door-print-name">'+esc(s.p?s.p.name+' – '+s.p.level:'—')+'</span><select aria-label="'+esc(s.label+' '+s.side)+'" '+(s.locked?'disabled':'')+' onchange="assignDoor('+JSON.stringify(s.key).replace(/"/g,'&quot;')+',this.value)"><option value="">— CHƯA CÓ NV —</option>';
  for(const p of unique.values())html+='<option value="'+esc(p.name)+'" '+(s.p?.name===p.name?'selected':'')+'>'+esc(p.name+' – '+p.level)+'</option>';
  html+='</select><button type="button" aria-label="Khóa phân công" onclick="toggleDoorLock('+JSON.stringify(s.key).replace(/"/g,'&quot;')+')">'+(s.locked?'🔒':'🔓')+'</button></div>';
  return html;
 };
 const rows=[
  ['MỞ CỬA LÊN MÓN','fooddoor',1],
  ['ĐÓN KHÁCH ĐẦU GIỜ & TRONG LỄ','greeting',1],
  ['ĐÓN KHÁCH BỔ SUNG','greeting',2],
  ['MỞ CỬA LÀM LỄ','ceremony',1]
 ];
 let html='<section class="door-positions"><div class="door-head"><h3>NHÂN SỰ CỬA · KIÊM NHIỆM</h3><button type="button" onclick="fillDoorPositions()">TỰ ĐỘNG XẾP CỬA</button></div><div class="door-table"><div class="door-table-heading">TRÁI</div><div class="door-table-heading">NHIỆM VỤ</div><div class="door-table-heading">PHẢI</div>';
 for(const [label,role,n] of rows){
  html+=choose(by(role,'TRÁI',n))+'<div class="door-task">'+esc(label)+'</div>'+choose(by(role,'PHẢI',n));
 }
 html+='</div></section>';
 return html;
}
