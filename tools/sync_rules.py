#!/usr/bin/env python3
"""يزامن الجداول المضمّنة في convert.html مع المصدر المركزي data/rules.json
(RULE_CODE: الاسم المعتمد ← الكود، ALIAS: أسماء الداتا القديمة، KNOWN: الأكواد المعروفة).

  python tools/sync_rules.py                 # يحدّث convert.html في المجلد الحالي
  python tools/sync_rules.py path/convert.html
"""
import json, pathlib, re, sys

def main():
    target = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'convert.html')
    J = json.load(open('data/rules.json', encoding='utf-8'))
    code = {n: r['code'] for r in J['rules'] for n in r.get('names', [])}
    legacy = [r['code'] for r in J['rules'] if r.get('legacy_only')]
    dumps = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    h = target.read_text(encoding='utf-8'); before = h
    subs = [
        (r'const RULE_CODE=\{.*?\};', 'const RULE_CODE=' + dumps(code) + ';'),
        (r'const KNOWN=new Set\(\[.*?\]\);', 'const KNOWN=new Set([...Object.values(RULE_CODE),' + ','.join(f"'{c}'" for c in legacy) + ']);'),
        (r'const ALIAS=\{.*?\};', 'const ALIAS=' + dumps(J['legacy_aliases']) + ';'),
    ]
    for pat, new in subs:
        if not re.search(pat, h): sys.exit(f'لم أجد السطر المطلوب في {target}: {pat}')
        h = re.sub(pat, lambda m: new, h, count=1)
    target.write_text(h, encoding='utf-8')
    print(f'تم تحديث {target}: {len(code)} اسماً معتمداً، {len(J["legacy_aliases"])} اسماً قديماً', '(لا تغيير)' if h == before else '')

if __name__ == '__main__': main()
