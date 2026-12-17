/*
 * js/sm-pages.js — עמודי Sound Master: קטלוג (courses.html), קורס (course.html), צפייה (watch.html).
 * ============================================================================
 * העמוד נבחר לפי <body data-page="catalog|course|watch">.
 * תוכן מהמסד נכנס תמיד כ-textContent, אף פעם לא כ-HTML (גם טקסט של אדמין).
 * נעילה/פתיחה כאן היא תצוגה בלבד. ההחלטה האמיתית ב-get-playback.
 * ============================================================================
 */
(function (w, d) {
  'use strict';

  var CFG = w.PORTAL_CONFIG || {};
  var UPGRADE_URL = (CFG.gate && CFG.gate.upgradeUrl) || '';

  /* ---------------- עזרים ---------------- */
  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" style="width:18px;height:18px"><path d="M9 6l6 6-6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
    resume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
  };

  /* לוגו: הסימן והסגנון נקבעים בטוקנים (--sm-logo / --sm-logo-style), כך שהחלפת מותג = קובץ CSS בלבד. */
  var LOGO_MARKS = {
    vu: '<svg class="sm-logo__mark" viewBox="0 0 48 48" aria-hidden="true"><rect x="1" y="1" width="46" height="46" rx="12" fill="none" stroke="currentColor" stroke-opacity=".3" stroke-width="2"/><rect x="11" y="26" width="5" height="11" rx="2.5" fill="currentColor"/><rect x="21.5" y="18" width="5" height="19" rx="2.5" fill="currentColor"/><rect x="32" y="11" width="5" height="26" rx="2.5" fill="var(--sm-logo-accent, var(--sm-accent))"/></svg>',
    signal: '<svg class="sm-logo__mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M6 24c3-9 6-9 9 0s6 9 9 0 6-14 9-14 6 14 9 14" fill="none" stroke="var(--sm-logo-accent, var(--sm-accent))" stroke-width="3" stroke-linecap="round"/></svg>',
    needle: '<svg class="sm-logo__mark" viewBox="0 0 48 48" aria-hidden="true"><path d="M5 33a19 19 0 0 1 38 0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M9.5 24.5l3 1.6M24 14v3.4M38.5 24.5l-3 1.6M15.6 17.6l2 2.8M32.4 17.6l-2 2.8" stroke="currentColor" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/><path d="M24 33L32.5 19.5" stroke="var(--sm-logo-accent, var(--sm-accent))" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="33" r="3.4" fill="var(--sm-logo-accent, var(--sm-accent))"/><path d="M9 41h30" stroke="currentColor" stroke-opacity=".3" stroke-width="2" stroke-linecap="round"/></svg>',
    rec: '<svg class="sm-logo__mark" viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="10" width="44" height="28" rx="14" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="16" cy="24" r="6" fill="var(--sm-logo-accent, var(--sm-accent))"/><rect x="27" y="19" width="3" height="10" rx="1.5" fill="currentColor"/><rect x="33.5" y="15.5" width="3" height="17" rx="1.5" fill="currentColor"/></svg>',
    reel: '<svg class="sm-logo__mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="13" cy="20" r="10" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="35" cy="20" r="10" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="13" cy="20" r="2.6" fill="var(--sm-logo-accent, var(--sm-accent))"/><circle cx="35" cy="20" r="2.6" fill="var(--sm-logo-accent, var(--sm-accent))"/><path d="M5 40h38" stroke="var(--sm-logo-accent, var(--sm-accent))" stroke-width="3" stroke-linecap="round"/><path d="M13 30L7 40M35 30l6 10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
  };
  function token(name) { return (getComputedStyle(d.documentElement).getPropertyValue(name) || '').trim(); }
  function logo() {
    var mark = LOGO_MARKS[token('--sm-logo')] || LOGO_MARKS.vu;
    var style = token('--sm-logo-style') || 'spaced';
    var a = h('a', { class: 'sm-logo sm-logo--' + style, href: 'courses.html', 'aria-label': 'Sound Master, לדף הבית' });
    a.insertAdjacentHTML('afterbegin', mark);   /* SVG סטטי מהקוד */
    a.appendChild(h('span', { class: 'sm-logo__word' }, 'SOUND', style === 'contrast' ? '' : ' ', h('span', { text: 'MASTER' })));
    return a;
  }

  function h(tag, attrs) {
    var el = d.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'icon') el.insertAdjacentHTML('afterbegin', ICON[v] || '');   /* SVG סטטי בלבד */
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (x) {
        if (x === null || x === undefined || x === false) return;
        el.appendChild(typeof x === 'string' ? d.createTextNode(x) : x);
      });
    }
    return el;
  }

  function param(name) { return new URLSearchParams(w.location.search).get(name) || ''; }
  function courseUrl(c) { return 'course.html?c=' + encodeURIComponent(c.slug); }
  function watchUrl(c, l) { return 'watch.html?c=' + encodeURIComponent(c.slug) + '&l=' + encodeURIComponent(l.slug); }

  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtTotal(sec) {
    var min = Math.round((sec || 0) / 60);
    if (min < 60) return min + ' דקות';
    var hrs = Math.floor(min / 60), rem = min % 60;
    var hTxt = hrs === 1 ? 'שעה' : hrs === 2 ? 'שעתיים' : hrs + ' שעות';
    return rem ? hTxt + ' ו-' + rem + ' דק׳' : hTxt;
  }
  function lessonsLabel(n) { return n === 1 ? 'שיעור אחד' : n + ' שיעורים'; }

  function hue(slug) {
    var x = 0;
    for (var i = 0; i < slug.length; i++) x = (x * 31 + slug.charCodeAt(i)) % 997;
    return [32, 200, 280, 12, 165, 330][x % 6];
  }

  function wave(seed) {
    var box = h('div', { class: 'sm-wave', 'aria-hidden': 'true' });
    for (var i = 0; i < 56; i++) {
      var v = Math.abs(Math.sin((i + 1) * 1.7 + seed) * Math.cos(i * 0.31 + seed));
      box.appendChild(h('i', { style: '--h:' + Math.round(18 + v * 80) + '%;animation-delay:-' + (i * 0.09).toFixed(2) + 's' }));
    }
    return box;
  }

  /* תמונת מרצה אם יש, אחרת "אמנות גל קול" בגוון קבוע לקורס. */
  function paintArt(el, c) {
    var hu = hue(c.slug);
    el.style.setProperty('--hue', hu);
    if (c.cover_url && /^(https:\/\/|assets\/)/.test(c.cover_url)) {
      el.style.backgroundImage = 'url("' + encodeURI(c.cover_url) + '")';
      el.classList.add('sm-has-photo');
    } else {
      el.classList.add('sm-art');
    }
    return el;
  }

  /* ---------------- שלד העמוד ---------------- */
  function nav(active) {
    var right = h('nav', { class: 'sm-nav__links', 'aria-label': 'ראשי' },
      h('a', { href: 'courses.html', text: 'קורסים', 'aria-current': active === 'catalog' ? 'page' : null }));
    var acct = h('a', { href: 'enter.html', text: 'כניסה' });
    right.appendChild(acct);
    if (w.PortalAuth) {
      w.PortalAuth.getSession().then(function (s) {
        if (!s) return;
        acct.textContent = 'יציאה';
        acct.href = '#';
        acct.addEventListener('click', function (e) { e.preventDefault(); w.PortalAuth.signOut('courses.html'); });
      });
    }
    return h('header', { class: 'sm-nav' },
      h('div', { class: 'sm-wrap sm-nav__in' },
        logo(),
        right));
  }

  function footer() {
    return h('footer', { class: 'sm-footer' },
      h('div', { class: 'sm-wrap' },
        h('span', { text: '© Sound Master · אולפני TLV TV' }),
        CFG.privacyPolicyUrl ? h('a', { href: CFG.privacyPolicyUrl, text: 'מדיניות פרטיות' }) : null));
  }

  function mountShell(active, mode) {
    var body = d.body;
    body.innerHTML = '';
    body.appendChild(h('a', { class: 'sm-skip', href: '#main', text: 'דילוג לתוכן' }));
    if (mode === 'fixture') {
      body.appendChild(h('div', { class: 'sm-demo-ribbon', role: 'note', text: 'תצוגה עם נתוני דוגמה · התמונות נוצרו ב-AI להמחשה ואינן המרצים' }));
    }
    body.appendChild(nav(active));
    var main = h('main', { id: 'main', tabindex: '-1' });
    body.appendChild(main);
    body.appendChild(footer());
    return main;
  }

  function stateBox(title, text, cta) {
    return h('div', { class: 'sm-wrap sm-state' },
      h('h1', { text: title }), h('p', { text: text }),
      cta ? h('a', { class: 'sm-btn sm-btn--primary', href: cta.href, text: cta.text, style: 'margin-top:16px' }) : null);
  }

  /* ---------------- טריילר ---------------- */
  var modal = null;
  function openTrailer(c, mode) {
    if (!modal) {
      var inner = h('div', { class: 'sm-modal__inner' });
      modal = h('dialog', { class: 'sm-modal', 'aria-label': 'טריילר' },
        h('div', { style: 'position:relative' },
          h('button', { class: 'sm-modal__close', type: 'button', 'aria-label': 'סגירה', icon: 'close', onclick: function () { modal.close(); } }),
          inner));
      modal.addEventListener('close', function () { inner.innerHTML = ''; });   /* עוצר את הווידאו */
      modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); });
      modal._inner = inner;
      d.body.appendChild(modal);
    }
    var target = h('div');
    modal._inner.innerHTML = '';
    modal._inner.appendChild(target);
    if (mode === 'live' && w.SMPlayer) w.SMPlayer.mountTrailer(target, c.id);
    else target.appendChild(h('div', { class: 'sm-player-placeholder', text: 'כאן יוצג הטריילר של הקורס (נגן מוגן, אחרי חיבור Bunny).' }));
    modal.showModal();
  }

  /* ---------------- הירו (קטלוג + קורס) ---------------- */
  function hero(c, opts) {
    var art = paintArt(h('div', { class: 'sm-hero__art' }), c);
    var actions = h('div', { class: 'sm-hero__actions' });
    (opts.actions || []).forEach(function (a) { actions.appendChild(a); });
    var meta = [];
    if (c.lessonCount) meta.push(lessonsLabel(c.lessonCount));
    if (c.totalSec) meta.push(fmtTotal(c.totalSec));
    var heading = opts.isPageTitle ? 'h1' : 'h2';
    var sec = h('section', { class: 'sm-hero', style: '--hue:' + hue(c.slug), 'aria-label': c.title },
      art, c.cover_url ? null : wave(c.slug.length), h('div', { class: 'sm-hero__shade' }),
      h('div', { class: 'sm-wrap' },
        h('div', { class: 'sm-hero__body' },
          h('span', { class: 'sm-eyebrow', text: (opts.eyebrow || c.category || 'קורס').toUpperCase() }),
          h(heading, { class: 'sm-hero__name', text: c.instructor_name || c.title }),
          c.instructor_name ? h('p', { class: 'sm-hero__title', text: c.title }) : null,
          c.description ? h('p', { class: 'sm-hero__desc', text: c.description }) : null,
          meta.length ? h('div', { class: 'sm-hero__meta' }, meta.map(function (m) { return h('span', { text: m }); })) : null,
          actions)));
    return sec;
  }

  function trailerBtn(c, mode) {
    if (!c.trailer_video_id) return null;
    return h('button', { class: 'sm-btn sm-btn--ghost', type: 'button', icon: 'film', onclick: function () { openTrailer(c, mode); } }, 'צפו בטריילר');
  }

  /* ---------------- כרטיס קורס ---------------- */
  function card(c, pct) {
    var name = c.instructor_name || c.title;
    var meta = [lessonsLabel(c.lessonCount || 0)];
    if (c.totalSec) meta.push(fmtTotal(c.totalSec));
    /* צבע הקורס: accent_color מהמסד אם תקין (hex בלבד, אין הזרקת CSS), אחרת מפלטת הקורסים לפי הסדר */
    var cc = /^#[0-9a-f]{6}$/i.test(c.accent_color || '') ? c.accent_color : 'var(--sm-course-' + (Math.abs(c.sort_order || 0) % 5) + ')';
    return h('a', { class: 'sm-card', href: courseUrl(c), style: '--hue:' + hue(c.slug) + ';--card-color:' + cc },
      paintArt(h('div', { class: 'sm-card__art' }), c),
      c.cover_url ? null : h('span', { class: 'sm-card__initial', 'aria-hidden': 'true', text: name.charAt(0) }),
      h('div', { class: 'sm-card__body' },
        h('h3', { class: 'sm-card__name', text: name }),
        c.instructor_name ? h('p', { class: 'sm-card__title', text: c.title }) : null,
        h('div', { class: 'sm-card__meta', text: meta.join(' · ') + (pct ? ' · ' + pct + '% הושלמו' : '') })),
      pct ? h('div', { class: 'sm-card__bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + pct + '%' })) : null);
  }

  /* ---------------- פס כל הקורסים: נראה במסך הראשון (דניאל, 14.12: "לא הבנתי איך רואים את כל הקורסים") ---------------- */
  function courseStrip(courses) {
    return h('nav', { class: 'sm-strip', 'aria-label': 'כל הקורסים' },
      h('div', { class: 'sm-wrap' },
        h('div', { class: 'sm-strip__head' },
          h('span', { class: 'sm-strip__title', text: 'כל הקורסים' }),
          h('span', { class: 'sm-strip__count', text: courses.length + ' קורסים' })),
        h('div', { class: 'sm-strip__row' }, courses.map(function (c) {
          return h('a', { class: 'sm-chip', href: courseUrl(c) },
            paintArt(h('span', { class: 'sm-chip__art', 'aria-hidden': 'true' }), c),
            h('span', { class: 'sm-chip__txt' },
              h('span', { class: 'sm-chip__name', text: c.instructor_name || c.title }),
              h('span', { class: 'sm-chip__meta', text: lessonsLabel(c.lessonCount || 0) })));
        }))));
  }

  function skeletonRow(n) {
    var row = h('div', { class: 'sm-row', 'aria-hidden': 'true' });
    for (var i = 0; i < n; i++) row.appendChild(h('div', { class: 'sm-skel', style: 'aspect-ratio:3/4' }));
    return row;
  }

  /* ================= קטלוג ================= */
  function renderCatalog(mode) {
    var main = mountShell('catalog', mode);
    d.title = 'קורסים · Sound Master';
    var holder = h('div', { class: 'sm-wrap sm-section' }, skeletonRow(4));
    main.appendChild(holder);

    Promise.all([w.SMData.courses(), w.SMData.progress()]).then(function (r) {
      var courses = r[0], prog = r[1];
      main.innerHTML = '';
      if (!courses.length) {
        main.appendChild(mode === 'offline'
          ? stateBox('הקטלוג לא זמין כרגע', 'נסו לרענן בעוד כמה דקות.')
          : stateBox('עוד אין כאן קורסים', 'הקורסים הראשונים בדרך.'));
        return;
      }

      var feat = courses[0];
      var top = h('div', { class: 'sm-top' });
      main.appendChild(top);
      if (courses.length > 1) top.appendChild(courseStrip(courses));
      top.appendChild(hero(feat, {
        eyebrow: 'קורס מומלץ · ' + (feat.category || ''),
        isPageTitle: true,
        actions: [
          h('a', { class: 'sm-btn sm-btn--primary', href: courseUrl(feat), icon: 'play' }, 'לעמוד הקורס'),
          trailerBtn(feat, mode)
        ].filter(Boolean)
      }));

      /* המשך צפייה: קורסים שיש בהם שיעור שהושלם או שהתחיל */
      var started = courses.map(function (c) {
        var ids = c.lessonIds || [];
        var touched = ids.filter(function (id) { return prog[id]; }).length;
        var done = ids.filter(function (id) { return prog[id] && prog[id].completed_at; }).length;
        return { c: c, touched: touched, pct: ids.length ? Math.round(done / ids.length * 100) : 0 };
      }).filter(function (x) { return x.touched > 0 && x.pct < 100; });

      if (started.length) {
        main.appendChild(h('section', { class: 'sm-wrap sm-section', 'aria-labelledby': 'sm-continue' },
          h('div', { class: 'sm-section__head' }, h('h2', { class: 'sm-h2', id: 'sm-continue', text: 'המשך צפייה' })),
          h('div', { class: 'sm-row' }, started.map(function (x) { return card(x.c, Math.max(x.pct, 1)); }))));
      }

      main.appendChild(h('section', { class: 'sm-wrap sm-section', 'aria-labelledby': 'sm-all' },
        h('div', { class: 'sm-section__head' },
          h('h2', { class: 'sm-h2', id: 'sm-all', text: 'כל הקורסים' }),
          h('p', { class: 'sm-sub', text: lessonsLabel(courses.reduce(function (s, c) { return s + (c.lessonCount || 0); }, 0)) + ' בכל הקורסים' })),
        h('div', { class: 'sm-row' }, courses.map(function (c) { return card(c); }))));

      main.appendChild(h('div', { class: 'sm-wrap' },
        h('section', { class: 'sm-band', 'aria-label': 'מנוי' },
          h('div', {}, h('h2', { text: 'המאסטרים הגדולים של המוזיקה. במקום אחד.' }),
            h('p', { text: 'קונים קורס אחד, או מצטרפים למנוי שפותח את כולם, כולל כל קורס חדש שעולה.' })),
          UPGRADE_URL ? h('a', { class: 'sm-btn sm-btn--primary', href: UPGRADE_URL, text: 'להצטרפות' }) : null)));
    });
  }

  /* ================= עמוד קורס ================= */
  function lessonRow(c, l, i, state) {
    var done = state.prog[l.id] && state.prog[l.id].completed_at;
    var canWatch = state.access === 'open' || l.is_free_preview;
    var cls = 'sm-lesson' + (done ? ' is-done' : '') + (state.currentId === l.id ? ' is-current' : '');
    var end = h('span', { class: 'sm-lesson__end' },
      l.is_free_preview && state.access !== 'open' ? h('span', { class: 'sm-tag', text: 'צפייה חופשית' }) : null,
      l.duration_sec ? h('span', { text: fmtClock(l.duration_sec) }) : null,
      done ? null : h('span', { icon: canWatch ? 'play' : 'lock', 'aria-hidden': 'true' }));
    var inner = [
      h('span', { class: 'sm-lesson__n', 'aria-hidden': 'true', text: done ? '✓' : String(i + 1).padStart(2, '0') }),
      h('div', {}, h('p', { class: 'sm-lesson__t', text: l.title }), l.blurb ? h('p', { class: 'sm-lesson__b', text: l.blurb }) : null),
      end
    ];
    var label = 'שיעור ' + (i + 1) + ': ' + l.title + (done ? ', הושלם' : '') + (canWatch ? '' : ', נעול');
    return h('li', { class: cls },
      canWatch
        ? h('a', { href: watchUrl(c, l), 'aria-label': label, 'aria-current': state.currentId === l.id ? 'true' : null }, inner)
        : h('div', { 'aria-label': label }, inner));
  }

  function lessonList(data, state) {
    var frag = d.createDocumentFragment();
    var n = 0;
    var groups = data.modules.length
      ? data.modules.map(function (m) { return { m: m, ls: data.lessons.filter(function (l) { return l.module_id === m.id; }) }; })
      : [];
    var loose = data.lessons.filter(function (l) { return !data.modules.some(function (m) { return m.id === l.module_id; }); });
    if (loose.length) groups.push({ m: null, ls: loose });
    groups.forEach(function (g) {
      if (!g.ls.length) return;
      var ul = h('ul', { class: 'sm-lessons' });
      g.ls.forEach(function (l) { ul.appendChild(lessonRow(data.course, l, n++, state)); });
      frag.appendChild(h('div', { class: 'sm-module' },
        g.m ? h('h3', { class: 'sm-module__title', text: g.m.title }) : null, ul));
    });
    return frag;
  }

  function nextLesson(lessons, prog) {
    for (var i = 0; i < lessons.length; i++) if (!(prog[lessons[i].id] && prog[lessons[i].id].completed_at)) return lessons[i];
    return lessons[0];
  }

  function renderCourse(mode) {
    var main = mountShell('course', mode);
    var slug = param('c');
    main.appendChild(h('div', { class: 'sm-wrap sm-section' }, h('div', { class: 'sm-skel', style: 'height:420px' })));

    w.SMData.course(slug).then(function (data) {
      if (!data) { main.innerHTML = ''; main.appendChild(stateBox('הקורס לא נמצא', 'ייתכן שהקישור שגוי או שהקורס עוד לא פורסם.', { href: 'courses.html', text: 'לכל הקורסים' })); return null; }
      return Promise.all([w.SMData.access(data.course.id), w.SMData.progress()]).then(function (r) {
        var access = r[0], prog = r[1], c = data.course, ls = data.lessons;
        c.lessonCount = ls.length;
        c.totalSec = ls.reduce(function (s, l) { return s + (l.duration_sec || 0); }, 0);
        d.title = (c.instructor_name ? c.instructor_name + ' · ' : '') + c.title + ' · Sound Master';
        var done = ls.filter(function (l) { return prog[l.id] && prog[l.id].completed_at; }).length;
        var pct = ls.length ? Math.round(done / ls.length * 100) : 0;
        var next = nextLesson(ls, prog);
        var preview = ls.filter(function (l) { return l.is_free_preview; })[0];

        var primary;
        if (!ls.length) primary = null;
        else if (access === 'open') primary = h('a', { class: 'sm-btn sm-btn--primary', href: watchUrl(c, next), icon: done ? 'resume' : 'play' },
          done ? 'להמשיך: ' + next.title : 'להתחיל לצפות');
        else if (access === 'guest') primary = h('a', { class: 'sm-btn sm-btn--primary', href: 'enter.html?next=' + encodeURIComponent(w.location.pathname + w.location.search) }, 'כניסה לצפייה');
        else primary = UPGRADE_URL ? h('a', { class: 'sm-btn sm-btn--primary', href: UPGRADE_URL, icon: 'lock' }, 'לפתיחת הקורס') : null;
        var secondary = access !== 'open' && preview
          ? h('a', { class: 'sm-btn sm-btn--ghost', href: watchUrl(c, preview), icon: 'play' }, 'שיעור לטעימה')
          : null;

        main.innerHTML = '';
        main.appendChild(hero(c, { isPageTitle: true, actions: [primary, trailerBtn(c, mode), secondary].filter(Boolean) }));

        var hasWorkbooks = ls.some(function (l) { return l.workbook_path; });
        var panel = h('aside', { class: 'sm-panel', 'aria-label': 'מה בקורס' },
          h('h3', { text: 'מה בקורס' }),
          h('ul', { class: 'sm-panel__list' },
            h('li', { icon: 'film' }, lessonsLabel(ls.length)),
            c.totalSec ? h('li', { icon: 'clock' }, fmtTotal(c.totalSec) + ' של תוכן') : null,
            hasWorkbooks ? h('li', { icon: 'doc' }, 'חוברות עבודה להורדה') : null,
            h('li', { icon: 'resume' }, 'ממשיכים בדיוק מאיפה שעצרתם')),
          access === 'open' && ls.length
            ? h('div', { style: 'margin-top:18px' },
                h('div', { class: 'sm-sub', text: done + ' מתוך ' + ls.length + ' שיעורים הושלמו' }),
                h('div', { class: 'sm-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': 'התקדמות בקורס' },
                  h('span', { style: 'width:' + pct + '%' })))
            : null,
          primary ? primary.cloneNode(true) : null);

        main.appendChild(h('section', { class: 'sm-wrap sm-section', 'aria-labelledby': 'sm-lessons-h' },
          h('div', { class: 'sm-course-grid' },
            h('div', {},
              h('h2', { class: 'sm-h2', id: 'sm-lessons-h', text: 'השיעורים' }),
              lessonList(data, { access: access, prog: prog, currentId: access === 'open' && done ? next.id : null })),
            panel)));
      });
    });
  }

  /* ================= עמוד צפייה ================= */
  function renderWatch(mode) {
    var main = mountShell('watch', mode);
    var cSlug = param('c'), lSlug = param('l');

    w.SMData.course(cSlug).then(function (data) {
      var lesson = data && data.lessons.filter(function (l) { return l.slug === lSlug; })[0];
      if (!data || !lesson) { main.appendChild(stateBox('השיעור לא נמצא', 'ייתכן שהקישור שגוי.', { href: data ? courseUrl(data.course) : 'courses.html', text: data ? 'לעמוד הקורס' : 'לכל הקורסים' })); return null; }
      return Promise.all([w.SMData.access(data.course.id), w.SMData.progress()]).then(function (r) {
        var access = r[0], prog = r[1], c = data.course, ls = data.lessons;
        var idx = ls.indexOf(lesson), prev = ls[idx - 1], next = ls[idx + 1];
        d.title = lesson.title + ' · ' + c.title + ' · Sound Master';

        var playerEl = h('div');
        var listHolder = h('div');
        function drawList() {
          listHolder.innerHTML = '';
          listHolder.appendChild(lessonList(data, { access: access, prog: prog, currentId: lesson.id }));
        }
        drawList();

        main.appendChild(h('div', { class: 'sm-wrap' },
          h('div', { class: 'sm-watch' },
            h('div', {},
              h('a', { class: 'sm-crumb', href: courseUrl(c), icon: 'back' }, c.instructor_name ? c.instructor_name + ' · ' + c.title : c.title),
              playerEl,
              h('h1', { class: 'sm-watch__title', text: lesson.title }),
              h('p', { class: 'sm-sub', text: 'שיעור ' + (idx + 1) + ' מתוך ' + ls.length + (lesson.duration_sec ? ' · ' + fmtClock(lesson.duration_sec) : '') }),
              lesson.blurb ? h('p', { text: lesson.blurb, style: 'color:var(--sm-text-muted);max-width:68ch' }) : null,
              h('div', { class: 'sm-watch__nav' },
                prev ? h('a', { class: 'sm-btn sm-btn--ghost', href: watchUrl(c, prev) }, 'לשיעור הקודם') : null,
                next ? h('a', { class: 'sm-btn sm-btn--primary', href: watchUrl(c, next) }, 'לשיעור הבא') : null)),
            h('aside', { class: 'sm-watch__aside sm-panel', 'aria-label': 'שיעורי הקורס' },
              h('h3', { text: 'שיעורי הקורס' }), listHolder))));

        if (mode === 'live' && w.SMPlayer) {
          w.SMPlayer.mountLesson(playerEl, lesson.id, {
            title: lesson.title,
            upgradeUrl: UPGRADE_URL,
            onComplete: function (id) {
              prog[id] = { lesson_slug: id, completed_at: new Date().toISOString() };
              drawList();
            }
          });
        } else if (mode === 'fixture' && lesson.local_src && w.SMPlayer) {
          w.SMPlayer.mountLocal(playerEl, lesson);
        } else {
          playerEl.appendChild(h('div', { class: 'sm-player-placeholder', text: 'כאן יוצג הנגן המוגן: סרטון חתום מהשרת, סימן מים והמשך מאיפה שעצרתם.' }));
        }
      });
    });
  }

  /* ---------------- הפעלה ---------------- */
  function boot() {
    var page = d.body.getAttribute('data-page');
    w.SMData.ready().then(function (mode) {
      if (page === 'catalog') renderCatalog(mode);
      else if (page === 'course') renderCourse(mode);
      else if (page === 'watch') renderWatch(mode);
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);
