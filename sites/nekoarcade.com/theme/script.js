// 首页「随机玩一个」：从站内能玩的详情页里随机挑一个（没有脚本时去链接里写的那一个）
(function () {
  var a = document.querySelector('[data-random]');
  if (!a) return;
  var list = a.getAttribute('data-random').split(' ').filter(Boolean);
  if (!list.length) return;
  a.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    location.href = list[Math.floor(Math.random() * list.length)];
  });
})();
// 游戏加载失败：游戏在别的网站，跨站拿不到加载出错的信号，只在断网时（点开始时已断网，或加载中断网）显示失败和重试
(function () {
  var stage = document.querySelector('[data-gf-frame]');
  var fail = stage && stage.querySelector('[data-fail]');
  if (!fail) return;
  function show() { fail.hidden = false; }
  var play = stage.querySelector('[data-gf-play]');
  if (play) play.addEventListener('click', function () { if (navigator.onLine === false) show(); });
  window.addEventListener('offline', function () { if (stage.getAttribute('data-gf-state') === 'loading') show(); });
  fail.querySelector('[data-retry]').addEventListener('click', function () { location.reload(); });
})();
(function () {
  var box = document.querySelector('[data-rate]');
  if (!box) return;
  var id = box.getAttribute('data-rate');
  var msg = box.querySelector('[data-rate-msg]');
  var stars = Array.prototype.slice.call(box.querySelectorAll('[data-star]'));
  var cat = box.querySelector('[data-rate-cat]');
  function paint(n) { if (cat) cat.setAttribute('data-state', n > 0 ? 'wink' : 'idle'); stars.forEach(function (b) { var on = +b.getAttribute('data-star') <= n; b.classList.toggle('on', on); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', on && +b.getAttribute('data-star') === n ? 'true' : 'false'); }); }
  function show(q) {
    if (!q || !q.total) { msg.textContent = msg.getAttribute('data-none'); return; }
    var sum = 0; for (var k in q.counts) sum += (+k) * q.counts[k];
    var avg = (sum / q.total).toFixed(1);
    msg.textContent = msg.getAttribute('data-avg').replace('{avg}', avg).replace('{n}', q.total);
    if (q.mine) paint(+q.mine);
  }
  function sdk(cb) {
    if (window.GFS) return cb(window.GFS);
    window.addEventListener('load', function () { if (window.GFS) cb(window.GFS); });
  }
  msg.textContent = msg.getAttribute('data-none');
  sdk(function (G) {
    G.tally('ratings', 'all').then(function (r) {
      var list = (r && (r.questions || r.items || r.fields)) || r || {};
      var q = list[id] || (Array.isArray(list) ? list.filter(function (x) { return x && (x.field === id || x.id === id); })[0] : null);
      if (q) show(q);
    }).catch(function () {});
    stars.forEach(function (b) {
      b.addEventListener('click', function () {
        var n = b.getAttribute('data-star');
        paint(+n);
        G.pick('ratings', 'all', id, n).then(function (q) { show(q); }).catch(function (e) {
          msg.textContent = e && e.queued ? msg.getAttribute('data-thanks') : msg.getAttribute('data-fail');
        });
      });
    });
  });
})();
// 手机顶部标签栏：选中的那一项完整露出且不被渐隐盖住；右边还有内容时才显示渐隐
(function () {
  var row = document.querySelector('.tabs-row');
  if (!row) return;
  var placed = false;
  function fadeOnly() { row.classList.toggle('tabs-fade', row.scrollLeft + row.clientWidth < row.scrollWidth - 1); }
  // Vibe coded 入口：样式里默认收起，这里按实际宽度量过、放得下才显示（字体加载后、窗口变化时重量）；正在看这一页时一直显示
  var vibe = row.querySelector('.tab-vibe:not([aria-current])');
  function fit() {
    if (!vibe) return;
    vibe.classList.add('tab-fit');
    if (row.scrollWidth > row.clientWidth + 1) vibe.classList.remove('tab-fit');
  }
  function update() {
    fit();
    var cur = row.querySelector('[aria-current]');
    var more = function () { return row.scrollLeft + row.clientWidth < row.scrollWidth - 1; };
    if (cur && !placed) {
      var r = row.getBoundingClientRect(), c = cur.getBoundingClientRect();
      if (c.left < r.left) row.scrollLeft -= r.left - c.left;
      else if (c.right > r.right - (more() ? 28 : 0)) row.scrollLeft += c.right - (r.right - (more() ? 28 : 0));
    }
    fadeOnly();
  }
  // 只在首次定位时把选中项滚进视野；用户自己滚动之后，加载完成、字体就绪、窗口变化都只重判渐隐
  update();
  var touched = function () { placed = true; };
  row.addEventListener('touchstart', touched, { passive: true });
  row.addEventListener('wheel', touched, { passive: true });
  row.addEventListener('pointerdown', touched, { passive: true });
  row.addEventListener('keydown', touched);
  row.addEventListener('scroll', fadeOnly, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
})();
// 首页搜索和筛选（事项 351）：全部是页面里的状态，不改地址栏；全库索引只在第一次用搜索、开关或筛选时读一次
(function () {
  var box = document.querySelector('[data-tb]');
  if (!box) return;
  var d = document, src = box.getAttribute('data-tb');
  var tb = box.querySelector('.tb'), qWrap = box.querySelector('.tb-q'), q = box.querySelector('[data-q]');
  var clearB = box.querySelector('[data-clear]'), doneB = box.querySelector('[data-done]');
  var openB = box.querySelector('[data-open]'), panel = box.querySelector('[data-panel]'), bd = box.querySelector('.tb-bd'), nBadge = box.querySelector('[data-n]');
  var st = box.querySelector('[data-st]'), cnt = box.querySelector('[data-count]'), err = box.querySelector('[data-err]');
  var sel = {};
  Array.prototype.forEach.call(box.querySelectorAll('[data-s]'), function (s) { sel[s.getAttribute('data-s')] = s; });
  var gridH = d.getElementById('grid-h'), sec = gridH && gridH.parentNode, grid = sec && sec.querySelector('.grid');
  if (!grid) return;
  var pag = sec.querySelector('.pagination'), orig = grid.innerHTML, moreP = null;
  var wide = window.matchMedia('(min-width:1100px)');
  var state = { q: '', on: false, ph: false, m: '', g: '', o: '' };
  var data = null, loading = null, list = [], shown = 0, composing = false, timer = 0;
  var T = function (k) { return box.getAttribute('data-t-' + k) || ''; };
  var pawEl = d.querySelector('.card .paw'), PAW = pawEl ? pawEl.outerHTML : '';
  var label = {};
  ['m', 'g'].forEach(function (k) { Array.prototype.forEach.call(sel[k].options, function (o) { if (o.value) label[o.value] = o.textContent; }); });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { s = String(s || ''); try { s = s.normalize('NFKC'); } catch (e) {} return s.toLowerCase(); }
  // 和 partials/card.html 同一个结构
  // 预览里页面在 /_preview/… 下面：引擎只改写了服务器渲染的地址，脚本拼的站内地址要自己过一遍（正式站没有这个函数，地址不变）
  var U = typeof window.__gfPreviewUrl === 'function' ? window.__gfPreviewUrl : function (u) { return u; };
  function card(g) {
    g = Object.assign({}, g, { h: g.x ? g.h : U(g.h), c: g.c && U(g.c) });
    var ext = g.x ? ' target="_blank" rel="noopener"' : '';
    return '<article class="card"><a class="card-shot" href="' + esc(g.h) + '"' + ext + ' tabindex="-1" aria-hidden="true">' +
      (g.c ? '<img' + (g.cp ? ' class="pos-' + esc(g.cp) + '"' : '') + ' src="' + esc(g.c) + '" alt="" width="630" height="500" loading="lazy" decoding="async">' : '<span class="ph"><span class="ph-no">No.' + esc(g.no) + '</span><span class="ph-t">' + esc(g.t) + '</span></span>') +
      '</a><p class="no"><span class="px">No.' + esc(g.no) + '</span>' + (g.s ? '<b title="' + esc(T('score')) + '">' + esc(g.s) + '</b>' : '') + '</p>' +
      '<div class="card-no px">No.' + esc(g.no) + '</div>' +
      '<h3 class="card-title"><a href="' + esc(g.h) + '" title="' + esc(g.t) + '"' + ext + '><span>' + esc(g.t) + '</span>' + (g.x ? ' <span class="ext" aria-label="' + esc(g.ext) + '">↗</span>' : '') + '</a></h3>' +
      '<p class="tags"><span class="tg' + (g.on ? ' tg-on"><span class="tg-l">' + esc(T('on')) + '</span>' : g.dt ? '"><span class="tg-l" aria-hidden="true">' + esc(T('off')) + '<i> ↗</i></span><span class="sr">' + esc(T('off-sr')) + '</span>' : '"><span class="tg-l">' + esc(T('off')) + '</span>') + '</span>' +
      (g.ph ? '<span class="tg tg-ph"><span class="tg-l">' + esc(T('phone')) + '</span></span>' : '') + '</p>' +
      '<div class="card-author">' + esc(g.a) + (g.x ? ' · ' + esc(g.ext) : '') + '</div><div class="card-model">' + esc(g.m) + '</div>' +
      '<div class="card-basis">' + (g.s ? PAW : '') + esc(g.bs) + '</div>' +
      (g.src ? '<p class="card-src"><a href="' + esc(g.src) + '" target="_blank" rel="noopener nofollow">' + esc(g.srt) + ' ↗</a></p>' : '') +
      '<p class="card-blurb">' + esc(g.b) + '</p></article>';
  }
  function hay(g) {
    if (g._k == null) g._k = norm([g.t, g.a, g.m].concat((g.g || []).map(function (x) { return label[x] || x; }), (g.mg || []).map(function (x) { return label[x] || x; })).join(' '));
    return g._k;
  }
  var byScore = function (a, b) { return (b.pl ? 1 : 0) - (a.pl ? 1 : 0) || (+b.s || 0) - (+a.s || 0) || (b.pp || 0) - (a.pp || 0) || (a.no < b.no ? -1 : a.no > b.no ? 1 : 0); };
  var byNew = function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : a.no < b.no ? 1 : a.no > b.no ? -1 : 0; };
  function active() { return !!(state.q || state.on || state.ph || state.m || state.g || state.o); }
  // 索引的每一行先校验，整份通过才用；不通过和请求失败一样：不缓存，界面保持静态卡片和分页，可以重试
  var str = function (v) { return typeof v === 'string' && v !== ''; };
  var opt = function (v) { return v == null || typeof v === 'string'; };
  var site = function (v) { return typeof v === 'string' && /^\/(?![\/\\])/.test(v); };
  var web = function (v) { return typeof v === 'string' && /^https?:\/\//.test(v); };
  var tags = function (v) { return v == null || (Array.isArray(v) && v.every(str)); };
  // 排序和筛选要用的字段：数字的必须是有限数字，分数是能转成数字的字符串，日期是 YYYY-MM-DD
  var num = function (v) { return v == null || (typeof v === 'number' && isFinite(v)); };
  var score = function (v) { return v == null || v === '' || (typeof v === 'string' && isFinite(+v)); };
  var day = function (v) { return v == null || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)); };
  function valid(g) {
    return !!g && typeof g === 'object' && str(g.id) && str(g.no) && str(g.t) && (g.x ? web(g.h) : site(g.h)) &&
      (!g.c || site(g.c) || web(g.c)) && (!g.src || web(g.src)) && tags(g.g) && tags(g.mg) &&
      opt(g.a) && opt(g.m) && score(g.s) && opt(g.bs) && opt(g.b) && opt(g.cp) && opt(g.ext) && opt(g.srt) && day(g.d) &&
      num(g.pp) && num(g.pl) && num(g.on) && num(g.ph) && num(g.x) && num(g.dt);
  }
  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) {
      err.hidden = true;
      loading = fetch(src, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (j) {
          var rows = Array.isArray(j) ? j : j && j.value;
          if (!Array.isArray(rows) || !rows.length || !rows.every(valid)) throw new Error('bad index');
          data = rows;
          return data;
        })
        .catch(function (e) { data = null; loading = null; throw e; });
    }
    return loading;
  }
  function compute() {
    var words = norm(state.q).split(/\s+/).filter(Boolean);
    var out = data.filter(function (g) {
      if ((state.on && !g.on) || (state.ph && !g.ph)) return false;
      if (state.m && (g.mg || []).indexOf(state.m) < 0) return false;
      if (state.g && (g.g || []).indexOf(state.g) < 0) return false;
      for (var i = 0; i < words.length; i++) if (hay(g).indexOf(words[i]) < 0) return false;
      return true;
    });
    if (state.o === 'top') out.sort(byScore); else if (state.o === 'new') out.sort(byNew);
    return out;
  }
  function more() {
    var from = shown;
    shown = Math.min(list.length, shown + 48);
    grid.insertAdjacentHTML('beforeend', list.slice(from, shown).map(card).join(''));
    if (moreP) { moreP.remove(); moreP = null; }
    if (shown < list.length) {
      moreP = box.querySelector('template[data-more]').content.firstElementChild.cloneNode(true);
      grid.after(moreP);
      moreP.querySelector('button').addEventListener('click', function () {
        var first = more();
        if (first) first.focus();
      });
    }
    var cards = grid.querySelectorAll('.card-title a');
    return from ? cards[from] : null;
  }
  function render() {
    var on = active();
    st.hidden = !on || !data;
    if (pag) pag.hidden = on && !!data;
    if (moreP) { moreP.remove(); moreP = null; }
    if (!on || !data) { if (grid.getAttribute('data-filtered')) { grid.innerHTML = orig; grid.removeAttribute('data-filtered'); } return; }
    list = compute();
    cnt.textContent = list.length === 1 ? T('count-one') : T('count').replace('{n}', list.length);
    grid.setAttribute('data-filtered', '1');
    grid.innerHTML = '';
    shown = 0;
    if (!list.length) {
      var none = box.querySelector('template[data-none]').content.firstElementChild.cloneNode(true);
      var cat = d.querySelector('.foot .cat');
      if (cat) none.querySelector('.cat').innerHTML = cat.innerHTML;
      none.querySelector('[data-reset]').addEventListener('click', reset);
      grid.appendChild(none);
      return;
    }
    more();
  }
  function badge() {
    var n = (state.m ? 1 : 0) + (state.g ? 1 : 0) + (state.o ? 1 : 0);
    nBadge.hidden = !n;
    nBadge.textContent = n ? String(n) : '';
  }
  function update() {
    badge();
    if (!active()) { render(); return; }
    // 请求失败和渲染失败一样：丢掉已完成的请求和数据，重试时重新请求
    var fail = function () { data = null; loading = null; err.hidden = false; render(); };
    load().then(function () { try { render(); } catch (e) { fail(); } }, fail);
  }
  function reset() {
    state = { q: '', on: false, ph: false, m: '', g: '', o: '' };
    q.value = '';
    clearB.hidden = true;
    Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (b) { b.setAttribute('aria-pressed', 'false'); });
    for (var k in sel) sel[k].value = '';
    update();
  }
  // 搜索：输入法组字时不刷新，组字中的回车也不算完成
  function onInput() {
    if (composing) return;
    clearB.hidden = !q.value;
    clearTimeout(timer);
    timer = setTimeout(function () { state.q = q.value.trim(); update(); }, 120);
  }
  function done() { tb.classList.remove('searching'); q.blur(); }
  q.addEventListener('focus', function () { load().catch(function () {}); if (!wide.matches) tb.classList.add('searching'); });
  q.addEventListener('input', onInput);
  q.addEventListener('compositionstart', function () { composing = true; });
  q.addEventListener('compositionend', function () { composing = false; onInput(); });
  q.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing || composing || e.keyCode === 229) return;
    e.preventDefault();
    clearTimeout(timer);
    state.q = q.value.trim();
    update();
    done();
  });
  qWrap.addEventListener('focusout', function (e) { if (!qWrap.contains(e.relatedTarget)) tb.classList.remove('searching'); });
  doneB.addEventListener('click', done);
  clearB.addEventListener('click', function () { q.value = ''; clearB.hidden = true; state.q = ''; update(); q.focus(); });
  Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-f');
      state[k] = !state[k];
      b.setAttribute('aria-pressed', String(state[k]));
      update();
    });
  });
  box.querySelector('[data-reset]').addEventListener('click', reset);
  box.querySelector('[data-retry]').addEventListener('click', function () { err.hidden = true; update(); });
  // 桌面：筛选项在同一行，选了就生效；手机：底部面板，「结果を見る」才生效，关掉就放弃没应用的改动
  for (var k in sel) sel[k].addEventListener('change', function () {
    if (!wide.matches) return;
    state.m = sel.m.value; state.g = sel.g.value; state.o = sel.o.value;
    update();
  });
  function focusables() { return Array.prototype.filter.call(panel.querySelectorAll('button,select,a[href]'), function (x) { return x.offsetParent !== null; }); }
  function trap(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function open() {
    load().catch(function () {});
    panel.classList.add('open');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    bd.hidden = false;
    openB.setAttribute('aria-expanded', 'true');
    d.addEventListener('keydown', trap);
    sel.m.focus();
  }
  function close(apply) {
    if (apply) { state.m = sel.m.value; state.g = sel.g.value; state.o = sel.o.value; }
    else { sel.m.value = state.m; sel.g.value = state.g; sel.o.value = state.o; }
    panel.classList.remove('open');
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    bd.hidden = true;
    openB.setAttribute('aria-expanded', 'false');
    d.removeEventListener('keydown', trap);
    openB.focus();
    if (apply) update();
  }
  openB.addEventListener('click', open);
  Array.prototype.forEach.call(box.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { close(false); }); });
  box.querySelector('[data-apply]').addEventListener('click', function () { close(true); });
  box.querySelector('[data-preset]').addEventListener('click', function () { for (var k in sel) sel[k].value = ''; });
  wide.addEventListener('change', function () { if (panel.classList.contains('open')) close(false); tb.classList.remove('searching'); });
})();
// 掲載徽章：衬底切换、复制代码（复制不了就选中代码让人手动复制）
(function () {
  Array.prototype.forEach.call(document.querySelectorAll('[data-badge]'), function (bk) {
    var prev = bk.querySelector('.bk-prev');
    var bgs = bk.querySelectorAll('[data-bg-set]');
    Array.prototype.forEach.call(bgs, function (b) {
      b.addEventListener('click', function () {
        prev.setAttribute('data-bg', b.getAttribute('data-bg-set'));
        Array.prototype.forEach.call(bgs, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
    });
    // 代码框平时收起（没有脚本时一直露着，可以手动复制）；复制失败才展开对应的那个并选中。提示显示在被点的按钮旁边
    var codes = {};
    Array.prototype.forEach.call(bk.querySelectorAll('[data-code]'), function (c) { codes[c.getAttribute('data-code')] = c; c.hidden = true; });
    Array.prototype.forEach.call(bk.querySelectorAll('[data-copy]'), function (b) {
      var code = codes[b.getAttribute('data-copy')], ta = code.querySelector('textarea'), msg = b.nextElementSibling, t = 0;
      function say(k) { msg.textContent = bk.getAttribute(k); clearTimeout(t); if (k === 'data-ok') t = setTimeout(function () { msg.textContent = ''; }, 4000); }
      function fail() { code.hidden = false; ta.focus(); ta.select(); say('data-fail'); }
      b.addEventListener('click', function () {
        if (!navigator.clipboard) return fail();
        navigator.clipboard.writeText(ta.value).then(function () { say('data-ok'); }, fail);
      });
    });
  });
})();
// 投稿和赞助咨询：自己的表单调引擎工单（GF.ticket.send），提示按页面语言写在表单的 data-e-* 上
(function () {
  var d = document, ready = function () { return !!(window.GF && GF.ticket && typeof GF.ticket.send === 'function'); };
  Array.prototype.forEach.call(document.querySelectorAll('form[data-sub]'), function (f) {
    var kind = f.getAttribute('data-sub'), msg = f.querySelector('[data-msg]'), btn = f.querySelector('[type=submit]'), text = btn.textContent, busy = false;
    var done = document.querySelector('[data-done-for="' + kind + '"]');
    var E = function (c) { return f.getAttribute('data-e-' + c) || f.getAttribute('data-e-other'); };
    var v = function (n) { var x = f.elements[n]; return x ? String(x.value || '').trim() : ''; };
    // 嵌入授权：选了允许才露出嵌入地址；禁止嵌入的平台只能外链
    var yes = f.querySelector('[data-embed-yes]'), embedUrl = f.querySelector('[data-embed-url]'), blocked = f.querySelector('[data-embed-blocked]');
    function embedState() {
      if (!yes) return;
      var host = '';
      try { host = new URL(v('url')).hostname.replace(/^www\./, ''); } catch (e) {}
      var no = /(^|\.)(spawn\.co|swingverse\.app)$/.test(host);
      yes.hidden = no;
      blocked.hidden = !no;
      if (no) f.elements.embed[0].checked = true;
      embedUrl.hidden = no || f.elements.embed.value !== 'yes';
    }
    if (yes) { f.elements.url.addEventListener('input', embedState); Array.prototype.forEach.call(f.elements.embed, function (r) { r.addEventListener('change', embedState); }); }
    function clearErr(x) { x.removeAttribute('aria-invalid'); var p = x.parentNode.querySelector('.err'); if (p) p.remove(); }
    function setErr(x, t) {
      clearErr(x);
      var p = document.createElement('p');
      p.className = 'err';
      p.id = 'err-' + kind + '-' + x.name;
      p.textContent = t;
      x.setAttribute('aria-invalid', 'true');
      x.setAttribute('aria-describedby', p.id);
      x.after(p);
    }
    function check() {
      var bad = null;
      Array.prototype.forEach.call(f.querySelectorAll('input:not([name=website]),select,textarea'), function (x) {
        if (x.type === 'radio') return;
        var val = String(x.value || '').trim(), t = '';
        if (x.closest('[hidden]')) val = '';
        else if (x.required && !val) t = E('required');
        else if (val && x.hasAttribute('data-https') && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(val)) t = E('url');
        else if (val && x.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) t = E('bad_email');
        if (t) { setErr(x, t); if (!bad) bad = x; } else clearErr(x);
      });
      if (bad) bad.focus();
      return !bad;
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      msg.textContent = '';
      if (!check()) return;
      var subject, body, name = '';
      if (kind === 'submit') {
        var allow = f.elements.embed.value === 'yes' && !yes.hidden;
        subject = '[Submit] ' + v('title');
        body = ['Game title: ' + v('title'), 'Game URL: ' + v('url'), 'AI tools: ' + v('ai'), 'Genre: ' + (v('genre') || '-'), 'Creator: ' + v('creator'), 'Creator URL: ' + (v('creator_url') || '-'),
          'Embed: ' + (allow ? 'creator allows embedding' : 'link only') + (allow && v('embed_url') ? ' (' + v('embed_url') + ')' : ''), 'Page: ' + location.pathname].join('\n');
        name = v('creator');
      } else {
        subject = '[Sponsor] ' + v('product');
        body = ['Type: ' + v('type'), 'Product: ' + v('product'), 'Website: ' + v('url'), 'Notes: ' + (v('notes') || '-'), 'Page: ' + location.pathname].join('\n');
      }
      if (!ready()) { msg.textContent = wait ? wait.textContent : E('other'); return; }
      busy = true;
      btn.disabled = true;
      btn.textContent = f.getAttribute('data-sending');
      GF.ticket.send({ subject: subject.slice(0, 120), text: body, email: v('email'), name: name, website: v('website') }).then(function () {
        f.reset();
        embedState();
        f.hidden = true;
        done.hidden = false;
        done.focus();
      }, function (x) {
        msg.textContent = E(x && x.code);
      }).then(function () { busy = false; btn.disabled = false; btn.textContent = text; });
    });
    // 工单脚本（引擎的 GF.ticket）装好之前按钮保持禁用、显示等待提示；没有脚本时表单也就提交不了，内容不会进地址栏
    var wait = f.querySelector('[data-wait]');
    function arm() {
      if (!ready()) return false;
      btn.disabled = false;
      if (wait) wait.hidden = true;
      return true;
    }
    if (!arm()) window.addEventListener('load', arm);
    // 赞助：先只露说明和「打开咨询表单」，点开才出表单
    // （展开用 <details>，没有脚本也能打开，打开后能看到等待提示；有脚本时展开就把焦点放到第一项）
    var opener = f.closest('[data-sponsor-open]');
    if (opener) opener.addEventListener('toggle', function () {
      if (!opener.open) return;
      var first = f.querySelector('select,input:not([name=website]),textarea');
      if (first) first.focus();
    });
    var again = done && done.querySelector('[data-again]');
    if (again) again.addEventListener('click', function () { done.hidden = true; f.hidden = false; f.elements.title.focus(); });
  });
})();
