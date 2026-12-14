/*
 * js/sm-player.js — נגן מוגן של Sound Master: window.SMPlayer
 * ============================================================================
 * הדף לא מכיר אף פעם את מזהה הסרטון אצל הספק. הוא מבקש מ-get-playback כתובת
 * embed חתומה לפי מזהה שיעור, ומקבל אותה רק אחרי בדיקות זכאות ומכשיר בשרת.
 *
 * מה הנגן עושה:
 *   • iframe מהספק (Bunny בפרודקשן, youtube_dev בפיתוח בלבד).
 *   • סימן מים: המייל של הצופה, שזז כל 25 שניות. הרתעה מפני הקלטת מסך, לא DRM.
 *   • המשך צפייה: קופץ לנקודה האחרונה, שומר כל 10 שנ' + בהשהיה + ביציאה.
 *     ב-90% מהסרטון השיעור מסומן כהושלם.
 *   • שגיאות בעברית: לא מחובר / אין זכאות / מגבלת מכשירים / סרטון לא מוכן.
 *
 * תלויות: window.sb (supabase-config.js), window.PortalAuth (supabase-client.js).
 *
 * API:
 *   SMPlayer.mountLesson(el, lessonId, opts?)  → Promise<{ ok, error? }>
 *   SMPlayer.mountTrailer(el, courseId)        → Promise<{ ok, error? }>
 *   SMPlayer.deviceId()                        → המזהה האקראי של הדפדפן הזה
 *   opts: { onComplete(lessonId), upgradeUrl, loginUrl }
 *
 * פרוטוקולי זמן:
 *   bunny       → player.js (postMessage, context:'player.js'). ⚠️ לאמת מול embed
 *                 אמיתי של Bunny ברגע שיש ספרייה. נקודה פתוחה ב-primer.
 *   youtube_dev → postMessage {event:'listening'} + infoDelivery (enablejsapi=1).
 * ============================================================================
 */
(function (w, d) {
  'use strict';
  if (w.SMPlayer) return;

  var SAVE_EVERY_MS = 10000;
  var COMPLETE_AT = 0.9;
  var DEVICE_KEY = 'sm_device_id';

  var MESSAGES = {
    auth_required: 'כדי לצפות בשיעור צריך להתחבר.',
    no_access: 'השיעור הזה לא כלול במנוי שלך.',
    device_limit: 'החשבון כבר פעיל במספר המכשירים המרבי. לשחרור מכשיר פנו אלינו.',
    video_not_ready: 'הסרטון עדיין בעיבוד. נסו שוב בעוד כמה דקות.',
    not_found: 'השיעור לא נמצא.',
    not_configured: 'הצפייה לא זמינה כרגע. אנחנו על זה.',
    offline: 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.',
    server_error: 'משהו השתבש. נסו לרענן את הדף.'
  };

  function deviceId() {
    var id = null;
    try { id = w.localStorage.getItem(DEVICE_KEY); } catch (e) { /* מצב פרטי */ }
    if (id && /^[A-Za-z0-9_-]{16,64}$/.test(id)) return id;
    var bytes = new Uint8Array(16);
    w.crypto.getRandomValues(bytes);
    id = Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    try { w.localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* בלי אחסון: מזהה חדש בכל טעינה */ }
    return id;
  }

  /* functions.invoke מחזיר שגיאת HTTP בלי הגוף. מוציאים את קוד השגיאה מה-Response. */
  function invoke(body) {
    if (!w.sb) return Promise.resolve({ ok: false, error: 'not_configured' });
    return w.sb.functions.invoke('get-playback', { body: body }).then(function (r) {
      if (!r.error) return r.data || { ok: false, error: 'server_error' };
      var ctx = r.error.context;
      if (ctx && typeof ctx.json === 'function') {
        return ctx.json().then(function (j) { return j || { ok: false, error: 'server_error' }; },
          function () { return { ok: false, error: 'server_error' }; });
      }
      return { ok: false, error: 'offline' };
    }).catch(function () { return { ok: false, error: 'offline' }; });
  }

  function el(tag, cls, text) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function showError(root, code, opts) {
    root.innerHTML = '';
    var box = el('div', 'sm-player__error');
    box.setAttribute('role', 'alert');
    box.appendChild(el('p', 'sm-player__error-text', MESSAGES[code] || MESSAGES.server_error));
    var link = null;
    if (code === 'auth_required') {
      link = el('a', 'sm-player__error-cta', 'להתחברות');
      link.href = (opts && opts.loginUrl) || 'enter.html?next=' + encodeURIComponent(w.location.pathname + w.location.search);
    } else if (code === 'no_access' && opts && opts.upgradeUrl) {
      link = el('a', 'sm-player__error-cta', 'לפתיחת הקורס');
      link.href = opts.upgradeUrl;
    }
    if (link) box.appendChild(link);
    root.appendChild(box);
  }

  function frame(root, url, title) {
    root.innerHTML = '';
    var wrap = el('div', 'sm-player__frame');
    var iframe = d.createElement('iframe');
    iframe.src = url;
    iframe.title = title || 'נגן וידאו';
    iframe.setAttribute('allow', 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.loading = 'eager';
    wrap.appendChild(iframe);
    root.appendChild(wrap);
    return { wrap: wrap, iframe: iframe };
  }

  /* סימן מים: pointer-events:none, כך שלא חוסם שליטה בנגן. במסך מלא של ה-iframe
     הוא לא נראה (מגבלת דפדפן). ההגנה החזקה יותר = סימן מים בצד הספק (Bunny DRM). */
  function watermark(wrap, text) {
    if (!text) return function () {};
    var mark = el('div', 'sm-player__watermark', text);
    mark.setAttribute('aria-hidden', 'true');
    wrap.appendChild(mark);
    function move() {
      mark.style.top = (8 + Math.random() * 74) + '%';
      mark.style.left = (6 + Math.random() * 60) + '%';
    }
    move();
    var t = w.setInterval(move, 25000);
    return function () { w.clearInterval(t); };
  }

  /* ------------ מתאמי זמן: כל אחד מחזיר { seek(s), onTime(cb) } ------------ */
  function playerjsAdapter(iframe) {
    var cbs = [], ready = false, pendingSeek = null;
    function send(method, value) {
      var msg = { context: 'player.js', version: '0.0.11', method: method };
      if (value !== undefined) msg.value = value;
      if (method === 'addEventListener') msg.listener = value;
      iframe.contentWindow && iframe.contentWindow.postMessage(JSON.stringify(msg), '*');
    }
    w.addEventListener('message', function (e) {
      if (e.source !== iframe.contentWindow) return;
      var m = e.data;
      if (typeof m === 'string') { try { m = JSON.parse(m); } catch (x) { return; } }
      if (!m || m.context !== 'player.js') return;
      if (m.event === 'ready' && !ready) {
        ready = true;
        send('addEventListener', 'timeupdate');
        send('addEventListener', 'pause');
        if (pendingSeek) send('setCurrentTime', pendingSeek);
      } else if (m.event === 'timeupdate' && m.value) {
        cbs.forEach(function (cb) { cb(+m.value.seconds || 0, +m.value.duration || 0, false); });
      } else if (m.event === 'pause') {
        cbs.forEach(function (cb) { cb(null, null, true); });
      }
    });
    return {
      seek: function (s) { if (ready) send('setCurrentTime', s); else pendingSeek = s; },
      onTime: function (cb) { cbs.push(cb); }
    };
  }

  function youtubeAdapter(iframe) {
    var cbs = [], pendingSeek = null, listening = false;
    function cmd(func, args) {
      iframe.contentWindow && iframe.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: func, args: args || [] }), '*');
    }
    iframe.addEventListener('load', function () {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
    });
    w.addEventListener('message', function (e) {
      if (e.source !== iframe.contentWindow) return;
      var m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
      if (!m || m.event !== 'infoDelivery' || !m.info) return;
      if (!listening) { listening = true; if (pendingSeek) { cmd('seekTo', [pendingSeek, true]); pendingSeek = null; } }
      if (typeof m.info.currentTime === 'number') {
        var dur = typeof m.info.duration === 'number' ? m.info.duration : 0;
        cbs.forEach(function (cb) { cb(m.info.currentTime, dur, false); });
      }
      if (m.info.playerState === 2) cbs.forEach(function (cb) { cb(null, null, true); });
    });
    return {
      seek: function (s) { if (listening) cmd('seekTo', [s, true]); else pendingSeek = s; },
      onTime: function (cb) { cbs.push(cb); }
    };
  }

  /* ------------ שמירת התקדמות ------------ */
  function trackProgress(adapter, lessonId, opts) {
    var last = 0, duration = 0, lastSaved = 0, done = false;
    var PA = w.PortalAuth;
    if (!PA || !PA.progress) return;

    function save(force) {
      var now = Date.now();
      if (!force && now - lastSaved < SAVE_EVERY_MS) return;
      if (last < 1) return;
      lastSaved = now;
      PA.progress.save(lessonId, Math.floor(last));
    }

    adapter.onTime(function (sec, dur, paused) {
      if (paused) { save(true); return; }
      last = sec; if (dur) duration = dur;
      save(false);
      if (!done && duration > 0 && last / duration >= COMPLETE_AT) {
        done = true;
        PA.progress.markComplete(lessonId, Math.floor(last));
        if (opts && typeof opts.onComplete === 'function') opts.onComplete(lessonId);
      }
    });

    /* supabase-js לא שורד pagehide, וגם Promise לא מספיק להיפתר בזמן היציאה.
       לכן הסשן נשמר מראש (ומתרענן בכל שמירה), והשמירה ביציאה היא fetch keepalive סינכרוני. */
    var session = null;
    function refreshSession() { PA.getSession().then(function (s) { session = s; }); }
    refreshSession();
    d.addEventListener('portal:progress', refreshSession);

    w.addEventListener('pagehide', function () {
      var cfg = (w.PORTAL_CONFIG && w.PORTAL_CONFIG.supabase) || {};
      if (last < 1 || !session || !cfg.url) return;
      try {
        fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/lessons_progress?on_conflict=user_id,lesson_slug', {
          method: 'POST',
          keepalive: true,
          headers: {
            apikey: cfg.anonKey,
            Authorization: 'Bearer ' + session.access_token,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({ user_id: session.user.id, lesson_slug: lessonId, watched_seconds: Math.floor(last) })
        });
      } catch (e) { /* יציאה מהדף: אין למי לדווח */ }
    });
  }

  function mountLesson(root, lessonId, opts) {
    opts = opts || {};
    root.classList.add('sm-player');
    root.setAttribute('aria-busy', 'true');
    return invoke({ kind: 'lesson', lesson_id: lessonId, device_id: deviceId() }).then(function (r) {
      root.removeAttribute('aria-busy');
      if (!r || !r.ok) { showError(root, (r && r.error) || 'server_error', opts); return { ok: false, error: r && r.error }; }
      var f = frame(root, r.embed_url, opts.title);
      watermark(f.wrap, r.watermark);
      var adapter = r.provider === 'youtube_dev' ? youtubeAdapter(f.iframe) : playerjsAdapter(f.iframe);
      if (r.resume_seconds > 5) adapter.seek(r.resume_seconds);
      trackProgress(adapter, lessonId, opts);
      return { ok: true, resumed: r.resume_seconds || 0 };
    });
  }

  function mountTrailer(root, courseId) {
    root.classList.add('sm-player');
    return invoke({ kind: 'trailer', course_id: courseId }).then(function (r) {
      if (!r || !r.ok) { showError(root, (r && r.error) || 'server_error'); return { ok: false, error: r && r.error }; }
      frame(root, r.embed_url, 'טריילר');
      return { ok: true };
    });
  }

  w.SMPlayer = { mountLesson: mountLesson, mountTrailer: mountTrailer, deviceId: deviceId };
})(window, document);
