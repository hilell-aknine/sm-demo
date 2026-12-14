/* =========================================================================
   admin-views.js · שכבת התצוגה של דשבורד הניהול (בלוק admin-live)
   קורא רק דרך window.AdminData. אין כאן שום מפתח או מזהה של לקוח.
   ========================================================================= */
(function () {
  "use strict";

  var D = window.AdminData;
  var CFG = window.PORTAL_CONFIG || {};
  var CONTENT = window.CONTENT || {};
  var DAY = 86400000;

  var state = {
    user: null,
    raw: null,        // {profiles, progress, leads, warnings}
    model: null,      // computed
    view: "overview",
    stSearch: "", stRole: "", stSort: "activity",
    ldStatus: "", ldSearch: "",
    drawerId: null
  };

  /* ================= helpers ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ts(v) { var t = v ? new Date(v).getTime() : 0; return isNaN(t) ? 0 : t; }
  function fmtDate(v) {
    if (!v) return "-";
    try { return new Date(v).toLocaleDateString("he-IL", { day: "numeric", month: "short", year: "numeric" }); }
    catch (e) { return "-"; }
  }
  var rtf = (typeof Intl !== "undefined" && Intl.RelativeTimeFormat) ? new Intl.RelativeTimeFormat("he", { numeric: "auto" }) : null;
  function relTime(t) {
    if (!t) return "עדיין לא";
    var diff = Math.min(0, t - Date.now());
    var mins = Math.round(diff / 60000);
    if (!rtf) return fmtDate(t);
    if (Math.abs(mins) < 60) return Math.abs(mins) < 2 ? "ממש עכשיו" : rtf.format(mins, "minute");
    var hrs = Math.round(mins / 60);
    if (Math.abs(hrs) < 24) return rtf.format(hrs, "hour");
    var days = Math.round(hrs / 24);
    if (Math.abs(days) < 30) return rtf.format(days, "day");
    return fmtDate(t);
  }
  function localKey(d) {
    /* local calendar date, never toISOString (it shifts the day in UTC+) */
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/);
    return ((p[0] || "")[0] || "") + ((p[1] || "")[0] || "") || "?";
  }
  function fmtMinutes(sec) {
    var m = Math.round((sec || 0) / 60);
    if (m < 60) return m + " דק׳";
    return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") + " ש׳";
  }
  function num(n) { return Number(n || 0).toLocaleString("he-IL"); }
  function waLink(phone) {
    var d = String(phone || "").replace(/\D/g, "");
    if (!d) return "";
    if (d[0] === "0") d = "972" + d.slice(1);
    return "https://wa.me/" + d;
  }
  var ROLE_LABELS = {
    admin: "מנהל/ת", student: "תלמיד/ה", student_lead: "נרשם/ה", paid_customer: "לקוח/ה משלם/ת",
    sales_rep: "נציג/ת מכירות", therapist: "מטפל/ת", patient: "מטופל/ת", member: "חבר/ה"
  };
  function roleLabel(r) { return ROLE_LABELS[r] || r || "ללא תפקיד"; }
  var LEAD_STATUS = { "new": "חדש", contacted: "בטיפול", handled: "טופל" };
  function leadStatus(s) { return LEAD_STATUS[s] ? s : (s ? s : "new"); }

  function portalName() {
    return CFG.portalName || (CONTENT.brand && CONTENT.brand.portalName) || (CONTENT.profile && CONTENT.profile.name) || "הפורטל";
  }

  /* ================= compute ================= */
  function compute(raw) {
    var lessons = D.lessons();
    var bySlug = {};
    lessons.forEach(function (l) { bySlug[l.slug] = l; });
    (raw.progress || []).forEach(function (p) {
      if (p.lesson_slug && !bySlug[p.lesson_slug]) {
        var extra = { slug: p.lesson_slug, order: 900 + lessons.length, title: "שיעור שאינו ברשימה (" + p.lesson_slug + ")", durationSec: 0, orphan: true };
        bySlug[p.lesson_slug] = extra;
        lessons.push(extra);
      }
    });
    var totalLessons = lessons.filter(function (l) { return !l.orphan; }).length || lessons.length;

    var perUser = {};
    (raw.progress || []).forEach(function (p) {
      var u = perUser[p.user_id] || (perUser[p.user_id] = { done: {}, started: {}, last: 0, watched: 0 });
      var t = Math.max(ts(p.updated_at), ts(p.completed_at));
      if (t > u.last) { u.last = t; u.lastSlug = p.lesson_slug; }
      u.watched += Number(p.watched_seconds) || 0;
      u.started[p.lesson_slug] = true;
      if (p.completed_at) u.done[p.lesson_slug] = ts(p.completed_at) || true;
    });

    var people = (raw.profiles || []).map(function (p) {
      var u = perUser[p.id] || { done: {}, started: {}, last: 0, watched: 0 };
      var doneCount = Object.keys(u.done).filter(function (s) { return bySlug[s] && !bySlug[s].orphan; }).length;
      var pct = totalLessons ? Math.min(100, Math.round(doneCount / totalLessons * 100)) : 0;
      return {
        id: p.id, name: p.full_name || p.email || "ללא שם", phone: p.phone || "", email: p.email || "",
        role: p.role || "", joined: ts(p.created_at), last: u.last, watched: u.watched,
        doneCount: doneCount, pct: pct, done: u.done, started: u.started,
        lastLesson: u.lastSlug && bySlug[u.lastSlug] ? bySlug[u.lastSlug].title : ""
      };
    });
    var learners = people.filter(function (p) { return p.role !== "admin"; });
    var now = Date.now(), weekAgo = now - 7 * DAY;

    var completions = (raw.progress || []).filter(function (p) { return p.completed_at; });
    var lessonStats = lessons.map(function (l) {
      var rows = (raw.progress || []).filter(function (p) { return p.lesson_slug === l.slug; });
      var done = rows.filter(function (r) { return r.completed_at; });
      var watchedRows = rows.filter(function (r) { return Number(r.watched_seconds) > 0; });
      var avg = watchedRows.length ? watchedRows.reduce(function (s, r) { return s + Number(r.watched_seconds); }, 0) / watchedRows.length : 0;
      return {
        slug: l.slug, order: l.order, title: l.title, orphan: !!l.orphan, durationSec: l.durationSec,
        started: rows.length, completed: done.length,
        rate: learners.length ? Math.round(done.length / learners.length * 100) : 0,
        avgWatch: avg
      };
    }).sort(function (a, b) { return a.order - b.order; });

    var days = [];
    var counts = {};
    completions.forEach(function (p) { var k = localKey(new Date(p.completed_at)); counts[k] = (counts[k] || 0) + 1; });
    for (var i = 13; i >= 0; i--) {
      var d = new Date(now - i * DAY);
      days.push({ date: d, count: counts[localKey(d)] || 0 });
    }

    var leads = (raw.leads || []).map(function (l) {
      return { id: l.id, name: l.full_name || "ללא שם", phone: l.phone || "", email: l.email || "", source: l.source || "", status: leadStatus(l.status), created: ts(l.created_at) };
    });

    return {
      lessons: lessons, totalLessons: totalLessons, lessonStats: lessonStats,
      people: people, learners: learners, leads: leads, days: days,
      kpi: {
        students: learners.length,
        studentsWeek: learners.filter(function (p) { return p.joined >= weekAgo; }).length,
        active7: learners.filter(function (p) { return p.last >= weekAgo; }).length,
        completions: completions.length,
        completionsWeek: completions.filter(function (p) { return ts(p.completed_at) >= weekAgo; }).length,
        newLeads: leads.filter(function (l) { return l.status === "new"; }).length,
        leadsWeek: leads.filter(function (l) { return l.created >= weekAgo; }).length
      }
    };
  }

  /* ================= UI atoms ================= */
  function empty(icon, title, text) {
    return '<div class="al-empty"><span class="al-empty__ico"><i class="fa-solid ' + icon + '"></i></span>' +
      '<p class="al-empty__title">' + esc(title) + '</p><p class="al-empty__text">' + esc(text) + '</p></div>';
  }
  function emptyRow(cols, icon, title, text) {
    return '<tr class="al-row-empty"><td colspan="' + cols + '">' + empty(icon, title, text) + '</td></tr>';
  }
  function progressBar(pct) {
    return '<div class="al-prog" title="' + pct + '%"><div class="al-prog__track"><div class="al-prog__fill" style="width:' + pct + '%"></div></div><span class="al-prog__val">' + pct + '%</span></div>';
  }
  function chip(kind, text) { return '<span class="al-chip al-chip--' + kind + '"><span class="al-chip__dot"></span>' + esc(text) + '</span>'; }
  function leadChip(s) { return chip(s === "handled" ? "ok" : s === "contacted" ? "warn" : "hot", LEAD_STATUS[s] || s); }
  function roleChip(r) { return chip(r === "admin" ? "accent" : "muted", roleLabel(r)); }
  function avatar(name, cls) { return '<span class="al-av ' + (cls || "") + '">' + esc(initials(name)) + '</span>'; }

  function skeletons() {
    var k = "";
    for (var i = 0; i < 4; i++) k += '<div class="al-kpi al-kpi--skel"><span class="al-skel al-skel--ico"></span><span class="al-skel al-skel--num"></span><span class="al-skel al-skel--line"></span></div>';
    $("ovKpis").innerHTML = k;
    var lines = '<div class="al-skel-list">' + new Array(5).join('<span class="al-skel al-skel--row"></span>') + '</div>';
    ["ovActivity", "ovLeads", "ovTopLessons", "ovSignups"].forEach(function (id) { $(id).innerHTML = lines; });
    function rows(cols) {
      var r = "";
      for (var i = 0; i < 6; i++) {
        r += "<tr class='al-row-skel'>";
        for (var c = 0; c < cols; c++) r += '<td><span class="al-skel al-skel--cell"></span></td>';
        r += "</tr>";
      }
      return r;
    }
    $("stBody").innerHTML = rows(6);
    $("lsBody").innerHTML = rows(6);
    $("ldBody").innerHTML = rows(6);
    $("lsSummary").innerHTML = k.split('</div>').slice(0, 3).join('</div>') + '</div>';
  }

  /* ================= toast + confirm ================= */
  function toast(msg, kind) {
    var t = document.createElement("div");
    t.className = "al-toast al-toast--" + (kind || "ok");
    t.innerHTML = '<i class="fa-solid ' + (kind === "err" ? "fa-circle-exclamation" : "fa-circle-check") + '"></i><span>' + esc(msg) + "</span>";
    $("alToasts").appendChild(t);
    requestAnimationFrame(function () { t.classList.add("is-in"); });
    setTimeout(function () { t.classList.remove("is-in"); setTimeout(function () { t.remove(); }, 300); }, 3200);
  }

  var confirmResolve = null;
  function confirmDialog(opts) {
    $("mdTitle").textContent = opts.title;
    $("mdText").textContent = opts.text;
    $("mdOk").textContent = opts.ok || "אישור";
    $("mdOk").className = "al-btn " + (opts.danger === false ? "al-btn--accent" : "al-btn--danger");
    $("mdIcon").className = "al-modal__icon" + (opts.danger === false ? " is-calm" : "");
    $("alModal").classList.add("is-open");
    $("alModal").setAttribute("aria-hidden", "false");
    setTimeout(function () { $("mdCancel").focus(); }, 30);
    return new Promise(function (resolve) { confirmResolve = resolve; });
  }
  function closeConfirm(val) {
    $("alModal").classList.remove("is-open");
    $("alModal").setAttribute("aria-hidden", "true");
    if (confirmResolve) { var r = confirmResolve; confirmResolve = null; r(val); }
  }

  /* ================= OVERVIEW ================= */
  function renderOverview() {
    var m = state.model, k = m.kpi;
    var cards = [
      { ico: "fa-user-graduate", num: num(k.students), lbl: "תלמידים רשומים", sub: k.studentsWeek ? "+" + k.studentsWeek + " השבוע" : "אין הצטרפויות השבוע" },
      { ico: "fa-bolt", num: num(k.active7), lbl: "פעילים ב-7 הימים האחרונים", sub: k.students ? Math.round(k.active7 / k.students * 100) + "% מהתלמידים" : "עדיין אין תלמידים" },
      { ico: "fa-circle-check", num: num(k.completions), lbl: "שיעורים שהושלמו", sub: k.completionsWeek ? "+" + k.completionsWeek + " השבוע" : "אין השלמות השבוע" },
      { ico: "fa-inbox", num: num(k.newLeads), lbl: "לידים חדשים שמחכים", sub: k.leadsWeek ? k.leadsWeek + " נכנסו השבוע" : "אין לידים חדשים השבוע", hot: k.newLeads > 0, go: "leads" }
    ];
    $("ovKpis").innerHTML = cards.map(function (c) {
      var tag = c.go ? 'button type="button" data-goto="' + c.go + '"' : "div";
      return "<" + tag + ' class="al-kpi' + (c.hot ? " al-kpi--hot" : "") + '">' +
        '<span class="al-kpi__ico"><i class="fa-solid ' + c.ico + '"></i></span>' +
        '<span class="al-kpi__num">' + esc(c.num) + '</span>' +
        '<span class="al-kpi__lbl">' + esc(c.lbl) + '</span>' +
        '<span class="al-kpi__sub">' + esc(c.sub) + "</span></" + (c.go ? "button" : "div") + ">";
    }).join("");

    /* activity chart */
    var max = Math.max.apply(null, m.days.map(function (d) { return d.count; }).concat([1]));
    var total = m.days.reduce(function (s, d) { return s + d.count; }, 0);
    if (!total) {
      $("ovActivity").innerHTML = empty("fa-chart-column", "עוד אין פעילות בשבועיים האחרונים", "ברגע שתלמידים יסיימו שיעורים, הגרף יתמלא כאן.");
    } else {
      $("ovActivity").innerHTML = '<div class="al-cols" role="img" aria-label="' + total + ' השלמות ב-14 הימים האחרונים">' +
        m.days.map(function (d, i) {
          var h = Math.round(d.count / max * 100);
          var lbl = d.date.toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
          return '<div class="al-cols__c" title="' + esc(lbl + ": " + d.count) + '"><span class="al-cols__v">' + (d.count || "") + '</span>' +
            '<span class="al-cols__bar" style="--h:' + h + '%"></span>' +
            '<span class="al-cols__x">' + (i % 2 === 1 || i === 13 ? esc(lbl) : "&nbsp;") + "</span></div>";
        }).join("") + "</div>";
    }

    /* recent leads */
    var recent = m.leads.slice().sort(function (a, b) { return b.created - a.created; }).slice(0, 5);
    $("ovLeads").innerHTML = recent.length ? '<ul class="al-list">' + recent.map(function (l) {
      return '<li class="al-list__row">' + avatar(l.name) + '<span class="al-list__main"><b>' + esc(l.name) + '</b><small>' + esc(l.source || "מקור לא ידוע") + " · " + esc(relTime(l.created)) + "</small></span>" + leadChip(l.status) + "</li>";
    }).join("") + "</ul>" : empty("fa-inbox", "אין לידים עדיין", "פניות מטופס ההרשמה ומדפי הנחיתה יופיעו כאן.");

    /* top lessons */
    var top = m.lessonStats.filter(function (l) { return l.started; }).sort(function (a, b) { return b.started - a.started; }).slice(0, 5);
    var topMax = top.length ? top[0].started : 1;
    $("ovTopLessons").innerHTML = top.length ? '<div class="al-bars">' + top.map(function (l) {
      return '<div class="al-bars__row"><span class="al-bars__name" title="' + esc(l.title) + '">' + esc(l.title) + '</span>' +
        '<span class="al-bars__track"><span class="al-bars__fill" style="width:' + Math.round(l.started / topMax * 100) + '%"></span></span>' +
        '<span class="al-bars__val">' + num(l.started) + "</span></div>";
    }).join("") + "</div>" : empty("fa-book-open", "עוד לא נצפו שיעורים", "כשתלמידים יתחילו לצפות, נראה כאן אילו שיעורים הכי מושכים.");

    /* recent signups */
    var su = m.learners.slice().sort(function (a, b) { return b.joined - a.joined; }).slice(0, 5);
    $("ovSignups").innerHTML = su.length ? '<ul class="al-list">' + su.map(function (p) {
      return '<li class="al-list__row al-list__row--click" data-student="' + esc(p.id) + '" tabindex="0">' + avatar(p.name) +
        '<span class="al-list__main"><b>' + esc(p.name) + "</b><small>הצטרפות " + esc(relTime(p.joined)) + "</small></span>" +
        '<span class="al-list__pct">' + p.pct + "%</span></li>";
    }).join("") + "</ul>" : empty("fa-user-plus", "עוד אין תלמידים", "ברגע שמישהו יירשם לפורטל, הוא יופיע כאן.");
  }

  /* ================= STUDENTS ================= */
  function filteredStudents() {
    var q = state.stSearch.trim().toLowerCase();
    var list = state.model.people.filter(function (p) {
      if (state.stRole && p.role !== state.stRole) return false;
      if (!q) return true;
      return (p.name + " " + p.phone + " " + p.email).toLowerCase().indexOf(q) !== -1 ||
        p.phone.replace(/\D/g, "").indexOf(q.replace(/\D/g, "") || "\u0000") !== -1;
    });
    var s = state.stSort;
    list.sort(function (a, b) {
      if (s === "progress") return b.pct - a.pct;
      if (s === "joined") return b.joined - a.joined;
      if (s === "name") return a.name.localeCompare(b.name, "he");
      return b.last - a.last;
    });
    return list;
  }
  function renderRoleFilter() {
    var roles = {};
    state.model.people.forEach(function (p) { if (p.role) roles[p.role] = (roles[p.role] || 0) + 1; });
    var sel = $("stRole");
    sel.innerHTML = '<option value="">כל התפקידים</option>' + Object.keys(roles).sort().map(function (r) {
      return '<option value="' + esc(r) + '"' + (state.stRole === r ? " selected" : "") + ">" + esc(roleLabel(r)) + " (" + roles[r] + ")</option>";
    }).join("");
  }
  function renderStudents() {
    var list = filteredStudents();
    var total = state.model.people.length;
    $("stCount").textContent = total ? ("מוצגים " + num(list.length) + " מתוך " + num(total)) : "";
    if (!total) {
      $("stBody").innerHTML = emptyRow(6, "fa-user-plus", "עוד אין תלמידים בפורטל", "ברגע שמישהו יירשם, הוא יופיע כאן עם ההתקדמות שלו.");
      return;
    }
    if (!list.length) {
      $("stBody").innerHTML = emptyRow(6, "fa-magnifying-glass", "לא נמצאו תוצאות", "אפשר לנסות מילת חיפוש אחרת או לנקות את הסינון.");
      return;
    }
    $("stBody").innerHTML = list.map(function (p) {
      return '<tr class="al-row-click" data-student="' + esc(p.id) + '" tabindex="0">' +
        '<td data-label="שם"><div class="al-person">' + avatar(p.name) + '<span><b>' + esc(p.name) + '</b><small dir="ltr">' + esc(p.email || p.phone) + "</small></span></div></td>" +
        '<td data-label="תפקיד">' + roleChip(p.role) + "</td>" +
        '<td data-label="התקדמות">' + progressBar(p.pct) + "</td>" +
        '<td data-label="פעילות אחרונה"><span class="al-muted">' + esc(relTime(p.last)) + "</span></td>" +
        '<td data-label="הצטרפות"><span class="al-muted">' + esc(fmtDate(p.joined)) + "</span></td>" +
        '<td class="al-td-act"><button class="al-btn al-btn--ghost al-btn--sm" type="button" data-student="' + esc(p.id) + '">פרטים<i class="fa-solid fa-chevron-left"></i></button></td>' +
        "</tr>";
    }).join("");
  }

  /* ================= DRAWER ================= */
  function openDrawer(id) {
    var p = state.model.people.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    state.drawerId = id;
    var isSelf = state.user && state.user.id && state.user.id === p.id;
    var roles = ["student", "admin"];
    Object.keys(ROLE_LABELS).forEach(function (r) { if (r === p.role && roles.indexOf(r) === -1) roles.push(r); });
    var cfgRoles = (CFG.admin && Array.isArray(CFG.admin.roles)) ? CFG.admin.roles : [];
    cfgRoles.forEach(function (r) { if (roles.indexOf(r) === -1) roles.push(r); });
    if (p.role && roles.indexOf(p.role) === -1) roles.push(p.role);

    var wa = waLink(p.phone);
    var lessonsHtml = state.model.lessons.filter(function (l) { return !l.orphan; }).map(function (l) {
      var done = p.done[l.slug], started = p.started[l.slug];
      var ico = done ? "fa-circle-check is-done" : started ? "fa-circle-half-stroke is-started" : "fa-circle is-todo";
      var meta = done ? (typeof done === "number" ? fmtDate(done) : "הושלם") : started ? "בתהליך" : "טרם התחיל";
      return '<li class="al-check"><i class="fa-solid ' + ico + '"></i><span class="al-check__t">' + esc(l.title) + '</span><span class="al-check__m">' + esc(meta) + "</span></li>";
    }).join("");

    $("drTitle").textContent = p.name;
    $("drBody").innerHTML =
      '<div class="al-dr-hero">' + avatar(p.name, "al-av--lg") +
        '<div><p class="al-dr-hero__name">' + esc(p.name) + "</p>" + roleChip(p.role) + "</div></div>" +
      '<div class="al-dr-contact">' +
        (wa ? '<a class="al-btn al-btn--ghost al-btn--sm" href="' + esc(wa) + '" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i>וואטסאפ</a>' : "") +
        (p.phone ? '<a class="al-btn al-btn--ghost al-btn--sm" href="tel:' + esc(p.phone.replace(/[^\d+]/g, "")) + '"><i class="fa-solid fa-phone"></i><span dir="ltr">' + esc(p.phone) + "</span></a>" : "") +
        (p.email ? '<a class="al-btn al-btn--ghost al-btn--sm" href="mailto:' + esc(p.email) + '"><i class="fa-solid fa-envelope"></i>מייל</a>' : "") +
      "</div>" +
      '<div class="al-dr-stats">' +
        '<div><span>' + p.pct + "%</span><small>התקדמות</small></div>" +
        '<div><span>' + p.doneCount + "/" + state.model.totalLessons + "</span><small>שיעורים</small></div>" +
        '<div><span>' + esc(fmtMinutes(p.watched)) + "</span><small>זמן צפייה</small></div>" +
      "</div>" +
      '<p class="al-dr-line"><i class="fa-regular fa-clock"></i>פעילות אחרונה: <b>' + esc(relTime(p.last)) + "</b>" + (p.lastLesson ? " · " + esc(p.lastLesson) : "") + "</p>" +
      '<p class="al-dr-line"><i class="fa-regular fa-calendar"></i>הצטרפות: <b>' + esc(fmtDate(p.joined)) + "</b></p>" +
      '<h3 class="al-dr-h">התקדמות בשיעורים</h3>' +
      (lessonsHtml ? '<ul class="al-checks">' + lessonsHtml + "</ul>" : '<p class="al-muted">אין רשימת שיעורים בתוכן הפורטל.</p>') +
      '<h3 class="al-dr-h">עריכת פרטים</h3>' +
      '<form class="al-form" id="drForm" autocomplete="off">' +
        '<label class="al-field"><span>שם מלא</span><input class="al-input" name="full_name" value="' + esc(p.name) + '" maxlength="120" required /></label>' +
        '<label class="al-field"><span>טלפון</span><input class="al-input" name="phone" value="' + esc(p.phone) + '" dir="ltr" inputmode="tel" maxlength="30" /></label>' +
        '<button class="al-btn al-btn--accent" type="submit"><i class="fa-solid fa-floppy-disk"></i>שמירת פרטים</button>' +
      "</form>" +
      '<h3 class="al-dr-h">תפקיד</h3>' +
      (isSelf ? '<p class="al-muted"><i class="fa-solid fa-user-lock"></i> זה החשבון שמחובר כרגע, ולכן אי אפשר לשנות לו תפקיד מכאן.</p>' :
        '<div class="al-inline"><select class="al-select" id="drRole">' + roles.map(function (r) {
          return '<option value="' + esc(r) + '"' + (r === p.role ? " selected" : "") + ">" + esc(roleLabel(r)) + "</option>";
        }).join("") + '</select><button class="al-btn al-btn--ghost" type="button" id="drRoleSave">עדכון תפקיד</button></div>') +
      '<div class="al-danger"><div><b>איפוס התקדמות</b><small>מוחק את כל רשומות הצפייה וההשלמה של התלמיד/ה. אי אפשר לבטל.</small></div>' +
        '<button class="al-btn al-btn--danger al-btn--sm" type="button" id="drReset"' + (Object.keys(p.started).length ? "" : " disabled") + '><i class="fa-solid fa-rotate-left"></i>איפוס</button></div>';

    $("alDrawer").classList.add("is-open");
    $("alDrawer").setAttribute("aria-hidden", "false");
    $("alScrim").classList.add("is-on");
    setTimeout(function () { $("drClose").focus(); }, 50);

    $("drForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var name = String(fd.get("full_name") || "").trim();
      if (!name) { toast("צריך למלא שם", "err"); return; }
      busy(e.target.querySelector("button"), D.updateProfile(p.id, { full_name: name, phone: String(fd.get("phone") || "").trim() }))
        .then(function () { toast("הפרטים נשמרו"); return reload(true); })
        .then(function () { openDrawer(p.id); })
        .catch(function (err) { toast(err.message, "err"); });
    });
    var rs = $("drRoleSave");
    if (rs) rs.addEventListener("click", function () {
      var nr = $("drRole").value;
      if (nr === p.role) { toast("התפקיד לא השתנה", "err"); return; }
      confirmDialog({
        title: "לשנות תפקיד?",
        text: "התפקיד של " + p.name + " ישתנה מ\"" + roleLabel(p.role) + "\" ל\"" + roleLabel(nr) + "\"." + (nr === "admin" ? " מנהל/ת מקבל/ת גישה מלאה לדשבורד ולכל נתוני התלמידים." : ""),
        ok: "כן, לשנות", danger: nr === "admin"
      }).then(function (yes) {
        if (!yes) return;
        busy(rs, D.updateProfile(p.id, { role: nr }))
          .then(function () { toast("התפקיד עודכן"); return reload(true); })
          .then(function () { openDrawer(p.id); })
          .catch(function (err) { toast(err.message, "err"); });
      });
    });
    $("drReset").addEventListener("click", function () {
      var btn = this;
      confirmDialog({ title: "לאפס את ההתקדמות?", text: "כל ההתקדמות של " + p.name + " בכל השיעורים תימחק לצמיתות.", ok: "כן, לאפס" })
        .then(function (yes) {
          if (!yes) return;
          busy(btn, D.resetProgress(p.id))
            .then(function () { toast("ההתקדמות אופסה"); return reload(true); })
            .then(function () { openDrawer(p.id); })
            .catch(function (err) { toast(err.message, "err"); });
        });
    });
  }
  function closeDrawer() {
    state.drawerId = null;
    $("alDrawer").classList.remove("is-open");
    $("alDrawer").setAttribute("aria-hidden", "true");
    if (!$("alSide").classList.contains("is-open")) $("alScrim").classList.remove("is-on");
  }
  function busy(btn, promise) {
    if (btn) { btn.disabled = true; btn.classList.add("is-busy"); }
    return promise.then(function (v) {
      if (btn) { btn.disabled = false; btn.classList.remove("is-busy"); }
      return v;
    }, function (e) {
      if (btn) { btn.disabled = false; btn.classList.remove("is-busy"); }
      throw e;
    });
  }

  /* ================= LESSONS ================= */
  function renderLessons() {
    var m = state.model;
    var stats = m.lessonStats;
    var withData = stats.filter(function (l) { return l.started; });
    var avgRate = stats.length ? Math.round(stats.filter(function (l) { return !l.orphan; }).reduce(function (s, l) { return s + l.rate; }, 0) / Math.max(1, stats.filter(function (l) { return !l.orphan; }).length)) : 0;
    var drop = withData.length > 1 ? withData.slice().sort(function (a, b) { return a.rate - b.rate; })[0] : null;
    $("lsSummary").innerHTML = [
      { ico: "fa-layer-group", num: num(m.totalLessons), lbl: "שיעורים בפורטל", sub: "מתוך רשימת התוכן" },
      { ico: "fa-percent", num: avgRate + "%", lbl: "שיעור השלמה ממוצע", sub: "מכלל התלמידים הרשומים" },
      { ico: "fa-arrow-trend-down", num: drop ? drop.rate + "%" : "-", lbl: "נקודת הנשירה", sub: drop ? drop.title : "צריך עוד נתונים" }
    ].map(function (c) {
      return '<div class="al-kpi"><span class="al-kpi__ico"><i class="fa-solid ' + c.ico + '"></i></span><span class="al-kpi__num">' + esc(c.num) + '</span><span class="al-kpi__lbl">' + esc(c.lbl) + '</span><span class="al-kpi__sub" title="' + esc(c.sub) + '">' + esc(c.sub) + "</span></div>";
    }).join("");

    if (!stats.length) {
      $("lsBody").innerHTML = emptyRow(6, "fa-book-open", "אין שיעורים ברשימת התוכן", "השיעורים נטענים מקובץ התוכן של הפורטל. אחרי שיתווספו, הסטטיסטיקה תופיע כאן.");
      return;
    }
    $("lsBody").innerHTML = stats.map(function (l) {
      return "<tr" + (l.orphan ? ' class="al-row-muted"' : "") + ">" +
        '<td data-label="#"><span class="al-order">' + (l.orphan ? "-" : esc(l.order)) + "</span></td>" +
        '<td data-label="שיעור"><b class="al-lesson-t">' + esc(l.title) + "</b>" + (l.durationSec ? '<small class="al-muted"> · ' + esc(fmtMinutes(l.durationSec)) + "</small>" : "") + "</td>" +
        '<td data-label="שיעור השלמה">' + progressBar(Math.min(100, l.rate)) + "</td>" +
        '<td data-label="השלימו">' + num(l.completed) + "</td>" +
        '<td data-label="התחילו">' + num(l.started) + "</td>" +
        '<td data-label="זמן צפייה ממוצע"><span class="al-muted">' + (l.avgWatch ? esc(fmtMinutes(l.avgWatch)) : "-") + "</span></td>" +
        "</tr>";
    }).join("");
  }

  /* ================= LEADS ================= */
  function renderLeads() {
    var all = state.model.leads;
    var q = state.ldSearch.trim().toLowerCase();
    var list = all.filter(function (l) {
      if (state.ldStatus && l.status !== state.ldStatus) return false;
      return !q || (l.name + " " + l.phone + " " + l.email + " " + l.source).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return b.created - a.created; });
    $("ldCount").textContent = all.length ? ("מוצגים " + num(list.length) + " מתוך " + num(all.length)) : "";
    if (!all.length) {
      $("ldBody").innerHTML = emptyRow(6, "fa-inbox", "תיבת הלידים ריקה", "כל מי שישאיר פרטים בטופס או בדף נחיתה יופיע כאן.");
      return;
    }
    if (!list.length) {
      $("ldBody").innerHTML = emptyRow(6, "fa-filter", "אין לידים בסינון הזה", "אפשר לבחור סטטוס אחר או לנקות את החיפוש.");
      return;
    }
    $("ldBody").innerHTML = list.map(function (l) {
      var wa = waLink(l.phone);
      var next = l.status === "handled"
        ? '<button class="al-btn al-btn--ghost al-btn--sm" type="button" data-lead-status="new" data-lead="' + esc(l.id) + '"><i class="fa-solid fa-rotate-left"></i>החזרה לחדש</button>'
        : '<button class="al-btn al-btn--accent al-btn--sm" type="button" data-lead-status="handled" data-lead="' + esc(l.id) + '"><i class="fa-solid fa-check"></i>סימון כטופל</button>' +
          (l.status === "new" ? '<button class="al-btn al-btn--ghost al-btn--sm" type="button" data-lead-status="contacted" data-lead="' + esc(l.id) + '">בטיפול</button>' : "");
      return "<tr>" +
        '<td data-label="שם"><div class="al-person">' + avatar(l.name) + "<span><b>" + esc(l.name) + "</b></span></div></td>" +
        '<td data-label="פרטי קשר"><div class="al-contact">' +
          (l.phone ? '<a href="' + esc(wa || ("tel:" + l.phone)) + '" target="_blank" rel="noopener" dir="ltr"><i class="fa-brands fa-whatsapp"></i>' + esc(l.phone) + "</a>" : "") +
          (l.email ? '<a href="mailto:' + esc(l.email) + '" dir="ltr"><i class="fa-regular fa-envelope"></i>' + esc(l.email) + "</a>" : "") +
          (!l.phone && !l.email ? '<span class="al-muted">-</span>' : "") +
        "</div></td>" +
        '<td data-label="מקור"><span class="al-muted">' + esc(l.source || "-") + "</span></td>" +
        '<td data-label="סטטוס">' + leadChip(l.status) + "</td>" +
        '<td data-label="התקבל"><span class="al-muted" title="' + esc(fmtDate(l.created)) + '">' + esc(relTime(l.created)) + "</span></td>" +
        '<td class="al-td-act"><div class="al-acts">' + next +
          '<button class="al-icon-btn al-icon-btn--danger" type="button" data-lead-del="' + esc(l.id) + '" aria-label="מחיקת ליד" title="מחיקה"><i class="fa-regular fa-trash-can"></i></button>' +
        "</div></td></tr>";
    }).join("");
  }

  /* ================= SETTINGS ================= */
  function renderSettings() {
    var m = state.model;
    var info = [
      ["שם הפורטל", portalName()],
      ["מצב", D.mode() === "demo" ? "הדגמה (נתוני דוגמה בדפדפן)" : "חי (מחובר למסד הנתונים)"],
      ["מחובר/ת בתור", (state.user && state.user.email) || "-"],
      ["שיעורים בתוכן", num(m.totalLessons)],
      ["תלמידים", num(m.kpi.students)],
      ["לידים", num(m.leads.length)]
    ];
    $("setInfo").innerHTML = info.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
    $("setDemo").innerHTML = D.mode() === "demo"
      ? '<div class="al-danger"><div><b>איפוס נתוני ההדגמה</b><small>מחזיר את נתוני הדוגמה למצב ההתחלתי.</small></div><button class="al-btn al-btn--ghost al-btn--sm" type="button" id="demoReset"><i class="fa-solid fa-arrows-rotate"></i>איפוס</button></div>'
      : "";
    var dr = $("demoReset");
    if (dr) dr.addEventListener("click", function () {
      confirmDialog({ title: "לאפס את נתוני ההדגמה?", text: "כל השינויים שנעשו בהדגמה יימחקו והנתונים יחזרו להתחלה.", ok: "איפוס", danger: false })
        .then(function (yes) { if (!yes) return; D.resetDemo(); reload(true).then(function () { toast("נתוני ההדגמה אופסו"); }); });
    });
    syncThemePick();
  }

  /* ================= CSV export ================= */
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    /* spreadsheet formula injection guard (phones like +972... stay intact) */
    if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s\-()]+$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(name, rows) {
    var csv = "﻿" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportCsv(kind) {
    var m = state.model, stamp = localKey(new Date());
    var slug = String(CFG.slug || "portal").replace(/[^\w-]/g, "") || "portal";
    if (kind === "students") {
      download(slug + "-students-" + stamp + ".csv", [["שם", "טלפון", "מייל", "תפקיד", "התקדמות %", "שיעורים שהושלמו", "דקות צפייה", "פעילות אחרונה", "הצטרפות"]]
        .concat(m.people.map(function (p) {
          return [p.name, p.phone, p.email, roleLabel(p.role), p.pct, p.doneCount, Math.round(p.watched / 60), p.last ? new Date(p.last).toLocaleString("he-IL") : "", p.joined ? new Date(p.joined).toLocaleDateString("he-IL") : ""];
        })));
    } else if (kind === "lessons") {
      download(slug + "-lessons-" + stamp + ".csv", [["#", "שיעור", "התחילו", "השלימו", "שיעור השלמה %", "זמן צפייה ממוצע (דק׳)"]]
        .concat(m.lessonStats.map(function (l) { return [l.orphan ? "" : l.order, l.title, l.started, l.completed, l.rate, Math.round(l.avgWatch / 60)]; })));
    } else {
      download(slug + "-leads-" + stamp + ".csv", [["שם", "טלפון", "מייל", "מקור", "סטטוס", "התקבל"]]
        .concat(m.leads.map(function (l) { return [l.name, l.phone, l.email, l.source, LEAD_STATUS[l.status] || l.status, l.created ? new Date(l.created).toLocaleString("he-IL") : ""]; })));
    }
    toast("הקובץ ירד למחשב");
  }

  /* ================= theme ================= */
  function currentTheme() { return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"; }
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("admin_live_theme", t); } catch (e) {}
    syncThemePick();
  }
  function syncThemePick() {
    document.querySelectorAll("[data-theme-set]").forEach(function (b) {
      var on = b.getAttribute("data-theme-set") === currentTheme();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  /* ================= routing ================= */
  var TITLES = {
    overview: ["סקירה כללית", "תמונת מצב של הפורטל"],
    students: ["תלמידים", "מי לומד, כמה התקדם ומתי היה פעיל"],
    lessons: ["שיעורים", "כמה תלמידים התחילו וסיימו כל שיעור"],
    leads: ["לידים", "פניות חדשות ומעקב טיפול"],
    settings: ["הגדרות וייצוא", "פרטי הפורטל, ייצוא נתונים ותצוגה"]
  };
  function go(view, push) {
    if (!TITLES[view]) view = "overview";
    state.view = view;
    document.querySelectorAll(".al-nav__item").forEach(function (b) {
      var on = b.getAttribute("data-view") === view;
      b.classList.toggle("is-active", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    document.querySelectorAll(".al-view").forEach(function (v) { v.classList.toggle("is-active", v.id === "view-" + view); });
    $("viewTitle").textContent = TITLES[view][0];
    $("viewSub").textContent = TITLES[view][1];
    if (push !== false && location.hash !== "#" + view) history.replaceState(null, "", "#" + view);
    closeSide();
    $("alMain").scrollTop = 0;
    window.scrollTo(0, 0);
  }
  function openSide() { $("alSide").classList.add("is-open"); $("alScrim").classList.add("is-on"); }
  function closeSide() {
    $("alSide").classList.remove("is-open");
    if (!$("alDrawer").classList.contains("is-open")) $("alScrim").classList.remove("is-on");
  }

  /* ================= render all ================= */
  function renderAll() {
    var m = state.model;
    $("navStudents").textContent = m.kpi.students ? num(m.kpi.students) : "";
    $("navLeads").textContent = m.kpi.newLeads ? num(m.kpi.newLeads) : "";
    renderOverview();
    renderRoleFilter();
    renderStudents();
    renderLessons();
    renderLeads();
    renderSettings();
    var w = state.raw.warnings || [];
    var banner = $("alBanner");
    if (w.length) {
      var names = { profiles: "תלמידים", lessons_progress: "התקדמות בשיעורים", leads: "לידים" };
      banner.innerHTML = '<i class="fa-solid fa-circle-info"></i><span>חלק מהנתונים לא נטענו (' + esc(w.map(function (x) { return names[x] || x; }).join(", ")) + "). ייתכן שהטבלה עוד לא הוקמה או שאין הרשאה. שאר הדשבורד עובד כרגיל.</span>";
      banner.hidden = false;
    } else banner.hidden = true;
  }
  function reload(quiet) {
    if (!quiet) skeletons();
    var rb = $("refreshBtn");
    rb.classList.add("is-spinning");
    return D.load().then(function (raw) {
      state.raw = raw;
      state.model = compute(raw);
      renderAll();
    }).catch(function () {
      toast("לא הצלחנו לטעון נתונים. אפשר לנסות שוב.", "err");
    }).then(function () { rb.classList.remove("is-spinning"); });
  }

  /* ================= gate ================= */
  function gate(opts) {
    $("gateTitle").textContent = opts.title;
    $("gateText").textContent = opts.text;
    $("gateSpinner").hidden = !opts.spin;
    $("gateMark").className = "al-gate__mark" + (opts.warn ? " is-warn" : "");
    $("gateMark").innerHTML = '<i class="fa-solid ' + (opts.icon || "fa-shield-halved") + '"></i>';
    $("gateActions").innerHTML = (opts.actions || []).map(function (a, i) {
      return '<button class="al-btn ' + (i === 0 ? "al-btn--accent" : "al-btn--ghost") + '" type="button" data-gate="' + i + '">' + esc(a.label) + "</button>";
    }).join("");
    (opts.actions || []).forEach(function (a, i) {
      $("gateActions").querySelector('[data-gate="' + i + '"]').addEventListener("click", a.run);
    });
  }
  var ENTER = "enter.html?next=" + encodeURIComponent("admin.html");

  /* ================= wiring ================= */
  function wire() {
    document.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target : null;
      if (!t) return;
      var nav = t.closest(".al-nav__item");
      if (nav) { go(nav.getAttribute("data-view")); return; }
      var g = t.closest("[data-goto]");
      if (g) { go(g.getAttribute("data-goto")); return; }
      var ex = t.closest("[data-export]");
      if (ex) { exportCsv(ex.getAttribute("data-export")); return; }
      var th = t.closest("[data-theme-set]");
      if (th) { setTheme(th.getAttribute("data-theme-set")); return; }
      var ls = t.closest("[data-lead-status]");
      if (ls) {
        var st = ls.getAttribute("data-lead-status");
        busy(ls, D.setLeadStatus(ls.getAttribute("data-lead"), st))
          .then(function () { toast(st === "handled" ? "הליד סומן כטופל" : st === "contacted" ? "הליד סומן בטיפול" : "הליד הוחזר לחדשים"); return reload(true); })
          .catch(function (err) { toast(err.message, "err"); });
        return;
      }
      var ld = t.closest("[data-lead-del]");
      if (ld) {
        var id = ld.getAttribute("data-lead-del");
        var lead = state.model.leads.filter(function (x) { return String(x.id) === id; })[0];
        confirmDialog({ title: "למחוק את הליד?", text: "הליד " + (lead ? lead.name : "") + " יימחק לצמיתות מהרשימה. אי אפשר לשחזר.", ok: "כן, למחוק" })
          .then(function (yes) {
            if (!yes) return;
            busy(ld, D.deleteLead(id)).then(function () { toast("הליד נמחק"); return reload(true); })
              .catch(function (err) { toast(err.message, "err"); });
          });
        return;
      }
      var s = t.closest("[data-student]");
      if (s) { openDrawer(s.getAttribute("data-student")); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if ($("alModal").classList.contains("is-open")) closeConfirm(false);
        else if ($("alDrawer").classList.contains("is-open")) closeDrawer();
        else closeSide();
      }
      if (e.key === "Enter" && e.target && e.target.getAttribute && e.target.getAttribute("data-student") && e.target.tagName !== "BUTTON") {
        openDrawer(e.target.getAttribute("data-student"));
      }
    });
    $("menuBtn").addEventListener("click", openSide);
    $("alScrim").addEventListener("click", function () { closeDrawer(); closeSide(); });
    $("drClose").addEventListener("click", closeDrawer);
    $("mdOk").addEventListener("click", function () { closeConfirm(true); });
    $("mdCancel").addEventListener("click", function () { closeConfirm(false); });
    $("alModal").addEventListener("click", function (e) { if (e.target === $("alModal")) closeConfirm(false); });
    $("refreshBtn").addEventListener("click", function () { reload(false).then(function () { toast("הנתונים עודכנו"); }); });
    $("themeToggle").addEventListener("click", function () { setTheme(currentTheme() === "dark" ? "light" : "dark"); });
    $("logoutBtn").addEventListener("click", function () {
      confirmDialog({ title: "להתנתק?", text: "אפשר להתחבר שוב בכל רגע.", ok: "התנתקות", danger: false }).then(function (yes) {
        if (!yes) return;
        D.signOut().then(function () { location.replace(D.mode() === "demo" ? "index.html" : "enter.html"); });
      });
    });
    var stT;
    $("stSearch").addEventListener("input", function (e) { clearTimeout(stT); stT = setTimeout(function () { state.stSearch = e.target.value; renderStudents(); }, 120); });
    $("stRole").addEventListener("change", function (e) { state.stRole = e.target.value; renderStudents(); });
    $("stSort").addEventListener("change", function (e) { state.stSort = e.target.value; renderStudents(); });
    $("ldSearch").addEventListener("input", function (e) { state.ldSearch = e.target.value; renderLeads(); });
    $("ldFilter").addEventListener("click", function (e) {
      var b = e.target.closest(".al-seg__btn");
      if (!b) return;
      state.ldStatus = b.getAttribute("data-status");
      document.querySelectorAll("#ldFilter .al-seg__btn").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      renderLeads();
    });
    window.addEventListener("hashchange", function () { go(location.hash.slice(1), false); });
  }

  function brand() {
    var name = portalName();
    var mark = (CONTENT.brand && CONTENT.brand.logoMark) || name.trim()[0] || "";
    $("brandName").textContent = name;
    $("brandMark").textContent = mark;
    document.title = name + " · דשבורד ניהול";
  }

  function start() {
    brand();
    if (!D) { gate({ title: "הדשבורד לא נטען", text: "חסר קובץ הנתונים של הדשבורד.", icon: "fa-plug-circle-xmark", warn: true }); return; }
    D.boot().then(function (res) {
      if (!res.ok) {
        if (res.reason === "nosession") {
          gate({ title: "צריך להתחבר", text: "מעבירים אותך לעמוד הכניסה...", spin: true, icon: "fa-right-to-bracket" });
          location.replace(ENTER);
          return;
        }
        if (res.reason === "denied") {
          gate({
            title: "אין לחשבון הזה הרשאת ניהול", icon: "fa-user-lock", warn: true,
            text: "הדשבורד פתוח רק למנהלי הפורטל. אם זו טעות, כדאי לפנות לבעל/ת הפורטל.",
            actions: [
              { label: "כניסה עם חשבון אחר", run: function () { D.signOut().then(function () { location.replace(ENTER); }); } },
              { label: "חזרה לפורטל", run: function () { location.href = "index.html"; } }
            ]
          });
          return;
        }
        if (res.reason === "config") {
          gate({ title: "הדשבורד עוד לא מחובר", icon: "fa-plug-circle-xmark", warn: true, text: "חסרים פרטי החיבור למסד הנתונים בהגדרות הפורטל. מטעמי אבטחה הדשבורד נשאר נעול עד שיוגדרו." });
          return;
        }
        gate({
          title: "לא הצלחנו להתחבר לשרת", icon: "fa-wifi", warn: true, text: "ייתכן שיש בעיית אינטרנט רגעית. אפשר לנסות שוב.",
          actions: [{ label: "ניסיון נוסף", run: function () { location.reload(); } }]
        });
        return;
      }
      state.user = res.user;
      $("userMail").textContent = res.user.email || "";
      $("modePill").hidden = D.mode() !== "demo";
      $("alShell").hidden = false;
      $("alGate").classList.add("is-gone");
      setTimeout(function () { $("alGate").hidden = true; }, 400);
      wire();
      go((location.hash || "").slice(1) || "overview", false);
      reload(false);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
