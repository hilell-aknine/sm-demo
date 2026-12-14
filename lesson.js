/*
 * lesson.js — עמוד שיעור בפורטל הדמו (מעטפת LMS זהה לבית המטפלים).
 * מרכיב: סיידבר, נגן, סיכום, מורה AI (סטטי כברירת מחדל / חי דרך /api/chat),
 * חוברת עבודה ומשחק תרגול. אפס המצאה: הכל מ-window.CONTENT.
 * טאב בלי תוכן (אין חוברת/משחק לשיעור) מוסתר אוטומטית.
 */
(function () {
  'use strict';

  var C = window.CONTENT;
  if (!C) return;
  var lessons = (C.lessons || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  var mentor = C.mentor || {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function qparam(k) {
    var m = new RegExp('[?&]' + k + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function lessonUrl(l) { return 'lesson.html?id=' + encodeURIComponent(l.slug); }

  /* ספק הווידאו: 'youtube' (ברירת מחדל, תואם לאחור) או 'vimeo'. */
  function providerOf(l) { return (l && l.provider) === 'vimeo' ? 'vimeo' : 'youtube'; }
  function embedUrl(l) {
    if (providerOf(l) === 'vimeo') {
      return 'https://player.vimeo.com/video/' + encodeURIComponent(l.id) +
        '?autoplay=0&muted=0&loop=0&portrait=0&title=0&byline=0&controls=1&dnt=1';
    }
    return 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(l.id) +
      '?rel=0&modestbranding=1&playsinline=1&enablejsapi=1';
  }

  /* קפיצה לחותמת זמן בנגן. שני הספקים נשלטים ב-postMessage, בלי ספריות חיצוניות. */
  function seekTo(sec) {
    var frame = document.getElementById('plVideo');
    if (!frame || !frame.contentWindow) return;
    if (providerOf(lesson) === 'vimeo') {
      frame.contentWindow.postMessage({ method: 'setCurrentTime', value: sec }, 'https://player.vimeo.com');
      frame.contentWindow.postMessage({ method: 'play' }, 'https://player.vimeo.com');
    } else {
      frame.contentWindow.postMessage(JSON.stringify({
        event: 'command', func: 'seekTo', args: [sec, true]
      }), 'https://www.youtube-nocookie.com');
      frame.contentWindow.postMessage(JSON.stringify({
        event: 'command', func: 'playVideo', args: []
      }), 'https://www.youtube-nocookie.com');
    }
    var v = document.querySelector('.lms-pl-video');
    if (v) v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (h && m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
    return (h ? h + ':' : '') + mm + ':' + ss;
  }

  // איתור השיעור הנוכחי
  var slug = qparam('id');
  var idx = 0;
  for (var i = 0; i < lessons.length; i++) { if (lessons[i].slug === slug) { idx = i; break; } }
  var lesson = lessons[idx] || lessons[0];
  if (!lesson) return;

  /* ---------- מיתוג רץ ---------- */
  function renderBrand() {
    var p = C.profile || {}, b = C.brand || {};
    var mark = document.getElementById('hdBrandMark');
    var portalName = document.getElementById('hdPortalName');
    var name = document.getElementById('hdName');
    var role = document.getElementById('hdRole');
    if (mark) mark.textContent = b.logoMark || (p.name || '')[0] || '';
    if (portalName) portalName.textContent = b.portalName || 'פורטל הלמידה';
    if (name) name.textContent = p.name || '';
    if (role) role.textContent = b.roleLabel || '';
    var count = document.getElementById('hdLessonCount');
    if (count) count.textContent = lessons.length;
    var sbCount = document.getElementById('sbCount');
    if (sbCount) sbCount.textContent = lessons.length + ' שיעורים';
  }

  /* ---------- סיידבר (עם סימון השיעור הנוכחי) ---------- */
  function renderSidebar() {
    var nav = document.getElementById('sbNav');
    if (!nav) return;
    var items = lessons.map(function (l) {
      var current = l.slug === lesson.slug;
      return '' +
        '<a class="lms-sb-lesson' + (current ? ' lms-sb-lesson--current' : '') + '" href="' + lessonUrl(l) + '">' +
        '  <span class="lms-sb-lesson__status"><i class="fa-solid ' + (current ? 'fa-play' : 'fa-circle') + '"></i></span>' +
        '  <span class="lms-sb-lesson__title">' + esc(l.title) + '</span>' +
        '  <span class="lms-sb-lesson__dur">' + esc(l.duration || '') + '</span>' +
        '</a>';
    }).join('');

    nav.innerHTML = '' +
      '<div class="lms-sb-mod lms-sb-mod--open" data-module="0">' +
      '  <button class="lms-sb-item lms-sb-item--active" type="button" id="sbModToggle">' +
      '    <span class="lms-sb-item__icon"><i class="fa-solid fa-layer-group"></i></span>' +
      '    <span class="lms-sb-item__label">שיעורי עומק</span>' +
      '    <span class="lms-sb-item__count">' + lessons.length + '</span>' +
      '    <span class="lms-sb-item__chev"><i class="fa-solid fa-chevron-down"></i></span>' +
      '  </button>' +
      '  <div class="lms-sb-mod__lessons">' + items + '</div>' +
      '</div>';

    var mod = nav.querySelector('.lms-sb-mod');
    var toggle = document.getElementById('sbModToggle');
    if (toggle && mod) toggle.addEventListener('click', function () { mod.classList.toggle('lms-sb-mod--open'); });
  }

  /* ---------- כותרת + וידאו + ניווט prev/next ---------- */
  function renderHead() {
    document.title = lesson.title + ' · ' + ((C.profile && C.profile.name) || 'פורטל הלמידה');
    var t = document.getElementById('plTitle');
    var dur = document.getElementById('plDuration');
    var video = document.getElementById('plVideo');
    if (t) t.textContent = lesson.title;
    if (dur) dur.textContent = lesson.duration || '';
    if (video) {
      if (window.PortalGate) PortalGate.mountPlayer(lesson.slug, video, embedUrl(lesson));
      else video.src = embedUrl(lesson);
    }

    var prev = document.getElementById('plPrev');
    var next = document.getElementById('plNext');
    if (prev) {
      if (idx > 0) prev.addEventListener('click', function () { window.location.href = lessonUrl(lessons[idx - 1]); });
      else prev.disabled = true;
    }
    if (next) {
      if (idx < lessons.length - 1) next.addEventListener('click', function () { window.location.href = lessonUrl(lessons[idx + 1]); });
      else next.disabled = true;
    }
  }

  /* ---------- פרקים בתוך השיעור (קפיצה בזמן) ----------
   * חיוני לשיעורים ארוכים: כל פריט הוא { t: <שניות>, title: "..." } (אופציונלי blurb).
   * בלי chapters הרכיב מוסתר לגמרי — התנהגות התבנית הישנה נשמרת.
   */
  function renderChapters() {
    var host = document.getElementById('plChapters');
    if (!host) return;
    var ch = (lesson.chapters || []).slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    if (!ch.length) { host.hidden = true; return; }
    host.hidden = false;

    host.innerHTML = '' +
      '<button class="lms-ch__toggle" type="button" id="plChToggle" aria-expanded="true">' +
      '  <span class="lms-ch__toggle-l"><i class="fa-solid fa-list-ul"></i>' +
      '    <b>פרקים בשיעור</b><span class="lms-ch__count">' + ch.length + '</span></span>' +
      '  <i class="fa-solid fa-chevron-up lms-ch__chev"></i>' +
      '</button>' +
      '<ol class="lms-ch__list" id="plChList">' +
      ch.map(function (c, i) {
        return '<li><button class="lms-ch__item" type="button" data-t="' + (c.t || 0) + '">' +
          '<span class="lms-ch__num">' + (i + 1) + '</span>' +
          '<span class="lms-ch__time">' + fmtTime(c.t) + '</span>' +
          '<span class="lms-ch__txt"><b>' + esc(c.title) + '</b>' +
          (c.blurb ? '<em>' + esc(c.blurb) + '</em>' : '') + '</span>' +
          '<i class="fa-solid fa-play lms-ch__play"></i></button></li>';
      }).join('') +
      '</ol>';

    host.addEventListener('click', function (e) {
      var btn = e.target.closest('.lms-ch__item');
      if (btn) {
        seekTo(parseInt(btn.getAttribute('data-t'), 10) || 0);
        host.querySelectorAll('.lms-ch__item').forEach(function (b) { b.classList.remove('is-playing'); });
        btn.classList.add('is-playing');
        return;
      }
      if (e.target.closest('#plChToggle')) {
        var open = host.classList.toggle('lms-ch--closed');
        var tg = document.getElementById('plChToggle');
        if (tg) tg.setAttribute('aria-expanded', open ? 'false' : 'true');
      }
    });
  }

  /* ---------- סיכום השיעור ---------- */
  function renderSummary() {
    var host = document.getElementById('summaryBody');
    if (!host) return;
    var s = lesson.summary;
    if (!s) { host.innerHTML = '<p style="color:var(--text-on-light-muted);">הסיכום לשיעור הזה יעלה בקרוב.</p>'; return; }
    var html = '';
    if (s.paragraph) html += '<p style="margin:0 0 1rem;font-size:.98rem;">' + esc(s.paragraph) + '</p>';
    if (s.points && s.points.length) {
      html += '<ul style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:.7rem;">';
      html += s.points.map(function (p) {
        return '<li style="display:flex;gap:.6rem;align-items:flex-start;">' +
          '<i class="fa-solid fa-star" style="color:var(--accent-gold-deep);margin-top:.28rem;font-size:.8rem;flex:none;"></i>' +
          '<span>' + esc(p) + '</span></li>';
      }).join('');
      html += '</ul>';
    }
    host.innerHTML = html;
  }

  /* ---------- חוברת עבודה (תצוגה מקדימה + קישור לחוברת המלאה) ---------- */
  function renderWorkbook() {
    var host = document.getElementById('workbookBody');
    var tab = document.getElementById('tabWorkbook');
    var wb = lesson.workbook;
    if (!wb || !(wb.sections || []).length) { if (tab) tab.style.display = 'none'; return; }
    if (!host) return;
    var html = '';
    if (wb.intro) html += '<p style="margin:0 0 1rem;font-size:.98rem;">' + esc(wb.intro) + '</p>';
    html += '<ul style="list-style:none;padding:0;margin:0 0 1.2rem;display:flex;flex-direction:column;gap:.55rem;">';
    html += (wb.sections || []).map(function (sec) {
      return '<li style="display:flex;gap:.6rem;align-items:flex-start;">' +
        '<i class="fa-solid fa-pen-to-square" style="color:var(--accent-gold-deep);margin-top:.28rem;font-size:.8rem;flex:none;"></i>' +
        '<span>' + esc(sec.title) + '</span></li>';
    }).join('');
    html += '</ul>';
    html += '<a class="lms-hero__cta" style="display:inline-flex;width:auto;padding:0 1.4rem;height:46px;text-decoration:none;align-items:center;" ' +
      'href="workbook.html?id=' + encodeURIComponent(lesson.slug) + '">' +
      '<i class="fa-solid fa-book-open"></i><span style="margin-inline-start:.5rem;">פתיחת החוברת המלאה</span></a>';
    host.innerHTML = html;
  }

  /* ---------- מורה AI ---------- */
  function initAi() {
    var msgs = document.getElementById('aiMsgs');
    var empty = document.getElementById('aiEmpty');
    var input = document.getElementById('aiInput');
    var sendBtn = document.getElementById('aiSendBtn');
    if (!msgs || !input || !sendBtn) return;

    var mentorName = document.getElementById('aiMentorName');
    if (mentorName && mentor.name) {
      mentorName.textContent = mentor.name + (mentor.subtitle ? ' — ' + mentor.subtitle : '');
    }
    var emptySub = document.getElementById('aiEmptySub');
    if (emptySub && mentor.intro) emptySub.textContent = mentor.intro;

    var isStatic = (mentor.mode || 'static') !== 'live';
    var history = [];
    var busy = false;
    var greeted = false;

    function bubble(text, who) {
      if (empty && empty.parentNode) empty.remove();
      var row = document.createElement('div');
      row.className = 'lms-ai-msg lms-ai-msg--' + (who === 'user' ? 'user' : 'bot');
      var av = document.createElement('div');
      av.className = 'lms-ai-msg__avatar';
      av.innerHTML = who === 'user' ? '<i class="fa-solid fa-user"></i>' : '<i class="fa-solid fa-robot"></i>';
      var b = document.createElement('div');
      b.className = 'lms-ai-msg__bubble';
      b.textContent = text;
      row.appendChild(av); row.appendChild(b);
      msgs.appendChild(row);
      msgs.scrollTop = msgs.scrollHeight;
      return b;
    }
    function typing() {
      if (empty && empty.parentNode) empty.remove();
      var row = document.createElement('div');
      row.className = 'lms-ai-msg lms-ai-msg--bot';
      row.id = 'aiTyping';
      row.innerHTML = '<div class="lms-ai-msg__avatar"><i class="fa-solid fa-robot"></i></div>' +
        '<div class="lms-ai-msg__bubble is-typing"><span></span><span></span><span></span></div>';
      msgs.appendChild(row);
      msgs.scrollTop = msgs.scrollHeight;
    }
    function stopTyping() { var t = document.getElementById('aiTyping'); if (t) t.remove(); }

    function greet() {
      if (greeted) return;
      greeted = true;
      var g = isStatic
        ? (mentor.intro || 'אפשר לבחור שאלה מלמטה ולראות איך אני עונה מתוך תוכן השיעור.')
        : (mentor.liveGreeting || 'אפשר לשאול אותי כל דבר על השיעור "' + lesson.title + '".');
      bubble(g, 'bot');
    }

    /* --- מצב סטטי: שאלות מוצעות עם תשובות כתובות מראש --- */
    function initStaticChips() {
      var chipsHost = document.getElementById('aiChips');
      var demo = lesson.mentorDemo || [];
      if (!chipsHost || !demo.length) return;
      chipsHost.hidden = false;
      chipsHost.innerHTML = demo.map(function (d, i) {
        return '<button class="tpl-chip" type="button" data-i="' + i + '">' + esc(d.q) + '</button>';
      }).join('');
      chipsHost.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-i]');
        if (!btn || busy) return;
        var d = demo[parseInt(btn.getAttribute('data-i'), 10)];
        if (!d) return;
        busy = true;
        bubble(d.q, 'user');
        typing();
        setTimeout(function () {
          stopTyping();
          bubble(d.a, 'bot');
          busy = false;
        }, 900 + Math.random() * 600);
      });
    }

    function sendStatic(text) {
      bubble(text, 'user');
      busy = true; typing();
      setTimeout(function () {
        stopTyping();
        bubble(mentor.staticReply || 'בגרסת ההדגמה אני עונה על השאלות המוצעות למטה. בפורטל המלא אענה על הכל.', 'bot');
        busy = false;
      }, 800);
    }

    function sendLive(text) {
      history.push({ role: 'user', content: text });
      busy = true; sendBtn.disabled = true; typing();
      fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history, lessonId: lesson.slug })
      }).then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, status: res.status, data: data }; });
      }).then(function (r) {
        stopTyping();
        if (r.ok && r.data && r.data.reply) {
          bubble(r.data.reply, 'bot');
          history.push({ role: 'assistant', content: r.data.reply });
        } else if (r.data && r.data.error === 'server_not_configured') {
          bubble('המורה הדיגיטלי יופעל בקרוב. בינתיים אפשר לצפות בשיעור ולתרגל במשחק.', 'bot');
        } else {
          bubble('רגע של עומס, אפשר לנסות שוב עוד רגע.', 'bot');
        }
      }).catch(function () {
        stopTyping();
        bubble('רגע של עומס, אפשר לנסות שוב עוד רגע.', 'bot');
      }).then(function () {
        busy = false; sendBtn.disabled = false; input.focus();
      });
    }

    function send() {
      if (busy) return;
      var text = (input.value || '').trim();
      if (!text) return;
      input.value = ''; input.style.height = 'auto';
      if (isStatic) sendStatic(text);
      else { bubble(text, 'user'); sendLive(text); }
    }

    sendBtn.addEventListener('click', send);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });
    input.addEventListener('input', function () {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });

    if (isStatic) initStaticChips();

    // הודעת פתיחה כשנכנסים לטאב המורה
    window.__aiGreet = greet;
  }

  /* ---------- משחק תרגול ---------- */
  var gameRendered = false;
  function renderGame() {
    if (gameRendered) return;
    gameRendered = true;
    var mount = document.getElementById('gameMount');
    if (mount && typeof window.renderLessonGame === 'function') {
      window.renderLessonGame(mount, lesson);
    }
  }

  /* ---------- טאבים ---------- */
  function wireTabs() {
    var tabs = document.querySelectorAll('.lms-tab');
    var panes = document.querySelectorAll('.lms-tab-pane');
    function activate(name) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-tab') === name;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panes.forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-pane') === name); });
      if (name === 'game') renderGame();
      if (name === 'ai' && window.__aiGreet) window.__aiGreet();
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { activate(t.getAttribute('data-tab')); });
    });
    // פתיחה ישירה של טאב דרך hash (למשל lesson.html?id=x#ai)
    var hash = (window.location.hash || '').replace('#', '');
    if (hash && document.querySelector('[data-pane="' + hash + '"]')) activate(hash);
    return activate;
  }

  /* ---------- סיידבר מובייל ---------- */
  function wireMobile(activate) {
    var body = document.body;
    var burger = document.getElementById('hdHamburger');
    var scrim = document.getElementById('sbScrim');
    var bnavLessons = document.getElementById('bnavLessons');
    var bnavAi = document.getElementById('bnavAi');
    function close() { body.classList.remove('sb-open'); }
    function toggle() { body.classList.toggle('sb-open'); }
    if (burger) burger.addEventListener('click', toggle);
    if (bnavLessons) bnavLessons.addEventListener('click', toggle);
    if (scrim) scrim.addEventListener('click', close);
    if (bnavAi) bnavAi.addEventListener('click', function () {
      if (activate) activate('ai');
      var el = document.querySelector('[data-pane="ai"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    var nav = document.getElementById('sbNav');
    if (nav) nav.addEventListener('click', function (e) { if (e.target.closest('.lms-sb-lesson')) close(); });
  }

  function wireSearch() {
    var input = document.getElementById('sbSearch');
    if (!input) return;
    input.addEventListener('input', function () {
      var q = (input.value || '').trim();
      document.querySelectorAll('#sbNav .lms-sb-lesson').forEach(function (el) {
        var t = el.querySelector('.lms-sb-lesson__title');
        el.style.display = (!q || (t && t.textContent.indexOf(q) !== -1)) ? '' : 'none';
      });
    });
  }

  function init() {
    renderBrand();
    renderSidebar();
    renderHead();
    renderChapters();
    renderSummary();
    renderWorkbook();
    initAi();
    var activate = wireTabs();
    wireMobile(activate);
    wireSearch();
    // שער גישה (בלוק gate מהקטלוג). בלי הבלוק = no-op
    if (window.PortalGate) PortalGate.decorate(document);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
