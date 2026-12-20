'use strict';
/* إدخال صوتي عربي مصري ليومية الشال — النسخة 17.
   المبدأ: الصوت يملأ الخانات بعد معاينة واعتماد، ولا يحفظ حركة أبدًا بنفسه.
   الكتابة بديل دائم، وميكروفون لوحة مفاتيح iOS شغال في خانة البيان دائمًا.
   الدعم بصراحة: SpeechRecognition في Safari كتبويب (14.5+)، وفي وضع
   الشاشة الرئيسية (standalone PWA) غالبًا معطّل على iOS — نفحص ونقول،
   ولا ندّعي أنه شغال إلا بتجربة جهاز محمد. */
(function (root) {
  const normalize = s => String(s ?? '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[,،]/g, ' ')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const ONES = { 'واحد':1,'واحده':1,'اتنين':2,'اثنين':2,'تلاته':3,'ثلاثه':3,'اربعه':4,'خمسه':5,
    'سته':6,'سبعه':7,'تمانيه':8,'ثمانيه':8,'تسعه':9,'عشره':10,'حداشر':11,'اتناشر':12,
    'تلتاشر':13,'اربعتاشر':14,'خمستاشر':15,'ستاشر':16,'سبعتاشر':17,'تمنتاشر':18,'تسعتاشر':19 };
  const TENS = { 'عشرين':20,'تلاتين':30,'ثلاثين':30,'اربعين':40,'خمسين':50,'ستين':60,
    'سبعين':70,'تمانين':80,'ثمانين':80,'تسعين':90 };
  const HUNDREDS = { 'ميه':100,'مايه':100,'ميتين':200,'متين':200,'تلتميه':300,
    'ثلاثميه':300,'ربعميه':400,'اربعمية':400,'خمسميه':500,'خمسوميه':500,
    'ستميه':600,'سبعميه':700,'تمنميه':800,'ثمنميه':800,'تسعميه':900 };
  const SCALES = { 'الف':1000,'الفين':2000,'الاف':1000,
    'مليون':1000000,'مليونين':2000000,'ملايين':1000000 };

  /* قيمة كلمة عددية واحدة أو null. «ونص/وربع» كسور على المية/الألف اللي قبلها. */
  function wordValue(w) {
    if (w in ONES) return { v: ONES[w], kind: 'small' };
    if (w in TENS) return { v: TENS[w], kind: 'small' };
    if (w in HUNDREDS) return { v: HUNDREDS[w], kind: 'hundred' };
    if (w in SCALES) return { v: SCALES[w], kind: 'scale' };
    if (/^\d+(\.\d+)?$/.test(w)) return { v: parseFloat(w), kind: 'digit' };
    return null;
  }

  /* استخراج المبلغ من جملة مصرية: أرقام أو كلمات مركبة بالواو.
     أمثلة: «خمسمية وخمسين» 550، «ألف ومتين» 1200، «تلاتة آلاف وخمسمية» 3500،
     «مية وخمسة وعشرين» 125، «ألف ونص» 1500، «خمسمية إلا ربع» لا تُحسب (تُترك للمراجعة). */
  function parseAmount(text) {
    const words = normalize(text).split(' ').filter(Boolean);
    let best = null;
    for (let i = 0; i < words.length; i++) {
      let total = 0, current = 0, used = 0, lastScale = 1, j = i, saw = false;
      while (j < words.length) {
        let w = words[j];
        const bare = w.replace(/^[وب]/, '');
        if (w.length > 1 && (wordValue(bare) || bare === 'نص' || bare === 'نصف' || bare === 'ربع')) w = bare;
        else if (w === 'و') { j++; continue; }
        if ((w === 'نص' || w === 'نصف') && saw) { current += lastScale / 2; used++; j++; continue; }
        if (w === 'ربع' && saw) { current += lastScale / 4; used++; j++; continue; }
        const val = wordValue(w);
        if (!val) break;
        saw = true; used++;
        if (val.kind === 'scale') {
          if (val.v === 2000 || val.v === 2000000) { total += val.v; lastScale = val.v / 2; }
          else { total += (current || 1) * val.v; lastScale = val.v; }
          current = 0;
        } else if (val.kind === 'hundred') { current += val.v; lastScale = 100; }
        else { current += val.v; if (val.kind === 'digit' && val.v >= 100) lastScale = val.v; }
        j++;
      }
      const amount = total + current;
      if (saw && amount > 0 && (!best || used > best.used))
        best = { amount: Math.round(amount * 100) / 100, from: i, to: j, used };
    }
    return best;
  }

  const SALE_WORDS = ['بيع','بعت','قبضت','قبض','مبيعات','زبون دفع','دفع الزبون'];
  const EXPENSE_WORDS = ['مصروف','صرفت','دفعت','اشتريت','شراء','دفعه','فطار','نقل'];
  function detectType(text) {
    const t = ' ' + normalize(text) + ' ';
    if (SALE_WORDS.some(w => t.includes(w))) return 'sale';
    if (EXPENSE_WORDS.some(w => t.includes(w))) return 'expense';
    return null;
  }

  /* البيان = الجملة بعد شيل عبارة المبلغ وكلمات النوع والعملة، بلا قصّ للمعنى */
  function parseVoiceTx(text) {
    const raw = String(text ?? '').trim();
    const found = parseAmount(raw);
    const words = normalize(raw).split(' ').filter(Boolean);
    let noteWords = words.slice();
    if (found) noteWords = words.slice(0, found.from).concat(words.slice(found.to));
    const drop = new Set(['بيع','بعت','قبضت','مصروف','صرفت','دفعت','اشتريت','جنيه','جنيها','ج','بمبلغ','مبلغ','قيمته','قيمتها']);
    const note = noteWords.filter(w => !drop.has(w.replace(/^و/, '')) && w !== 'و').join(' ').trim();
    return { amount: found ? found.amount : null, note, type: detectType(raw), heard: raw };
  }

  /* فحص دعم بصراحة: لا وعد قبل تجربة الجهاز */
  function support(win) {
    const w = win || root;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition || null;
    const standalone = !!(w.navigator && w.navigator.standalone) ||
      (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches);
    return { recognition: !!Rec, standalone,
      /* في standalone على iOS التعرف غالبًا معطّل رغم وجود الواجهة */
      likelyWorks: !!Rec && !standalone,
      reason: !Rec ? 'المتصفح ده ما بيدعمش التعرف على الصوت'
        : standalone ? 'وضع الشاشة الرئيسية على آيفون غالبًا يعطّل التعرف على الصوت — جرّب، ولو وقف افتح الرابط في Safari أو استخدم ميكروفون لوحة المفاتيح'
        : 'التعرف متاح في المتصفح — التجربة على جهازك هي الحكم' };
  }

  const api = { normalize, parseAmount, parseVoiceTx, detectType, support };
  root.YawmiyaVoice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
