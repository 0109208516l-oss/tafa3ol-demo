/* ملف مولّد من sim.js — مفيش فيه كود جديد، ده نفس الكود اللي شغال. */
window.CODE_BLOCKS = [
 {
  "id": "config",
  "title": "الإعدادات",
  "why": "كل أرقام التجربة في مكان واحد: عدد الحسابات، وطول الطابور، والحد المسموح في الدقيقة، وأرقام الخطر. عشان تقدر تغيّر التجربة كلها من سطر واحد.",
  "code": "// كل أرقام التجربة في مكان واحد.\nvar CONFIG = {\n  accounts: 8,         // عدد الحسابات\n  tasks: 80,           // مهام الطابور\n  safePerMinute: 6,    // الحد في الدقيقة\n  safeEveryTicks: 10,  // المؤدب: كل 10 ث\n  greedyEveryTicks: 3, // الجريء: كل 3 ث\n  warnRisk: 7,         // بداية المراقبة\n  lockRisk: 12,        // القفل\n  riskPerAction: 1,    // خطر كل عملية\n  riskOverLimit: 4,    // خطر التعدي\n  idleDecay: 0.1       // نقصان الخطر\n};"
 },
 {
  "id": "account",
  "title": "الحساب الوهمي",
  "why": "كل حساب عنده حالة (سليم / تحت المراقبة / مقفول)، ورقم «خطر»، وعدّاد للعمليات. رقم الخطر هو اللي فيسبوك شايفه — مش انت.",
  "code": "// الحساب: حالة + خطر + عدادات.\nfunction makeAccount(id) {\n  return {\n    id: id,\n    name: 'حساب ' + id,\n    state: 'ok',       // ok / watch / locked\n    risk: 0,           // الخطر الحالي\n    actions: 0,        // إجمالي العمليات\n    minuteActions: 0,  // عمليات الدقيقة\n    minute: 0,\n    lastActionTick: -99,\n    likesDone: 0       // لايكاته\n  };\n}"
 },
 {
  "id": "queue",
  "title": "الطابور",
  "why": "الطابور هو لستة الشغل: 80 مهمة مستنية. السيرفر بياخد من أول اللستة ويدي للحساب. اللي بيخلص بسرعة بيخلص الطابور، واللي بيموت بدري بيسيب الطابور واقف.",
  "code": "// الطابور: المهام المستنية.\nfunction makeQueue(count) {\n  var q = [];\n  for (var i = 1; i <= count; i++) {\n    q.push({ id: i, kind: 'like' });\n  }\n  return q;\n}"
 },
 {
  "id": "create",
  "title": "تجهيز المحاكاة",
  "why": "بيمسح كل حاجة ويبدأ من الأول بنفس الأرقام بالظبط، عشان تقدر تعيد التجربة وتشوف نفس النتيجة كل مرة.",
  "code": "// المصنع: بيجهز المحاكاة.\nfunction createSim(options) {\n  var C = {};\n  for (var k in CONFIG) C[k] = CONFIG[k];\n  if (options) for (var o in options) C[o] = options[o];\n  var sim = { config: C, state: null };"
 },
 {
  "id": "reset",
  "title": "بداية جديدة",
  "why": "بترجّع كل حاجة لأولها: طابور كامل، حسابات سليمة، ولايكات صفر. من غير السطور دي، التجربة التانية هتبدأ من نص التجربة الأولى.",
  "code": "// بداية جديدة من الصفر.\nsim.reset = function (mode) {\n  var s = {\n    mode: mode || 'safe',\n    tick: 0,      // الثواني الوهمية\n    likes: 0,     // لايكات المنشور\n    removed: 0,   // اللي اتشال\n    queue: makeQueue(C.tasks),\n    accounts: [],\n    log: [],\n    history: [],\n    finished: false,\n    purged: false\n  };\n  for (var a = 1; a <= C.accounts; a++) {\n    s.accounts.push(makeAccount(a));\n  }\n  sim.state = s;\n  logLine(s, 'بدأنا: ' + C.accounts + ' حسابات و' +\n    C.tasks + ' مهمة.', 'info');\n  return s;\n};"
 },
 {
  "id": "step",
  "title": "الموزّع — ثانية واحدة",
  "why": "ده قلب السيرفر. كل ثانية بيبص على كل حساب: مسموح له يشتغل ولا لسه؟ المؤدب بيستنى 10 ثواني بين كل عملية، والجريء كل 3 ثواني.",
  "code": "// ثانية واحدة: الموزّع بيدي شغل.\nsim.step = function () {\n  var s = sim.state;\n  if (!s || s.finished) return s;\n  s.tick++;\n  var minute = Math.floor(s.tick / 60);\n\n  s.accounts.forEach(function (acc) {\n    if (acc.minute !== minute) {\n      acc.minute = minute;\n      acc.minuteActions = 0;\n    }\n    if (acc.state === 'locked') return;\n\n    var every = s.mode === 'greedy'\n      ? C.greedyEveryTicks : C.safeEveryTicks;\n    var idle = s.tick - acc.lastActionTick;\n\n    if (idle < every) {\n      acc.risk = Math.max(0, acc.risk - C.idleDecay);\n      return;\n    }\n    if (s.queue.length === 0) return;\n    deliver(s, acc, s.queue.shift());\n  });\n\n  s.history.push({ t: s.tick, likes: s.likes });\n\n  var alive = countAlive(s);\n  if (s.queue.length === 0) {\n    s.finished = true;\n    logLine(s, 'الطابور خلص. الحسابات: ' +\n      alive + ' من ' + C.accounts + '.', 'info');\n  } else if (alive === 0) {\n    s.finished = true;\n    logLine(s, 'كل الحسابات اتقفلت، وفيه ' +\n      s.queue.length + ' مهمة واقفة.', 'bad');\n  }\n  return s;\n};"
 },
 {
  "id": "deliver",
  "title": "تنفيذ المهمة والخطر",
  "why": "لما الحساب يعمل لايك، الرقم بيزيد 1 والخطر بيزيد 1. بس لو عدّى الحد في الدقيقة، الخطر بيزيد 4. ولما الخطر يوصل حد معين، الحساب يتقفل.",
  "code": "// تنفيذ مهمة + حساب الخطر.\nfunction deliver(s, acc, task) {\n  acc.actions++;\n  acc.minuteActions++;\n  acc.lastActionTick = s.tick;\n  acc.likesDone++;\n  s.likes++;\n\n  logLine(s, acc.name + ' عمل لايك — الرقم ' +\n    s.likes + '.', 'ok');\n\n  var over = acc.minuteActions > C.safePerMinute;\n  acc.risk += C.riskPerAction + (over ? C.riskOverLimit : 0);\n\n  if (over && acc.minuteActions === C.safePerMinute + 1) {\n    logLine(s, acc.name + ' عدّى الحد: ' +\n      acc.minuteActions + ' في الدقيقة.', 'warn');\n  }\n  if (acc.risk >= C.lockRisk && acc.state !== 'locked') {\n    acc.state = 'locked';\n    logLine(s, acc.name + ' اتقفل.', 'bad');\n  } else if (acc.risk >= C.warnRisk && acc.state === 'ok') {\n    acc.state = 'watch';\n    logLine(s, acc.name + ' تحت المراقبة.', 'warn');\n  }\n}"
 },
 {
  "id": "purge",
  "title": "المسح",
  "why": "ده اللي بيمسح الفرق في الآخر: فيسبوك بيشيل اللايكات اللي جاية من حسابات مقفولة، ونص اللي جاية من حسابات تحت المراقبة.",
  "code": "// المسح: شيل لايكات المشبوهين.\nsim.purge = function () {\n  var s = sim.state;\n  if (!s || s.purged) return s;\n  var removed = 0;\n  s.accounts.forEach(function (acc) {\n    if (acc.state === 'locked') {\n      removed += acc.likesDone;\n    } else if (acc.state === 'watch') {\n      removed += Math.round(acc.likesDone * 0.5);\n    }\n  });\n  s.likes = Math.max(0, s.likes - removed);\n  s.removed = removed;\n  s.purged = true;\n  s.history.push({ t: s.tick, likes: s.likes });\n  if (removed > 0) {\n    logLine(s, 'فيسبوك شال ' + removed +\n      ' لايك. الرقم نزل.', 'bad');\n  } else {\n    logLine(s, 'مفيش حاجة مشبوهة. الرقم فضل.', 'info');\n  }\n  return s;\n};"
 },
 {
  "id": "runall",
  "title": "التجربة كلها في سطر",
  "why": "دالة صغيرة بتجري التجربة كلها من غير شاشة. استخدمتها أنا عشان أتأكد إن النتيجة ثابتة كل مرة قبل ما أوصّلها لك.",
  "code": "  // للاختبار: نجري التجربة كلها.\n  sim.runToEnd = function (mode, limit) {\n    sim.reset(mode);\n    var max = limit || 5000;\n    while (!sim.state.finished && sim.state.tick < max) {\n      sim.step();\n    }\n    sim.purge();\n    return sim.state;\n  };\n\n  return sim;\n}\n\nfunction countAlive(s) {\n  return s.accounts.filter(function (a) {\n    return a.state !== 'locked';\n  }).length;\n}\n\nfunction logLine(s, text, kind) {\n  s.log.push({ t: s.tick, text: text, kind: kind || 'info' });\n}\n\nif (typeof module !== 'undefined' && module.exports) {\n  module.exports = { createSim: createSim, CONFIG: CONFIG };\n} else {\n  window.Sim = { createSim: createSim, CONFIG: CONFIG };\n}"
 }
];
