/*
 * js/session-guard.js — ניתוק אוטומטי של אדמין אחרי חוסר פעילות.
 * ============================================================================
 * פועל רק כשהמחובר הוא אדמין (profiles.role = 'admin'). לומדים לא מנותקים:
 * לומד שצופה בשיעור של 40 דקות בלי לגעת בעכבר לא אמור לחזור למסך כניסה.
 *
 *   PORTAL_CONFIG.auth.idleMinutes   (ברירת מחדל 15)  → ניתוק
 *   אזהרה עם ספירה לאחור 2 דקות לפני.
 *
 * מדידה לפי חותמת זמן ולא לפי setTimeout: טאב רדום מקפיא טיימרים, ומחשב
 * שחוזר משינה עדיין מנותק מיד.
 * מדיה מקומית שמתנגנת דוחה את הניתוק; iframe (יוטיוב/וימאו) לא ניתן לקריאה,
 * ולכן דף שיודע שיש צפייה קורא ל-SessionGuard.ping().
 *
 * בדיקה מקומית בלבד: ?idle=<שניות> על localhost או עם ?dev=1.
 * ============================================================================
 */
(function (w, d) {
  'use strict';

  if (w.SessionGuard) return;

  var CFG = (w.PORTAL_CONFIG && w.PORTAL_CONFIG.auth) || {};
  var minutes = Number(CFG.idleMinutes) > 0 ? Number(CFG.idleMinutes) : 15;
  var IDLE_MS = minutes * 60 * 1000;
  var WARN_MS = Math.max(IDLE_MS - 2 * 60 * 1000, Math.floor(IDLE_MS * 0.85));

  var isDev = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(w.location.hostname) ||
              /(^|[?&])dev=1(&|$)/.test(w.location.search);
  if (isDev) {
    var m = /(?:^|[?&])idle=(\d+)(?:&|$)/.exec(w.location.search);
    if (m) {
      IDLE_MS = parseInt(m[1], 10) * 1000;
      WARN_MS = Math.max(1000, Math.floor(IDLE_MS * 0.85));
      console.warn('[session-guard] מצב בדיקה: ניתוק אחרי ' + (IDLE_MS / 1000) + ' שניות.');
    }
  }

  var EVENTS = ['mousemove', 'keydown', 'touchstart', 'scroll', 'click'];
  var last = Date.now();
  var ticker = null;
  var banner = null;
  var active = false;
  var loggingOut = false;

  function hideWarning() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }

  function onActivity() { last = Date.now(); hideWarning(); }

  function showWarning(secondsLeft) {
    if (!banner) {
      banner = d.createElement('div');
      banner.setAttribute('role', 'alert');
      banner.setAttribute('data-session-guard', '1');
      banner.style.cssText =
        'position:fixed;top:0;left:0;right:0;z-index:10050;direction:rtl;' +
        'display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;' +
        'padding:10px 16px;font:600 14px/1.5 var(--font-body,system-ui,sans-serif);' +
        'background:var(--warning, var(--accent-gold));color:var(--text-on-gold);';
      var txt = d.createElement('span');
      txt.setAttribute('data-role', 'txt');
      var btn = d.createElement('button');
      btn.type = 'button';
      btn.textContent = 'אני כאן, להישאר מחובר';
      btn.style.cssText =
        'border:0;border-radius:var(--radius-pill,999px);padding:6px 14px;cursor:pointer;' +
        'font:600 13px var(--font-body,system-ui,sans-serif);' +
        'background:var(--bg-primary);color:var(--text-primary);';
      btn.addEventListener('click', onActivity);
      banner.appendChild(txt);
      banner.appendChild(btn);
      d.body.appendChild(banner);
    }
    banner.querySelector('[data-role="txt"]').textContent =
      'לא זוהתה פעילות. הניתוק יתבצע בעוד ' + secondsLeft + ' שניות.';
  }

  function localMediaPlaying() {
    try {
      var els = d.querySelectorAll('video, audio');
      for (var i = 0; i < els.length; i++) {
        if (!els[i].paused && !els[i].ended && els[i].readyState > 2) return true;
      }
    } catch (_) {}
    return false;
  }

  function enterUrl() {
    var here = (w.location.pathname.split('/').pop() || 'index.html') + (w.location.search || '');
    return 'enter.html?reason=idle&next=' + encodeURIComponent(here);
  }

  function logout() {
    if (loggingOut) return;
    if (localMediaPlaying()) { onActivity(); return; }
    loggingOut = true;
    stop();
    console.warn('[session-guard] ניתוק אוטומטי אחרי ' + (IDLE_MS / 60000).toFixed(1) + ' דקות חוסר פעילות.');
    var go = function () { w.location.replace(enterUrl()); };
    try {
      if (w.PortalAuth) { w.PortalAuth.signOut().then(go, go); return; }
      if (w.sb && w.sb.auth) { w.sb.auth.signOut().then(go, go); return; }
    } catch (_) {}
    go();
  }

  function tick() {
    var idle = Date.now() - last;
    if (idle >= IDLE_MS) return logout();
    if (idle >= WARN_MS) showWarning(Math.ceil((IDLE_MS - idle) / 1000));
  }

  function start() {
    if (active) return;
    active = true;
    last = Date.now();
    EVENTS.forEach(function (e) { w.addEventListener(e, onActivity, { passive: true }); });
    // חזרה לטאב אחרי שינה: בודקים מיד, לא מחכים לטיק הבא.
    d.addEventListener('visibilitychange', tick);
    ticker = setInterval(tick, 1000);
  }

  function stop() {
    active = false;
    if (ticker) { clearInterval(ticker); ticker = null; }
    hideWarning();
    EVENTS.forEach(function (e) { w.removeEventListener(e, onActivity); });
    d.removeEventListener('visibilitychange', tick);
  }

  /* מפעיל רק לאדמין מחובר. בלי Supabase (דמו / עמוד ציבורי) אין מה לנתק. */
  function evaluate() {
    if (!w.PortalAuth || !w.PortalAuth.available()) return;
    w.PortalAuth.getSession().then(function (s) {
      if (!s) { stop(); return; }
      return w.PortalAuth.isAdmin().then(function (admin) {
        if (admin) start(); else stop();
      });
    }).catch(function () { /* שקט: שומר לא מפיל דף */ });
  }

  function init() {
    evaluate();
    if (w.sb && w.sb.auth && typeof w.sb.auth.onAuthStateChange === 'function') {
      w.sb.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_OUT') stop();
        else if (event === 'SIGNED_IN') { if (w.PortalAuth) w.PortalAuth.resetCache(); evaluate(); }
      });
    }
  }

  w.SessionGuard = {
    ping: function () { if (active) onActivity(); },
    get active() { return active; },
    idleMs: IDLE_MS
  };

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
