/*
 * js/submit-lead.js — שליחת ליד מהדפדפן אל Edge Function `submit-lead`.
 * ============================================================================
 * אין כאן כתיבה ישירה לטבלה ואין service key. רק fetch לפונקציה, עם טוקן
 * Turnstile. כל ההחלטות (אימות, שמירה) בשרת.
 *
 * שימוש:
 *   <div id="ts"></div>
 *   PortalLeads.mountTurnstile(document.getElementById('ts'));
 *   PortalLeads.submit({ name, email, phone, source: 'landing' })
 *     .then(function (r) { r.ok ? ... : show(r.error); });
 *
 * fail-closed: אין supabase.url / anonKey / turnstileSiteKey ב-PORTAL_CONFIG
 * → submit מחזיר { ok:false } ולא שולח כלום.
 * ============================================================================
 */
(function (w, d) {
  'use strict';

  var CFG = w.PORTAL_CONFIG || {};
  var SB = CFG.supabase || {};
  var SITE_KEY = CFG.turnstileSiteKey || '';
  var TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

  var tsLoading = null;
  var widgetId = null;
  var lastToken = '';

  function loadTurnstile() {
    if (tsLoading) return tsLoading;
    tsLoading = new Promise(function (resolve) {
      if (w.turnstile) return resolve(w.turnstile);
      var s = d.createElement('script');
      s.src = TS_SRC;
      s.async = true;
      s.onload = function () { resolve(w.turnstile || null); };
      s.onerror = function () { resolve(null); };
      d.head.appendChild(s);
    });
    return tsLoading;
  }

  /* מרנדר את הווידג'ט (במצב invisible/managed לפי הגדרת האתר ב-Cloudflare). */
  function mountTurnstile(el) {
    if (!el || !SITE_KEY) {
      if (!SITE_KEY) console.warn('[PortalLeads] חסר PORTAL_CONFIG.turnstileSiteKey. שליחת לידים חסומה.');
      return Promise.resolve(false);
    }
    return loadTurnstile().then(function (ts) {
      if (!ts) return false;
      widgetId = ts.render(el, {
        sitekey: SITE_KEY,
        language: 'he',
        callback: function (token) { lastToken = token; },
        'expired-callback': function () { lastToken = ''; },
        'error-callback': function () { lastToken = ''; }
      });
      return true;
    });
  }

  function utm() {
    var out = {};
    try {
      var p = new URLSearchParams(w.location.search);
      ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
        var v = p.get(k);
        if (v) out[k] = v.slice(0, 80);
      });
    } catch (_) {}
    return out;
  }

  function submit(fields) {
    fields = fields || {};
    if (!SB.url || !SB.anonKey) {
      return Promise.resolve({ ok: false, error: 'השליחה לא זמינה כרגע.' });
    }
    var token = fields.turnstileToken || lastToken;
    if (!token) {
      return Promise.resolve({ ok: false, error: 'רגע, אימות האבטחה עוד נטען. נסו שוב בעוד שנייה.' });
    }

    var payload = Object.assign({}, utm(), fields, { turnstileToken: token });

    return fetch(SB.url.replace(/\/+$/, '') + '/functions/v1/submit-lead', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SB.anonKey,
        'Authorization': 'Bearer ' + SB.anonKey
      },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        // טוקן Turnstile חד-פעמי: מאפסים אחרי כל שליחה.
        lastToken = '';
        try { if (w.turnstile && widgetId !== null) w.turnstile.reset(widgetId); } catch (_) {}
        if (res.ok && data && data.success) return { ok: true, id: data.id || null, duplicate: !!data.duplicate };
        return { ok: false, status: res.status, error: (data && data.error) || 'השליחה נכשלה. נסו שוב.' };
      });
    }).catch(function () {
      return { ok: false, error: 'אין חיבור כרגע. נסו שוב בעוד רגע.' };
    });
  }

  w.PortalLeads = { mountTurnstile: mountTurnstile, submit: submit };
})(window, document);
