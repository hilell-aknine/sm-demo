/* =====================================================================
   marketing-tools.js — חבילת מדידה מותנית-הסכמה (בלוק analytics)
   GA4 + Meta Pixel + Microsoft Clarity (הקלטות סשן + מפות חום).
   ---------------------------------------------------------------------
   מקור המזהים: window.PORTAL_CONFIG.analytics = { ga4, metaPixel, clarity }
   (portal.config.js נטען ראשון בכל עמוד).

   חוקים:
   • שום טרקר לא נטען לפני הסכמה מפורשת ('all'). null / 'essential' = חסום.
   • מזהה ריק = הטרקר הזה פשוט כבוי, בשקט, בלי שגיאות.
   • אין אף מזהה מוגדר = אין גם באנר (אין למה לבקש הסכמה).
   • opt-out עוצר מיד: clarity('stop') + fbq('consent','revoke').
   • מפתח ההסכמה: cookie_consent_v2, ערכים 'all' | 'essential'.
     מיגרציה אוטומטית מ-v1 ('cookie_consent_approved' === 'true').
   • Clarity חייב להופיע במדיניות הפרטיות (ראה snippets/privacy-clarity-paragraph.html).

   API ציבורי:
     window.initializeTracking()          — מפעיל אם יש הסכמה (בטוח לקריאה חוזרת)
     window.MarketingTools.optIn()/optOut()
     window.MarketingTools.track(evt, p)  — אירוע Pixel סטנדרטי (Lead וכו')
     window.MarketingTools.trackEvent(n,p)— אירוע מותאם ל-GA4 + Pixel
     window.MarketingTools.showBanner()   — הצגה חוזרת של הבאנר (מדף פרטיות)
   ===================================================================== */
(function (w, d) {
  'use strict';

  var PC = w.PORTAL_CONFIG || {};
  var A = PC.analytics || {};
  var GA4_ID = String(A.ga4 || '').trim();
  var META_PIXEL_ID = String(A.metaPixel || '').trim();
  var CLARITY_ID = String(A.clarity || '').trim();
  var PRIVACY_URL = (PC.privacyPolicyUrl || '/privacy-policy.html');

  var CONSENT_KEY = 'cookie_consent_v2';   // 'all' | 'essential'
  var started = false;

  /* ── מצב הסכמה ─────────────────────────────────────────────────── */
  function getConsent() {
    try { return w.localStorage.getItem(CONSENT_KEY); } catch (e) { return null; }
  }
  function setConsent(v) {
    try { w.localStorage.setItem(CONSENT_KEY, v); } catch (e) {}
  }
  function allowed() { return getConsent() === 'all'; }
  function configured() { return !!(GA4_ID || META_PIXEL_ID || CLARITY_ID); }

  // מיגרציה מ-v1 (בוליאני) ל-v2 (רמה).
  try {
    if (w.localStorage.getItem('cookie_consent_approved') === 'true' && !getConsent()) {
      setConsent('all');
      w.localStorage.removeItem('cookie_consent_approved');
    }
  } catch (e) {}

  /* ── טוענים (כל אחד מותנה במזהה מלא) ───────────────────────────── */
  function loadScript(src) {
    var s = d.createElement('script');
    s.async = true; s.src = src;
    (d.head || d.documentElement).appendChild(s);
  }

  function loadGA4() {
    if (!GA4_ID || w.gtag) return;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () { w.dataLayer.push(arguments); };
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID));
    w.gtag('js', new Date());
    w.gtag('config', GA4_ID, { anonymize_ip: true });
  }

  function loadPixel() {
    if (!META_PIXEL_ID) return;
    if (!w.fbq) {
      var n = w.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!w._fbq) w._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      loadScript('https://connect.facebook.net/en_US/fbevents.js');
    }
    w.fbq('consent', 'grant');
    w.fbq('init', META_PIXEL_ID);
    w.fbq('track', 'PageView');
  }

  function loadClarity() {
    if (!CLARITY_ID || w.clarity) return;
    w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
    loadScript('https://www.clarity.ms/tag/' + encodeURIComponent(CLARITY_ID));
  }

  /* ── נקודת הכניסה — רק אחרי הסכמה ────────────────────────────── */
  function initializeTracking() {
    if (started || !allowed() || !configured()) return;
    started = true;
    loadGA4();
    loadPixel();
    loadClarity();
  }

  /* ── opt-out ───────────────────────────────────────────────────── */
  function stopTracking() {
    try { if (typeof w.clarity === 'function') w.clarity('stop'); } catch (e) {}
    try { if (typeof w.fbq === 'function') w.fbq('consent', 'revoke'); } catch (e) {}
    // GA4 לא נטען יותר בביקורים הבאים (אין הסכמה).
  }

  /* ── באנר הסכמה (RTL · עברית · צבעים מ-PORTAL_CONFIG.pwa) ────────── */
  function removeBanner(banner) {
    banner.classList.remove('pc-show');
    setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 350);
  }

  function showBanner(force) {
    if (!configured()) return;              // אין מה לבקש עליו הסכמה
    if (!force && getConsent()) return;     // כבר הוחלט
    if (d.getElementById('pc-cookie-banner')) return;

    var pwa = PC.pwa || {};
    var surface = pwa.themeColor || '#1f2933';
    var accent = pwa.accentColor || '#ffffff';

    if (!d.getElementById('pc-cookie-style')) {
      var st = d.createElement('style');
      st.id = 'pc-cookie-style';
      st.textContent = [
        '#pc-cookie-banner{position:fixed;inset-inline:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;',
        'max-width:520px;margin-inline:auto;background:var(--pc-cc-surface);color:#fff;',
        'border:1px solid rgba(255,255,255,.16);border-top:3px solid var(--pc-cc-accent);border-radius:14px;',
        'box-shadow:0 12px 40px rgba(0,0,0,.35);padding:16px 18px;',
        "font-family:inherit;direction:rtl;text-align:right;",
        'opacity:0;transform:translateY(12px);transition:opacity .35s ease,transform .35s ease;}',
        '#pc-cookie-banner.pc-show{opacity:1;transform:translateY(0);}',
        '#pc-cookie-banner p{margin:0 0 12px;font-size:14px;line-height:1.6;color:rgba(255,255,255,.92);}',
        '#pc-cookie-banner a{color:#fff;font-weight:700;text-decoration:underline;}',
        '#pc-cookie-banner .pc-cc-row{display:flex;gap:10px;flex-wrap:wrap;}',
        '#pc-cookie-banner button{flex:1 1 auto;min-height:44px;padding:10px 18px;border-radius:10px;',
        'font-family:inherit;font-weight:700;font-size:14px;cursor:pointer;border:1px solid transparent;}',
        '#pc-cc-accept{background:var(--pc-cc-accent);color:var(--pc-cc-surface);border-color:rgba(255,255,255,.5);}',
        '#pc-cc-reject{background:transparent;color:#fff;border-color:rgba(255,255,255,.35);}'
      ].join('');
      d.head.appendChild(st);
    }

    var banner = d.createElement('div');
    banner.id = 'pc-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-label', 'הודעת עוגיות');
    banner.style.setProperty('--pc-cc-surface', surface);
    banner.style.setProperty('--pc-cc-accent', accent);
    banner.innerHTML =
      '<p>אנחנו משתמשים בעוגיות כדי להבין איך משתמשים בפורטל ולשפר אותו, ' +
      'כולל כלי מדידה והקלטת גלישה אנונימית. הכל רק בהסכמה. ' +
      '<a href="' + PRIVACY_URL + '" target="_blank" rel="noopener">מדיניות הפרטיות</a></p>' +
      '<div class="pc-cc-row">' +
      '<button id="pc-cc-accept" type="button">אישור</button>' +
      '<button id="pc-cc-reject" type="button">רק הכרחיות</button>' +
      '</div>';

    function mount() {
      d.body.appendChild(banner);
      requestAnimationFrame(function () { banner.classList.add('pc-show'); });
      banner.querySelector('#pc-cc-accept').addEventListener('click', function () {
        setConsent('all');
        removeBanner(banner);
        initializeTracking();
      });
      banner.querySelector('#pc-cc-reject').addEventListener('click', function () {
        setConsent('essential');
        removeBanner(banner);
        stopTracking();
      });
    }

    if (d.body) mount();
    else d.addEventListener('DOMContentLoaded', mount);
  }

  /* ── API ציבורי ────────────────────────────────────────────────── */
  w.initializeTracking = initializeTracking;
  w.MarketingTools = {
    initializeTracking: initializeTracking,
    stopTracking: stopTracking,
    optIn: function () { setConsent('all'); initializeTracking(); },
    optOut: function () { setConsent('essential'); stopTracking(); },
    consent: getConsent,
    isConfigured: configured,
    showBanner: function () { showBanner(true); },
    /* אירוע Pixel סטנדרטי (למשל 'Lead', 'CompleteRegistration'). no-op בלי הסכמה/מזהה. */
    track: function (evt, params) {
      if (!started || !w.fbq) return;
      try { w.fbq('track', evt, params || {}); } catch (e) {}
    },
    /* אירוע מותאם: GA4 event + Pixel trackCustom. no-op בלי הסכמה/מזהה. */
    trackEvent: function (name, params) {
      if (!started) return;
      try { if (w.gtag) w.gtag('event', name, params || {}); } catch (e) {}
      try { if (w.fbq) w.fbq('trackCustom', name, params || {}); } catch (e) {}
    }
  };

  /* ── הפעלה: אישר בעבר → מיד · לא החליט → באנר · דחה → כלום ────── */
  if (allowed()) {
    initializeTracking();
  } else if (!getConsent()) {
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { showBanner(false); });
    else showBanner(false);
  }
})(window, document);
