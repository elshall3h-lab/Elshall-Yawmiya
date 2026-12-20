'use strict';
/* إدخال صوتي عربي مصري ليومية الشال — إصلاح حساسية وفصل سعر/صنف (بروفة فوق v17).
   حسم محمد: السعر والصنف صوت، والنظام يفصل بينهم. المعاينة قابلة للتعديل
   قبل الحفظ دائمًا، والصوت لا يحفظ حركة أبدًا بنفسه.
   أسباب عيب v17 اللي اتصلحت هنا:
   - المحلل كان بياخد أول عبارة عددية (كمية الصنف) بدل السعر، وبيجمع
     أرقام منفصلة (550,50 بقت 600) وبيفشل في صيغ مصرية شائعة
     (تلات آلاف، خمس تلاف، خمسمائة، خمس مية، نص ألف، ٥٥٠ج).
   - التعرف كان بديلًا واحدًا وبيقف عند أول سكتة، وبيكرر النتائج النهائية.
   الدعم بصراحة: SpeechRecognition في Safari كتبويب (14.5+)، وفي وضع
   الشاشة الرئيسية (standalone PWA) غالبًا معطّل على iOS — نفحص ونقول. */
(function (root) {
  /* عيب v19 اللي بلّغه محمد: سمع «50» صح والتطبيق قال «مش واضح». التعرف على
     آيفون يلزق في الرقم علامة ترقيم جملة (50.) أو علامة اتجاه خفية أو فاصل
     عربي (٥٠٫٥ / ١٬٢٥٠) أو تطويل (بـ50)، والمطابقة الصارمة كانت ترفض الرقم
     كله. التطبيع يشيل الخفي والترقيم الطرفي ويوحّد الأرقام والفواصل. */
  const normalize = s => String(s ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u061c]/g, '')
    .replace(/ـ/g, '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[０-９]/g, d => '０１２３４５６７８９'.indexOf(d))
    .replace(/٫/g, '.').replace(/٬/g, ',')
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[،؛؟!«»"':;…]/g, ' ')
    .replace(/([.,])(\s|$)/g, ' ')   /* نقطة آخر الجملة: 50. / خمسين. */
    .replace(/(^|\s)[.,]/g, ' ')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const ONES = { 'واحد':1,'واحده':1,'اتنين':2,'اثنين':2,'اتنينه':2,'تلاته':3,'ثلاثه':3,'تلات':3,'ثلاث':3,
    'اربعه':4,'اربع':4,'خمسه':5,'خمس':5,'سته':6,'ست':6,'سبعه':7,'سبع':7,'تمانيه':8,'ثمانيه':8,'تمن':8,'ثمن':8,
    'تسعه':9,'تسع':9,'عشره':10,'عشر':10,'حداشر':11,'احداشر':11,'اتناشر':12,'اثناشر':12,
    'تلتاشر':13,'اربعتاشر':14,'خمستاشر':15,'ستاشر':16,'سبعتاشر':17,'تمنتاشر':18,'تسعتاشر':19 };
  const TENS = { 'عشرين':20,'تلاتين':30,'ثلاثين':30,'اربعين':40,'خمسين':50,'ستين':60,
    'سبعين':70,'تمانين':80,'ثمانين':80,'تسعين':90,'عشرون':20,'ثلاثون':30,'اربعون':40,'خمسون':50,'ستون':60,'سبعون':70,'ثمانون':80,'تسعون':90 };
  const HUNDREDS = { 'ميه':100,'مايه':100,'مئه':100,'ميتين':200,'متين':200,'مايتين':200,'مئتين':200,
    'تلتميه':300,'ثلاثميه':300,'ثلاثمايه':300,'تلتمايه':300,'ربعميه':400,'اربعمايه':400,'اربعميه':400,
    'خمسميه':500,'خمسوميه':500,'خمسمايه':500,'خمسومايه':500,'ستميه':600,'ستمايه':600,
    'سبعميه':700,'سبعمايه':700,'تمنميه':800,'ثمنميه':800,'ثمانمايه':800,'تمنمايه':800,
    'تسعميه':900,'تسعمايه':900 };
  const SCALES = { 'الف':1000,'الفين':2000,'الاف':1000,'تلاف':1000,'تلاتلاف':3000,
    'مليون':1000000,'مليونين':2000000,'ملايين':1000000 };
  /* كلمات وحدة/صنف: عدد قبلها غالبًا كمية صنف مش سعر */
  const UNITS = new Set(['جالون','جالونات','علبه','علب','علبتين','رول','رولات','كيلو','متر','امتار','قطعه','قطع',
    'شيكاره','شكاير','كرتونه','كراتين','لتر','علبه','صفيحه','صفايح','بستله','جركن','جراكن','كيس','اكياس','فرشه','فرش']);

  /* رقم مكتوب: 550 / 50. / ٥٥٠ج / 550جنيه / 50ج.م. / 550,50 / 550.50 /
     1.250 و1,250 و1,250,000 (= فواصل آلاف) / 50£ / 50% */
  function digitValue(w) {
    const t = w.replace(/^[£$€+]/, '').replace(/[%٪£$€]+$/, '');
    const m = t.match(/^(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?|\d+[.,])(جنيه|جنيها|ج\.م|ج|egp|le)?$/i);
    if (!m) return null;
    const s = m[1].replace(/[.,]$/, ''); let v;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) v = parseFloat(s.replace(/[.,]/g, '')); /* فاصل آلاف */
    else v = parseFloat(s.replace(',', '.'));                                      /* فاصلة عشرية */
    return { v, kind: 'digit', currency: !!m[2] || /[£$€]/.test(w) };
  }
  function wordValue(w) {
    if (w in ONES) return { v: ONES[w], kind: 'small' };
    if (w in TENS) return { v: TENS[w], kind: 'small' };
    if (w in HUNDREDS) return { v: HUNDREDS[w], kind: 'hundred' };
    if (w in SCALES) return { v: SCALES[w], kind: 'scale' };
    return digitValue(w);
  }
  const bare = w => w.replace(/^[وب]/, '');
  const isNumWord = w => !!wordValue(w) || !!wordValue(bare(w)) ||
    ['نص','نصف','ربع'].includes(bare(w));

  /* عبارة مبلغ تبدأ عند i أو null. قواعد الفصل:
     - رقمين منفصلين بلا واو = عبارتين (تكرار تعرف أو كمية وسعر)، ما يتجمعوش.
     - «خمس مية» = 500، «نص ألف» = 500، «مية إلا ربع» = 75، «جنيه ونص» = 1.5. */
  function amountAt(words, i) {
    let total = 0, current = 0, used = 0, lastScale = 1, j = i, saw = false, currency = false;
    let prevKind = null;
    while (j < words.length) {
      let w = words[j];
      const b = bare(w);
      if (w.length > 1 && isNumWord(b)) w = b;
      else if (w === 'و') { if (!saw) return null; j++; continue; }
      else if (w === 'الا' && saw) { /* مية إلا ربع / ألف إلا مية */
        const nx = words[j + 1] ? bare(words[j + 1]) : '';
        if (nx === 'ربع') { current -= lastScale / 4; used += 2; j += 2; break; }
        if (nx === 'نص' || nx === 'نصف') { current -= lastScale / 2; used += 2; j += 2; break; }
        const nv = wordValue(nx);
        if (nv && nv.kind !== 'scale') { current -= nv.v; used += 2; j += 2; break; }
        break;
      }
      if ((w === 'نص' || w === 'نصف' || w === 'ربع') && !saw) {
        /* نص ألف / ربع مية: كسر من اللي بعده */
        const nx = words[j + 1] ? wordValue(bare(words[j + 1])) : null;
        if (nx && (nx.kind === 'scale' || nx.kind === 'hundred')) {
          const frac = w === 'ربع' ? 0.25 : 0.5;
          current += nx.v * frac; lastScale = nx.v; saw = true; used += 2; j += 2; prevKind = 'frac'; continue;
        }
        return null;
      }
      if ((w === 'نص' || w === 'نصف') && saw) { current += lastScale / 2; used++; j++; prevKind = 'frac'; continue; }
      if (w === 'ربع' && saw) { current += lastScale / 4; used++; j++; prevKind = 'frac'; continue; }
      if ((w === 'جنيه' || w === 'جنيها' || w === 'ج.م' || w === 'egp' || w === 'le') && saw) {
        currency = true; used++; j++;
        /* جنيه ونص / جنيه وخمسين قرش */
        const nx = words[j] ? bare(words[j]) : '';
        if (nx === 'نص' || nx === 'نصف') { current += 0.5; used++; j++; }
        else if (wordValue(nx) && bare(words[j + 1] || '') === 'قرش') {
          current += wordValue(nx).v / 100; used += 2; j += 2;
        }
        break;
      }
      if (w === 'قرش' && saw) { current = current / 100; used++; j++; break; }
      const val = wordValue(w);
      if (!val) break;
      if (val.kind === 'digit' && prevKind === 'digit') break; /* 550 550 ما يتجمعوش */
      if (val.kind === 'digit' && saw && prevKind !== 'scale') break;
      saw = true; used++; if (val.currency) currency = true;
      if (val.kind === 'scale') {
        if (val.v === 2000 || val.v === 2000000 || val.v === 3000) { total += val.v; lastScale = val.v >= 3000 ? 1000 : val.v / 2; }
        else { total += (current || 1) * val.v; lastScale = val.v; }
        current = 0;
      } else if (val.kind === 'hundred') {
        /* خمس مية: العدد الصغير اللي قبلها مضروب فيها مش مضاف */
        if (current > 0 && current < 10 && prevKind === 'small' && val.v === 100) current *= 100;
        else current += val.v;
        lastScale = 100;
      } else { current += val.v; if (val.kind === 'digit' && val.v >= 100) lastScale = val.v; else if (prevKind === null) lastScale = 1; }
      prevKind = val.kind;
      j++;
    }
    const amount = total + current;
    if (!saw || amount <= 0) return null;
    return { amount: Math.round(amount * 100) / 100, from: i, to: j, used, currency };
  }

  /* اختيار السعر من بين كل العبارات العددية بدرجة، مش أول واحد:
     علامة سعر (بـ/بمبلغ/جنيه) تكسب، وكمية قبل وحدة صنف تخسر. */
  const tokens = text => normalize(text).split(' ').filter(Boolean)
    .filter((w, k, a) => k === 0 || w !== a[k - 1]); /* تكرار التعرف ما يضاعفش السعر */
  function parseAmount(text) {
    const words = tokens(text);
    let best = null;
    for (let i = 0; i < words.length; i++) {
      if (!isNumWord(words[i]) && words[i] !== 'الا') continue;
      const cand = amountAt(words, i);
      if (!cand) continue;
      let score = cand.used * 2;
      const before = words[i - 1] || '', after = words[cand.to] || '';
      if (/^ب/.test(words[i]) && wordValue(bare(words[i]))) score += 6;      /* بخمسمية */
      if (['بمبلغ','مبلغ','قيمته','قيمتها','بسعر','سعرها','سعره'].includes(before)) score += 8;
      if (cand.currency || ['جنيه','جنيها','ج','ج.م','egp','le'].includes(after)) score += 6;
      const isQuantity = cand.amount < 100 && cand.used <= 1 &&
        (UNITS.has(after) || UNITS.has(bare(after))) && !cand.currency &&
        !['بمبلغ','مبلغ','قيمته','قيمتها','بسعر'].includes(before) &&
        !(/^ب/.test(words[i]) && wordValue(bare(words[i])));
      if (isQuantity) score -= 8;                                           /* خمسين علبة = كمية */
      if (cand.amount >= 20) score += 2;
      if (!best || score > best.score || (score === best.score && cand.amount > best.amount))
        best = { ...cand, score, isQuantity };
    }
    return best && best.isQuantity ? null : best; /* كمية صنف لوحدها مش سعر */
  }

  /* مايك السعر قصدُه واضح: أي عدد يتسمع هناك هو السعر، بلا حارس كمية
     وبلا رفض لعلامة لازقة. «50» أو «50.» أو «50 علبة» عند مايك السعر = 50،
     ويراجعه محمد أو يعدّله في خانته قبل الحفظ. حارس الكمية يفضل في
     مايك الصنف بس، عشان «خمسين علبة» ما تكتبش فوق سعر مكتوب. */
  function parsePrice(text) {
    const found = parseAmount(text);
    if (found) return found.amount;
    const words = tokens(text);
    for (let i = 0; i < words.length; i++) {
      if (!isNumWord(words[i]) && words[i] !== 'الا') continue;
      const cand = amountAt(words, i);
      if (cand) return cand.amount;
    }
    const m = normalize(text).match(/\d[\d.,]*/);
    if (m) { const d = digitValue(m[0].replace(/[.,]+$/, '')); if (d) return d.v; }
    return null;
  }

  const SALE_WORDS = ['بيع','بعت','قبضت','قبض','مبيعات','زبون دفع','دفع الزبون'];
  const EXPENSE_WORDS = ['مصروف','صرفت','دفعت','اشتريت','شراء','دفعه','فطار','نقل'];
  function detectType(text) {
    const t = ' ' + normalize(text) + ' ';
    if (SALE_WORDS.some(w => t.includes(w))) return 'sale';
    if (EXPENSE_WORDS.some(w => t.includes(w))) return 'expense';
    return null;
  }

  /* الفصل: السعر عبارة واحدة تتشال، والباقي بيان بصياغته الأصلية
     (مش مبهدلة بالتطبيع)، مع شيل كلمات النوع والعملة وتكرار التعرف. */
  function parseVoiceTx(text) {
    const raw = String(text ?? '').trim();
    const found = parseAmount(raw);
    const origAll = raw.replace(/[،؛؟!«»"]/g, ' ').split(/\s+/).filter(Boolean);
    const normAll = normalize(raw).split(' ').filter(Boolean);
    const keepK = normAll.map((w, k) => k).filter(k => k === 0 || normAll[k] !== normAll[k - 1]);
    const orig = keepK.map(k => origAll[k]);
    const norm = keepK.map(k => normAll[k]);
    const aligned = orig.length === norm.length;
    let idx = norm.map((_, k) => k);
    if (found) idx = idx.filter(k => k < found.from || k >= found.to);
    const drop = new Set(['بيع','بعت','قبضت','مصروف','صرفت','دفعت','اشتريت','جنيه','جنيها','ج','ج.م','egp','le',
      'بمبلغ','مبلغ','قيمته','قيمتها','بسعر','و']);
    const kept = idx.filter(k => !drop.has(norm[k].replace(/^و/, '')) && norm[k] !== 'و');
    const noteWords = kept.map(k => aligned ? orig[k] : norm[k]);
    const dedup = noteWords.filter((w, k) => k === 0 || normalize(w) !== normalize(noteWords[k - 1]));
    return { amount: found ? found.amount : null, note: dedup.join(' ').trim(),
      type: detectType(raw), heard: raw };
  }

  /* اختيار أحسن بديل تعرف: اللي فيه سعر وصنف معًا يكسب، وبعده الثقة والطول */
  function chooseAlternative(alts) {
    const list = (alts || []).filter(a => a && String(a.transcript || '').trim());
    if (!list.length) return '';
    let best = null;
    for (const a of list) {
      const p = parseVoiceTx(a.transcript);
      const score = (p.amount !== null ? 4 : 0) + (p.note ? 4 : 0) +
        Math.min(3, p.note.split(' ').filter(Boolean).length) +
        (typeof a.confidence === 'number' ? a.confidence * 2 : 0);
      if (!best || score > best.score) best = { transcript: String(a.transcript).trim(), score };
    }
    return best.transcript;
  }

  function support(win) {
    const w = win || root;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition || null;
    const standalone = !!(w.navigator && w.navigator.standalone) ||
      (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches);
    return { recognition: !!Rec, standalone,
      likelyWorks: !!Rec && !standalone,
      reason: !Rec ? 'المتصفح ده ما بيدعمش التعرف على الصوت'
        : standalone ? 'وضع الشاشة الرئيسية على آيفون غالبًا يعطّل التعرف على الصوت — جرّب، ولو وقف افتح الرابط في Safari أو استخدم ميكروفون لوحة المفاتيح'
        : 'التعرف متاح في المتصفح — التجربة على جهازك هي الحكم' };
  }

  const api = { normalize, parseAmount, parsePrice, parseVoiceTx, detectType, support, chooseAlternative };
  root.YawmiyaVoice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
