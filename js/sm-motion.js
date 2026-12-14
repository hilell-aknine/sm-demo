/*
 * js/sm-motion.js — מפעיל את שכבת התנועה (css/sm-motion.css). בלי ספריות.
 * ============================================================================
 * • מוסיף html.sm-motion רק אם הדפדפן תומך ב-IntersectionObserver ולא ביקשו פחות תנועה.
 *   בלי הקובץ הזה (או עם שגיאה בו) כל התוכן גלוי כרגיל.
 * • העמודים מצוירים דינמית (sm-pages.js), ולכן MutationObserver מתייג אלמנטים חדשים
 *   לחשיפה בגלילה. אין שינוי בקוד העמודים.
 * • פרלקסה: requestAnimationFrame + scroll פסיבי, רק להירו, רק כשהוא על המסך.
 * • מקום לטריילרים: כרטיס עם data-preview יקבל וידאו שקט בריחוף (כשיהיו טריילרים מדניאל).
 * ============================================================================
 */
(function (w, d) {
  'use strict';
  var reduce = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in w)) return;
  d.documentElement.classList.add('sm-motion');

  var REVEAL = '.sm-section__head, .sm-card, .sm-band, .sm-panel, .sm-lesson, .sm-module__title, .sm-watch__title, .sm-progress';

  /* ---------- חשיפה בגלילה ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  function tag(root) {
    if (!root.querySelectorAll) return;
    var list = root.matches && root.matches(REVEAL) ? [root] : [];
    list = list.concat([].slice.call(root.querySelectorAll(REVEAL)));
    list.forEach(function (el) {
      if (el.classList.contains('sm-rv') || el.closest('.sm-hero')) return;
      /* מדרגות לפי המיקום בין האחים (כרטיסים בשורה, שיעורים ברשימה) */
      var i = 0, s = el.previousElementSibling;
      while (s && i < 8) { i++; s = s.previousElementSibling; }
      el.style.setProperty('--sm-i', i);
      el.classList.add('sm-rv');
      io.observe(el);
    });
    decorate(root);
  }

  /* ---------- אקולייזר: בכרטיסים ובשיעור הנוכחי ---------- */
  function eq(inline) {
    var s = d.createElement('span');
    s.className = 'sm-eq' + (inline ? ' sm-eq--inline' : '');
    s.setAttribute('aria-hidden', 'true');
    for (var k = 0; k < 4; k++) s.appendChild(d.createElement('i'));
    return s;
  }
  function decorate(root) {
    [].slice.call(root.querySelectorAll ? root.querySelectorAll('.sm-card') : []).forEach(function (c) {
      if (!c.querySelector('.sm-eq')) c.appendChild(eq(false));
    });
    [].slice.call(root.querySelectorAll ? root.querySelectorAll('.sm-lesson.is-current .sm-lesson__n') : []).forEach(function (n) {
      if (n.querySelector('.sm-eq')) return;
      var digits = d.createElement('span');
      digits.className = 'sm-lesson__digits';
      digits.textContent = n.textContent;
      n.textContent = '';
      n.appendChild(digits);
      n.appendChild(eq(true));
    });
  }

  /* ---------- מכונת כתיבה: כותרת שנכתבת בזמן אמת ----------
     כל אות עוטפת span שמור-מקום (visibility), כך שאין קפיצת פריסה. קוראי מסך מקבלים את הטקסט המלא מ-aria-label.
     קצב אנושי: 40-110ms לאות, עצירה אחרי נקודה, סמן מהבהב שנשאר בסוף. */
  var TYPE = '.sm-band h2, [data-sm-type]';
  var typeIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      typeIO.unobserve(e.target);
      setTimeout(function () { runType(e.target); }, 350);
    });
  }, { threshold: 0.6 });

  function prepType(el) {
    if (el._smType) return;
    var text = el.textContent;
    if (!text.trim()) return;
    el._smType = true;
    el.setAttribute('aria-label', text);
    el.classList.add('sm-type');
    el.textContent = '';
    var chars = [];
    Array.from(text).forEach(function (ch) {
      var s = d.createElement('span');
      s.className = 'sm-type__ch';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = ch;
      el.appendChild(s);
      chars.push(s);
    });
    var caret = d.createElement('span');
    caret.className = 'sm-type__caret';
    caret.setAttribute('aria-hidden', 'true');
    el.insertBefore(caret, el.firstChild);
    el._smChars = chars; el._smCaret = caret;
    typeIO.observe(el);
  }

  function runType(el) {
    var chars = el._smChars, caret = el._smCaret, i = 0;
    el.classList.add('is-typing');
    (function next() {
      if (i >= chars.length) { el.classList.remove('is-typing'); el.classList.add('is-typed'); return; }
      var ch = chars[i];
      ch.classList.add('is-on');
      ch.parentNode.insertBefore(caret, ch.nextSibling);
      i++;
      var c = ch.textContent;
      var delay = 40 + Math.random() * 70;
      if (c === '.') delay = 520;
      else if (c === ' ') delay += 40;
      setTimeout(next, delay);
    })();
  }

  function typeScan(root) {
    if (!root.querySelectorAll) return;
    if (root.matches && root.matches(TYPE)) prepType(root);
    [].forEach.call(root.querySelectorAll(TYPE), prepType);
  }

  new MutationObserver(function (muts) {
    muts.forEach(function (m) { [].forEach.call(m.addedNodes, function (node) { if (node.nodeType === 1) { tag(node); typeScan(node); } }); });
  }).observe(d.documentElement, { childList: true, subtree: true });

  /* ---------- פרלקסה בהירו + ניווט ---------- */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    w.requestAnimationFrame(function () {
      ticking = false;
      var y = w.scrollY || 0;
      var nav = d.querySelector('.sm-nav');
      if (nav) nav.classList.toggle('is-scrolled', y > 12);
      var art = d.querySelector('.sm-hero__art');
      if (art && y < w.innerHeight * 1.2) art.style.setProperty('--sm-parallax', Math.round(y * 0.28) + 'px');
    });
  }
  w.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- טריילר בריחוף (מוכן לעתיד) ----------
     כרטיס עם data-preview="<url>" יקבל וידאו שקט שמתנגן רק בריחוף ונעצר ביציאה.
     כרגע אף כרטיס לא מסומן: אין טריילרים. כשיהיו: כתובת חתומה מ-get-playback, לא קובץ גלוי. */
  d.addEventListener('pointerover', function (e) {
    var c = e.target.closest && e.target.closest('.sm-card[data-preview]');
    if (!c || c._sv) return;
    var v = d.createElement('video');
    v.src = c.getAttribute('data-preview'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;opacity:0;transition:opacity .5s';
    c.appendChild(v); c._sv = v;
    v.play().then(function () { v.style.opacity = '1'; }).catch(function () {});
    c.addEventListener('pointerleave', function stop() { v.style.opacity = '0'; setTimeout(function () { v.remove(); c._sv = null; }, 500); c.removeEventListener('pointerleave', stop); });
  });
})(window, document);
