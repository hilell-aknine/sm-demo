/* =========================================================================
   admin-data.js · שכבת הנתונים של דשבורד הניהול (בלוק admin-live)
   -------------------------------------------------------------------------
   שני מצבים:
     live  - קורא מ-Supabase דרך window.sb (בלוק auth / supabase-core).
             שער: session קיים -> rpc('is_admin') בצד השרת. ההרשאה האמיתית
             היא RLS + profiles.role. PORTAL_CONFIG.admin.emails = תצוגה בלבד.
     demo  - PORTAL_CONFIG.mode === 'demo'. נתוני דוגמה מקובץ הפיקסצ'ר,
             נשמרים בדפדפן כדי שעריכה/מחיקה יעבדו גם בהדגמה.
   Fail-closed: חסרה תצורת Supabase במצב live -> אין גישה, אין שליפה.
   ========================================================================= */
(function () {
  "use strict";

  var CFG = window.PORTAL_CONFIG || null;
  var SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
  var DEMO_KEY = "admin_live_demo_v1";
  var LIMIT = 5000;

  var sb = null;
  var mode = CFG && CFG.mode === "demo" ? "demo" : "live";
  var demoState = null;

  /* ---------- helpers ---------- */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = Array.prototype.some.call(document.scripts, function (s) {
        return s.src && s.src.indexOf(src) !== -1;
      });
      if (existing) { resolve(); return; }
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("load failed: " + src)); };
      document.head.appendChild(s);
    });
  }
  function lessonsFromContent() {
    var c = window.CONTENT || {};
    var arr = Array.isArray(c.lessons) ? c.lessons.slice() : [];
    arr.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    return arr.map(function (l, i) {
      return {
        slug: String(l.slug || l.id || ("lesson-" + (i + 1))),
        order: l.order || i + 1,
        title: l.title || ("שיעור " + (i + 1)),
        durationSec: l.durationSec || 0
      };
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function friendly(err) {
    var m = (err && (err.message || err.error_description)) || "";
    if (/JWT|token|auth/i.test(m)) return "פג תוקף ההתחברות. יש להתחבר מחדש.";
    if (/permission|policy|denied|RLS/i.test(m)) return "אין הרשאה לפעולה הזו.";
    if (/fetch|network/i.test(m)) return "אין חיבור לשרת. כדאי לבדוק את האינטרנט ולנסות שוב.";
    return "הפעולה לא הצליחה. אפשר לנסות שוב בעוד רגע.";
  }

  /* ---------- demo store ---------- */
  function demoLoad() {
    if (demoState) return demoState;
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch (e) { raw = null; }
    if (!raw || !Array.isArray(raw.profiles)) {
      var make = window.ADMIN_DEMO_FIXTURE;
      raw = typeof make === "function" ? make(lessonsFromContent()) : { profiles: [], progress: [], leads: [] };
      demoSave(raw);
    }
    demoState = raw;
    return raw;
  }
  function demoSave(state) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(state)); } catch (e) { /* private mode: in-memory only */ }
  }

  /* ---------- live client ---------- */
  function ensureClient() {
    if (window.sb && window.sb.auth) { sb = window.sb; return Promise.resolve(sb); }
    var url = CFG && CFG.supabase && CFG.supabase.url;
    var key = CFG && CFG.supabase && CFG.supabase.anonKey;
    if (!url || !key) return Promise.reject(Object.assign(new Error("config"), { code: "config" }));
    var ready = window.supabase && window.supabase.createClient ? Promise.resolve() : loadScript(SUPABASE_CDN);
    return ready.then(function () {
      if (window.sb && window.sb.auth) { sb = window.sb; return sb; }
      if (!window.supabase || !window.supabase.createClient) throw Object.assign(new Error("sdk"), { code: "sdk" });
      sb = window.supabase.createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
      window.sb = sb;
      return sb;
    });
  }
  function loadSessionGuard() {
    if (window.__sessionGuardLoaded) return;
    loadScript("js/session-guard.js").catch(function () {
      /* auth block missing: we still enforce our own 15-minute idle logout below */
    });
  }
  /* Belt and braces: 15-minute idle logout even if session-guard.js is absent. */
  function startIdleWatch() {
    var LIMIT_MS = 15 * 60 * 1000;
    var last = Date.now();
    function touch() { last = Date.now(); }
    ["pointerdown", "keydown", "scroll", "touchstart"].forEach(function (ev) {
      window.addEventListener(ev, touch, { passive: true });
    });
    setInterval(function () {
      if (window.__sessionGuardLoaded) return;
      if (Date.now() - last > LIMIT_MS) {
        api.signOut().then(function () { window.location.replace("enter.html?reason=idle&next=admin.html"); });
      }
    }, 30000);
  }

  function selectAll(table, cols, order) {
    var q = sb.from(table).select(cols).limit(LIMIT);
    if (order) q = q.order(order, { ascending: false });
    return q.then(function (r) { if (r.error) throw r.error; return r.data || []; });
  }

  /* ---------- public API ---------- */
  var api = {
    mode: function () { return mode; },
    lessons: lessonsFromContent,

    /** Resolves {ok:true,user} | {ok:false, reason:'config'|'sdk'|'nosession'|'denied'|'error'} */
    boot: function () {
      if (!CFG) return Promise.resolve({ ok: false, reason: "config" });
      if (mode === "demo") {
        demoLoad();
        return Promise.resolve({ ok: true, user: { email: "demo@example.com", name: "מנהל/ת הדגמה" } });
      }
      return ensureClient()
        .then(function () { return sb.auth.getSession(); })
        .then(function (r) {
          var session = r && r.data && r.data.session;
          if (!session) return { ok: false, reason: "nosession" };
          loadSessionGuard();
          startIdleWatch();
          return sb.rpc("is_admin").then(function (res) {
            if (res.error || res.data !== true) return { ok: false, reason: "denied", user: session.user };
            return { ok: true, user: { id: session.user.id, email: session.user.email } };
          });
        })
        .catch(function (e) { return { ok: false, reason: (e && e.code) || "error" }; });
    },

    /** Full dataset for all views. Missing tables degrade to [] with a warning. */
    load: function () {
      if (mode === "demo") {
        var d = demoLoad();
        return Promise.resolve({ profiles: clone(d.profiles), progress: clone(d.progress), leads: clone(d.leads), warnings: [] });
      }
      var warnings = [];
      function soft(p, label) {
        return p.catch(function () { warnings.push(label); return []; });
      }
      var progressQ = selectAll("lessons_progress", "user_id, lesson_slug, completed_at, watched_seconds, updated_at")
        .catch(function () { return selectAll("lessons_progress", "user_id, lesson_slug, completed_at, watched_seconds"); });
      return Promise.all([
        soft(selectAll("profiles", "id, full_name, phone, email, role, created_at", "created_at"), "profiles"),
        soft(progressQ, "lessons_progress"),
        soft(selectAll("leads", "id, full_name, phone, email, source, status, created_at", "created_at"), "leads")
      ]).then(function (res) {
        return { profiles: res[0], progress: res[1], leads: res[2], warnings: warnings };
      });
    },

    updateProfile: function (id, patch) {
      var clean = {};
      ["full_name", "phone", "role"].forEach(function (k) { if (k in patch) clean[k] = patch[k]; });
      if (mode === "demo") {
        var d = demoLoad();
        d.profiles.forEach(function (p) { if (p.id === id) Object.assign(p, clean); });
        demoSave(d);
        return Promise.resolve();
      }
      return sb.from("profiles").update(clean).eq("id", id).select("id").then(function (r) {
        if (r.error) throw new Error(friendly(r.error));
        if (!r.data || !r.data.length) throw new Error("אין הרשאה לעדכן את הרשומה הזו.");
      });
    },

    resetProgress: function (userId) {
      if (mode === "demo") {
        var d = demoLoad();
        d.progress = d.progress.filter(function (p) { return p.user_id !== userId; });
        demoSave(d);
        return Promise.resolve();
      }
      return sb.from("lessons_progress").delete().eq("user_id", userId).then(function (r) {
        if (r.error) throw new Error(friendly(r.error));
      });
    },

    setLeadStatus: function (id, status) {
      if (mode === "demo") {
        var d = demoLoad();
        d.leads.forEach(function (l) { if (l.id === id) l.status = status; });
        demoSave(d);
        return Promise.resolve();
      }
      return sb.from("leads").update({ status: status }).eq("id", id).select("id").then(function (r) {
        if (r.error) throw new Error(friendly(r.error));
        if (!r.data || !r.data.length) throw new Error("אין הרשאה לעדכן את הליד הזה.");
      });
    },

    deleteLead: function (id) {
      if (mode === "demo") {
        var d = demoLoad();
        d.leads = d.leads.filter(function (l) { return l.id !== id; });
        demoSave(d);
        return Promise.resolve();
      }
      return sb.from("leads").delete().eq("id", id).select("id").then(function (r) {
        if (r.error) throw new Error(friendly(r.error));
        if (!r.data || !r.data.length) throw new Error("אין הרשאה למחוק את הליד הזה.");
      });
    },

    resetDemo: function () {
      try { localStorage.removeItem(DEMO_KEY); } catch (e) {}
      demoState = null;
      demoLoad();
    },

    signOut: function () {
      if (mode === "demo" || !sb) return Promise.resolve();
      return sb.auth.signOut().catch(function () {});
    },

    /** Cosmetic only: is this email listed in PORTAL_CONFIG.admin.emails. */
    isListedAdminEmail: function (email) {
      var list = (CFG && CFG.admin && CFG.admin.emails) || [];
      return !!email && list.map(function (e) { return String(e).toLowerCase(); }).indexOf(String(email).toLowerCase()) !== -1;
    }
  };

  window.AdminData = api;
})();
