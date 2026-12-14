/**
 * Service Worker — בלוק pwa (portal-catalog).
 * ה-SW לא רואה את window.PORTAL_CONFIG, ולכן new-portal.py מחליף כאן טוקנים
 * (גרסה, סלאג, שם, צבעים) לפי block.json → "tokens".
 * חייב לשבת בשורש הדומיין כדי לקבל scope של "/".
 *
 * ⚠️ החוק היחיד שאסור להפר כאן: HTML ו-JSON הם **network-first תמיד**.
 * כבר נכווינו מ-service worker בגישת cache-first שהמשיך להגיש לגולשים
 * גרסה ישנה של האתר אחרי פריסה. הקאש כאן הוא רשת-ביטחון לניתוק אינטרנט
 * בלבד — לעולם לא מקור ראשון לתוכן.
 *
 * להעלות גרסה: מעלים את PORTAL_CONFIG.pwa.cacheVersion ומריצים מחדש את ההחלפה
 * (או עורכים ידנית את השורה למטה). ה-activate מוחק
 * אוטומטית כל קאש שלא נושא את הגרסה הנוכחית.
 */

const CACHE_VERSION = 'v1';   // ⬅️ עולה בכל שינוי JS/CSS/HTML. בלי יוצא מן הכלל.

const SHELL_CACHE = 'sound-master-shell-' + CACHE_VERSION;   // מעטפת האפליקציה (precache)
const PAGE_CACHE  = 'sound-master-pages-' + CACHE_VERSION;   // HTML + JSON — fallback לאופליין בלבד
const ASSET_CACHE = 'sound-master-assets-' + CACHE_VERSION;  // CSS / JS / פונטים / תמונות

const CURRENT_CACHES = [SHELL_CACHE, PAGE_CACHE, ASSET_CACHE];

/* precache מינימלי בכוונה: מעטפת בלבד. כל שאר הדפים נכנסים לקאש
   רק אחרי שהמשתמש ביקר בהם בפועל. */
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/css/install-prompt.css',
  '/js/pwa-register.js',
  '/js/install-prompt.js',
  '/assets/icon-192.png',
  '/assets/icon-512.png'
];
/* כל נכס נמשך בנפרד (ראה install) — קובץ חסר לא מפיל את ההתקנה.
   להוסיף כאן את ה-CSS הראשי ופונט מקומי של הפורטל, אם יש. */

/* גג רשומות ב-PAGE_CACHE. מאות שיעורים × JSON יכולים לנפח את הקאש בלי הגבלה,
   ולכן גוזמים לפי סדר הכנסה. */
const PAGE_CACHE_LIMIT = 50;

/* דף האופליין יושב כמחרוזת כאן ולא כקובץ, כדי לא לייצר קובץ HTML נוסף
   בפרויקט (ובלי תלות ברשת בדיוק ברגע שאין רשת). */
const OFFLINE_HTML = '<!DOCTYPE html><html lang="he" dir="rtl"><head>' +
  '<meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
  '<title>אין חיבור · Sound Master</title><style>' +
  'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
  'background:#0b1416;color:#fff;text-align:center;padding:24px;' +
  'font-family:Assistant,"Segoe UI",system-ui,sans-serif;}' +
  '.wrap{max-width:420px}' +
  '.mark{width:72px;height:6px;background:#003B46;margin:0 auto 24px auto;border-radius:3px}' +
  'h1{font-size:1.5rem;margin:0 0 12px 0;font-weight:800}' +
  'p{color:rgba(255,255,255,.65);line-height:1.7;margin:0 0 28px 0}' +
  'button{background:#003B46;color:#fff;border:1px solid rgba(255,255,255,.45);border-radius:999px;padding:12px 28px;' +
  'font-size:1rem;font-weight:700;cursor:pointer;font-family:inherit}' +
  '</style></head><body><div class="wrap"><div class="mark"></div>' +
  '<h1>אין כרגע חיבור לאינטרנט</h1>' +
  '<p>הדף הזה עוד לא נשמר במכשיר. ברגע שהחיבור יחזור אפשר להמשיך מאותה נקודה.</p>' +
  '<button onclick="location.reload()">נסה שוב</button>' +
  '</div></body></html>';

/* ------------------------------------------------------------------ *
 * עוקפים — עוברים ישר לרשת, בלי לגעת בקאש
 * ------------------------------------------------------------------ */

/* Supabase (DB, Auth, Storage, Edge Functions כולל מאמן ה-AI) — לעולם לא בקאש.
   הם ממילא cross-origin ונחסמים גם ע"י בדיקת ה-origin, אבל הבדיקה המפורשת
   כאן היא ההגנה שנשארת נכונה גם אם מישהו יוסיף פרוקסי מקומי בעתיד. */
const BYPASS_HOST_RE = /(^|\.)supabase\.co$/i;

/* נתיבים תפעוליים שאסור להקפיא: קריאות API, פונקציות, ופאנל הניהול. */
const BYPASS_PATH_RE = /^\/(api|functions|supabase|rest|auth)\/|^\/(pages\/)?admin(-[a-z0-9-]+)?(\.html)?$/i;

/* מדיה כבדה — mp3/mp4 של השיעורים. תפיסה שלהם מפוצצת את מכסת האחסון. */
const MEDIA_RE = /\.(mp3|m4a|aac|wav|ogg|opus|mp4|webm|mov|m3u8|ts)$/i;

const ASSET_RE = /\.(css|js|mjs|woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|ico)$/i;
const JSON_RE  = /\.json$/i;
const HTML_RE  = /\.html?$/i;

/* ------------------------------------------------------------------ *
 * install / activate
 * ------------------------------------------------------------------ */

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      // כל נכס נשמר בנפרד: נכס אחד שחוזר 404 לא מפיל את כל ההתקנה.
      // cache:'reload' כדי שה-precache לא יינק גרסה ישנה מקאש ה-HTTP.
      return Promise.all(PRECACHE_URLS.map(function (url) {
        return fetch(new Request(url, { cache: 'reload' }))
          .then(function (res) {
            if (res && res.ok) return cache.put(url, res);
          })
          .catch(function () { /* מתעלמים בכוונה */ });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // מוחקים כל קאש של גרסה קודמת. זה מה שמבטיח שפריסה חדשה
        // לא ממשיכה להגיש נכסים ישנים.
        if (CURRENT_CACHES.indexOf(key) === -1) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event && event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/* ------------------------------------------------------------------ *
 * אסטרטגיות
 * ------------------------------------------------------------------ */

function trimCache(cacheName, limit) {
  return caches.open(cacheName).then(function (cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= limit) return;
      return Promise.all(keys.slice(0, keys.length - limit).map(function (k) {
        return cache.delete(k);
      }));
    });
  }).catch(function () { /* גיזום הוא best-effort */ });
}

function putInCache(cacheName, request, response, limit) {
  // רק תשובות תקינות מאותו origin. opaque/שגיאות לא נשמרות.
  if (!response || !response.ok || response.type !== 'basic') return;
  var copy = response.clone();
  caches.open(cacheName).then(function (cache) {
    return cache.put(request, copy);
  }).then(function () {
    if (limit) return trimCache(cacheName, limit);
  }).catch(function () { /* מכסת אחסון מלאה — לא שוברים את הדף */ });
}

/**
 * network-first: הרשת קודמת תמיד. הקאש נכנס לתמונה רק כשאין רשת.
 * זו האסטרטגיה של HTML ו-JSON, בלי יוצא מן הכלל.
 */
function networkFirst(request, cacheName, offlineFallback) {
  return fetch(request).then(function (response) {
    putInCache(cacheName, request, response, PAGE_CACHE_LIMIT);
    return response;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      if (offlineFallback) return offlineFallback();
      return new Response('', { status: 504, statusText: 'Offline' });
    });
  });
}

/**
 * stale-while-revalidate: לנכסים סטטיים בלבד. מגיש מיד מהקאש
 * ומרענן ברקע. שם הקאש נושא את מספר הגרסה, ולכן פריסה חדשה
 * (עם CACHE_VERSION מוגדל) מוחקת את הישן לגמרי.
 */
function staleWhileRevalidate(request, cacheName) {
  return caches.match(request).then(function (cached) {
    var network = fetch(request).then(function (response) {
      putInCache(cacheName, request, response);
      return response;
    }).catch(function () {
      return cached || new Response('', { status: 504, statusText: 'Offline' });
    });
    return cached || network;
  });
}

function offlinePage() {
  return new Response(OFFLINE_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

function htmlFallback(request) {
  // סדר הנפילה: הדף עצמו מהקאש → דף הבית מהקאש → דף האופליין המוטמע.
  return caches.match(request).then(function (cached) {
    if (cached) return cached;
    return caches.match('/').then(function (home) {
      return home || offlinePage();
    });
  });
}

/* ------------------------------------------------------------------ *
 * fetch
 * ------------------------------------------------------------------ */

self.addEventListener('fetch', function (event) {
  var request = event.request;

  // רק GET. POST/PATCH/DELETE עוברים ישר לרשת — אסור לגעת בהם.
  if (request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // כל בקשה cross-origin (Supabase, YouTube, jsDelivr, Google Fonts) — לא נוגעים.
  if (url.origin !== self.location.origin) return;
  if (BYPASS_HOST_RE.test(url.hostname)) return;
  if (BYPASS_PATH_RE.test(url.pathname)) return;

  // מדיה כבדה ובקשות Range (סטרימינג) — ישר לרשת.
  if (MEDIA_RE.test(url.pathname)) return;
  if (request.headers.has('range')) return;

  var accept = request.headers.get('accept') || '';
  var isHTML = request.mode === 'navigate' ||
               accept.indexOf('text/html') !== -1 ||
               HTML_RE.test(url.pathname);

  if (isHTML) {
    event.respondWith(networkFirst(request, PAGE_CACHE, function () {
      return htmlFallback(request);
    }));
    return;
  }

  if (JSON_RE.test(url.pathname) || accept.indexOf('application/json') !== -1) {
    event.respondWith(networkFirst(request, PAGE_CACHE, null));
    return;
  }

  if (ASSET_RE.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
    return;
  }

  // כל השאר: לא מתערבים, הדפדפן מטפל כרגיל.
});
