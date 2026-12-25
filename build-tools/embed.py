#!/usr/bin/env python3
# ياخد الكود الحقيقي من sim.js ويقسّمه بلوكات، ويكتب assets/code-embed.js
import json, re, os, io

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'assets', 'sim.js')
OUT = os.path.join(ROOT, 'assets', 'code-embed.js')

BLOCKS = [
    ("config", "الإعدادات",
     "كل أرقام التجربة في مكان واحد: عدد الحسابات، وطول الطابور، والحد المسموح في الدقيقة، وأرقام الخطر. عشان تقدر تغيّر التجربة كلها من سطر واحد."),
    ("account", "الحساب الوهمي",
     "كل حساب عنده حالة (سليم / تحت المراقبة / مقفول)، ورقم «خطر»، وعدّاد للعمليات. رقم الخطر هو اللي فيسبوك شايفه — مش انت."),
    ("queue", "الطابور",
     "الطابور هو لستة الشغل: 80 مهمة مستنية. السيرفر بياخد من أول اللستة ويدي للحساب. اللي بيخلص بسرعة بيخلص الطابور، واللي بيموت بدري بيسيب الطابور واقف."),
    ("create", "تجهيز المحاكاة",
     "بيمسح كل حاجة ويبدأ من الأول بنفس الأرقام بالظبط، عشان تقدر تعيد التجربة وتشوف نفس النتيجة كل مرة."),
    ("reset", "بداية جديدة",
     "بترجّع كل حاجة لأولها: طابور كامل، حسابات سليمة، ولايكات صفر. من غير السطور دي، التجربة التانية هتبدأ من نص التجربة الأولى."),
    ("step", "الموزّع — ثانية واحدة",
     "ده قلب السيرفر. كل ثانية بيبص على كل حساب: مسموح له يشتغل ولا لسه؟ المؤدب بيستنى 10 ثواني بين كل عملية، والجريء كل 3 ثواني."),
    ("deliver", "تنفيذ المهمة والخطر",
     "لما الحساب يعمل لايك، الرقم بيزيد 1 والخطر بيزيد 1. بس لو عدّى الحد في الدقيقة، الخطر بيزيد 4. ولما الخطر يوصل حد معين، الحساب يتقفل."),
    ("purge", "المسح",
     "ده اللي بيمسح الفرق في الآخر: فيسبوك بيشيل اللايكات اللي جاية من حسابات مقفولة، ونص اللي جاية من حسابات تحت المراقبة."),
    ("runall", "التجربة كلها في سطر",
     "دالة صغيرة بتجري التجربة كلها من غير شاشة. استخدمتها أنا عشان أتأكد إن النتيجة ثابتة كل مرة قبل ما أوصّلها لك."),
]

def dedent(body):
    lines = body.strip('\n').split('\n')
    widths = [len(l) - len(l.lstrip(' ')) for l in lines if l.strip()]
    cut = min(widths) if widths else 0
    return '\n'.join(l[cut:] if l.strip() else '' for l in lines)


text = io.open(SRC, encoding='utf-8').read()
parts = re.split(r'^\s*//#block\s+(\w+)\s*$', text, flags=re.M)
# parts[0] = header before first marker, then (id, body) pairs
found = {}
for i in range(1, len(parts), 2):
    bid, body = parts[i], parts[i + 1]
    found[bid] = dedent(body)

out = []
for bid, title, why in BLOCKS:
    if bid not in found:
        raise SystemExit('missing block in sim.js: ' + bid)
    out.append({"id": bid, "title": title, "why": why, "code": found[bid]})

js = "/* ملف مولّد من sim.js — مفيش فيه كود جديد، ده نفس الكود اللي شغال. */\nwindow.CODE_BLOCKS = " + json.dumps(out, ensure_ascii=False, indent=1) + ";\n"
io.open(OUT, 'w', encoding='utf-8').write(js)
print('blocks:', len(out), 'bytes:', len(js.encode('utf-8')))
