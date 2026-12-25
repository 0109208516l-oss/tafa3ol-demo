/* واجهة التجربة: بتربط الشاشات بالمحاكاة اللي في sim.js */
(function () {
  'use strict';

  var TICK_MS = 300;                 // كل ثانية وهمية = 300 مللي ثانية حقيقية
  var sim = Sim.createSim();
  var timer = null;
  var purgeTimer = null;
  var speed = TICK_MS;
  var results = { greedy: null, safe: null };

  var el = function (id) { return document.getElementById(id); };

  /* ---------- الشاشات ---------- */
  function show(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    var target = el('screen-' + name);
    if (target) target.classList.add('active');
    var tabs = document.querySelectorAll('#tabs button');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('active', tabs[j].getAttribute('data-screen') === name);
    }
    document.querySelector('main').scrollTop = 0;
    window.scrollTo(0, 0);
    console.log('SCREEN ' + name);
    if (name === 'summary') renderCompare();
  }

  /* ---------- الوضع ---------- */
  function setMode(mode) {
    el('mode-safe').classList.toggle('active', mode === 'safe');
    el('mode-greedy').classList.toggle('active', mode === 'greedy');
    if (!timer) reset(mode);
  }
  function currentMode() {
    return el('mode-greedy').classList.contains('active') ? 'greedy' : 'safe';
  }

  /* ---------- التشغيل ---------- */
  function reset(mode) {
    stop();
    if (purgeTimer) { clearTimeout(purgeTimer); purgeTimer = null; }
    sim.reset(mode || currentMode());
    el('run-btn').textContent = 'شغّل';
    el('purge-note').style.display = 'none';
    render();
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    el('run-btn').textContent = 'شغّل';
  }

  function run() {
    if (timer) { stop(); return; }
    if (sim.state.finished) reset(currentMode());
    el('run-btn').textContent = 'وقّف';
    timer = setInterval(function () {
      sim.step();
      render();
      if (sim.state.finished) {
        stop();
        finish();
      }
    }, speed);
  }

  function finish() {
    var s = sim.state;
    var peak = 0;
    for (var i = 0; i < s.history.length; i++) peak = Math.max(peak, s.history[i].likes);
    var locked = 0;
    for (var j = 0; j < s.accounts.length; j++) if (s.accounts[j].state === 'locked') locked++;
    console.log('SIM_END mode=' + s.mode + ' peak=' + peak + ' likes=' + s.likes +
      ' locked=' + locked + ' queue=' + s.queue.length + ' ticks=' + s.tick);
    render();
    purgeTimer = setTimeout(function () {
      sim.purge();
      render();
      var st = sim.state;
      console.log('SIM_PURGE mode=' + st.mode + ' removed=' + st.removed + ' likes=' + st.likes);
      var note = el('purge-note');
      if (st.removed > 0) {
        note.textContent = 'فيسبوك شال ' + st.removed + ' لايك. الرقم نزل من ' +
          peak + (st.likes === 0 ? ' لصفر.' : ' لـ ' + st.likes + '.');
        note.style.display = 'block';
      } else {
        note.textContent = 'فيسبوك بص على الحسابات ومشى. الرقم فضل ' + st.likes + '.';
        note.style.background = '#0f2a1a'; note.style.borderColor = '#1f6f3f';
        note.style.color = '#7ee2a8'; note.style.display = 'block';
      }
      el('run-btn').textContent = 'شغّل تاني';
      results[st.mode] = {
        peak: peak, likes: st.likes, removed: st.removed,
        locked: locked, queue: st.queue.length, ticks: st.tick
      };
      renderCompare();
    }, 1200);
  }

  function runBoth() {
    stop();
    ['greedy', 'safe'].forEach(function (mode) {
      var s = sim.runToEnd(mode);
      var peak = 0;
      for (var i = 0; i < s.history.length; i++) peak = Math.max(peak, s.history[i].likes);
      var locked = 0;
      for (var j = 0; j < s.accounts.length; j++) if (s.accounts[j].state === 'locked') locked++;
      results[mode] = {
        peak: peak, likes: s.likes, removed: s.removed,
        locked: locked, queue: s.queue.length, ticks: s.tick
      };
      console.log('SIM_BOTH mode=' + mode + ' peak=' + peak + ' likes=' + s.likes +
        ' removed=' + s.removed + ' locked=' + locked + ' queue=' + s.queue.length);
    });
    sim.reset(currentMode());
    render();
    show('summary');
  }

  /* ---------- الرسم ---------- */
  function render() {
    var s = sim.state;
    if (!s) return;
    var alive = 0;
    for (var i = 0; i < s.accounts.length; i++) if (s.accounts[i].state !== 'locked') alive++;

    el('n-likes').textContent = s.likes;
    el('n-alive').textContent = alive;
    el('n-queue').textContent = s.queue.length;

    var wrap = el('accts');
    var html = '';
    for (var a = 0; a < s.accounts.length; a++) {
      var acc = s.accounts[a];
      var label = acc.state === 'locked' ? acc.name + ' مقفول'
        : acc.state === 'watch' ? acc.name + ' مراقبة' : acc.name;
      html += '<span class="chip ' + acc.state + '">' + label + '</span>';
    }
    wrap.innerHTML = html;

    var log = el('log');
    var lines = s.log.slice(-80);
    var out = '';
    for (var l = 0; l < lines.length; l++) {
      var m = Math.floor(lines[l].t / 60), sec = lines[l].t % 60;
      var t = (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
      out += '<div><span class="t">' + t + '</span><span class="' + lines[l].kind + '">' +
        lines[l].text + '</span></div>';
    }
    log.innerHTML = out;
    log.scrollTop = log.scrollHeight;

    drawChart(s);
  }

  function drawChart(s) {
    var c = el('chart');
    var dpr = window.devicePixelRatio || 1;
    var w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var hist = s.history;
    var maxL = 10;
    for (var i = 0; i < hist.length; i++) maxL = Math.max(maxL, hist[i].likes);
    var maxT = Math.max(30, hist.length);
    var pad = 8;

    ctx.strokeStyle = '#1f2833';
    ctx.lineWidth = 1;
    for (var g = 1; g <= 3; g++) {
      var y = pad + (h - 2 * pad) * g / 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke();
    }

    if (hist.length === 0) {
      ctx.fillStyle = '#6d7a88';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('الرسم هيبدأ لما تدوس شغّل', w - pad, h / 2 + 4);
      return;
    }

    function px(t) { return w - pad - (w - 2 * pad) * (t / maxT); }
    function py(v) { return h - pad - (h - 2 * pad) * (v / maxL); }

    ctx.beginPath();
    ctx.moveTo(px(0), py(hist[0].likes));
    for (var k = 0; k < hist.length; k++) ctx.lineTo(px(hist[k].t), py(hist[k].likes));
    ctx.strokeStyle = s.mode === 'greedy' ? '#f85149' : '#58a6ff';
    ctx.lineWidth = 2;
    ctx.stroke();

    var last = hist[hist.length - 1];
    ctx.lineTo(px(last.t), h - pad);
    ctx.lineTo(px(0), h - pad);
    ctx.closePath();
    ctx.fillStyle = s.mode === 'greedy' ? 'rgba(248,81,73,.13)' : 'rgba(88,166,255,.13)';
    ctx.fill();

    ctx.fillStyle = '#6d7a88';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('أعلى رقم: ' + maxL, pad, pad + 10);
  }

  /* ---------- المقارنة ---------- */
  function renderCompare() {
    var box = el('compare');
    if (!box) return;
    if (!results.greedy && !results.safe) {
      box.innerHTML = '<p class="dim">لسه مجرّبتش. شغّل التجربة الأول، وبعدين ارجع هنا تشوف الفرق.</p>';
      return;
    }
    var rows = [
      ['الطريقة', 'بيجري من غير حدود', 'بيحترم الحدود'],
      ['أعلى رقم وصله', v(results.greedy, 'peak'), v(results.safe, 'peak')],
      ['حسابات اتقفلت', v(results.greedy, 'locked'), v(results.safe, 'locked')],
      ['مهام فضلت في الطابور', v(results.greedy, 'queue'), v(results.safe, 'queue')],
      ['الرقم بعد المسح', v(results.greedy, 'likes'), v(results.safe, 'likes')]
    ];
    var html = '<table>';
    for (var r = 0; r < rows.length; r++) {
      html += '<tr>';
      for (var c = 0; c < 3; c++) {
        var tag = r === 0 ? 'th' : 'td';
        html += '<' + tag + (c > 0 ? ' class="n"' : '') + '>' + rows[r][c] + '</' + tag + '>';
      }
      html += '</tr>';
    }
    html += '</table>';
    box.innerHTML = html;

    function v(res, key) { return res ? res[key] : '—'; }
  }

  /* ---------- شاشة الكود ---------- */
  function renderCode() {
    var box = el('code-blocks');
    if (!box || !window.CODE_BLOCKS) return;
    var html = '';
    for (var i = 0; i < window.CODE_BLOCKS.length; i++) {
      var b = window.CODE_BLOCKS[i];
      html += '<h3 style="margin-top:20px">' + (i + 1) + '. ' + b.title + '</h3>' +
        '<p class="why">' + b.why + '</p>' +
        '<pre><code>' + codeLines(b.code) + '</code></pre>';
    }
    box.innerHTML = html;
  }

  // كل سطر لوحده: الكود شمال، والتعليق العربي معزول عشان ميتلخبطش
  var ARABIC = /[\u0600-\u06FF]/;
  function codeLines(code) {
    var lines = code.split('\n');
    var out = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var idx = line.indexOf('//');
      var codePart = line, comment = '';
      if (idx >= 0 && ARABIC.test(line.slice(idx))) {
        codePart = line.slice(0, idx);
        comment = line.slice(idx);
      }
      if (comment && codePart.trim() === '') {
        out += '<div class="cl cm-only"><span class="cm">' + escapeHtml(comment) + '</span></div>';
      } else {
        out += '<div class="cl"><span class="c">' + escapeHtml(codePart) + '</span>' +
          (comment ? '<span class="cm">' + escapeHtml(comment) + '</span>' : '') + '</div>';
      }
    }
    return out;
  }

  function escapeHtml(t) {
    return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- الأزرار ---------- */
  function wire() {
    var tabs = document.querySelectorAll('#tabs button');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { show(this.getAttribute('data-screen')); });
    }
    el('go-run').addEventListener('click', function () { show('run'); });
    el('mode-safe').addEventListener('click', function () { setMode('safe'); });
    el('mode-greedy').addEventListener('click', function () { setMode('greedy'); });
    el('run-btn').addEventListener('click', run);
    el('reset-btn').addEventListener('click', function () { reset(currentMode()); });
    window.addEventListener('resize', function () { if (sim.state) drawChart(sim.state); });
  }

  /* ---------- اللي بيتكلم مع التطبيق ---------- */
  window.App = {
    show: show,
    setMode: setMode,
    run: run,
    reset: reset,
    runBoth: runBoth,
    setSpeed: function (ms) { speed = ms; },
    state: function () { return sim.state; }
  };

  document.addEventListener('DOMContentLoaded', function () {
    wire();
    renderCode();
    reset('safe');
    renderCompare();
    // للعرض السريع: #code أو #auto-greedy
    var h = (location.hash || '').replace('#', '');
    if (h.indexOf('auto-') === 0) {
      setMode(h.slice(5));
      show('run');
      run();
    } else if (h.indexOf('code:') === 0) {
      show('code');
      var n = parseInt(h.slice(5), 10) || 1;
      var kids = el('code-blocks').children;
      var idx = Math.min(kids.length - 1, (n - 1) * 3);
      if (kids[idx]) kids[idx].scrollIntoView();
    } else if (h) {
      show(h);
    }
  });
})();
