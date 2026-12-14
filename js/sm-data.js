/*
 * js/sm-data.js — שכבת הנתונים של עמודי Sound Master: window.SMData
 * ============================================================================
 * מצבים:
 *   live     → יש window.sb: קורסים ושיעורים מ-Supabase (RLS: רק מה שפורסם).
 *   fixture  → אין sb, ורק במחשב מקומי (file:// / localhost): נטען js/sm-fixture.js
 *              עם נתוני דוגמה מסומנים, כדי לראות עיצוב לפני שיש פרויקט Supabase.
 *   offline  → אין sb בפרודקשן: מצב שגיאה. אף פעם לא נתוני דוגמה מול גולש אמיתי.
 *
 * כל פונקציה מחזירה Promise ולא זורקת. כשל = ערך ריק.
 *
 * API:
 *   SMData.ready()            → Promise<mode>
 *   SMData.courses()          → [course + { lessonIds, lessonCount, totalSec }]
 *   SMData.course(slug)       → { course, modules, lessons } | null
 *   SMData.access(courseId)   → 'guest' | 'locked' | 'open'
 *   SMData.progress()         → { [lessonId]: { watched_seconds, completed_at } }
 * ============================================================================
 */
(function (w, d) {
  'use strict';
  if (w.SMData) return;

  var COURSE_COLS = 'id,slug,title,subtitle,instructor_name,instructor_title,description,cover_url,trailer_video_id,category,price_agorot,sort_order';
  var LESSON_COLS = 'id,course_id,module_id,slug,title,blurb,duration_sec,sort_order,is_free_preview,workbook_path';

  function isLocal() {
    return w.location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|hilell-aknine\.github\.io)$/.test(w.location.hostname);
  }

  var readyP = null;
  function ready() {
    if (readyP) return readyP;
    if (w.sb) { readyP = Promise.resolve('live'); return readyP; }
    if (!isLocal()) { readyP = Promise.resolve('offline'); return readyP; }
    readyP = new Promise(function (resolve) {
      var s = d.createElement('script');
      s.src = 'js/sm-fixture.js';
      s.onload = function () {
        if (!w.SM_FIXTURE) { resolve('offline'); return; }
        /* תצוגה מקדימה של כיווני מיתוג: ?brand=b-night / c-tape. מקומי בלבד. */
        var brand = new URLSearchParams(w.location.search).get('brand');
        if (!brand || !/^[a-z]-[a-z]+$/.test(brand)) { resolve('fixture'); return; }
        var l = d.createElement('link');
        l.rel = 'stylesheet'; l.href = 'css/brands/' + brand + '.css';
        l.onload = l.onerror = function () { resolve('fixture'); };
        d.head.appendChild(l);
      };
      s.onerror = function () { resolve('offline'); };
      d.head.appendChild(s);
    });
    return readyP;
  }

  function bySort(a, b) { return (a.sort_order || 0) - (b.sort_order || 0); }

  function withStats(courses, lessons) {
    return courses.map(function (c) {
      var mine = lessons.filter(function (l) { return l.course_id === c.id; });
      return Object.assign({}, c, {
        lessonIds: mine.map(function (l) { return l.id; }),
        lessonCount: mine.length,
        totalSec: mine.reduce(function (s, l) { return s + (l.duration_sec || 0); }, 0)
      });
    });
  }

  function courses() {
    return ready().then(function (mode) {
      if (mode === 'fixture') {
        var F = w.SM_FIXTURE;
        return withStats(F.courses.slice().sort(bySort), F.lessons);
      }
      if (mode !== 'live') return [];
      return Promise.all([
        w.sb.from('courses').select(COURSE_COLS).order('sort_order'),
        w.sb.from('course_lessons').select('id,course_id,duration_sec')
      ]).then(function (r) {
        return withStats((r[0] && r[0].data) || [], (r[1] && r[1].data) || []);
      });
    }).catch(function () { return []; });
  }

  function course(slug) {
    return ready().then(function (mode) {
      if (mode === 'fixture') {
        var F = w.SM_FIXTURE;
        var c = F.courses.filter(function (x) { return x.slug === slug; })[0];
        if (!c) return null;
        return {
          course: c,
          modules: F.modules.filter(function (m) { return m.course_id === c.id; }).sort(bySort),
          lessons: F.lessons.filter(function (l) { return l.course_id === c.id; }).sort(bySort)
        };
      }
      if (mode !== 'live') return null;
      return w.sb.from('courses').select(COURSE_COLS).eq('slug', slug).maybeSingle().then(function (r) {
        var c = r && r.data;
        if (!c) return null;
        return Promise.all([
          w.sb.from('course_modules').select('id,title,sort_order').eq('course_id', c.id).order('sort_order'),
          w.sb.from('course_lessons').select(LESSON_COLS).eq('course_id', c.id).order('sort_order')
        ]).then(function (rr) {
          return { course: c, modules: (rr[0] && rr[0].data) || [], lessons: (rr[1] && rr[1].data) || [] };
        });
      });
    }).catch(function () { return null; });
  }

  /* שכבת תצוגה בלבד. ההחלטה האמיתית ב-get-playback (sm_has_access בשרת). */
  function access(courseId) {
    return ready().then(function (mode) {
      if (mode === 'fixture') return w.SM_FIXTURE.access || 'locked';
      if (mode !== 'live' || !w.PortalAuth) return 'guest';
      return w.PortalAuth.getSession().then(function (s) {
        if (!s) return 'guest';
        return w.sb.rpc('sm_my_access', { p_course: courseId }).then(function (r) {
          return r && r.data === true ? 'open' : 'locked';
        });
      });
    }).catch(function () { return 'guest'; });
  }

  function progress() {
    return ready().then(function (mode) {
      var rows = [];
      if (mode === 'fixture') rows = w.SM_FIXTURE.progress || [];
      else if (mode === 'live' && w.PortalAuth) return w.PortalAuth.progress.list().then(toMap);
      return toMap(rows);
    }).catch(function () { return {}; });
    function toMap(rows) {
      var m = {};
      (rows || []).forEach(function (r) { m[r.lesson_slug] = r; });
      return m;
    }
  }

  w.SMData = { ready: ready, courses: courses, course: course, access: access, progress: progress };
})(window, document);
