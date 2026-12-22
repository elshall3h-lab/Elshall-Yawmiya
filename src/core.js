/* يومية الشال — منطق الحسابات النقي (يعمل في المتصفح وNode للاختبار) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YawmiyaCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var num = function (v) { var n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };

  function dayTotals(day) {
    var sales = 0, expenses = 0;
    (day.movements || []).forEach(function (m) {
      if (m.type === 'sale') sales += num(m.amount); else expenses += num(m.amount);
    });
    sales = num(sales); expenses = num(expenses);
    var opening = num(day.opening);
    return { opening: opening, sales: sales, expenses: expenses, expected: num(opening + sales - expenses) };
  }

  /* إضافة حركة مع منع التكرار: نفس clientToken لا يُسجَّل مرتين أبدًا */
  function addMovement(day, mv) {
    if (!mv || !(num(mv.amount) > 0)) return { ok: false, error: 'amount' };
    if (mv.clientToken && day.movements.some(function (m) { return m.clientToken === mv.clientToken; })) {
      return { ok: false, error: 'duplicate' };
    }
    var rec = {
      id: mv.id || uid(), type: mv.type === 'sale' ? 'sale' : 'expense',
      amount: num(mv.amount), note: String(mv.note || '').trim(),
      category: mv.category || '', personId: mv.personId || '', supplierId: mv.supplierId || '',
      photoId: mv.photoId || '', clientToken: mv.clientToken || uid(),
      time: mv.time || new Date().toISOString()
    };
    day.movements.push(rec);
    return { ok: true, movement: rec };
  }

  function editMovement(day, id, patch) {
    var m = day.movements.find(function (x) { return x.id === id; });
    if (!m) return { ok: false, error: 'notfound' };
    if (patch.amount !== undefined && !(num(patch.amount) > 0)) return { ok: false, error: 'amount' };
    ['amount', 'note', 'category'].forEach(function (k) {
      if (patch[k] !== undefined) m[k] = k === 'amount' ? num(patch[k]) : String(patch[k]).trim();
    });
    return { ok: true, movement: m };
  }

  function deleteMovements(day, ids) {
    var removed = day.movements.filter(function (m) { return ids.indexOf(m.id) >= 0; });
    day.movements = day.movements.filter(function (m) { return ids.indexOf(m.id) < 0; });
    return removed; /* للتراجع */
  }
  function restoreMovements(day, removed) {
    removed.forEach(function (m) { if (!day.movements.some(function (x) { return x.id === m.id; })) day.movements.push(m); });
    day.movements.sort(function (a, b) { return a.time < b.time ? -1 : 1; });
  }

  /* كشف المكررات: نفس النوع والمبلغ والبيان خلال دقيقتين */
  function findDuplicates(day) {
    var seen = {}, dups = [];
    day.movements.slice().sort(function (a, b) { return a.time < b.time ? -1 : 1; }).forEach(function (m) {
      var key = m.type + '|' + m.amount + '|' + m.note;
      var prev = seen[key];
      if (prev && Math.abs(new Date(m.time) - new Date(prev.time)) <= 120000) dups.push(m.id);
      else seen[key] = m;
    });
    return dups;
  }

  /* إقفال اليوم: العد الفعلي يصبح افتتاحي اليومية الجديدة، وكل الباقي في الدرج */
  function closeDay(day, counted, nextDate) {
    var t = dayTotals(day);
    var actual = num(counted);
    day.closed = true; day.counted = actual; day.difference = num(actual - t.expected);
    day.closedAt = new Date().toISOString();
    var next = { id: uid(), date: nextDate, opening: actual, movements: [], closed: false };
    return { closedDay: day, nextDay: next, totals: t, difference: day.difference };
  }

  /* تعديل العد الفعلي بعد الإقفال: يصلح اليوم المقفول، ويرحّل لافتتاحي التالي
     تلقائيًا إن كان لسه ما بدأش/فاضي، ولا يرحّل ليوم بدأ أو اتقفل إلا بتأكيد صريح.
     إن اترحّل ليوم تالٍ مقفول يُعاد حساب فرقه فقط (عدّه ثابت، فلا سلسلة أبعد). */
  function countedEditPreview(days, dayId, raw) {
    var idx = (days || []).findIndex(function (d) { return d.id === dayId; });
    if (idx < 0) return { ok: false, error: 'notfound' };
    var day = days[idx];
    if (!day.closed) return { ok: false, error: 'notclosed' };
    if (raw === '' || raw === null || raw === undefined) return { ok: false, error: 'empty' };
    var value = Number(raw);
    if (!isFinite(value) || value < 0) return { ok: false, error: 'amount' };
    value = num(value);
    var t = dayTotals(day), next = days[idx + 1] || null;
    var nextState = !next ? 'none'
      : next.closed ? 'closed'
      : (next.pendingStart || !(next.movements || []).length) ? 'pending' : 'active';
    return { ok: true, day: day, next: next, nextState: nextState, expected: t.expected,
      oldCounted: num(day.counted), oldDifference: num(day.difference),
      newCounted: value, newDifference: num(value - t.expected),
      nextOpening: next ? num(next.opening) : null,
      autoCarry: nextState === 'pending', needsConfirmCarry: nextState === 'active' || nextState === 'closed' };
  }
  function editCounted(days, dayId, raw, opts) {
    opts = opts || {};
    var pv = countedEditPreview(days, dayId, raw);
    if (!pv.ok) return pv;
    if (pv.newCounted === pv.oldCounted) return { ok: false, error: 'same' };
    var carry = !!pv.next && (pv.autoCarry || opts.confirmCarry === true);
    var audit = { from: pv.oldCounted, to: pv.newCounted,
      at: opts.now || new Date().toISOString(), carriedToNext: carry,
      nextOpeningFrom: pv.next ? pv.nextOpening : null,
      nextOpeningTo: carry ? pv.newCounted : (pv.next ? pv.nextOpening : null) };
    pv.day.counted = pv.newCounted; pv.day.difference = pv.newDifference;
    if (!Array.isArray(pv.day.countEdits)) pv.day.countEdits = [];
    pv.day.countEdits.push(audit);
    if (carry) {
      pv.next.opening = pv.newCounted;
      if (pv.next.closed) pv.next.difference = num(num(pv.next.counted) - dayTotals(pv.next).expected);
    }
    return { ok: true, day: pv.day, next: pv.next, nextState: pv.nextState,
      carried: carry, audit: audit, difference: pv.newDifference };
  }

  /* مذكرة شخص (شريك/موظف): دفعات من الدرج تُجمع وتُصفى */
  function personBalance(person) {
    return num((person.entries || []).filter(function (e) { return !e.settled; })
      .reduce(function (s, e) { return s + num(e.amount); }, 0));
  }
  function settlePerson(person) {
    var total = personBalance(person);
    person.entries.forEach(function (e) { if (!e.settled) { e.settled = true; e.settledAt = new Date().toISOString(); } });
    return total;
  }

  /* مذكرة مورد غير منتظم: إجمالي بضاعة − المدفوع = الباقي */
  function supplierBalance(supplier) {
    var goods = 0, paid = 0;
    (supplier.entries || []).forEach(function (e) {
      if (e.kind === 'goods') goods += num(e.amount); else paid += num(e.amount);
    });
    return { goods: num(goods), paid: num(paid), remaining: num(goods - paid) };
  }

  /* حاسبة آمنة: أرقام و + - × ÷ وأقواس ونسبة مئوية فقط */
  function calc(expr) {
    var s = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '');
    if (!/^[\d+\-*/().%\s]*$/.test(s) || !s.trim()) return null;
    s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    try {
      var v = Function('"use strict";return(' + s + ')')();
      return typeof v === 'number' && isFinite(v) ? num(v) : null;
    } catch (e) { return null; }
  }


  /* تبسيط v22: مبالغ وبيانات متكررة من تاريخ الحركات نفسه — لمسة تملأ الخانة
     للمراجعة، والحفظ يفضل بضغطة محمد. الأحدث يرجّح عند التساوي. */
  function frequentMovements(days, type, limit) {
    var amtCount = {}, noteCount = {}, amtLast = {}, noteLast = {}, seq = 0;
    (days || []).forEach(function (d) { (d.movements || []).forEach(function (m) {
      if (m.type !== type) return; seq++;
      var a = num(m.amount); if (a > 0) { amtCount[a] = (amtCount[a] || 0) + 1; amtLast[a] = seq; }
      var n = String(m.note || '').trim();
      if (n) { noteCount[n] = (noteCount[n] || 0) + 1; noteLast[n] = seq; }
    }); });
    var lim = limit || 4;
    var amounts = Object.keys(amtCount).map(Number)
      .sort(function (x, y) { return amtCount[y] - amtCount[x] || amtLast[y] - amtLast[x]; }).slice(0, lim);
    var notes = Object.keys(noteCount)
      .sort(function (x, y) { return noteCount[y] - noteCount[x] || noteLast[y] - noteLast[x]; }).slice(0, lim);
    return { amounts: amounts, notes: notes };
  }
  /* عدّ الدرج بالفئات: عدد كل فئة × قيمتها = العد الفعلي */
  function denominationTotal(counts) {
    var total = 0;
    Object.keys(counts || {}).forEach(function (denom) {
      var c = Math.floor(Number(counts[denom]));
      if (isFinite(c) && c > 0) total += num(denom) * c;
    });
    return num(total);
  }
  /* بحث عربي متسامح: ة/ه وي/ى وهمزات وتشكيل وأرقام عربية */
  function normalizeSearch(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, function (c) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)); })
      .toLowerCase().trim();
  }

  function fmt(n) {
    return num(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(num(n)) ? 0 : 2, maximumFractionDigits: 2 });
  }

  return { uid: uid, num: num, dayTotals: dayTotals, addMovement: addMovement, editMovement: editMovement,
    deleteMovements: deleteMovements, restoreMovements: restoreMovements, findDuplicates: findDuplicates,
    closeDay: closeDay, countedEditPreview: countedEditPreview, editCounted: editCounted, personBalance: personBalance, settlePerson: settlePerson,
    supplierBalance: supplierBalance, calc: calc, fmt: fmt,
    frequentMovements: frequentMovements, denominationTotal: denominationTotal, normalizeSearch: normalizeSearch };
});
