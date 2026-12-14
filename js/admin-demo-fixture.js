/* =========================================================================
   admin-demo-fixture.js · נתוני דוגמה לדשבורד (רק כש-PORTAL_CONFIG.mode === 'demo')
   כל השמות והמספרים בדויים. התאריכים יחסיים להיום כדי שהדמו תמיד ייראה חי.
   ========================================================================= */
(function () {
  "use strict";

  var NAMES = [
    "נועה לוי", "יונתן כהן", "מאיה אברהם", "אורי מזרחי", "שירה פרץ", "איתי ביטון",
    "תמר גולן", "עידו שמעוני", "הילה דהן", "רון אלון", "ליאור קדוש", "אביגיל נחום",
    "גיל ברק", "יעל שטרן", "עומר חזן", "מיכל רוזן", "אסף דגן", "רותם צור"
  ];
  var LEADS = [
    ["דנה אלמוג", "דף נחיתה", "new"], ["יואב פרידמן", "אינסטגרם", "new"],
    ["ענבל כרמי", "וואטסאפ", "new"], ["שחר לבנון", "דף נחיתה", "contacted"],
    ["קרן יפה", "המלצה", "handled"], ["נדב אורן", "פייסבוק", "new"],
    ["סיוון גבאי", "דף נחיתה", "handled"], ["אלון ששון", "יוטיוב", "contacted"]
  ];

  function daysAgo(d, h) {
    var t = new Date();
    t.setDate(t.getDate() - d);
    t.setHours(h == null ? 10 : h, (d * 7) % 60, 0, 0);
    var now = new Date();
    if (t > now) t = new Date(now.getTime() - 45 * 60000);
    return t.toISOString();
  }
  function phone(i) { return "050-00" + String(10000 + i * 731).slice(-5); }
  /* deterministic pseudo-random so the demo looks the same on every load */
  function rnd(seed) { var x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }

  window.ADMIN_DEMO_FIXTURE = function (lessons) {
    var slugs = (lessons && lessons.length ? lessons : [
      { slug: "lesson-1" }, { slug: "lesson-2" }, { slug: "lesson-3" }, { slug: "lesson-4" }
    ]).map(function (l) { return l.slug; });

    var profiles = [{
      id: "demo-admin", full_name: "מנהל/ת הפורטל", phone: phone(0),
      email: "admin@example.com", role: "admin", created_at: daysAgo(120)
    }];
    var progress = [];

    NAMES.forEach(function (name, i) {
      var id = "demo-" + (i + 1);
      var joined = 2 + Math.floor(rnd(i + 1) * 80);
      profiles.push({
        id: id, full_name: name, phone: phone(i + 1),
        email: "student" + (i + 1) + "@example.com", role: "student",
        created_at: daysAgo(joined)
      });
      /* how far each student got: some finished, some stalled, a few never started */
      var reach = Math.floor(rnd(i + 11) * (slugs.length + 1));
      if (i % 7 === 3) reach = 0;
      var lastActive = Math.min(joined, Math.floor(rnd(i + 21) * 20));
      slugs.slice(0, reach).forEach(function (slug, j) {
        var when = daysAgo(Math.max(0, lastActive + (reach - j - 1) * 2), 20);
        progress.push({ user_id: id, lesson_slug: slug, completed_at: when, updated_at: when, watched_seconds: 600 + Math.floor(rnd(i * 13 + j) * 1500) });
      });
      /* one lesson started but not finished */
      if (reach < slugs.length && reach > 0) {
        progress.push({ user_id: id, lesson_slug: slugs[reach], completed_at: null, updated_at: daysAgo(lastActive, 21), watched_seconds: 240 });
      }
    });

    var leads = LEADS.map(function (l, i) {
      return {
        id: "lead-" + (i + 1), full_name: l[0], phone: phone(40 + i),
        email: "lead" + (i + 1) + "@example.com", source: l[1], status: l[2],
        created_at: daysAgo(i * 2 + (i > 4 ? 6 : 0), 9 + i)
      };
    });

    return { profiles: profiles, progress: progress, leads: leads };
  };
})();
