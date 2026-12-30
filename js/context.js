/* محرك سياق التجويد: يستنتج «لماذا انطبق هذا الحكم هنا؟» من النص نفسه + بيانات data/rules.json
   يعمل في المتصفح (window.TajweedContext) وفي Node (require). لا يحتاج أي بيانات إضافية مع كل موضع. */
(function (root) {
  'use strict';
  const MARK = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const FATHA = '\u064E', DAMMA = '\u064F', KASRA = '\u0650', SHADDA = '\u0651', DAGGER = '\u0670';
  const TAN = ['\u064B', '\u064C', '\u064D'];
  const VNAME = { [FATHA]: 'فتحة', [DAMMA]: 'ضمة', [KASRA]: 'كسرة', '\u064B': 'تنوين فتح', '\u064C': 'تنوين ضم', '\u064D': 'تنوين كسر' };
  const HAMZA = 'ءأإؤئ', MADDCH = 'اويى';

  // «وحدة» = حرف أساسي + علاماته. info() يصف الوحدة التي تبدأ عند الفهرس b
  function info(chars, b) {
    let j = b + 1; const marks = []; while (j < chars.length && MARK.test(chars[j])) marks.push(chars[j++]);
    const vowel = marks.find(m => m === FATHA || m === DAMMA || m === KASRA) || null;
    return { ch: chars[b], marks, vowel, shadda: marks.includes(SHADDA), tan: marks.find(m => TAN.includes(m)) || null, dagger: marks.includes(DAGGER), end: j };
  }
  const baseIndex = (chars, i) => { i = Math.max(0, Math.min(i, chars.length - 1)); while (i > 0 && MARK.test(chars[i])) i--; return i; };
  function units(chars) { const u = []; for (let i = 0; i < chars.length; i++) if (!MARK.test(chars[i])) u.push(Object.assign(info(chars, i), { b: i })); return u; }
  function nextLetter(words, wi, chars, L) {   // الحرف التالي: في نفس الكلمة أو أول حرف في الكلمة التالية
    if (L.end < chars.length) {
      const n = Object.assign(info(chars, L.end), { where: 'in', wi, b: L.end });
      if (!(L.tan === '\u064B' && 'اى'.includes(n.ch) && n.end >= chars.length)) return n;   // ألف تنوين الفتح لا تُحسب حرفاً تالياً
    }
    if (wi + 1 < words.length) { const c = Array.from(words[wi + 1]); if (c.length) return Object.assign(info(c, 0), { where: 'next', wi: wi + 1, b: 0 }); }
    return null;
  }
  function prevLetter(words, wi, chars, b) {   // الحرف السابق (داخل الكلمة، وإلا آخر حرف في الكلمة السابقة)
    let j = b - 1; while (j >= 0 && MARK.test(chars[j])) j--;
    if (j >= 0) { const L = info(chars, j); L.b = j; L.where = 'in'; return L; }
    if (wi > 0) { const c = Array.from(words[wi - 1]), us = units(c); if (us.length) return Object.assign(us[us.length - 1], { where: 'prevWord' }); }
    return null;
  }
  const where = n => !n ? '' : n.where === 'in' ? 'في نفس الكلمة' : 'في الكلمة التالية';
  const vname = L => L && (L.vowel ? VNAME[L.vowel] : L.tan ? VNAME[L.tan] : null);

  // ---- معرّفات الأسرة: كل دالة تعيد { ok, slots, hl } ----
  const FAM = {
    noon(P, c) {
      const L = c.L, n = c.nxt, sak = L.ch === 'ن' && !L.vowel && !L.shadda;
      const src = L.tan ? `تنوين على «${L.ch}»` : sak ? 'نون ساكنة «ن»' : `«${L.ch}»`;
      return { ok: !!(L.tan || sak) && !!n && P.next.includes(n.ch) && (!P.where || n.where === P.where), slots: { src, next: n ? n.ch : '', where: where(n) }, hl: [c.b] };
    },
    mim(P, c) {
      const L = c.L, n = c.nxt, sak = L.ch === 'م' && !L.vowel && !L.shadda;
      const good = !!n && (P.next ? P.next.includes(n.ch) : !P.not.includes(n.ch));
      return { ok: sak && good, slots: { next: n ? n.ch : '', where: where(n), letter: 'م' }, hl: [c.b] };
    },
    shadda(P, c) { return { ok: P.letters.includes(c.L.ch) && c.L.shadda, slots: { letter: c.L.ch }, hl: [c.b] }; },
    qalq(P, c) {
      const L = c.L, inSet = 'قطبجد'.includes(L.ch), atEnd = !c.nxt || c.nxt.where !== 'in', sak = !L.vowel && !L.tan;
      const ok = !inSet ? false : P.pos === 'mid' ? sak && !atEnd : P.pos === 'end' ? atEnd : P.pos === 'endshadda' ? atEnd && L.shadda : (sak || L.shadda || atEnd);
      return { ok, slots: { letter: L.ch }, hl: [c.b] };
    },
    madd(P, c) {
      const L = c.L, p = c.prv, n = c.nxt; let letter = null, prev = null, valid = false;
      if (c.cch === DAGGER || (c.cch !== undefined && MARK.test(c.cch) && L.dagger)) { valid = L.vowel === FATHA || !L.vowel; letter = 'ٰ (ألف خنجرية)'; prev = `فتحة «${L.ch}»`; }
      else if (MADDCH.includes(L.ch) && !L.vowel && !L.shadda) {
        const want = L.ch === 'ا' ? FATHA : L.ch === 'و' ? DAMMA : KASRA, pv = p && p.vowel;
        // النص المختصر يحذف حركة ما قبل حرف المد (مقدَّرة)، فغيابها يُقبل، ووجود حركة مخالفة (مثل الفتحة قبل الواو) = ليّن لا مد
        valid = !!p && (pv === want || (!pv && !p.tan)); letter = L.ch; prev = p ? `${VNAME[want]} «${p.ch}»` : '';
      }
      const hn = !!n && HAMZA.includes(n.ch);
      const kind = P.kind === 'tabiee' ? valid && !(hn && n.where === 'in') : P.kind === 'muttasil' ? valid && hn && n.where === 'in' : valid && hn && n.where === 'next';
      return { ok: kind, slots: { letter: letter || L.ch, prev: prev || '', next: n ? n.ch : '' }, hl: [c.b] };
    },
    silah(P, c) {
      const L = c.L, n = c.nxt, p = c.prv, v = L.vowel === DAMMA || L.vowel === KASRA ? L.vowel : null;
      const hn = !!n && HAMZA.includes(n.ch), moving = !!p && !!(p.vowel || p.tan);
      return { ok: L.ch === 'ه' && !!v && moving && !!n && (P.hamza ? hn && n.where === 'next' : !hn), slots: { letter: L.ch, vowel: v ? VNAME[v] : '', next: n ? n.ch : '' }, hl: [c.b] };
    },
    ra(P, c) {
      const L = c.L, p = c.prv; let st = null, desc = '';
      if (L.ch === 'ر') {
        if (L.vowel) { st = L.vowel === KASRA ? 'tarqeeq' : 'tafkheem'; desc = L.vowel === FATHA ? 'مفتوحة' : L.vowel === DAMMA ? 'مضمومة' : 'مكسورة'; }
        else if (p && p.vowel) { st = p.vowel === KASRA ? 'tarqeeq' : 'tafkheem'; desc = `ساكنة وقبلها ${VNAME[p.vowel]}`; }
        else desc = 'ساكنة';
      }
      return { ok: L.ch === 'ر' && st === P.state, slots: { rdesc: desc }, hl: [c.b] };
    },
    lam(P, c) {   // لام لفظ الجلالة: ا ل ل ه — الحكم بحسب ما قبل الألف
      const us = units(Array.from(c.words[c.wi])), k = us.findIndex((u, i) => u.ch === 'ل' && us[i + 1] && us[i + 1].ch === 'ل' && i > 0 && 'اٱ'.includes(us[i - 1].ch));
      if (k < 0) return { ok: false, slots: { prev: '' }, hl: [c.b] };
      const before = k - 2 >= 0 ? us[k - 2] : (c.wi > 0 ? (() => { const u = units(Array.from(c.words[c.wi - 1])); return u[u.length - 1]; })() : null);
      const v = before && (before.vowel || before.tan), name = v ? (VNAME[v] || VNAME[before.tan]) : null;
      const st = !before ? 'tafkheem' : (v === KASRA || before.tan === '\u064D') ? 'tarqeeq' : 'tafkheem';
      return { ok: c.L.ch === 'ل' && st === P.state, slots: { prev: before ? `وقبلها ${name || 'حرف ساكن'}` : 'في ابتداء الكلام' }, hl: [us[k + 1].b] };
    },
    letters(P, c) { return { ok: P.letters.includes(c.L.ch), slots: { letter: c.L.ch }, hl: [c.b] }; },
    generic(P, c) { return { ok: null, slots: { letter: c.L.ch }, hl: [c.b] }; }
  };

  /* explain(rule, words, wi, ci): rule = عنصر من rules.json، words = كلمات الآية، wi = رقم الكلمة (من 0)، ci = فهرس الحرف في الكلمة
     يعيد { ok: true|false|null, text, hl:[فهارس الحروف في الكلمة الحالية] }   (ok=null: لا يوجد شرط يمكن فحصه) */
  function explain(rule, words, wi, ci) {
    const chars = Array.from(words[wi] || ''); if (!chars.length) return { ok: false, text: '', hl: [] };
    const b = baseIndex(chars, ci), L = info(chars, b);
    const c = { words, wi, chars, b, cch: chars[Math.max(0, Math.min(ci, chars.length - 1))], L, nxt: nextLetter(words, wi, chars, L), prv: prevLetter(words, wi, chars, b) };
    const r = (FAM[rule.family] || FAM.generic)(rule.params || {}, c);
    const text = (rule.explain || '«{letter}»').replace(/\{(\w+)\}/g, (m, k) => (r.slots[k] != null ? r.slots[k] : '')).replace(/\s+/g, ' ').replace(/\s+([،.])/g, '$1').trim();
    return { ok: r.ok, text, hl: r.hl };
  }
  const api = { explain, units, baseIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TajweedContext = api;
})(typeof window !== 'undefined' ? window : globalThis);
