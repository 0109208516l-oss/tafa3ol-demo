// ==========================================
//  sim.js — المحاكاة كلها هنا.
//  سيرفر وهمي، حسابات وهمية، مفيش أي نت.
// ==========================================

//#block config
// كل أرقام التجربة في مكان واحد.
var CONFIG = {
  accounts: 8,         // عدد الحسابات
  tasks: 80,           // مهام الطابور
  safePerMinute: 6,    // الحد في الدقيقة
  safeEveryTicks: 10,  // المؤدب: كل 10 ث
  greedyEveryTicks: 3, // الجريء: كل 3 ث
  warnRisk: 7,         // بداية المراقبة
  lockRisk: 12,        // القفل
  riskPerAction: 1,    // خطر كل عملية
  riskOverLimit: 4,    // خطر التعدي
  idleDecay: 0.1       // نقصان الخطر
};

//#block account
// الحساب: حالة + خطر + عدادات.
function makeAccount(id) {
  return {
    id: id,
    name: 'حساب ' + id,
    state: 'ok',       // ok / watch / locked
    risk: 0,           // الخطر الحالي
    actions: 0,        // إجمالي العمليات
    minuteActions: 0,  // عمليات الدقيقة
    minute: 0,
    lastActionTick: -99,
    likesDone: 0       // لايكاته
  };
}

//#block queue
// الطابور: المهام المستنية.
function makeQueue(count) {
  var q = [];
  for (var i = 1; i <= count; i++) {
    q.push({ id: i, kind: 'like' });
  }
  return q;
}

//#block create
// المصنع: بيجهز المحاكاة.
function createSim(options) {
  var C = {};
  for (var k in CONFIG) C[k] = CONFIG[k];
  if (options) for (var o in options) C[o] = options[o];
  var sim = { config: C, state: null };

  //#block reset
  // بداية جديدة من الصفر.
  sim.reset = function (mode) {
    var s = {
      mode: mode || 'safe',
      tick: 0,      // الثواني الوهمية
      likes: 0,     // لايكات المنشور
      removed: 0,   // اللي اتشال
      queue: makeQueue(C.tasks),
      accounts: [],
      log: [],
      history: [],
      finished: false,
      purged: false
    };
    for (var a = 1; a <= C.accounts; a++) {
      s.accounts.push(makeAccount(a));
    }
    sim.state = s;
    logLine(s, 'بدأنا: ' + C.accounts + ' حسابات و' +
      C.tasks + ' مهمة.', 'info');
    return s;
  };

  //#block step
  // ثانية واحدة: الموزّع بيدي شغل.
  sim.step = function () {
    var s = sim.state;
    if (!s || s.finished) return s;
    s.tick++;
    var minute = Math.floor(s.tick / 60);

    s.accounts.forEach(function (acc) {
      if (acc.minute !== minute) {
        acc.minute = minute;
        acc.minuteActions = 0;
      }
      if (acc.state === 'locked') return;

      var every = s.mode === 'greedy'
        ? C.greedyEveryTicks : C.safeEveryTicks;
      var idle = s.tick - acc.lastActionTick;

      if (idle < every) {
        acc.risk = Math.max(0, acc.risk - C.idleDecay);
        return;
      }
      if (s.queue.length === 0) return;
      deliver(s, acc, s.queue.shift());
    });

    s.history.push({ t: s.tick, likes: s.likes });

    var alive = countAlive(s);
    if (s.queue.length === 0) {
      s.finished = true;
      logLine(s, 'الطابور خلص. الحسابات: ' +
        alive + ' من ' + C.accounts + '.', 'info');
    } else if (alive === 0) {
      s.finished = true;
      logLine(s, 'كل الحسابات اتقفلت، وفيه ' +
        s.queue.length + ' مهمة واقفة.', 'bad');
    }
    return s;
  };

  //#block deliver
  // تنفيذ مهمة + حساب الخطر.
  function deliver(s, acc, task) {
    acc.actions++;
    acc.minuteActions++;
    acc.lastActionTick = s.tick;
    acc.likesDone++;
    s.likes++;

    logLine(s, acc.name + ' عمل لايك — الرقم ' +
      s.likes + '.', 'ok');

    var over = acc.minuteActions > C.safePerMinute;
    acc.risk += C.riskPerAction + (over ? C.riskOverLimit : 0);

    if (over && acc.minuteActions === C.safePerMinute + 1) {
      logLine(s, acc.name + ' عدّى الحد: ' +
        acc.minuteActions + ' في الدقيقة.', 'warn');
    }
    if (acc.risk >= C.lockRisk && acc.state !== 'locked') {
      acc.state = 'locked';
      logLine(s, acc.name + ' اتقفل.', 'bad');
    } else if (acc.risk >= C.warnRisk && acc.state === 'ok') {
      acc.state = 'watch';
      logLine(s, acc.name + ' تحت المراقبة.', 'warn');
    }
  }

  //#block purge
  // المسح: شيل لايكات المشبوهين.
  sim.purge = function () {
    var s = sim.state;
    if (!s || s.purged) return s;
    var removed = 0;
    s.accounts.forEach(function (acc) {
      if (acc.state === 'locked') {
        removed += acc.likesDone;
      } else if (acc.state === 'watch') {
        removed += Math.round(acc.likesDone * 0.5);
      }
    });
    s.likes = Math.max(0, s.likes - removed);
    s.removed = removed;
    s.purged = true;
    s.history.push({ t: s.tick, likes: s.likes });
    if (removed > 0) {
      logLine(s, 'فيسبوك شال ' + removed +
        ' لايك. الرقم نزل.', 'bad');
    } else {
      logLine(s, 'مفيش حاجة مشبوهة. الرقم فضل.', 'info');
    }
    return s;
  };

  //#block runall
  // للاختبار: نجري التجربة كلها.
  sim.runToEnd = function (mode, limit) {
    sim.reset(mode);
    var max = limit || 5000;
    while (!sim.state.finished && sim.state.tick < max) {
      sim.step();
    }
    sim.purge();
    return sim.state;
  };

  return sim;
}

function countAlive(s) {
  return s.accounts.filter(function (a) {
    return a.state !== 'locked';
  }).length;
}

function logLine(s, text, kind) {
  s.log.push({ t: s.tick, text: text, kind: kind || 'info' });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createSim: createSim, CONFIG: CONFIG };
} else {
  window.Sim = { createSim: createSim, CONFIG: CONFIG };
}
