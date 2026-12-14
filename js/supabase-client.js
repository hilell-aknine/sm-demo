/*
 * js/supabase-client.js — שכבת הזהות וההתקדמות הגנרית: window.PortalAuth
 * ============================================================================
 * נשען על window.sb (js/supabase-config.js). כל פונקציה מחזירה Promise
 * ולעולם לא זורקת: כשל = ערך ריק / { ok:false }. מסך לא נשבר בגלל רשת.
 *
 * ⚠️ isAdmin() כאן הוא שכבת תצוגה בלבד. ההרשאה האמיתית = RLS + is_admin()
 *    במסד. גם אם מישהו ישנה את זה בקונסול, הוא לא יקבל שורה אחת נוספת.
 *
 * API:
 *   PortalAuth.available()            → האם יש לקוח Supabase
 *   PortalAuth.getSession()           → session | null   (מהזיכרון, בלי רשת)
 *   PortalAuth.getUser()              → user | null      (מאומת מול השרת, במטמון)
 *   PortalAuth.getProfile(force?)     → { id, full_name, phone, email, role, enrolled_at, created_at } | null
 *   PortalAuth.isAdmin()              → boolean
 *   PortalAuth.signOut(redirectTo?)   → מנתק ומנקה מטמון
 *   PortalAuth.updateProfile({full_name, phone})
 *   PortalAuth.progress.list()        → [{ lesson_slug, completed_at, watched_seconds }]
 *   PortalAuth.progress.get(slug)
 *   PortalAuth.progress.save(slug, watchedSeconds)   → שומר נקודת צפייה (לא מסמן סיום)
 *   PortalAuth.progress.markComplete(slug, watchedSeconds?)
 *   PortalAuth.progress.completedSlugs() → [slug]
 * ============================================================================
 */
(function (w, d) {
  'use strict';

  if (w.PortalAuth) return;

  var PROFILE_COLS = 'id, full_name, phone, email, role, enrolled_at, created_at';

  var userP = null;
  var profileP = null;
  var progressP = null;

  function sb() { return w.sb || null; }
  function available() { return !!sb(); }

  function resetCache() { userP = null; profileP = null; progressP = null; }

  function getSession() {
    var c = sb();
    if (!c) return Promise.resolve(null);
    return c.auth.getSession()
      .then(function (r) { return (r && r.data && r.data.session) || null; })
      .catch(function () { return null; });
  }

  /* getUser() היא קריאת רשת אמיתית (בניגוד ל-getSession). מטמון אחד לכל טעינת דף. */
  function getUser() {
    if (userP) return userP;
    var c = sb();
    if (!c) return Promise.resolve(null);
    userP = c.auth.getUser()
      .then(function (r) { return (r && r.data && r.data.user) || null; })
      .catch(function () { return null; });
    return userP;
  }

  function getProfile(force) {
    if (profileP && !force) return profileP;
    var c = sb();
    if (!c) return Promise.resolve(null);
    profileP = getUser().then(function (u) {
      if (!u) return null;
      return c.from('profiles').select(PROFILE_COLS).eq('id', u.id).maybeSingle()
        .then(function (r) { return (r && r.data) || null; });
    }).catch(function () { return null; });
    return profileP;
  }

  function isAdmin() {
    return getProfile().then(function (p) { return !!(p && p.role === 'admin'); });
  }

  function signOut(redirectTo) {
    var c = sb();
    resetCache();
    var done = function () {
      if (redirectTo) w.location.replace(redirectTo);
      return { ok: true };
    };
    if (!c) return Promise.resolve(done());
    return c.auth.signOut().then(done, done);
  }

  /* רק שדות שהלומד רשאי לשנות. role/enrolled_at נחסמים ממילא בטריגר. */
  function updateProfile(patch) {
    var c = sb();
    if (!c) return Promise.resolve({ ok: false, offline: true });
    var clean = {};
    ['full_name', 'phone'].forEach(function (k) {
      if (patch && typeof patch[k] === 'string') clean[k] = patch[k].trim().slice(0, 120);
    });
    return getUser().then(function (u) {
      if (!u) return { ok: false, guest: true };
      return c.from('profiles').update(clean).eq('id', u.id).then(function (r) {
        profileP = null;
        return { ok: !r.error, error: r.error || null };
      });
    }).catch(function (e) { return { ok: false, error: e }; });
  }

  /* ---------------- התקדמות ---------------- */
  function listProgress() {
    if (progressP) return progressP;
    var c = sb();
    if (!c) return Promise.resolve([]);
    progressP = getUser().then(function (u) {
      if (!u) return [];
      return c.from('lessons_progress')
        .select('lesson_slug, completed_at, watched_seconds, updated_at')
        .eq('user_id', u.id)
        .then(function (r) { return (r && r.data) || []; });
    }).catch(function () { return []; });
    return progressP;
  }

  function getProgress(slug) {
    return listProgress().then(function (rows) {
      for (var i = 0; i < rows.length; i++) if (rows[i].lesson_slug === slug) return rows[i];
      return null;
    });
  }

  function completedSlugs() {
    return listProgress().then(function (rows) {
      return rows.filter(function (r) { return !!r.completed_at; })
        .map(function (r) { return r.lesson_slug; });
    });
  }

  function upsertProgress(slug, fields) {
    var c = sb();
    if (!c) return Promise.resolve({ ok: false, offline: true });
    if (!slug) return Promise.resolve({ ok: false, error: 'no slug' });
    return getUser().then(function (u) {
      if (!u) return { ok: false, guest: true };
      var row = Object.assign({ user_id: u.id, lesson_slug: String(slug).slice(0, 120) }, fields);
      return c.from('lessons_progress').upsert(row, { onConflict: 'user_id,lesson_slug' })
        .then(function (r) {
          progressP = null;   // הקריאה הבאה חייבת לראות את הכתיבה
          if (!r.error) {
            d.dispatchEvent(new CustomEvent('portal:progress', { detail: { slug: slug, fields: fields } }));
          }
          return { ok: !r.error, error: r.error || null };
        });
    }).catch(function (e) { return { ok: false, error: e }; });
  }

  /* שומר נקודת צפייה בלי לגעת ב-completed_at (upsert לא דורס עמודה שלא נשלחה). */
  function saveProgress(slug, watchedSeconds) {
    var s = Math.max(0, Math.floor(Number(watchedSeconds) || 0));
    return upsertProgress(slug, { watched_seconds: s });
  }

  function markComplete(slug, watchedSeconds) {
    var f = { completed_at: new Date().toISOString() };
    if (watchedSeconds !== undefined) f.watched_seconds = Math.max(0, Math.floor(Number(watchedSeconds) || 0));
    return upsertProgress(slug, f);
  }

  /* זהות חדשה = מטמון חדש. */
  if (sb() && sb().auth && typeof sb().auth.onAuthStateChange === 'function') {
    sb().auth.onAuthStateChange(function (event) {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') resetCache();
    });
  }

  w.PortalAuth = {
    available: available,
    getSession: getSession,
    getUser: getUser,
    getProfile: getProfile,
    isAdmin: isAdmin,
    signOut: signOut,
    updateProfile: updateProfile,
    resetCache: resetCache,
    progress: {
      list: listProgress,
      get: getProgress,
      save: saveProgress,
      markComplete: markComplete,
      completedSlugs: completedSlugs
    }
  };
})(window, document);
