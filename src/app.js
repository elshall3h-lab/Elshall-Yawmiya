'use strict';
const C = window.YawmiyaCore;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS_KEY = 'yawmiyat-elshall-v1';
const APP_VERSION = '15'; /* ترقيم النسخ: كل تحديث منشور يزيد الرقم، وأحدث نسخة هي مرجع التطوير */
const todayStr = () => new Date().toLocaleDateString('en-CA');
const dateAr = d => new Date(d + 'T12:00').toLocaleDateString('ar-EG-u-nu-latn', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
const timeAr = iso => new Date(iso).toLocaleTimeString('ar-EG-u-nu-latn', { hour:'numeric', minute:'2-digit' });

let state;
const freshState = () => ({ version: 1, days: [], persons: [], suppliers: [] });
try { state = JSON.parse(localStorage.getItem(LS_KEY)) || freshState(); } catch(e) { state = freshState(); }
/* نسخة مستقرة حقيقية: أي علم قديم يتشال، وسجلات صاحب الفون نفسها لا تُمس */
if (state && typeof state === 'object') delete state.demo;
let driveSuppress = false;
const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch(e) { toast('مساحة الحفظ ممتلئة — نزّل نسخة JSON من الإعدادات'); }
  if (!driveSuppress && window.__yawmiyaDriveOnSave) window.__yawmiyaDriveOnSave(); };
save();
const curDay = () => state.days.find(d => !d.closed) || null;

/* ---------- صور الفواتير في IndexedDB ---------- */
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('yawmiyat-elshall', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function photoPut(id, dataUrl) { const db = await idb(); return new Promise((res, rej) => {
  const tx = db.transaction('photos', 'readwrite'); tx.objectStore('photos').put(dataUrl, id);
  tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function photoGet(id) { if (!id) return ''; const db = await idb(); return new Promise(res => {
  const q = db.transaction('photos').objectStore('photos').get(id);
  q.onsuccess = () => res(q.result || ''); q.onerror = () => res(''); }); }
async function photoAll() { const db = await idb(); return new Promise(res => {
  const out = {}; const cur = db.transaction('photos').objectStore('photos').openCursor();
  cur.onsuccess = e => { const c = e.target.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
  cur.onerror = () => res(out); }); }
function compressPhoto(file) { return new Promise((res, rej) => {
  const img = new Image(); const url = URL.createObjectURL(file);
  img.onload = () => { const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', 0.8)); };
  img.onerror = rej; img.src = url; }); }

/* ---------- تنقل وشاشات ---------- */
let route = { name: 'home' };
/* أيقونات تنقل مرسومة بعائلة واحدة: نفس السمك والمقاس، لا إيموجي ولا رموز متفاوتة */
const svgIcon = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const TABS = [
  ['home', svgIcon('<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5h4v5"/>'), 'الرئيسية'],
  ['movements', svgIcon('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'), 'الحركات'],
  ['memos', svgIcon('<path d="M5 4h11l3 3v13H5z"/><path d="M16 4v3h3"/><path d="M8.5 12h7M8.5 16h5"/>'), 'مذكرات'],
  ['archive', svgIcon('<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M5.5 9v10h13V9"/><path d="M10 13h4"/>'), 'أرشيف'],
  ['settings', svgIcon('<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/>'), 'إعدادات'] ];
function go(name, params = {}, opts = {}) { route = { name, ...params }; render(); $('#view').scrollTop = 0;
  if (!opts.silent) cue('nav'); }
function render() {
  $('#todayLabel').textContent = dateAr(todayStr());
  $('#tabbar').innerHTML = TABS.map(([n, ic, lb]) =>
    `<button data-tab="${n}" class="${route.name === n ? 'on' : ''}"><span class="tic">${ic}</span>${lb}</button>`).join('');
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  const v = $('#view'); v.classList.toggle('focused', route.name === 'tx');
  $('#app').classList.toggle('tx-route', route.name === 'tx');
  $('#tabbar').classList.remove('mini');
  v.classList.remove('screen-in'); void v.offsetWidth; v.classList.add('screen-in');
  ({ home: vHome, start: vStart, tx: vTx, movements: vMovements, close: vClose, memos: vMemos,
     supplier: vSupplier, calc: vCalc, archive: vArchive, settings: vSettings }[route.name] || vHome)(v);
}
let toastTimer;
function toast(msg, actionLabel, actionFn, kind) {
  const t = $('#toast'); t.hidden = false;
  t.classList.remove('toast-in'); void t.offsetWidth; t.classList.add('toast-in');
  if (kind) cue(kind);
  t.innerHTML = `<span>${esc(msg)}</span>` + (actionLabel ? `<button id="toastBtn">${esc(actionLabel)}</button>` : '');
  if (actionLabel) $('#toastBtn').onclick = () => { t.hidden = true; actionFn && actionFn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, actionLabel ? 9000 : 3500);
}
function sheet(html, cls) {
  cue('open');
  clearTimeout(toastTimer); $('#toast').hidden = true; /* تنبيه قديم لا يغطي الشيت */
  document.body.classList.add('sheet-open');
  $('#sheetRoot').innerHTML = `<div class="sheet-back" id="sheetBack"><div class="sheet ${cls || ''}">${html}</div></div>`;
  $('#sheetBack').onclick = e => { if (e.target.id === 'sheetBack') closeSheet(); };
}
const closeSheet = (silent) => { if ($('#sheetRoot').innerHTML && !silent) cue('close');
  $('#sheetRoot').innerHTML = ''; document.body.classList.remove('sheet-open'); };

function vHome(v) {
  const d = curDay();
  if (!d || d.pendingStart) {
    const closed = state.days.filter(x => x.closed);
    const lastClosed = closed[closed.length - 1];
    const peopleOpen = state.persons.reduce((sum, x) => sum + C.personBalance(x), 0);
    const suppliersOpen = state.suppliers.reduce((sum, x) => sum + C.supplierBalance(x).remaining, 0);
    v.innerHTML = `<section class="start-panel">
        <div class="start-head">
          <img src="icons/icon-192.png?v=15" alt="" class="start-icon">
          <div class="start-copy"><h2 class="screen">يومية جديدة</h2>
            <p>${dateAr(todayStr())}</p></div>
          <button class="btn gold start-key" id="startBtn">ابدأ اليومية</button>
        </div>
        <div class="start-facts">
          <div><span>الافتتاحي</span><b>${d ? C.fmt(d.opening) + ' جنيه' : 'يُحدد عند البدء'}</b></div>
          <div><span>آخر إقفال</span><b>${lastClosed ? C.fmt(lastClosed.counted ?? 0) + ' جنيه' : 'لا يوجد بعد'}</b></div>
          <div><span>أيام مقفولة</span><b dir="ltr">${closed.length}</b></div>
        </div>
      </section>
      <div class="quick start-quick">
        <button id="qMemos"><span>${svgIcon('<path d="M5 4h11l3 3v13H5z"/><path d="M16 4v3h3"/><path d="M8.5 12h7M8.5 16h5"/>')}</span>مذكرات</button>
        <button id="qArchive"><span>${svgIcon('<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M5.5 9v10h13V9"/><path d="M10 13h4"/>')}</span>أرشيف</button>
        <button id="qCalc"><span>${svgIcon('<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>')}</span>حاسبة</button>
        <button id="qSettings"><span>${svgIcon('<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/>')}</span>إعدادات</button>
      </div>
      <div class="bento start-summary">
        <button type="button" class="bento-stat" id="sumMemos"><span>مذكرات مفتوحة</span>
          <b dir="ltr">${C.fmt(peopleOpen)}</b><small>${state.persons.length} شخص · اضغط للفتح</small></button>
        <button type="button" class="bento-stat" id="sumSuppliers"><span>باقي موردين</span>
          <b dir="ltr">${C.fmt(suppliersOpen)}</b><small>${state.suppliers.length} مورد · اضغط للفتح</small></button>
      </div>
      <div class="row spread start-last-head"><b>آخر الأيام المقفولة</b>
        <button class="chip" id="sumArchive">الأرشيف</button></div>
      ${closed.slice(-3).reverse().map(x => `<div class="kv start-last-row">
        <span>${dateAr(x.date)}</span><b>${C.fmt(x.counted ?? 0)} جنيه</b></div>`).join('')
        || '<div class="empty start-empty">لسه مفيش يوم مقفول</div>'}`;
    $('#sumMemos').onclick = () => go('memos');
    $('#sumSuppliers').onclick = () => go('memos');
    $('#sumArchive').onclick = () => go('archive');
    $('#startBtn').onclick = () => go('start');
    $('#qMemos').onclick = () => go('memos');
    $('#qArchive').onclick = () => go('archive');
    $('#qCalc').onclick = () => go('calc');
    $('#qSettings').onclick = () => go('settings');
    return;
  }
  const t = C.dayTotals(d);
  const stale = d.date !== todayStr()
    ? `<div class="warn" style="margin-bottom:10px">⚠️ اليومية المفتوحة بتاريخ ${dateAr(d.date)} ولسه ما اتقفلتش.
       <button class="btn gold block" id="staleClose" style="margin-top:9px">🔒 إقفالها وترحيل الافتتاحي</button></div>` : '';
  const last = d.movements.slice(-4).reverse();
  const phase = dayPhase();
  const net = C.num(t.sales - t.expenses);
  const saleCount = d.movements.filter(m => m.type === 'sale').length;
  const expCount = d.movements.length - saleCount;
  v.innerHTML = stale + `
    <div class="bento" data-phase="${phase.key}">
      <div class="card drawer-card bento-hero">
        <div class="row spread"><div class="drawer-label">🗄️ رصيد الدرج المتوقع الآن</div>
          <span class="phase-chip">${phase.label}</span></div>
        <div class="drawer-expected"><span id="drawerNum" class="odo" dir="ltr"></span> <small>جنيه</small></div>
        <div class="net-chip ${net >= 0 ? 'up' : 'down'}">${net >= 0 ? '▲ +' : '▼ −'}${C.fmt(Math.abs(net))} حركة النهارده</div>
      </div>
      <button type="button" class="bento-stat opening-gate" id="openingGate" aria-label="رصيد الدرج الافتتاحي — اضغط للتعديل">
        <span>افتتاحي ✎</span><b dir="ltr">${C.fmt(t.opening)}</b><small>بايت في الدرج — اضغط للتعديل</small></button>
      <div class="bento-stat"><span>حركات اليوم</span><b dir="ltr">${d.movements.length}</b>
        <small>${saleCount} بيع · ${expCount} مصروف</small></div>
      <div class="bento-stat sale"><span>مبيعات</span><b dir="ltr">+${C.fmt(t.sales)}</b><small>${saleCount} حركة</small></div>
      <div class="bento-stat expense"><span>مصاريف</span><b dir="ltr">−${C.fmt(t.expenses)}</b><small>${expCount} حركة</small></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <button class="big-action act-sale ${phase.key !== 'evening' ? 'smart-now' : ''}" id="saleBtn">
        <span class="key-ic">＋</span><span class="key-tx">بيع<small>بالمبلغ والبيان</small></span></button>
      <button class="big-action act-expense ${phase.key === 'day' ? 'smart-now' : ''}" id="expBtn">
        <span class="key-ic">−</span><span class="key-tx">مصروف<small>أو دفعة من الدرج</small></span></button>
    </div>
    <div class="quick">
      <button id="qCalc"><span>🧮</span>حاسبة</button>
      <button id="qMemos"><span>✎</span>تسويات</button>
      <button id="qShare"><span>⎘</span>مشاركة PDF</button>
      <button id="qClose" class="${phase.key === 'evening' ? 'smart-now' : ''}"><span>🔒</span>إقفال اليوم</button>
    </div>
    <div class="row spread" style="margin:12px 0 6px"><b style="font-size:17px">آخر الحركات</b>
      <button class="chip" id="allMv">كل حركات اليوم</button></div>
    ${last.length ? last.map(mvRow).join('') : '<div class="empty">لسه مفيش حركات النهارده</div>'}`;
  animateNumber($('#drawerNum'), t.expected);
  const sc = $('#staleClose'); if (sc) sc.onclick = () => go('close');
  $('#openingGate').onclick = () => openingSheet();
  $('#saleBtn').onclick = () => openTx('sale');
  $('#expBtn').onclick = () => openTx('expense');
  $('#qCalc').onclick = () => go('calc');
  $('#qMemos').onclick = () => go('memos');
  $('#qClose').onclick = () => go('close');
  $('#qShare').onclick = () => shareDayPdf(d);
  $('#allMv').onclick = () => go('movements');
  bindMvRows(v);
}
const mvRow = m => `<div class="mv-wrap" data-search="${esc((m.note || '') + ' ' + (m.category || '') + ' ' + m.amount)}">
  <div class="mv-action edit" aria-hidden="true">✎ تعديل</div>
  <div class="mv-action del" aria-hidden="true">🗑 حذف</div>
  <div class="mv" data-mv="${m.id}" role="button" aria-label="حركة — اضغط للتعديل، اسحب يمينًا للتعديل ويسارًا للحذف">
  <div class="dot ${m.type}">${m.type === 'sale' ? '＋' : '−'}</div>
  <div style="min-width:0"><div class="note">${esc(m.note || (m.type === 'sale' ? 'بيع' : 'مصروف'))}</div>
  <div class="meta">${timeAr(m.time)}${m.category ? ' · ' + esc(m.category) : ''}${m.photoId ? ' · 📷 فاتورة' : ''}</div></div>
  <div class="amt ${m.type}">${m.type === 'sale' ? '+' : '−'}${C.fmt(m.amount)}</div></div></div>`;
function deleteMovementWithUndo(id) {
  const d = curDay(); if (!d) return;
  cue('delete');
  const removed = C.deleteMovements(d, [id]); save(); render();
  toast('اتحذفت الحركة', 'تراجع', () => { C.restoreMovements(d, removed); save(); render(); });
}
/* سحب الحركة: يمينًا تعديل ويسارًا حذف مع تراجع، والضغط العادي بديل واضح دائمًا */
function bindMvRows(v) { v.querySelectorAll('[data-mv]').forEach(el => {
  let sx = 0, sy = 0, dx = 0, drag = false, swiped = false;
  el.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; dx = 0; drag = true; swiped = false;
    try { el.setPointerCapture(e.pointerId); } catch(err) {} });
  el.addEventListener('pointermove', e => { if (!drag) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!swiped && Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.4) {
      swiped = true; el.classList.add('swiping'); }
    if (swiped) { dx = Math.max(-104, Math.min(104, mx));
      el.style.transform = 'translateX(' + dx + 'px)';
      el.parentElement.classList.toggle('reveal-edit', dx > 24);
      el.parentElement.classList.toggle('reveal-del', dx < -24); } });
  const end = () => { if (!drag) return; drag = false;
    el.classList.remove('swiping'); el.style.transform = '';
    el.parentElement.classList.remove('reveal-edit', 'reveal-del');
    if (swiped && Math.abs(dx) > 72) { el.dataset.swiped = '1';
      if (dx > 0) editMovementSheet(el.dataset.mv);
      else deleteMovementWithUndo(el.dataset.mv); }
    setTimeout(() => delete el.dataset.swiped, 350); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.onclick = () => { if (el.dataset.swiped) return; editMovementSheet(el.dataset.mv); };
}); }
/* مفاتيح تتكيف مع وقت اليوم من غير إخفاء أي وظيفة */
function dayPhase(now) {
  const h = (now || new Date()).getHours();
  if (h < 12) return { key: 'morning', label: 'صباح الشغل ☀' };
  if (h >= 20) return { key: 'evening', label: 'آخر اليوم 🌙' };
  return { key: 'day', label: 'وسط اليومية' };
}

function vStart(v) {
  const d = curDay();
  v.innerHTML = `<h2 class="screen">بدء يومية</h2><div class="card">
    <label class="fl">تاريخ اليومية</label>
    <input type="date" id="sDate" value="${d ? d.date : todayStr()}">
    <label class="fl">رصيد الدرج البايت (الافتتاحي)</label>
    <input class="amount" type="number" inputmode="decimal" id="sOpening" value="${d ? d.opening : 0}" enterkeyhint="done">
    <p class="note-line">كل الباقي يفضل في الدرج، والعد الفعلي آخر اليوم يبقى افتتاحي اليومية اللي بعدها.</p>
    <button class="btn gold block" id="sGo">ابدأ اليومية</button></div>`;
  let started = false;
  $('#sGo').onclick = () => {
    if (started) return; started = true; $('#sGo').disabled = true;
    const opening = C.num($('#sOpening').value), date = $('#sDate').value || todayStr();
    if (d) { d.opening = opening; d.date = date; delete d.pendingStart; }
    else state.days.push({ id: C.uid(), date, opening, movements: [], closed: false });
    save(); toast('بدأت اليومية — افتتاحي ' + C.fmt(opening) + ' جنيه'); go('home');
  };
  $('#sOpening').onkeydown = e => { if (e.key === 'Enter') $('#sGo').click(); };
}

/* بوابة الرصيد الافتتاحي: كارت الافتتاحي في الرئيسية يفتح شيت تعديله في أي وقت،
   فيتحدث رصيد الدرج المتوقع فورًا بلا ما يمس الحركات المسجلة. */
function openingSheet() {
  const d = curDay(); if (!d || d.pendingStart) { go('start'); return; }
  const t = C.dayTotals(d);
  sheet(`<h3>🗄️ رصيد الدرج الافتتاحي</h3>
    <p class="note-line">ده البايت في الدرج أول اليومية (${dateAr(d.date)}).
      تعديله يظبط رصيد الدرج المتوقع، والحركات المسجلة زي ما هي.</p>
    <label class="fl">الافتتاحي (جنيه)</label>
    <input class="amount" type="number" inputmode="decimal" id="oAmt" value="${t.opening}" enterkeyhint="done">
    <div class="kv" style="margin-top:10px"><span>+ مبيعات − مصاريف النهارده</span><b>${C.fmt(t.sales - t.expenses)}</b></div>
    <div class="kv"><span>رصيد الدرج المتوقع بعد التعديل</span><b id="oAfter">${C.fmt(t.expected)}</b></div>
    <div class="row sheet-actions" style="margin-top:16px">
      <button class="btn gold" id="oSave" style="flex:1">حفظ الافتتاحي</button>
      <button class="btn" id="oCancel">إلغاء</button></div>`);
  const inp = $('#oAmt');
  inp.oninput = () => { $('#oAfter').textContent =
    C.fmt(C.num(inp.value) + t.sales - t.expenses); };
  $('#oCancel').onclick = closeSheet;
  let locked = false;
  $('#oSave').onclick = () => {
    if (locked) return;
    if (inp.value === '' || C.num(inp.value) < 0) { cue('error'); toast('اكتب رصيد الافتتاحي الأول'); inp.focus(); return; }
    locked = true; $('#oSave').disabled = true;
    d.opening = C.num(inp.value); save(); closeSheet();
    toast('اتحفظ الافتتاحي ' + C.fmt(d.opening) + ' — المتوقع في الدرج ' + C.fmt(C.dayTotals(d).expected));
    render();
  };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#oSave').click(); } };
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
}

/* بيع/مصروف في شيت سفلي سريع فوق الشاشة: المبلغ والبيان معًا فوق لوحة المفاتيح،
   مقبض سحب للإغلاق، وحفظ وجديد يفضل في الشيت. شاشة tx الكاملة بديل احتياطي بنفس النموذج. */
function openTx(type, preset) {
  const d = curDay();
  if (!d || d.pendingStart) { go('start'); return; }
  sheet('<div class="sheet-handle" id="txHandle" title="اسحب لتحت للإغلاق"></div>' +
    txFormHtml(type, d), 'tx-sheet');
  bindTx(type, d, { inSheet: true, preset: preset || {} });
  bindSheetDrag();
}
function bindSheetDrag() {
  const handle = $('#txHandle'), box = handle && handle.closest('.sheet');
  if (!handle || !box) return;
  let sy = 0, dy = 0, drag = false;
  handle.addEventListener('pointerdown', e => { sy = e.clientY; dy = 0; drag = true;
    box.classList.add('dragging');
    try { handle.setPointerCapture(e.pointerId); } catch(err) {} });
  handle.addEventListener('pointermove', e => { if (!drag) return;
    dy = Math.max(0, e.clientY - sy);
    box.style.transform = 'translateY(' + dy + 'px)'; });
  const end = () => { if (!drag) return; drag = false;
    box.classList.remove('dragging'); box.style.transform = '';
    if (dy > 90) closeSheet(); };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
function vTx(v) {
  const d = curDay();
  v.innerHTML = txFormHtml(route.type, d);
  bindTx(route.type, d, { inSheet: false, preset: {} });
}
function txFormHtml(type, d) {
  const t = C.dayTotals(d);
  const cats = ['فطار', 'نقل', 'مورد', 'شراء مباشر', 'دفعة شخص', 'أخرى'];
  return `<div class="tx-wrap">
    <div class="tx-scroll">
      <div class="seg" style="margin-bottom:4px">
        <button id="segSale" class="${type==='sale'?'on':''}">＋ بيع</button>
        <button id="segExp" class="${type==='expense'?'on':''}">− مصروف</button></div>
      <label class="fl">المبلغ (جنيه)</label>
      <input class="amount" type="number" inputmode="decimal" id="txAmount" placeholder="0" enterkeyhint="next">
      <label class="fl">${type === 'sale' ? 'بيان الأصناف (حتى مجمعة)' : 'بيان المصروف / الدفعة'}</label>
      <input type="text" id="txNote" placeholder="${type === 'sale' ? 'مثال: جالونات + رولات' : 'مثال: فطار ونقل'}" enterkeyhint="done">
      ${type === 'expense' ? `<div class="chips" id="txCats">${cats.map(c => `<button class="chip" data-cat="${c}">${c}</button>`).join('')}</div>
      <label class="fl">ربط بمذكرة (اختياري)</label>
      <select id="txLink"><option value="">بدون ربط</option>
        ${state.persons.map(p => `<option value="person:${p.id}">دفعة — ${esc(p.name)}</option>`).join('')}
        ${state.suppliers.map(s => `<option value="supplier:${s.id}">دفعة مورد — ${esc(s.name)}</option>`).join('')}</select>
      <div class="row" style="margin-top:12px">
        <label class="btn" style="flex:1">📷 صوّر فاتورة<input type="file" accept="image/*" capture="environment" id="txPhoto" hidden></label>
        <span id="txPhotoState" class="note-line"></span></div>` : ''}
      <details style="margin-top:12px"><summary style="font-weight:800;color:var(--gold2);cursor:pointer">🧮 حاسبة سريعة</summary>
        <div class="row" style="margin-top:8px"><input type="text" inputmode="decimal" id="miniCalc" placeholder="مثال: 3×450+200" style="direction:ltr;text-align:left">
        <button class="btn gold" id="miniUse">استخدم الناتج</button></div></details>
    </div>
    <div class="tx-bar">
      <div class="tx-after"><div class="lbl">رصيد الدرج بعد التسجيل</div>
        <div class="val" id="txAfter">${C.fmt(t.expected)}</div></div>
      <div style="display:flex;flex-direction:column;gap:7px">
        <button class="reg-btn primary ${type}" id="regNew">حفظ وجديد<span class="ramt" id="regAmtNew">0</span></button>
        <button class="reg-btn ${type}" id="regExit">حفظ وخروج<span class="ramt" id="regAmtExit">0</span></button>
      </div>
    </div></div>`;
}
function bindTx(type, d, opts) {
  const t = C.dayTotals(d);
  let token = C.uid(), submitting = false, photoId = '', category = '';
  const amt = $('#txAmount'), note = $('#txNote');
  if (opts.preset.amount) amt.value = opts.preset.amount;
  if (opts.preset.note) note.value = opts.preset.note;
  const refresh = () => { const a = C.num(amt.value);
    $('#regAmtNew').textContent = $('#regAmtExit').textContent = C.fmt(a);
    const after = $('#txAfter'); after.textContent = C.fmt(t.expected + (type === 'sale' ? a : -a));
    after.classList.remove('live-pulse'); void after.offsetWidth; after.classList.add('live-pulse'); };
  amt.oninput = refresh; refresh();
  const switchType = other => { if (type === other) return;
    const preset = { amount: amt.value, note: note.value };
    if (opts.inSheet) openTx(other, preset); else go('tx', { type: other }); };
  $('#segSale').onclick = () => switchType('sale');
  $('#segExp').onclick = () => switchType('expense');
  document.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
    category = category === b.dataset.cat ? '' : b.dataset.cat;
    document.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x.dataset.cat === category)); });
  const photoInput = $('#txPhoto');
  if (photoInput) photoInput.onchange = async () => { if (!photoInput.files[0]) return;
    $('#txPhotoState').textContent = 'بيحفظ الصورة…';
    photoId = C.uid(); await photoPut(photoId, await compressPhoto(photoInput.files[0]));
    $('#txPhotoState').textContent = '✓ اتصورت الفاتورة'; };
  $('#miniUse').onclick = () => { const r = C.calc($('#miniCalc').value);
    if (r === null) return toast('العملية مش مفهومة'); amt.value = r; refresh(); note.focus(); };
  function submit(andNew) {
    if (submitting) return;                    /* قفل فوري ضد الضغط المتكرر والتهنيج */
    const amount = C.num(amt.value);
    if (!(amount > 0)) { cue('error'); toast('اكتب المبلغ الأول'); amt.focus(); return; }
    submitting = true;
    $('#regNew').disabled = $('#regExit').disabled = true;
    const link = type === 'expense' && $('#txLink') ? $('#txLink').value : '';
    const [linkKind, linkId] = link ? link.split(':') : ['', ''];
    const res = C.addMovement(d, { type, amount, note: note.value, category,
      personId: linkKind === 'person' ? linkId : '', supplierId: linkKind === 'supplier' ? linkId : '',
      photoId, clientToken: token });
    if (!res.ok) { submitting = false; $('#regNew').disabled = $('#regExit').disabled = false;
      toast(res.error === 'duplicate' ? 'اتسجلت خلاص — مش هنكررها' : 'المبلغ مش صحيح'); return; }
    if (linkKind === 'person') { const p = state.persons.find(x => x.id === linkId);
      p && p.entries.push({ id: C.uid(), amount, note: note.value || 'دفعة من الدرج', time: new Date().toISOString(), settled: false }); }
    if (linkKind === 'supplier') { const s = state.suppliers.find(x => x.id === linkId);
      s && s.entries.push({ id: C.uid(), kind: 'paid', amount, note: note.value || 'دفعة من الدرج', photoId, time: new Date().toISOString() }); }
    save(); cue(type === 'sale' ? 'sale' : 'expense'); toast((type === 'sale' ? 'اتسجل بيع ' : 'اتسجل مصروف ') + C.fmt(amount) + ' جنيه');
    if (andNew) { token = C.uid(); photoId = ''; amt.value = ''; note.value = '';
      const nt = C.dayTotals(d); t.expected = nt.expected; refresh();
      const btn = $('#regNew'), orig = btn.innerHTML;   /* المفتاح يتحول لعلامة صح لحظة ثم يرجع */
      btn.classList.add('saved'); btn.innerHTML = '✓ اتسجلت';
      setTimeout(() => { btn.classList.remove('saved'); btn.innerHTML = orig; refresh();
        submitting = false; btn.disabled = $('#regExit').disabled = false; amt.focus(); }, 340); }
    else if (opts.inSheet) { closeSheet(true); go('home', {}, { silent: true }); }
    else go('home');
  }
  $('#regNew').onclick = () => submit(true);
  $('#regExit').onclick = () => submit(false);
  amt.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); note.focus(); } };
  note.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(false); } };
  setTimeout(() => (opts.preset.amount ? note : amt).focus(), 60);
}

function editMovementSheet(id) {
  const d = curDay(); const m = d && d.movements.find(x => x.id === id); if (!m) return;
  sheet(`<h3>${m.type === 'sale' ? 'تعديل بيع' : 'تعديل مصروف'}</h3>
    <label class="fl">المبلغ</label><input class="amount" type="number" inputmode="decimal" id="eAmt" value="${m.amount}" enterkeyhint="next">
    <label class="fl">البيان</label><input type="text" id="eNote" value="${esc(m.note)}" enterkeyhint="done">
    ${m.photoId ? '<div id="ePhoto" style="margin-top:12px"></div>' : ''}
    <div class="row sheet-actions" style="margin-top:16px">
      <button class="btn gold" id="eSave" style="flex:1">حفظ التعديل</button>
      <button class="btn danger" id="eDel">حذف</button>
      <button class="btn" id="eCancel">إلغاء</button></div>`);
  if (m.photoId) photoGet(m.photoId).then(src => { if (src) $('#ePhoto').innerHTML =
    `<img src="${src}" style="width:100%;border-radius:13px;border:1px solid var(--line)">`; });
  $('#eCancel').onclick = closeSheet;
  let eLocked = false;
  $('#eSave').onclick = () => { if (eLocked) return;
    const r = C.editMovement(d, id, { amount: $('#eAmt').value, note: $('#eNote').value });
    if (!r.ok) return toast('المبلغ مش صحيح');
    eLocked = true; $('#eSave').disabled = true;
    save(); closeSheet(); toast('اتعدلت الحركة'); render(); };
  $('#eDel').onclick = () => { closeSheet(true); deleteMovementWithUndo(id); };
  $('#eAmt').onkeydown = e => { if (e.key === 'Enter') $('#eNote').focus(); };
  $('#eNote').onkeydown = e => { if (e.key === 'Enter') $('#eSave').click(); };
}

function vMovements(v) {
  const d = curDay(); if (!d) return vHome(v);
  const t = C.dayTotals(d); let selectMode = false; const selected = new Set();
  const draw = () => {
    v.innerHTML = `<h2 class="screen">حركات اليوم</h2>
      <div class="card"><div class="kv"><span>مبيعات</span><b style="color:var(--green)">${C.fmt(t.sales)}</b></div>
      <div class="kv"><span>مصاريف</span><b style="color:var(--red)">${C.fmt(t.expenses)}</b></div>
      <div class="kv"><span>رصيد الدرج المتوقع</span><b>${C.fmt(t.expected)}</b></div></div>
      <input type="text" id="mvSearch" placeholder="🔎 دوّر في حركات اليوم (بيان أو تصنيف أو مبلغ)" style="margin-bottom:10px">
      <div class="row" style="margin-bottom:10px;flex-wrap:wrap">
        <button class="btn" id="selMode">${selectMode ? 'إلغاء التحديد' : 'تحديد للحذف الجماعي'}</button>
        <button class="btn" id="dupBtn">كشف المكررات</button>
        ${selectMode ? `<button class="btn danger" id="delSel" ${selected.size ? '' : 'disabled'}>حذف المحدد (${selected.size})</button>` : ''}
      </div>
      ${d.movements.length ? d.movements.slice().reverse().map(m => selectMode
        ? `<div class="mv" data-search="${esc((m.note || '') + ' ' + (m.category || '') + ' ' + m.amount)}"><input type="checkbox" data-sel="${m.id}" ${selected.has(m.id) ? 'checked' : ''}>
           <div style="min-width:0"><div class="note">${esc(m.note || 'حركة')}</div><div class="meta">${timeAr(m.time)}</div></div>
           <div class="amt ${m.type}">${m.type === 'sale' ? '+' : '−'}${C.fmt(m.amount)}</div></div>`
        : mvRow(m)).join('') : '<div class="empty">مفيش حركات لسه</div>'}`;
    $('#selMode').onclick = () => { selectMode = !selectMode; selected.clear(); draw(); };
    $('#dupBtn').onclick = () => { const dups = C.findDuplicates(d);
      if (!dups.length) return toast('مفيش حركات مكررة');
      selectMode = true; selected.clear(); dups.forEach(id => selected.add(id)); draw();
      toast('لقينا ' + dups.length + ' حركة مكررة — محددة للحذف'); };
    v.querySelectorAll('[data-sel]').forEach(cb => cb.onchange = () => {
      cb.checked ? selected.add(cb.dataset.sel) : selected.delete(cb.dataset.sel); draw(); });
    const del = $('#delSel');
    if (del) del.onclick = () => { const removed = C.deleteMovements(d, [...selected]);
      save(); selectMode = false; selected.clear(); render();
      toast('اتحذف ' + removed.length + ' حركة', 'تراجع', () => { C.restoreMovements(d, removed); save(); render(); }); };
    bindMvRows(v);
    const search = $('#mvSearch');
    search.oninput = () => { const q = search.value.trim();
      v.querySelectorAll('[data-search]').forEach(el => {
        el.style.display = !q || el.dataset.search.includes(q) ? '' : 'none'; }); };
  };
  draw();
}

function expenseByCategory(d) {
  const by = {};
  d.movements.filter(m => m.type === 'expense').forEach(m => {
    const k = m.category || 'بدون تصنيف'; by[k] = (by[k] || 0) + C.num(m.amount); });
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return '';
  return '<div class="kv" style="border-bottom:0;padding-bottom:2px"><span style="color:var(--gold2);font-weight:800">المصاريف بالتصنيف</span><b></b></div>' +
    rows.map(([k, val]) => `<div class="kv"><span>· ${esc(k)}</span><b style="color:var(--red)">${C.fmt(val)}</b></div>`).join('');
}
function vClose(v) {
  const d = curDay(); if (!d || d.pendingStart) return vHome(v);
  const t = C.dayTotals(d);
  v.innerHTML = `<h2 class="screen">إقفال اليوم</h2><div class="card">
    <div class="kv"><span>افتتاحي</span><b>${C.fmt(t.opening)}</b></div>
    <div class="kv"><span>+ مبيعات</span><b style="color:var(--green)">${C.fmt(t.sales)}</b></div>
    <div class="kv"><span>− مصاريف</span><b style="color:var(--red)">${C.fmt(t.expenses)}</b></div>
    <div class="kv"><span>المتوقع في الدرج</span><b>${C.fmt(t.expected)}</b></div>
    ${expenseByCategory(d)}</div>
    <div class="card"><label class="fl" style="margin-top:0">عدّ الدرج فعليًا واكتب الباقي</label>
    <input class="amount" type="number" inputmode="decimal" id="counted" placeholder="0" enterkeyhint="done">
    <div class="kv" style="margin-top:8px"><span>الفرق عن المتوقع</span><b id="diff">—</b></div>
    <p class="note-line">الباقي الفعلي كله يفضل في الدرج ويبقى افتتاحي اليومية الجديدة.</p>
    <button class="btn gold block" id="closeGo">إقفال وترحيل الافتتاحي</button>
    <button class="btn block" id="closeShare" style="margin-top:9px">⎘ مشاركة ملخص اليومية PDF</button></div>`;
  const inp = $('#counted');
  inp.oninput = () => { if (inp.value === '') { $('#diff').textContent = '—'; return; }
    const diff = C.num(inp.value) - t.expected, el = $('#diff');
    el.textContent = (diff > 0 ? '+' : '') + C.fmt(diff);
    el.className = diff === 0 ? 'diff-ok' : 'diff-bad'; };
  $('#closeShare').onclick = () => shareDayPdf(d, inp.value === '' ? null : C.num(inp.value));
  let closing = false;
  $('#closeGo').onclick = () => {
    if (closing) return;
    if (inp.value === '') { cue('error'); toast('اكتب العد الفعلي الأول'); inp.focus(); return; }
    closing = true; $('#closeGo').disabled = true;
    const nextDate = new Date(new Date(d.date + 'T12:00').getTime() + 864e5).toLocaleDateString('en-CA');
    const r = C.closeDay(d, inp.value, nextDate);
    r.nextDay.pendingStart = true; state.days.push(r.nextDay); save();
    cue('closeDay'); toast('اتقفل اليوم — الفرق ' + C.fmt(r.difference) + '، افتتاحي الجديد ' + C.fmt(r.nextDay.opening));
    go('home');
  };
  inp.onkeydown = e => { if (e.key === 'Enter') $('#closeGo').click(); };
  setTimeout(() => inp.focus(), 60);
}

/* ---------- مذكرات وتسويات ---------- */
function vMemos(v) {
  const tab = route.tab || 'persons';
  v.innerHTML = `<h2 class="screen">مذكرات وتسويات</h2>
    <div class="seg" style="margin-bottom:12px">
      <button id="tabP" class="${tab==='persons'?'on':''}">أشخاص (شركاء/موظفين)</button>
      <button id="tabS" class="${tab==='suppliers'?'on':''}">موردون</button></div>
    <div id="memoList"></div>
    <button class="btn gold block" id="addMemo">${tab === 'persons' ? '＋ إضافة شخص' : '＋ إضافة مورد'}</button>`;
  $('#tabP').onclick = () => go('memos', { tab: 'persons' });
  $('#tabS').onclick = () => go('memos', { tab: 'suppliers' });
  const list = $('#memoList');
  if (tab === 'persons') {
    list.innerHTML = state.persons.length ? state.persons.map(p => `
      <div class="mv" data-person="${p.id}"><div class="dot sale">👤</div>
      <div><div class="note">${esc(p.name)}</div><div class="meta">${esc(p.role)} · دفعات غير مصفاة</div></div>
      <div class="amt">${C.fmt(C.personBalance(p))}</div></div>`).join('')
      : '<div class="empty">مفيش أشخاص لسه</div>';
    list.querySelectorAll('[data-person]').forEach(el => el.onclick = () => personSheet(el.dataset.person));
  } else {
    list.innerHTML = state.suppliers.length ? state.suppliers.map(s => { const b = C.supplierBalance(s); return `
      <div class="mv" data-sup="${s.id}"><div class="dot expense">🚚</div>
      <div><div class="note">${esc(s.name)}</div>
      <div class="meta">بضاعة ${C.fmt(b.goods)} − مدفوع ${C.fmt(b.paid)}</div></div>
      <div class="amt">${C.fmt(b.remaining)}</div></div>`; }).join('')
      : '<div class="empty">مفيش موردين لسه</div>';
    list.querySelectorAll('[data-sup]').forEach(el => el.onclick = () => go('supplier', { id: el.dataset.sup }));
  }
  $('#addMemo').onclick = () => {
    sheet(`<h3>${tab === 'persons' ? 'إضافة شخص' : 'إضافة مورد'}</h3>
      <label class="fl">الاسم</label><input type="text" id="nName" enterkeyhint="done">
      ${tab === 'persons' ? `<label class="fl">الصفة</label><select id="nRole">
        <option>شريك</option><option>موظف</option><option>أخرى</option></select>` : ''}
      <button class="btn gold block sheet-actions" id="nSave" style="margin-top:16px">حفظ</button>`);
    let nLocked = false;
    $('#nSave').onclick = () => { if (nLocked) return;
      const name = $('#nName').value.trim(); if (!name) return toast('اكتب الاسم');
      nLocked = true; $('#nSave').disabled = true;
      if (tab === 'persons') state.persons.push({ id: C.uid(), name, role: $('#nRole').value, entries: [] });
      else state.suppliers.push({ id: C.uid(), name, entries: [] });
      save(); closeSheet(); render(); };
    setTimeout(() => $('#nName').focus(), 60);
  };
}
function personSheet(id) {
  const p = state.persons.find(x => x.id === id); if (!p) return;
  const open = p.entries.filter(e => !e.settled);
  sheet(`<h3>${esc(p.name)} — ${esc(p.role)}</h3>
    <div class="kv"><span>غير المصفى</span><b>${C.fmt(C.personBalance(p))} جنيه</b></div>
    ${open.length ? open.map(e => `<div class="kv"><span>${esc(e.note)} · ${timeAr(e.time)}</span><b>${C.fmt(e.amount)}</b></div>`).join('')
      : '<div class="empty">مفيش دفعات غير مصفاة</div>'}
    <label class="fl">دفعة جديدة من الدرج</label>
    <input class="amount" type="number" inputmode="decimal" id="pAmt" placeholder="0" enterkeyhint="done">
    <div class="row sheet-actions" style="margin-top:14px;flex-wrap:wrap">
      <button class="btn gold" id="pAdd" style="flex:1">تسجيل الدفعة</button>
      <button class="btn" id="pSettle" ${open.length ? '' : 'disabled'}>تصفية الكل</button>
      <button class="btn" id="pShare">⎘ PDF</button></div>`);
  let pLocked = false;
  $('#pAdd').onclick = () => { if (pLocked) return;
    const amount = C.num($('#pAmt').value); if (!(amount > 0)) return toast('اكتب المبلغ');
    pLocked = true; $('#pAdd').disabled = true;
    const d = curDay();
    if (d && !d.pendingStart) C.addMovement(d, { type: 'expense', amount, note: 'دفعة — ' + p.name, category: 'دفعة شخص', personId: p.id });
    p.entries.push({ id: C.uid(), amount, note: 'دفعة من الدرج', time: new Date().toISOString(), settled: false });
    save(); closeSheet(); render(); toast('اتسجلت دفعة ' + C.fmt(amount) + ' لـ' + p.name); };
  $('#pSettle').onclick = () => { if (pLocked) return; pLocked = true; $('#pSettle').disabled = true;
    const total = C.settlePerson(p); save(); closeSheet(); render();
    cue('settle'); toast('اتصفت مذكرة ' + p.name + ' — ' + C.fmt(total) + ' جنيه'); };
  $('#pShare').onclick = () => shareSettlementPdf('تسوية — ' + p.name,
    open.map(e => [e.note, C.fmt(e.amount)]), 'الإجمالي غير المصفى', C.personBalance(p));
}
function vSupplier(v) {
  const s = state.suppliers.find(x => x.id === route.id); if (!s) return go('memos', { tab: 'suppliers' });
  const b = C.supplierBalance(s);
  v.innerHTML = `<div class="row spread"><h2 class="screen" style="margin:0">${esc(s.name)}</h2>
    <button class="chip" id="backMemos">→ الموردون</button></div>
    <div class="card" style="margin-top:12px">
      <div class="kv"><span>إجمالي البضاعة</span><b>${C.fmt(b.goods)}</b></div>
      <div class="kv"><span>المدفوع من الدرج</span><b>${C.fmt(b.paid)}</b></div>
      <div class="kv"><span>الباقي للمورد</span><b style="color:var(--gold2);font-size:20px">${C.fmt(b.remaining)}</b></div></div>
    <div class="grid2">
      <button class="btn gold" id="addGoods">＋ بضاعة جديدة</button>
      <button class="btn" id="addPaid">− دفعة من الدرج</button></div>
    <button class="btn block" id="supShare" style="margin-top:10px">⎘ مشاركة تسوية المورد PDF</button>
    <h3 style="margin:18px 0 8px">الحركات</h3>
    ${s.entries.length ? s.entries.slice().reverse().map(e => `
      <div class="mv"><div class="dot ${e.kind === 'goods' ? 'sale' : 'expense'}">${e.kind === 'goods' ? '📦' : '−'}</div>
      <div style="min-width:0"><div class="note">${esc(e.note || (e.kind === 'goods' ? 'بضاعة' : 'دفعة'))}</div>
      <div class="meta">${new Date(e.time).toLocaleDateString('ar-EG-u-nu-latn')}${e.photoId ? ' · 📷 فاتورة' : ''}</div></div>
      <div class="amt ${e.kind === 'goods' ? 'sale' : 'expense'}">${C.fmt(e.amount)}</div></div>`).join('')
      : '<div class="empty">مفيش حركات لسه</div>'}
    <h3 style="margin:18px 0 8px">صور فواتير المورد</h3><div class="photo-grid" id="supPhotos">
      <div class="empty" style="grid-column:1/-1">مفيش صور فواتير لسه — صوّر الفاتورة مع تسجيل البضاعة أو الدفعة</div></div>`;
  $('#backMemos').onclick = () => go('memos', { tab: 'suppliers' });
  $('#supShare').onclick = () => shareSettlementPdf('تسوية مورد — ' + s.name,
    s.entries.map(e => [(e.kind === 'goods' ? 'بضاعة: ' : 'دفعة: ') + (e.note || ''), C.fmt(e.amount)]),
    'الباقي للمورد', b.remaining);
  const entrySheet = kind => {
    let photoId = '';
    sheet(`<h3>${kind === 'goods' ? 'بضاعة جديدة' : 'دفعة من الدرج'} — ${esc(s.name)}</h3>
      <label class="fl">${kind === 'goods' ? 'إجمالي قيمة البضاعة' : 'مبلغ الدفعة'}</label>
      <input class="amount" type="number" inputmode="decimal" id="sAmt" placeholder="0" enterkeyhint="next">
      <label class="fl">بيان</label><input type="text" id="sNote" enterkeyhint="done">
      <div class="row" style="margin-top:12px"><label class="btn" style="flex:1">📷 صوّر الفاتورة
        <input type="file" accept="image/*" capture="environment" id="sPhoto" hidden></label>
        <span id="sPhotoState" class="note-line"></span></div>
      <button class="btn gold block sheet-actions" id="sSave" style="margin-top:14px">حفظ</button>`);
    $('#sPhoto').onchange = async e => { if (!e.target.files[0]) return;
      photoId = C.uid(); await photoPut(photoId, await compressPhoto(e.target.files[0]));
      $('#sPhotoState').textContent = '✓ اتصورت'; };
    let locked = false;
    $('#sSave').onclick = () => { if (locked) return; const amount = C.num($('#sAmt').value);
      if (!(amount > 0)) return toast('اكتب المبلغ'); locked = true; $('#sSave').disabled = true;
      const note = $('#sNote').value.trim();
      s.entries.push({ id: C.uid(), kind, amount, note, photoId, time: new Date().toISOString() });
      if (kind === 'paid') { const d = curDay();
        if (d && !d.pendingStart) C.addMovement(d, { type: 'expense', amount,
          note: 'دفعة مورد — ' + s.name + (note ? ' · ' + note : ''), category: 'مورد', supplierId: s.id, photoId }); }
      save(); closeSheet(); render(); toast('اتسجلت'); };
    $('#sAmt').onkeydown = e => { if (e.key === 'Enter') $('#sNote').focus(); };
    $('#sNote').onkeydown = e => { if (e.key === 'Enter') $('#sSave').click(); };
    setTimeout(() => $('#sAmt').focus(), 60);
  };
  $('#addGoods').onclick = () => entrySheet('goods');
  $('#addPaid').onclick = () => entrySheet('paid');
  Promise.all(s.entries.filter(e => e.photoId).map(e => photoGet(e.photoId))).then(srcs => {
    const ok = srcs.filter(Boolean);
    if (ok.length) $('#supPhotos').innerHTML = ok.map(src => `<img src="${src}" alt="فاتورة مورد">`).join('');
  });
}

/* ---------- حاسبة سريعة ---------- */
function vCalc(v) {
  let expr = '';
  v.innerHTML = `<h2 class="screen">حاسبة سريعة</h2>
    <div class="calc-display"><div class="calc-expr" id="cExpr">0</div><div class="calc-res" id="cRes"></div></div>
    <div class="keys" id="cKeys"></div>
    <div class="grid2" style="margin-top:12px">
      <button class="btn" id="cToSale">الناتج ← بيع</button>
      <button class="btn" id="cToExp">الناتج ← مصروف</button></div>`;
  const keys = ['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','='];
  $('#cKeys').innerHTML = keys.map(k =>
    `<button data-k="${k}" class="${'÷×−+%'.includes(k) ? 'op' : ''} ${k === '=' ? 'eqbtn' : ''}"
     ${k === '0' ? 'style="grid-column:span 2"' : ''}>${k}</button>`).join('');
  const draw = () => { const ex = $('#cExpr'); ex.textContent = expr || '0';
    ex.classList.remove('live-pulse'); void ex.offsetWidth; ex.classList.add('live-pulse');
    const r = C.calc(expr); $('#cRes').textContent = r === null || !expr ? '' : '= ' + C.fmt(r); };
  $('#cKeys').querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k; cue(k === '=' ? 'success' : k === 'C' ? 'delete' : 'key');
    if (k === 'C') expr = ''; else if (k === '⌫') expr = expr.slice(0, -1);
    else if (k === '=') { const r = C.calc(expr); if (r !== null) expr = String(r); }
    else expr += k;
    draw();
  });
  const toTx = type => { const r = C.calc(expr); if (r === null || !(r > 0)) return toast('احسب مبلغ الأول');
    openTx(type, { amount: r }); };
  $('#cToSale').onclick = () => toTx('sale');
  $('#cToExp').onclick = () => toTx('expense');
  draw();
}

/* ---------- أرشيف ---------- */
function vArchive(v) {
  const closed = state.days.filter(d => d.closed).slice().reverse();
  v.innerHTML = `<h2 class="screen">أرشيف الأيام السابقة</h2>` + (closed.length ? closed.map(d => {
    const t = C.dayTotals(d);
    return `<div class="mv" data-day="${d.id}"><div class="dot sale">▦</div>
      <div><div class="note">${dateAr(d.date)}</div>
      <div class="meta">مبيعات ${C.fmt(t.sales)} · مصاريف ${C.fmt(t.expenses)} · فرق ${C.fmt(d.difference || 0)}</div></div>
      <div class="amt">${C.fmt(d.counted ?? t.expected)}</div></div>`; }).join('')
    : '<div class="empty">مفيش أيام مقفولة لسه</div>');
  v.querySelectorAll('[data-day]').forEach(el => el.onclick = () => {
    const d = state.days.find(x => x.id === el.dataset.day), t = C.dayTotals(d);
    sheet(`<h3>يومية ${dateAr(d.date)}</h3>
      <div class="kv"><span>افتتاحي</span><b>${C.fmt(t.opening)}</b></div>
      <div class="kv"><span>مبيعات</span><b>${C.fmt(t.sales)}</b></div>
      <div class="kv"><span>مصاريف</span><b>${C.fmt(t.expenses)}</b></div>
      <div class="kv"><span>متوقع</span><b>${C.fmt(t.expected)}</b></div>
      <div class="kv"><span>عد فعلي</span><b>${C.fmt(d.counted ?? 0)}</b></div>
      <div class="kv"><span>فرق</span><b>${C.fmt(d.difference || 0)}</b></div>
      ${d.movements.map(m => `<div class="kv"><span>${esc(m.note || 'حركة')}</span>
        <b class="${m.type === 'sale' ? 'diff-ok' : 'diff-bad'}">${m.type === 'sale' ? '+' : '−'}${C.fmt(m.amount)}</b></div>`).join('')}
      <button class="btn gold block sheet-actions" id="archShare" style="margin-top:14px">⎘ مشاركة ملخص اليومية PDF</button>`);
    $('#archShare').onclick = () => shareDayPdf(d, d.counted);
  });
}

/* ---------- إعدادات ومساعدة ---------- */
const HELP = [
  ['بدء اليوم', 'اليومية تبدأ برصيد الدرج البايت. سجّل كل بيع بالمبلغ وبيان الأصناف حتى لو مجمعة، وكل مصروف أو دفعة.'],
  ['تسجيل سريع', 'بيع ومصروف يفتحوا في شيت سفلي سريع، واسحب مقبضه لتحت للإغلاق. Enter أو سهم لوحة المفاتيح ينقلك للحقل التالي، وفي آخر حقل يسجّل. «حفظ وجديد» للحركة اللي بعدها في نفس الشيت، و«حفظ وخروج» للرجوع للرئيسية. زر التسجيل على الشمال بالمبلغ، ورصيد الدرج بعد التسجيل على اليمين.'],
  ['تعديل وحذف حركة', 'اضغط الحركة للتعديل، أو اسحبها يمينًا للتعديل ويسارًا للحذف مع زر تراجع. الضغط العادي شغال دائمًا لو السحب مش مريح.'],
  ['منع التكرار', 'الزر يقفل فورًا عند أول ضغطة، ولو حصل تكرار من أي سبب: الحركات ← كشف المكررات ← حذف جماعي مع تراجع.'],
  ['إقفال اليوم', 'اجمع المتوقع، عدّ الدرج فعليًا، والفرق يظهر فورًا. الباقي الفعلي كله يفضل في الدرج ويبقى افتتاحي اليومية الجديدة.'],
  ['مذكرات وتسويات', 'دفعات الشركاء والموظفين من الدرج تُحفظ في مذكرتهم وتُصفى وقت ما تحب. المورد غير المنتظم: إجمالي بضاعة ناقص المدفوع والباقي مذكرة باسمه، مع ملف صور فواتيره.'],
  ['صور الفواتير', 'صوّر فاتورة المورد أو الشراء المباشر مع إدخال المبلغ، وهتلاقيها في ملف المورد.'],
  ['المشاركة', 'ملخص اليومية أو التسوية يُشارك ملف PDF فقط مع سطر تعريفي قصير — ينفع واتساب.'],
  ['الحفظ والنسخ', 'الحفظ فوري على الفون. من الإعدادات تنزّل نسخة JSON (بيانات + صور) وتستعيدها، وآخر نسخة منزّلة باينة هناك. النسخ التلقائي على Google Drive من الإعدادات: مجلد «يومية الشال - نسخ احتياطية» ومساره مكتوب هناك، وآخر نسخة ناجحة باينة. النسخ يشتغل والتطبيق مفتوح، وJSON اليدوي يفضل خطة بديلة.'],
  ['الرصيد الافتتاحي', 'كارت «افتتاحي» في الرئيسية بوابة: اضغطه في أي وقت لتعديل رصيد الدرج البايت، والمتوقع يتظبط فورًا من غير ما يمس الحركات.'],
  ['دعم', 'لو الشاشة اتقصت أو الزر اتغطى بلوحة المفاتيح على فونك، صوّر الشاشة وابعتها — ده أهم اختبار للنموذج.']
];
function helpSheet() {
  sheet(`<h3>؟ مساعدة ودعم — يومية الشال</h3>` +
    HELP.map(([t, p]) => `<div class="help-item"><b>${t}</b><p>${p}</p></div>`).join('') +
    `<button class="btn gold block sheet-actions" id="helpOk" style="margin-top:14px">تمام</button>`);
  $('#helpOk').onclick = () => closeSheet();
}
function backupStatusHtml() {
  const cfg = driveCfg();
  const lastJson = localStorage.getItem('yawmiya-last-backup');
  if (driveBusy) return `<span class="backup-dot"></span><span class="backup-copy"><b>جارٍ النسخ إلى Google Drive…</b><small>${esc(YawmiyaDrive.FOLDER_NAME)}</small></span>`;
  if (driveError) return `<span class="backup-dot"></span><span class="backup-copy"><b>النسخ التلقائي محتاج خطوة</b><small>${esc(driveError)}</small></span>`;
  if (cfg.enabled && cfg.lastBackupAt) return `<span class="backup-dot ok"></span>
    <span class="backup-copy"><b>آخر نسخة ناجحة ${esc(new Date(cfg.lastBackupAt).toLocaleString('ar-EG-u-nu-latn'))}</b>
    <small>${esc(cfg.lastFile || YawmiyaDrive.FOLDER_NAME)}</small></span>`;
  if (cfg.enabled) return `<span class="backup-dot"></span><span class="backup-copy"><b>النسخ التلقائي مفعّل</b><small>لسه ما اترفعتش نسخة — سجّل دخول Google</small></span>`;
  return `<span class="backup-dot ${lastJson ? 'ok' : ''}"></span>
    <span class="backup-copy"><b>النسخ التلقائي غير مفعّل</b><small>${lastJson ? 'آخر نسخة JSON محفوظة يدويًا' : 'فعّله من تحت لحماية بياناتك'}</small></span>`;
}
function vSettings(v) {
  const row = (icon, title, sub) => `<span class="set-ic">${svgIcon(icon)}</span>
    <span class="set-copy"><b>${title}</b><small>${sub}</small></span><span class="set-chev">‹</span>`;
  v.innerHTML = `<h2 class="screen">إعدادات</h2>
    <div class="backup-status">${backupStatusHtml()}
      <button class="mini-help" id="backupHelp" aria-label="شرح النسخ الاحتياطي">؟</button></div>
    <div class="drive-panel" id="drivePanel">${drivePanelHtml()}</div>
    <div class="settings-list">
      <button class="set-row" id="setHelp">${row('<circle cx="12" cy="12" r="9"/><path d="M9.8 9.2a2.4 2.4 0 1 1 3.4 2.2c-.8.35-1.2.8-1.2 1.8"/><path d="M12 17h.01"/>', 'مساعدة ودعم', 'شرح كل خطوة في مكانها')}</button>
      <button class="set-row" id="setBackup">${row('<path d="M12 4v10"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>', 'تنزيل نسخة JSON', 'البيانات والصور في ملف واحد')}</button>
      <label class="set-row">${row('<path d="M12 14V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 19.5h14"/>', 'استعادة نسخة JSON', 'اختر ملف نسخة محفوظة')}
        <input type="file" accept="application/json" id="setRestore" hidden></label>
    </div>
    <button class="set-row danger-row" id="setClear">${row('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/><path d="M10.5 11v5M13.5 11v5"/>', 'مسح كل البيانات', 'وبدء يومية فاضية')}</button>
    <div class="settings-list settings-data">
      <div class="set-row static"><span class="set-copy"><b>أيام مسجلة</b><small>مفتوحة ومقفولة</small></span><b dir="ltr">${state.days.length}</b></div>
      <div class="set-row static"><span class="set-copy"><b>أشخاص وموردون</b><small>في المذكرات والتسويات</small></span><b dir="ltr">${state.persons.length} / ${state.suppliers.length}</b></div>
    </div>
    <p class="settings-foot">يومية الشال · النسخة ${APP_VERSION}</p>`;
  $('#backupHelp').onclick = helpSheet;
  bindDrivePanel();
  $('#setHelp').onclick = helpSheet;
  $('#setBackup').onclick = async () => {
    const photos = await photoAll();
    const blob = new Blob([JSON.stringify({ app: 'yawmiyat-elshall', exportedAt: new Date().toISOString(), state, photos }, null, 2)],
      { type: 'application/json' });
    downloadBlob(blob, 'yawmiyat-elshall-backup-' + todayStr() + '.json');
    localStorage.setItem('yawmiya-last-backup', new Date().toISOString());
    toast('نزلت نسخة JSON'); render();
  };
  $('#setRestore').onchange = async e => { const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text());
      validateYawmiyaBackup(data);
      state = data.state; delete state.demo; driveSuppress = true; save(); driveSuppress = false;
      for (const [id, src] of Object.entries(data.photos || {})) await photoPut(id, src);
      toast('اتستعادت النسخة'); driveSchedule(); go('home');
    } catch(err) { toast('الملف مش نسخة صالحة ليومية الشال'); } };
  $('#setClear').onclick = () => { if (!confirm('مسح كل البيانات وبدء يومية فاضية؟')) return;
    state = freshState(); save(); go('start'); };
}

/* ---------- النسخ التلقائي على Google Drive ---------- */
let driveBusy = false, driveError = '', driveFiles = [], driveCandidate = null;
let driveToken = null, driveTokenExp = 0, gisLoading = null;
function driveCfg() {
  const base = { clientId: YawmiyaDrive.DEFAULT_CLIENT_ID, enabled: false, folderId: '',
    lastBackupAt: '', lastFile: '', lastHash: '', lastDaily: '', pending: false };
  try { return Object.assign(base, JSON.parse(localStorage.getItem(YawmiyaDrive.CFG_KEY) || '{}')); }
  catch (e) { return base; }
}
function driveSaveCfg(cfg) { try { localStorage.setItem(YawmiyaDrive.CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }
function validateYawmiyaBackup(data) {
  if (!data || data.app !== 'yawmiyat-elshall' || !data.state || !Array.isArray(data.state.days) ||
      !Array.isArray(data.state.persons) || !Array.isArray(data.state.suppliers)) throw new Error('bad');
  const movements = data.state.days.reduce((n, d) => n + (Array.isArray(d.movements) ? d.movements.length : 0), 0);
  return { days: data.state.days.length, movements, persons: data.state.persons.length,
    suppliers: data.state.suppliers.length, photos: Object.keys(data.photos || {}).length };
}
async function backupPayloadText() {
  const photos = await photoAll();
  return JSON.stringify({ app: 'yawmiyat-elshall', exportedAt: new Date().toISOString(), state, photos });
}
function loadGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((ok, no) => {
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.defer = true;
    sc.onload = () => ok();
    sc.onerror = () => { gisLoading = null; no(Error('تعذّر تحميل تسجيل دخول Google؛ تحقق من الإنترنت')); };
    document.head.appendChild(sc);
  });
  return gisLoading;
}
function driveRequestToken(interactive) {
  const cfg = driveCfg();
  if (driveToken && Date.now() < driveTokenExp - 30000) return Promise.resolve(driveToken);
  if (!YawmiyaDrive.validClientId(cfg.clientId)) return Promise.reject(Error('إعداد Google غير جاهز'));
  return loadGis().then(() => new Promise((ok, no) => {
    const client = google.accounts.oauth2.initTokenClient({ client_id: cfg.clientId, scope: YawmiyaDrive.SCOPE,
      callback: r => {
        if (r && r.access_token) { driveToken = r.access_token; driveTokenExp = Date.now() + ((r.expires_in || 3600) * 1000); ok(driveToken); }
        else no(Error('لم يكتمل تسجيل دخول Google'));
      },
      error_callback: () => no(Error(interactive ? 'لم يكتمل تسجيل دخول Google أو أُلغي'
        : 'جلسة Google غير متاحة تلقائيًا؛ افتح الإعدادات وسجّل الدخول')) });
    client.requestAccessToken({ prompt: interactive ? '' : 'none' });
  }));
}
const driveClient = YawmiyaDrive.createClient({ fetch: (...a) => fetch(...a),
  getToken: interactive => driveRequestToken(interactive),
  onAuthError: () => { driveToken = null; driveTokenExp = 0; } });
async function driveEnsureFolder(interactive) {
  const cfg = driveCfg();
  if (cfg.folderId) {
    try {
      const f = await driveClient.apiJson('https://www.googleapis.com/drive/v3/files/' +
        encodeURIComponent(cfg.folderId) + '?fields=id,name,trashed', { interactive });
      if (f && f.id && !f.trashed && f.name === YawmiyaDrive.FOLDER_NAME) {
        await driveClient.ensureIndex(cfg.folderId, interactive); return cfg.folderId;
      }
    } catch (e) { if (e.code === 'DRIVE_AUTH' || e.code === 'DRIVE_OFFLINE') throw e; }
  }
  let folder = await driveClient.findFolder(interactive);
  if (!folder) folder = await driveClient.createFolder(interactive);
  const next = driveCfg(); next.folderId = folder.id; driveSaveCfg(next);
  await driveClient.ensureIndex(folder.id, interactive);
  return folder.id;
}
async function driveBackupNow(opts = {}) {
  const cfg = driveCfg();
  if (!cfg.enabled) { if (opts.manual) throw Error('فعّل النسخ التلقائي أولًا'); return { skipped: 'disabled' }; }
  if (navigator.onLine === false) {
    cfg.pending = true; driveSaveCfg(cfg); driveError = 'في انتظار الإنترنت — بياناتك على الفون محفوظة';
    if (route.name === 'settings') render();
    if (opts.manual) throw Error(driveError);
    return { skipped: 'offline' };
  }
  if (driveBusy) return { skipped: 'busy' };
  driveBusy = true; driveError = '';
  if (route.name === 'settings') render();
  try {
    driveSuppress = true; save(); driveSuppress = false;
    const text = await backupPayloadText();
    validateYawmiyaBackup(JSON.parse(text));
    const hash = await YawmiyaDrive.hashText(text);
    if (!opts.force && hash === cfg.lastHash) {
      cfg.pending = false; cfg.lastDaily = YawmiyaDrive.dayKey(); driveSaveCfg(cfg);
      return { skipped: 'unchanged' };
    }
    const folderId = await driveEnsureFolder(!!opts.interactive);
    const name = YawmiyaDrive.fileName(opts.kind);
    const up = await driveClient.uploadText(folderId, name, text, 'application/json',
      'نسخة احتياطية من تطبيق يومية الشال — ' + new Date().toLocaleString('ar-EG-u-nu-latn'), !!opts.interactive);
    const next = driveCfg();
    next.lastBackupAt = new Date().toISOString(); next.lastFile = up.name || name;
    next.lastHash = hash; next.pending = false; next.lastDaily = YawmiyaDrive.dayKey();
    driveSaveCfg(next);
    toast('اتنسخت على Google Drive');
    return { ok: true, file: next.lastFile };
  } catch (e) {
    const next = driveCfg(); next.pending = true; driveSaveCfg(next);
    driveError = e.message || String(e);
    if (opts.manual) throw e;
    return { error: driveError };
  } finally {
    driveBusy = false;
    if (route.name === 'settings') render();
  }
}
const driveScheduler = YawmiyaDrive.createScheduler(() => driveBackupNow({ reason: 'change' }), 15000);
function driveSchedule() {
  const cfg = driveCfg();
  if (!cfg.enabled) return;
  cfg.pending = true; driveSaveCfg(cfg); driveScheduler.schedule();
}
window.__yawmiyaDriveOnSave = driveSchedule;
window.addEventListener('online', () => { if (driveCfg().enabled && driveCfg().pending) driveScheduler.now(); });
async function driveDailyCheck() {
  const cfg = driveCfg();
  if (!cfg.enabled) return;
  if (cfg.pending || cfg.lastDaily !== YawmiyaDrive.dayKey()) await driveBackupNow({ reason: 'open' });
}
function drivePanelHtml() {
  const cfg = driveCfg();
  const files = driveFiles.length ? `<div class="drive-files">` + driveFiles.map(f =>
    `<div class="drive-file"><span dir="ltr">${esc(f.name)}</span>
     <small>${f.createdTime ? esc(new Date(f.createdTime).toLocaleString('ar-EG-u-nu-latn')) : ''}</small>
     <button class="drive-mini" data-drive-preview="${esc(f.id)}">معاينة واستعادة</button></div>`).join('') + `</div>` : '';
  const candidate = driveCandidate ? `<div class="drive-candidate">
      <b>معاينة الاستعادة</b>
      <small dir="ltr">${esc(driveCandidate.name)}</small>
      <span>${driveCandidate.preview.days} يوم · ${driveCandidate.preview.movements} حركة · ${driveCandidate.preview.photos} صورة</span>
      <span>قبل الاستبدال هتترفع نسخة أمان من بياناتك الحالية؛ لو فشلت تتوقف الاستعادة.</span>
      <div class="drive-actions"><button class="drive-mini gold" id="driveRestoreConfirm">تأكيد الاستعادة</button>
      <button class="drive-mini" id="driveRestoreCancel">إلغاء</button></div></div>` : '';
  return `<div class="drive-head"><b>النسخ التلقائي على Google Drive</b>
      <label class="drive-switch"><input type="checkbox" id="driveEnabled" ${cfg.enabled ? 'checked' : ''}><span></span></label></div>
    <div class="drive-path"><span>المسار المعروف</span><b dir="ltr">${esc(YawmiyaDrive.PATH_TEXT)}</b></div>
    <div class="drive-actions">
      <button class="drive-mini gold" id="driveConnect">تسجيل دخول Google</button>
      <button class="drive-mini" id="driveNow">انسخ الآن</button>
      <button class="drive-mini" id="driveList">نسخ Drive والاستعادة</button>
      <button class="drive-mini" id="driveDisconnect">قطع الاتصال</button>
    </div>${files}${candidate}`;
}
function bindDrivePanel() {
  const on = $('#driveEnabled'); if (!on) return;
  on.onchange = () => {
    const cfg = driveCfg(); cfg.enabled = on.checked; driveSaveCfg(cfg); driveError = '';
    render(); if (on.checked) driveSchedule();
  };
  $('#driveConnect').onclick = async () => {
    try {
      const cfg = driveCfg(); cfg.enabled = true; driveSaveCfg(cfg);
      await driveRequestToken(true); await driveEnsureFolder(true);
      await driveBackupNow({ manual: true, interactive: true });
    } catch (e) { driveError = e.message; render(); }
  };
  $('#driveNow').onclick = async () => {
    try { await driveBackupNow({ manual: true, interactive: true, force: true }); }
    catch (e) { driveError = e.message; render(); }
  };
  $('#driveList').onclick = async () => {
    try {
      const folderId = await driveEnsureFolder(true);
      driveFiles = await driveClient.listBackups(folderId, true);
      driveError = driveFiles.length ? '' : 'لسه مفيش نسخ على Drive — اضغط «انسخ الآن»';
      render();
    } catch (e) { driveError = e.message; render(); }
  };
  $('#driveDisconnect').onclick = () => {
    if (driveToken && window.google && google.accounts && google.accounts.oauth2)
      google.accounts.oauth2.revoke(driveToken, () => {});
    driveToken = null; driveTokenExp = 0;
    const cfg = driveCfg(); cfg.enabled = false; driveSaveCfg(cfg);
    driveFiles = []; driveCandidate = null; driveError = ''; render();
    toast('اتقطع اتصال Google Drive');
  };
  document.querySelectorAll('[data-drive-preview]').forEach(b => b.onclick = async () => {
    try {
      const f = driveFiles.find(x => x.id === b.dataset.drivePreview);
      const text = await driveClient.downloadText(f.id, true);
      const data = JSON.parse(text);
      driveCandidate = { id: f.id, name: f.name, data, preview: validateYawmiyaBackup(data) };
      driveError = ''; render();
    } catch (e) { driveCandidate = null; driveError = 'الملف مش نسخة صالحة ليومية الشال'; render(); }
  });
  const cancel = $('#driveRestoreCancel');
  if (cancel) cancel.onclick = () => { driveCandidate = null; render(); };
  const confirmBtn = $('#driveRestoreConfirm');
  if (confirmBtn) confirmBtn.onclick = async () => {
    if (!driveCandidate) return;
    try {
      await driveBackupNow({ manual: true, interactive: true, force: true, kind: 'safety' });
      state = driveCandidate.data.state; delete state.demo;
      driveSuppress = true; save(); driveSuppress = false;
      for (const [id, src] of Object.entries(driveCandidate.data.photos || {})) await photoPut(id, src);
      driveCandidate = null; driveFiles = [];
      toast('اتستعادت النسخة من Google Drive');
      driveSchedule(); go('home');
    } catch (e) { driveError = 'ما تمتش الاستعادة: ' + e.message; render(); }
  };
}

function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ---------- PDF: رسم على Canvas ثم تضمين JPEG في ملف PDF ---------- */
function summaryCanvas(title, rows, totalLabel, total) {
  const cv = document.createElement('canvas'); cv.width = 1240; cv.height = 1754;
  const x = cv.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1240, 1754);
  x.fillStyle = '#14100a'; x.fillRect(0, 0, 1240, 210);
  x.fillStyle = '#d4a437'; x.font = '800 64px Cairo, sans-serif'; x.textAlign = 'center';
  x.fillText('يومية الشال', 620, 105);
  x.fillStyle = '#fff8ea'; x.font = '700 40px Cairo, sans-serif';
  x.fillText(title, 620, 168);
  x.textAlign = 'right'; let y = 310;
  rows.forEach(([label, val]) => {
    x.fillStyle = '#1a1610'; x.font = '600 38px Cairo, sans-serif';
    x.fillText(label, 1120, y);
    x.font = '800 38px Cairo, sans-serif'; x.textAlign = 'left'; x.fillText(val, 120, y); x.textAlign = 'right';
    x.strokeStyle = '#e3d5b5'; x.beginPath(); x.moveTo(120, y + 24); x.lineTo(1120, y + 24); x.stroke();
    y += 86;
  });
  y += 30; x.fillStyle = '#14100a'; x.fillRect(90, y - 62, 1060, 110);
  x.fillStyle = '#f2cf7e'; x.font = '800 46px Cairo, sans-serif';
  x.fillText(totalLabel, 1120, y + 14);
  x.textAlign = 'left'; x.fillText(C.fmt(total) + ' جنيه', 120, y + 14);
  x.fillStyle = '#6b5a33'; x.font = '600 30px Cairo, sans-serif'; x.textAlign = 'center';
  x.fillText('من هنا… اختيار ألوانك بصمة عنوانك', 620, 1660);
  return cv;
}
function canvasToPdf(cv) {
  const jpeg = atob(cv.toDataURL('image/jpeg', 0.88).split(',')[1]);
  const bytes = new Uint8Array(jpeg.length);
  for (let i = 0; i < jpeg.length; i++) bytes[i] = jpeg.charCodeAt(i);
  const enc = s => new TextEncoder().encode(s);
  const parts = []; const offsets = []; let len = 0;
  const push = b => { parts.push(b); len += b.length; };
  push(enc('%PDF-1.4\n'));
  const obj = (n, body) => { offsets[n] = len; push(enc(n + ' 0 obj\n')); push(body); push(enc('\nendobj\n')); };
  obj(1, enc('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, enc('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, enc('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>'));
  offsets[4] = len;
  push(enc('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height +
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bytes.length + ' >>\nstream\n'));
  push(bytes); push(enc('\nendstream\nendobj\n'));
  const content = 'q 595 0 0 842 0 0 cm /Im Do Q';
  obj(5, enc('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'));
  const xrefAt = len;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(enc(xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF'));
  return new Blob(parts, { type: 'application/pdf' });
}
async function sharePdf(title, rows, totalLabel, total, fileName, oneLine) { cue('share');
  try { await document.fonts.ready; } catch(e) {}
  const blob = canvasToPdf(summaryCanvas(title, rows, totalLabel, total));
  const file = new File([blob], fileName, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: oneLine }); return; }
    catch(e) { if (e.name === 'AbortError') return; }
  }
  downloadBlob(blob, fileName); toast('نزل ملف PDF — ابعته واتساب من ملفاتك');
}
function shareDayPdf(d, counted) {
  const t = C.dayTotals(d);
  const rows = [['افتتاحي', C.fmt(t.opening)], ['مبيعات', C.fmt(t.sales)], ['مصاريف', C.fmt(t.expenses)],
    ['المتوقع في الدرج', C.fmt(t.expected)]];
  if (counted !== null && counted !== undefined) {
    rows.push(['العد الفعلي', C.fmt(counted)], ['الفرق', C.fmt(C.num(counted) - t.expected)]);
  }
  d.movements.forEach(m => rows.push([(m.type === 'sale' ? 'بيع: ' : 'مصروف: ') + (m.note || ''),
    (m.type === 'sale' ? '+' : '−') + C.fmt(m.amount)]));
  sharePdf('ملخص يومية ' + dateAr(d.date), rows.slice(0, 14), 'رصيد الدرج',
    counted ?? t.expected, 'yawmiya-' + d.date + '.pdf', 'ملخص يومية الشال — ' + dateAr(d.date));
}
function shareSettlementPdf(title, rows, totalLabel, total) {
  sharePdf(title + ' — ' + dateAr(todayStr()), rows.slice(0, 14), totalLabel, total,
    'taswiya-' + todayStr() + '.pdf', title + ' — يومية الشال');
}

/* ---------- لوحة المفاتيح: المنطقة المرئية الفعلية ----------
   لا نستمع لحدث scroll من visualViewport: على iOS ينطلق مع كل نبضة تمرير،
   وتغيير --vvh (ارتفاع الجسم) معه يعمل حلقة إعادة تخطيط تُجمّد الشاشة.
   resize فقط، وبطلب إطار واحد، وبشرط تغيّر فعلي في الارتفاع. */
let lastVvh = 0, vvhQueued = false;
function syncViewport() {
  if (vvhQueued) return; vvhQueued = true;
  requestAnimationFrame(() => { vvhQueued = false;
    const h = Math.round(window.visualViewport ? window.visualViewport.height : window.innerHeight);
    if (Math.abs(h - lastVvh) < 2) return;
    lastVvh = h;
    document.documentElement.style.setProperty('--vvh', h + 'px');
  });
}
if (window.visualViewport) window.visualViewport.addEventListener('resize', syncViewport);
window.addEventListener('resize', syncViewport);
window.addEventListener('orientationchange', () => setTimeout(syncViewport, 120));
window.addEventListener('pageshow', syncViewport);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncViewport(); });
/* بعد قفل لوحة المفاتيح قد لا يصل resize على iOS فيبقى الارتفاع مضغوطًا والشاشة واقفة */
document.addEventListener('focusout', () => setTimeout(syncViewport, 350));
syncViewport();
/* خانة الشيت المركّزة تفضل كاملة فوق لوحة المفاتيح — نمرّر فقط لو مقصوصة فعلًا،
   وبلا smooth حتى لا يتصارع التمرير مع حركة لوحة المفاتيح فيبدو تجميدًا */
document.addEventListener('focusin', e => {
  if (!e.target.closest || !e.target.closest('.sheet')) return;
  setTimeout(() => {
    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const r = e.target.getBoundingClientRect();
    if (r.bottom > vvH - 96 || r.top < 56) {
      try { e.target.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch(err) {}
    }
  }, 320);
});
/* ---------- أصوات دليل لكل خطوة وشاشة، قابلة للكتم — قاعدة شغلنا ----------
   نغمات قصيرة مختلفة المعنى: تنقل، فتح/غلق، مفتاح، بيع، مصروف، نجاح، خطأ، حذف، إقفال.
   تُنشأ عند أول لمسة (سياسة المتصفح) وبمستوى صوت هادئ، والكتم محفوظ على الفون. */
let soundOn = localStorage.getItem('yawmiya-sound') !== 'off', audioCtx = null;
const CUES = {
  nav:     [[660, .05, 0]],
  open:    [[520, .05, 0], [780, .06, .045]],
  close:   [[780, .05, 0], [520, .06, .045]],
  tap:     [[720, .035, 0]],
  key:     [[880, .03, 0]],
  chip:    [[940, .04, 0]],
  sale:    [[880, .07, 0], [1174, .09, .06]],
  expense: [[587, .07, 0], [440, .09, .06]],
  success: [[784, .06, 0], [1046, .09, .055]],
  error:   [[220, .11, 0, 'square']],
  delete:  [[440, .06, 0], [293, .09, .05]],
  settle:  [[659, .06, 0], [880, .06, .055], [1174, .1, .11]],
  closeDay:[[523, .08, 0], [659, .08, .07], [784, .13, .14]],
  share:   [[740, .05, 0], [988, .08, .05]],
  help:    [[698, .05, 0], [932, .07, .05]]
};
function cue(name) {
  if (!soundOn) return;
  const notes = CUES[name] || CUES.tap;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== 'running' && audioCtx.resume) audioCtx.resume().catch(() => {});
    const t0 = audioCtx.currentTime;
    notes.forEach(([freq, dur, delay, type]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + delay);
      g.gain.exponentialRampToValueAtTime(0.09, t0 + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + delay); o.stop(t0 + delay + dur + 0.02);
    });
  } catch(e) {}
  if (navigator.vibrate) navigator.vibrate(name === 'error' ? [18, 40, 18] : 10);
}
function beep(freq) { cue(freq >= 700 ? 'sale' : 'expense'); } /* توافق خلفي */
/* كل لمسة لها صوتها: مفاتيح وتبويبات وصفوف وكروت قابلة للضغط */
document.addEventListener('click', e => {
  const el = e.target.closest('button, .chip, .mv, summary, label.btn');
  if (!el || el.disabled || el.id === 'soundBtn' || el.id === 'helpBtn') return;
  if (el.closest('#cKeys')) return;               /* الحاسبة لها نغماتها */
  if (el.dataset && el.dataset.tab) return;        /* go() يصدر نغمة التنقل */
  cue(el.classList.contains('chip') ? 'chip' : 'tap');
}, true);
/* عدّاد درج خانة خانة: كل رقم يتدحرج لموضعه، والفواصل ثابتة */
let lastDrawer = null;
function animateNumber(el, target) {
  if (!el) return;
  lastDrawer = target;
  const text = C.fmt(target);
  el.setAttribute('aria-label', text);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return; }
  el.innerHTML = [...text].map(ch => /\d/.test(ch)
    ? '<span class="odo-d"><span class="odo-col">' +
      [0,1,2,3,4,5,6,7,8,9].map(n => '<span>' + n + '</span>').join('') + '</span></span>'
    : '<span class="odo-sep">' + ch + '</span>').join('');
  const cols = el.querySelectorAll('.odo-col'), digits = [...text].filter(ch => /\d/.test(ch));
  requestAnimationFrame(() => requestAnimationFrame(() =>
    cols.forEach((c, i) => { c.style.transform = 'translateY(-' + digits[i] + 'em)'; })));
}
/* شريط تنقل عائم ينكمش عند التمرير لتحت ويرجع عند الطلوع، فلا يأكل الشاشة */
let lastScrollY = 0, scrollQueued = false;
$('#view').addEventListener('scroll', e => {
  if (scrollQueued) return; scrollQueued = true;
  const view = e.target;
  requestAnimationFrame(() => { scrollQueued = false;
    const y = view.scrollTop, bar = $('#tabbar');
    if (y > 70 && y > lastScrollY + 4) bar.classList.add('mini');
    else if (y < 40 || y < lastScrollY - 4) bar.classList.remove('mini');
    lastScrollY = y;
  });
}, { passive: true });
const soundBtn = $('#soundBtn');
const paintSound = () => { soundBtn.innerHTML = svgIcon(soundOn
    ? '<path d="M4 10v4h3.5L12 18V6l-4.5 4H4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>'
    : '<path d="M4 10v4h3.5L12 18V6l-4.5 4H4z"/><path d="m16 10 5 5M21 10l-5 5"/>');
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundBtn.title = soundOn ? 'الصوت شغال — اضغط للكتم' : 'الصوت مكتوم — اضغط للتشغيل'; };
soundBtn.onclick = () => { soundOn = !soundOn;
  localStorage.setItem('yawmiya-sound', soundOn ? 'on' : 'off'); paintSound(); if (soundOn) cue('success'); };
function paintBadge() { const b = $('#versionBadge'); if (!b) return;
  b.textContent = 'نسخة ' + APP_VERSION; }
paintBadge();
paintSound();
$('#helpBtn').onclick = () => { cue('help'); helpSheet(); };
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
render();
setTimeout(driveDailyCheck, 2500);
