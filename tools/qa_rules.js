#!/usr/bin/env node
/* فحص جودة بيانات التجويد: يشغّل محرك السياق على كل موضع ويبلّغ عن المواضع التي لا يطابق نصُّها شرط الحكم.
   node tools/qa_rules.js                      # كل السور (data/tajweed_db)
   node tools/qa_rules.js --dir data/tajweed_db --surah 2
   node tools/qa_rules.js --json qa_report.json   # يكتب قائمة المواضع المشكوك فيها
   النتيجة «يطابق» = أي حرف من نطاق الحكم يحقق شرطه. الأحكام العامة (بدون شرط قابل للفحص) تُعدّ منفصلة. */
const fs = require('fs'), path = require('path');
const T = require('../js/context.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'data/tajweed_db'), only = arg('surah'), outJson = arg('json');
const J = JSON.parse(fs.readFileSync('data/rules.json', 'utf8')), R = Object.fromEntries(J.rules.map(r => [r.code, r]));
const text = {};
for (const l of fs.readFileSync('data/quran-uthmani-min.txt', 'utf8').split('\n')) {
  const p = l.split('|'); if (p.length < 3 || !/^\d+$/.test(p[0])) continue;
  let w = p.slice(2).join('|').trim().split(/\s+/).filter(Boolean);
  if (p[1] === '1' && p[0] !== '1' && p[0] !== '9') w = w.slice(4);        // حذف البسملة
  text[p[0] + ':' + p[1]] = w;
}
const stat = {}, bad = [], shifts = { '-1': 0, '-2': 0, '1': 0, none: 0 }; let unknown = 0, missing = 0;
const files = fs.readdirSync(dir).filter(f => /^surah_\d+\.json$/.test(f)).filter(f => !only || f === `surah_${only}.json`);
for (const f of files) {
  const s = f.match(/\d+/)[0], db = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const [key, list] of Object.entries(db)) {
    const [ks, a, wn] = key.split(':'); const words = text[`${s}:${a}`];
    if (ks !== s || !words || !words[wn - 1]) { missing++; continue; }
    for (const o of list) {
      let code = o.type in J.legacy_aliases ? J.legacy_aliases[o.type] : o.type; if (!code) continue;
      const rule = R[code]; if (!rule) { unknown++; continue; }
      const st = stat[code] ??= { n: 0, ok: 0, generic: 0 };
      const run = d => o.chars.map(i => T.explain(rule, words, wn - 1, Math.max(0, i + d)).ok);
      const base = run(0);
      if (base.every(x => x === null)) { st.generic++; continue; }
      st.n++;
      if (base.some(x => x === true)) { st.ok++; continue; }
      const fix = [-1, -2, 1].find(d => run(d).some(x => x === true));
      shifts[fix === undefined ? 'none' : fix]++;
      bad.push({ key, rule: code, word: words[wn - 1], chars: o.chars, shiftFix: fix ?? null });
    }
  }
}
const rows = Object.entries(stat).sort((a, b) => b[1].n - a[1].n);
console.log('الحكم'.padEnd(26) + 'مفحوص'.padStart(8) + 'يطابق%'.padStart(9) + '  عام(غير مفحوص)');
for (const [c, s] of rows) console.log(c.padEnd(26) + String(s.n).padStart(8) + (s.n ? (100 * s.ok / s.n).toFixed(1) : '-').padStart(9) + '  ' + s.generic);
const N = rows.reduce((a, [, s]) => a + s.n, 0), K = rows.reduce((a, [, s]) => a + s.ok, 0);
console.log(`\nالإجمالي المفحوص: ${N} | يطابق: ${K} (${(100 * K / N).toFixed(1)}%) | مشكوك فيه: ${bad.length}`);
console.log('من المشكوك فيه، يُصلحه إزاحة الفهرس:', JSON.stringify(shifts), '| مفاتيح بسورة/آية/كلمة غير موجودة في النص:', missing, '| أحكام غير معرّفة:', unknown);
if (outJson) { fs.writeFileSync(outJson, JSON.stringify(bad, null, 1)); console.log('كُتب', outJson); }
