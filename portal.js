/*
 * portal.js — עמוד הבית של פורטל הדמו (מעטפת LMS של בית המטפלים).
 * מזין הכל מ-window.CONTENT בלבד. אפס המצאה: כל טקסט/מספר מגיע מ-content.js.
 * סקשנים בלי דאטה מוסתרים אוטומטית — הפורטל תמיד נראה שלם.
 */
(function () {
  'use strict';

  var C = window.CONTENT;
  if (!C) return;
  var lessons = (C.lessons || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  var showcase = lessons.filter(function (l) { return l.slug === C.showcaseSlug; })[0] || lessons[0];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function thumb(id) { return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; }
  function lessonUrl(l) { return 'lesson.html?id=' + encodeURIComponent(l.slug); }
  function show(id) { var el = document.getElementById(id); if (el) el.hidden = false; }

  /* ---------- מיתוג רץ: כותרת, לוגו, שם ---------- */
  function renderBrand() {
    var p = C.profile || {}, b = C.brand || {};
    document.title = (p.name || '') + ' · ' + (b.portalName || 'פורטל הלמידה');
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

  /* ---------- סיידבר ---------- */
  function renderSidebar() {
    var nav = document.getElementById('sbNav');
    if (!nav) return;
    var items = lessons.map(function (l) {
      return '' +
        '<a class="lms-sb-lesson" href="' + lessonUrl(l) + '">' +
        '  <span class="lms-sb-lesson__status"><i class="fa-solid fa-play"></i></span>' +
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
    if (toggle && mod) {
      toggle.addEventListener('click', function () { mod.classList.toggle('lms-sb-mod--open'); });
    }
  }

  /* ---------- הירו: שיעור ההדגמה ---------- */
  function renderHero() {
    var first = showcase;
    if (!first) return;
    var title = document.getElementById('heroTitle');
    var sub = document.getElementById('heroSub');
    var thumbEl = document.getElementById('heroThumb');
    var cap = document.getElementById('heroCaption');
    var cta = document.getElementById('heroCta');
    var video = document.getElementById('heroVideo');
    var hdBtn = document.getElementById('hdContinueBtn');
    var meta = document.getElementById('heroProgressMeta');

    if (title) title.textContent = first.title;
    if (sub) sub.textContent = first.blurb || (C.profile && C.profile.tagline) || '';
    /* Not every client's course lives on YouTube. With an empty id the thumb URL
       becomes .../vi//hqdefault.jpg, which 404s and leaves a broken-image frame in the
       hero. Hiding just the <img> is not enough — the button around it still renders as
       an empty black box. Drop the whole preview and let the CTA carry the hero. */
    if (thumbEl) {
      var heroVideo = document.getElementById('heroVideo');
      if (first.id) {
        thumbEl.src = thumb(first.id);
        thumbEl.alt = first.title;
        if (heroVideo) heroVideo.style.display = '';
      } else {
        thumbEl.removeAttribute('src');
        if (heroVideo) heroVideo.style.display = 'none';
      }
    }
    if (cap) cap.textContent = first.duration ? ('שיעור · ' + first.duration) : 'השיעור הראשון';
    if (meta) meta.textContent = lessons.length + ' שיעורי עומק ממתינים לך';

    function go() { window.location.href = lessonUrl(first); }
    if (cta) cta.addEventListener('click', go);
    if (video) video.addEventListener('click', go);
    if (hdBtn) hdBtn.addEventListener('click', go);
  }

  /* ---------- סטטיסטיקות ---------- */
  function renderStats() {
    var row = document.getElementById('statsRow');
    if (!row) return;
    if (!(C.stats || []).length) { row.style.display = 'none'; return; }
    var icons = [
      { cls: 'lms-stat__icon--books', fa: 'fa-user-graduate' },
      { cls: 'lms-stat__icon--time', fa: 'fa-heart' },
      { cls: 'lms-stat__icon--streak', fa: 'fa-magnifying-glass-chart' }
    ];
    row.innerHTML = (C.stats || []).map(function (s, i) {
      var ic = icons[i % icons.length];
      return '' +
        '<div class="lms-stat">' +
        '  <div class="lms-stat__icon ' + ic.cls + '"><i class="fa-solid ' + ic.fa + '"></i></div>' +
        '  <div class="lms-stat__value">' + esc(s.number) + '</div>' +
        '  <div class="lms-stat__label">' + esc(s.label) + '</div>' +
        '</div>';
    }).join('');
  }

  /* ---------- כרטיסי שיעורים ---------- */
  function renderLessonCards() {
    var row = document.getElementById('lessonsRow');
    if (!row) return;
    row.innerHTML = lessons.map(function (l) {
      var meta = (l.duration ? l.duration + ' · ' : '') + (l.blurb || '');
      var badge = l.slug === (showcase && showcase.slug)
        ? '<span class="tpl-badge">שיעור הדגמה מלא</span>' : '';
      return '' +
        '<a class="lms-res-card lms-res-card--gold" href="' + lessonUrl(l) + '">' +
        '  <div class="lms-res-card__icon"><i class="fa-solid fa-play"></i></div>' +
        '  <div class="lms-res-card__body">' +
        '    <div class="lms-res-card__t">' + esc(l.title) + ' ' + badge + '</div>' +
        '    <div class="lms-res-card__s">' + esc(meta) + '</div>' +
        '  </div>' +
        '</a>';
    }).join('');
  }

  /* ---------- המשך צפייה: סרטונים מהערוץ ---------- */
  function renderVideos() {
    var row = document.getElementById('videosRow');
    if (!row) return;
    var lessonIds = {};
    lessons.forEach(function (l) { lessonIds[l.id] = true; });
    var vids = (C.videos || []).filter(function (v) { return !lessonIds[v.id]; }).slice(0, 8);
    if (!vids.length) return;
    show('videosSection');
    row.innerHTML = vids.map(function (v) {
      return '' +
        '<a class="tpl-vid" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">' +
        '  <span class="tpl-vid__thumb"><img loading="lazy" src="' + thumb(v.id) + '" alt=""><i class="fa-solid fa-play"></i></span>' +
        '  <span class="tpl-vid__t">' + esc(v.title) + '</span>' +
        '</a>';
    }).join('');
  }

  /* ---------- הסילבוס המלא ---------- */
  function renderSyllabus() {
    var row = document.getElementById('syllabusRow');
    if (!row) return;
    var syl = C.syllabus || [];
    if (!syl.length) return;
    show('syllabusSection');
    var heading = document.getElementById('syllabusHeading');
    if (heading && C.course && C.course.name) heading.textContent = 'המסלול המלא · ' + C.course.name;
    row.innerHTML = syl.map(function (ch) {
      var points = (ch.points || []).map(function (p) {
        return '<li><i class="fa-solid fa-check"></i><span>' + esc(p) + '</span></li>';
      }).join('');
      return '' +
        '<div class="tpl-syl">' +
        '  <span class="tpl-syl__n">' + esc(ch.n) + '</span>' +
        '  <div class="tpl-syl__body">' +
        '    <h4 class="tpl-syl__t">' + esc(ch.title) + '</h4>' +
        (points ? '    <ul class="tpl-syl__points">' + points + '</ul>' : '') +
        '  </div>' +
        '</div>';
    }).join('');
  }

  /* ---------- טעימת מורה AI ---------- */
  function renderMentorTaste() {
    var m = C.mentor || {};
    var demo = (showcase && showcase.mentorDemo) || [];
    if (!m.name || !demo.length || !showcase) return;
    show('mentorSection');
    var title = document.getElementById('mentorTitle');
    var intro = document.getElementById('mentorIntro');
    var chips = document.getElementById('mentorChips');
    if (title) title.textContent = m.name + ' · ' + (m.subtitle || 'מורה AI אישי');
    if (intro) intro.textContent = m.intro || '';
    if (chips) {
      chips.innerHTML = demo.slice(0, 3).map(function (d) {
        return '<a class="tpl-chip" href="' + lessonUrl(showcase) + '#ai">' + esc(d.q) + '</a>';
      }).join('');
    }
  }

  /* ---------- המלצות ---------- */
  function renderTestimonials() {
    var row = document.getElementById('testimonialsRow');
    if (!row) return;
    var items = (C.testimonials || []).slice(0, 6);
    if (!items.length) return;
    show('testimonialsSection');
    row.innerHTML = items.map(function (t) {
      return '' +
        '<figure class="tpl-quote">' +
        '  <blockquote>' + esc(t.text) + '</blockquote>' +
        '  <figcaption><i class="fa-solid fa-heart"></i> ' + esc(t.name) + '</figcaption>' +
        '</figure>';
    }).join('');
  }

  /* ---------- סיידבר מובייל (hamburger + scrim + bnav) ---------- */
  function wireMobileSidebar() {
    var body = document.body;
    var burger = document.getElementById('hdHamburger');
    var scrim = document.getElementById('sbScrim');
    var bnavLessons = document.getElementById('bnavLessons');
    function close() { body.classList.remove('sb-open'); }
    function toggle() { body.classList.toggle('sb-open'); }
    if (burger) burger.addEventListener('click', toggle);
    if (bnavLessons) bnavLessons.addEventListener('click', toggle);
    if (scrim) scrim.addEventListener('click', close);
    var nav = document.getElementById('sbNav');
    if (nav) nav.addEventListener('click', function (e) {
      if (e.target.closest('.lms-sb-lesson')) close();
    });
  }

  /* ---------- חיפוש בסיידבר ---------- */
  function wireSearch() {
    var input = document.getElementById('sbSearch');
    if (!input) return;
    input.addEventListener('input', function () {
      var q = (input.value || '').trim();
      var items = document.querySelectorAll('#sbNav .lms-sb-lesson');
      items.forEach(function (el) {
        var t = el.querySelector('.lms-sb-lesson__title');
        var show = !q || (t && t.textContent.indexOf(q) !== -1);
        el.style.display = show ? '' : 'none';
      });
    });
  }

  function init() {
    renderBrand();
    renderSidebar();
    renderHero();
    renderStats();
    renderLessonCards();
    renderVideos();
    renderSyllabus();
    renderMentorTaste();
    renderTestimonials();
    wireMobileSidebar();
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
