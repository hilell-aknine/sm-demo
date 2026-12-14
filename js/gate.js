/*
 * js/gate.js — שער הגישה המאוחד: window.PortalGate
 * ============================================================================
 * PORTAL_CONFIG.gate.mode:
 *   "none"          כל מחובר רואה הכל.
 *   "subscription"  רק profiles.role ב-paid_customer / admin.
 *   "sequential"    שיעור N נפתח אחרי ששיעור N-1 סומן כהושלם (הראשון תמיד פתוח).
 *   "weekly"        שיעור N נפתח (N-1) * intervalDays אחרי enrolled_at
 *                   (שיעור 1 מיד, שיעור 2 אחרי שבוע...). lesson.week בתוכן דורס.
 * gate.freeSlugs   שיעורים פתוחים לכל מחובר בכל מצב (טעימה).
 * gate.intervalDays  ברירת מחדל 7.
 * gate.upgradeUrl  לאן שולחים מי שננעל במצב subscription.
 * אדמין תמיד רואה הכל.
 *
 * ⛔ fail-closed: במצב live (כל מה שאינו PORTAL_CONFIG.mode === "demo"),
 *    אין Supabase / אין סשן / אין פרופיל / mode לא מוכר / slug לא מוכר → נעול.
 *    במצב demo הכל פתוח ואין הפניות (לדמו אין מסד).
 *
 * ⚠️ זו שכבת חוויה. האכיפה האמיתית = RLS במסד + מזהי וידאו שמוגשים מהשרת.
 *    מזהה וידאו שיושב ב-content.js גלוי לכל מי שפותח כלי מפתחים.
 *
 * API:
 *   PortalGate.ready()                 → Promise<state>
 *   PortalGate.canAccess(slug)         → Promise<boolean>
 *   PortalGate.check(slug)             → Promise<{ allowed, reason, blockedBy?, unlockAt? }>
 *   PortalGate.guardPage({ admin? })   → מפנה ל-enter.html אם לא מחובר; admin:true = אדמין בלבד
 *   PortalGate.decorate(root?)         → מסמן קישורי lesson.html?id= נעולים באייקון מנעול
 *   PortalGate.mountPlayer(slug, iframe, src) → טוען את הנגן רק אם מותר, אחרת פאנל נעילה
 *   PortalGate.describe(result)        → טקסט עברי להסבר הנעילה
 *
 * דורש: js/supabase-config.js + js/supabase-client.js (בלוק auth), ו-window.CONTENT.
 * ============================================================================
 */
(function (w, d) {
  'use strict';

  var CFG = w.PORTAL_CONFIG || {};
  var G = CFG.gate || {};
  var MODES = ['none', 'subscription', 'sequential', 'weekly'];
  var MODE = G.mode === undefined || G.mode === '' ? 'none'
    : (MODES.indexOf(G.mode) !== -1 ? G.mode : 'invalid');
  var DEMO = CFG.mode === 'demo';
  var ENTER = G.enterPage || 'enter.html';
  var FREE = Array.isArray(G.freeSlugs) ? G.freeSlugs : [];
  var INTERVAL_DAYS = Number(G.intervalDays) > 0 ? Number(G.intervalDays) : 7;
  var DAY_MS = 86400000;
  var PAID_ROLES = ['paid_customer', 'admin'];

  if (MODE === 'invalid') {
    console.error('[PortalGate] gate.mode לא מוכר: "' + G.mode + '". הכל נעול (fail-closed).');
  }

  /* ---------------- תוכן ---------------- */
  function orderedLessons() {
    var C = w.CONTENT;
    if (!C || !Array.isArray(C.lessons)) return [];
    return C.lessons.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  }

  /* ---------------- מצב ---------------- */
  var stateP = null;

  function resolveState() {
    if (stateP) return stateP;

    var base = {
      demo: DEMO, available: false, signedIn: false,
      profile: null, admin: false, completed: [], now: Date.now()
    };

    if (DEMO) {
      base.available = true;
      stateP = Promise.resolve(base);
      return stateP;
    }

    var A = w.PortalAuth;
    if (!w.sb || !A || !A.available()) {
      stateP = Promise.resolve(base);   // available:false → נעול
      return stateP;
    }
    base.available = true;

    stateP = A.getSession().then(function (session) {
      if (!session) return base;
      base.signedIn = true;
      return A.getProfile().then(function (p) {
        base.profile = p || null;
        base.admin = !!(p && p.role === 'admin');
        if (MODE !== 'sequential' || !p) return base;
        return A.progress.completedSlugs().then(function (list) {
          base.completed = list || [];
          return base;
        });
      });
    }).catch(function (e) {
      console.warn('[PortalGate] בירור הגישה נכשל, נועל (fail-closed)', e);
      base.signedIn = false;
      base.profile = null;
      base.admin = false;
      return base;
    });
    return stateP;
  }

  function refresh() {
    stateP = null;
    if (w.PortalAuth) w.PortalAuth.resetCache();
    return resolveState();
  }

  /* ---------------- הכרעה (סינכרונית, על state מוכן) ---------------- */
  function evaluate(slug, st) {
    if (st.demo) return { allowed: true, reason: 'demo' };
    if (!st.available) return { allowed: false, reason: 'unavailable' };
    if (!st.signedIn) return { allowed: false, reason: 'login' };
    if (!st.profile) return { allowed: false, reason: 'profile' };
    if (st.admin) return { allowed: true, reason: 'admin' };
    if (MODE === 'invalid') return { allowed: false, reason: 'config' };
    if (MODE === 'none') return { allowed: true, reason: 'open' };
    if (slug && FREE.indexOf(slug) !== -1) return { allowed: true, reason: 'free' };

    if (MODE === 'subscription') {
      return PAID_ROLES.indexOf(st.profile.role) !== -1
        ? { allowed: true, reason: 'subscribed' }
        : { allowed: false, reason: 'subscription' };
    }

    var lessons = orderedLessons();
    var i = -1;
    for (var k = 0; k < lessons.length; k++) { if (lessons[k].slug === slug) { i = k; break; } }
    if (i === -1) return { allowed: false, reason: 'unknown' };   // לא נועלים "פתוח" על סמך חוסר ידיעה

    if (MODE === 'sequential') {
      if (i === 0) return { allowed: true, reason: 'first' };
      var prev = lessons[i - 1].slug;
      return st.completed.indexOf(prev) !== -1
        ? { allowed: true, reason: 'sequential' }
        : { allowed: false, reason: 'sequential', blockedBy: prev, blockedByTitle: lessons[i - 1].title || '' };
    }

    if (MODE === 'weekly') {
      var start = Date.parse(st.profile.enrolled_at || st.profile.created_at || '');
      if (isNaN(start)) return { allowed: false, reason: 'profile' };
      var week = parseInt(lessons[i].week, 10);
      if (!(week >= 1)) week = i + 1;
      var unlockAt = start + (week - 1) * INTERVAL_DAYS * DAY_MS;
      return st.now >= unlockAt
        ? { allowed: true, reason: 'weekly' }
        : { allowed: false, reason: 'weekly', unlockAt: unlockAt };
    }

    return { allowed: false, reason: 'config' };
  }

  function check(slug) {
    return resolveState().then(function (st) { return evaluate(slug, st); });
  }
  function canAccess(slug) {
    return check(slug).then(function (r) { return !!r.allowed; });
  }

  /* ---------------- טקסטים ---------------- */
  function fmtDate(ms) {
    try {
      return new Intl.DateTimeFormat('he-IL', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem'
      }).format(new Date(ms));
    } catch (_) { return new Date(ms).toLocaleDateString('he-IL'); }
  }

  function describe(r) {
    if (!r || r.allowed) return '';
    switch (r.reason) {
      case 'login': return 'השיעור הזה פתוח למי שמחובר לפורטל.';
      case 'subscription': return 'השיעור הזה חלק מהמסלול המלא.';
      case 'sequential': return 'השיעור ייפתח אחרי שמסיימים את ' +
        (r.blockedByTitle ? '"' + r.blockedByTitle + '"' : 'השיעור הקודם') + '.';
      case 'weekly': return 'השיעור ייפתח ב' + fmtDate(r.unlockAt) + '.';
      case 'unavailable': return 'הפורטל לא זמין כרגע. נסו שוב בעוד כמה דקות.';
      case 'profile': return 'החשבון עוד לא הושלם. כדאי לפנות אלינו ונסדר.';
      default: return 'השיעור הזה עוד לא פתוח.';
    }
  }

  /* ---------------- ניווט ---------------- */
  function here() {
    return (w.location.pathname.split('/').pop() || 'index.html') + (w.location.search || '');
  }
  function toEnter() {
    w.location.replace(ENTER + '?next=' + encodeURIComponent(here()));
  }

  function contactHref() {
    var c = CFG.contact || {};
    if (G.upgradeUrl) return G.upgradeUrl;
    if (c.whatsapp) return 'https://wa.me/' + String(c.whatsapp).replace(/\D/g, '');
    if (c.email) return 'mailto:' + c.email;
    return '';
  }

  /* ---------------- סגנון (טוקנים של התבנית בלבד) ---------------- */
  function injectStyle() {
    if (d.getElementById('pg-style')) return;
    var s = d.createElement('style');
    s.id = 'pg-style';
    s.textContent =
      '.pg-locked{opacity:.55;cursor:not-allowed;}' +
      '.pg-locked:hover{opacity:.7;}' +
      '.pg-lock-ic{margin-inline-start:var(--space-2,8px);color:var(--accent-gold,currentColor);font-size:.85em;}' +
      '.pg-panel{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
        'gap:var(--space-3,12px);padding:var(--space-6,24px);text-align:center;direction:rtl;' +
        'background:var(--bg-elevated);color:var(--text-primary);font-family:var(--font-body,sans-serif);}' +
      '.pg-panel__ic{font-size:36px;color:var(--accent-gold-hover,currentColor);}' +
      '.pg-panel__t{font-family:var(--font-display,inherit);font-size:var(--fs-xl,22px);font-weight:700;margin:0;}' +
      '.pg-panel__s{color:var(--text-muted);font-size:var(--fs-sm,14px);line-height:1.7;margin:0;max-width:34ch;}' +
      '.pg-btn{display:inline-flex;align-items:center;gap:8px;border:0;cursor:pointer;text-decoration:none;' +
        'padding:10px 20px;border-radius:var(--radius-pill,999px);font:700 var(--fs-sm,14px) var(--font-body,sans-serif);' +
        'background:var(--accent-gold);color:var(--text-on-gold);}' +
      '.pg-btn:hover{background:var(--accent-gold-hover);}' +
      '.pg-btn[disabled]{opacity:.6;cursor:default;}' +
      '.pg-complete{display:flex;justify-content:center;margin:var(--space-4,16px) 0;}' +
      '.pg-toast{position:fixed;bottom:88px;inset-inline:16px;margin:0 auto;max-width:420px;z-index:10040;' +
        'padding:12px 16px;border-radius:var(--radius-md,12px);text-align:center;direction:rtl;' +
        'background:var(--bg-elevated);color:var(--text-primary);box-shadow:var(--shadow-md,none);' +
        'font:500 var(--fs-sm,14px)/1.6 var(--font-body,sans-serif);border:1px solid var(--border-subtle,transparent);}' +
      'body.pg-lesson-locked .lms-tabs,body.pg-lesson-locked .lms-tab-pane,body.pg-lesson-locked #plChapters{display:none !important;}';
    (d.head || d.documentElement).appendChild(s);
  }

  var toastTimer = null;
  function toast(text) {
    if (!text) return;
    var t = d.querySelector('.pg-toast');
    if (!t) {
      t = d.createElement('div');
      t.className = 'pg-toast';
      t.setAttribute('role', 'status');
      d.body.appendChild(t);
    }
    t.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3500);
  }

  /* ---------------- guardPage ---------------- */
  function hide() { d.documentElement.style.visibility = 'hidden'; }
  function reveal() { d.documentElement.style.visibility = ''; }

  function renderBlocked(title, text) {
    function run() {
      injectStyle();
      reveal();
      var main = d.createElement('main');
      main.className = 'pg-panel';
      main.style.position = 'fixed';
      main.style.zIndex = '10030';
      main.innerHTML = '<div class="pg-panel__ic"><i class="fa-solid fa-lock" aria-hidden="true"></i></div>' +
        '<h1 class="pg-panel__t"></h1><p class="pg-panel__s"></p>' +
        '<a class="pg-btn" href="index.html">חזרה לעמוד הראשי</a>';
      main.querySelector('.pg-panel__t').textContent = title;
      main.querySelector('.pg-panel__s').textContent = text;
      d.body.innerHTML = '';
      d.body.appendChild(main);
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run); else run();
  }

  function guardPage(opts) {
    opts = opts || {};
    if (DEMO) return resolveState();
    hide();   // בלי הבזק של תוכן מוגן לפני שההכרעה חוזרת
    return resolveState().then(function (st) {
      if (!st.available || !st.signedIn) { toEnter(); return st; }
      if (!st.profile) {
        // לא מפנים ל-enter.html: שם יש סשן והוא היה מחזיר לכאן, לולאה.
        renderBlocked('החשבון עוד לא מוכן', describe({ allowed: false, reason: 'profile' }));
        return st;
      }
      if (opts.admin && !st.admin) {
        renderBlocked('המסך הזה לצוות בלבד', 'הבית שלך נמצא בעמוד הראשי.');
        return st;
      }
      reveal();
      return st;
    });
  }

  /* ---------------- decorate: מנעול על קישורים ---------------- */
  var clickWired = false;

  function slugFromHref(href) {
    var m = /[?&]id=([^&#]+)/.exec(href || '');
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (_) { return m[1]; }
  }

  function decorate(root) {
    root = root || d;
    injectStyle();
    return resolveState().then(function (st) {
      var links = root.querySelectorAll('a[href*="lesson.html?id="]');
      for (var i = 0; i < links.length; i++) {
        var a = links[i];
        var slug = slugFromHref(a.getAttribute('href'));
        if (!slug) continue;
        var r = evaluate(slug, st);
        var icon = a.querySelector('.lms-sb-lesson__status i, .lms-res-card__icon i');

        if (!r.allowed) {
          a.classList.add('pg-locked');
          a.setAttribute('aria-disabled', 'true');
          a.setAttribute('data-lock-reason', r.reason);
          a.setAttribute('title', describe(r));
          if (icon) icon.className = 'fa-solid fa-lock';
          else if (!a.querySelector('.pg-lock-ic')) {
            var li = d.createElement('i');
            li.className = 'fa-solid fa-lock pg-lock-ic';
            li.setAttribute('aria-hidden', 'true');
            a.appendChild(li);
          }
        } else {
          a.classList.remove('pg-locked');
          a.removeAttribute('aria-disabled');
          a.removeAttribute('data-lock-reason');
          var own = a.querySelector('.pg-lock-ic');
          if (own) own.parentNode.removeChild(own);
          if (st.completed.indexOf(slug) !== -1) {
            a.classList.add('pg-done');
            if (icon && a.className.indexOf('--current') === -1 && a.querySelector('.lms-sb-lesson__status')) {
              icon.className = 'fa-solid fa-check';
            }
          }
        }
      }

      if (!clickWired) {
        clickWired = true;
        d.addEventListener('click', function (e) {
          var a = e.target && e.target.closest ? e.target.closest('a.pg-locked') : null;
          if (!a) return;
          e.preventDefault();
          e.stopPropagation();
          if (a.getAttribute('data-lock-reason') === 'login') { toEnter(); return; }
          toast(a.getAttribute('title'));
        }, true);
      }
      return st;
    });
  }

  /* ---------------- mountPlayer: הנגן נטען רק אם מותר ---------------- */
  function lockPanel(host, r) {
    var p = d.createElement('div');
    p.className = 'pg-panel';
    p.innerHTML = '<div class="pg-panel__ic"><i class="fa-solid fa-lock" aria-hidden="true"></i></div>' +
      '<p class="pg-panel__t">השיעור עוד נעול</p><p class="pg-panel__s"></p>';
    p.querySelector('.pg-panel__s').textContent = describe(r);

    var cta = null;
    if (r.reason === 'login' || r.reason === 'unavailable') {
      cta = d.createElement('a');
      cta.href = ENTER + '?next=' + encodeURIComponent(here());
      cta.textContent = 'כניסה לפורטל';
    } else if (r.reason === 'sequential' && r.blockedBy) {
      cta = d.createElement('a');
      cta.href = 'lesson.html?id=' + encodeURIComponent(r.blockedBy);
      cta.textContent = 'לשיעור הקודם';
    } else if (r.reason === 'subscription' && contactHref()) {
      cta = d.createElement('a');
      cta.href = contactHref();
      cta.target = '_blank';
      cta.rel = 'noopener';
      cta.textContent = 'לפתיחת המסלול המלא';
    }
    if (cta) { cta.className = 'pg-btn'; p.appendChild(cta); }

    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.appendChild(p);
  }

  function completeButton(slug, anchor) {
    if (!w.PortalAuth || DEMO) return;
    var wrap = d.createElement('div');
    wrap.className = 'pg-complete';
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'pg-btn';
    b.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i><span>סיימתי את השיעור</span>';
    b.addEventListener('click', function () {
      b.disabled = true;
      w.PortalAuth.progress.markComplete(slug).then(function (res) {
        if (res && res.ok) {
          b.querySelector('span').textContent = 'השיעור סומן כהושלם';
          stateP = null;
          decorate(d);
        } else {
          b.disabled = false;
          toast('השמירה לא הצליחה. נסו שוב בעוד רגע.');
        }
      });
    });
    wrap.appendChild(b);
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
  }

  function mountPlayer(slug, iframe, src) {
    if (!iframe) return Promise.resolve(null);
    injectStyle();
    return check(slug).then(function (r) {
      if (r.allowed) {
        iframe.src = src;
        d.body.classList.remove('pg-lesson-locked');
        if (MODE === 'sequential' && r.reason !== 'demo') {
          resolveState().then(function (st) {
            if (st.completed.indexOf(slug) === -1) completeButton(slug, iframe.parentNode);
          });
        }
      } else {
        iframe.removeAttribute('src');
        d.body.classList.add('pg-lesson-locked');
        lockPanel(iframe.parentNode, r);
      }
      return r;
    });
  }

  w.PortalGate = {
    mode: MODE,
    ready: resolveState,
    refresh: refresh,
    check: check,
    canAccess: canAccess,
    guardPage: guardPage,
    decorate: decorate,
    mountPlayer: mountPlayer,
    describe: describe
  };
})(window, document);
