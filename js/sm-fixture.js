/*
 * js/sm-fixture.js — נתוני דוגמה לתצוגה מקומית בלבד (sm-data.js טוען אותו רק ב-file:// / localhost).
 * ============================================================================
 * 🔴 הכל כאן מומצא לצורך עיצוב ומסומן "לדוגמה". אסור שיגיע לגולש.
 * לפני השקה: למחוק את הקובץ (grep "לדוגמה" js/sm-fixture.js).
 * הקורסים מבוססים על השיחות עם דניאל (docs\בריף-תוכן-מהתמלולים.md). שם המרצה מהתמלול, לא אומת.
 * תמונות: assets/demo/artist-*.jpg, נוצרו ב-AI להמחשה.
 * ============================================================================
 */
(function (w) {
  'use strict';
  var defs = [
    { slug: 'musician', img: 'artist-musician', instructor: 'ירון פאר', title: 'המוזיקאי · הקורס הדיגיטלי המלא', cat: 'מוזיקה', n: 12,
      desc: 'הקורס של ירון פאר, שצולם כולו באולפן. מה שהוא מלמד בקורסים הפיזיים, שיעור אחרי שיעור, לצפייה מכל מקום ובקצב שלכם.' },
    { slug: 'tibetan-bowls', img: 'artist-bowls', instructor: null, title: 'קערות טיבטיות', cat: 'סאונד הילינג', n: 10,
      desc: 'מבוא מעשי לטיפול בצליל עם קערות טיבטיות: איך מקשיבים לקערה, איך מנגנים בה ואיך בונים מפגש טיפולי. (תיאור לדוגמה)' },
    { slug: 'piano', img: 'artist-piano', instructor: null, title: 'פסנתר והלחנה', cat: 'קורס לדוגמה', n: 9,
      desc: 'קורס לדוגמה. כאן יופיע הקורס השלישי שדניאל הפיק.' },
    { slug: 'gong', img: 'artist-gong', instructor: null, title: 'גונג ותיפוף', cat: 'קורס לדוגמה', n: 6,
      desc: 'קורס לדוגמה. כאן יופיע הקורס הרביעי, שנמצא עכשיו בעריכה.' }
  ];
  var courses = [], modules = [], lessons = [], progress = [];
  defs.forEach(function (c, ci) {
    var cid = 'c-' + c.slug;
    courses.push({
      id: cid, slug: c.slug, title: c.title, subtitle: null,
      instructor_name: c.instructor, instructor_title: null,
      description: c.desc,
      cover_url: 'assets/demo/' + c.img + '.jpg',   /* תמונות AI להמחשה בלבד (assets/demo). 🔴 למחוק לפני השקה */
      trailer_video_id: ci === 0 ? 'trailer-demo' : null, category: c.cat,
      price_agorot: null, sort_order: ci
    });
    var half = Math.ceil(c.n / 2);
    modules.push({ id: cid + '-m1', course_id: cid, title: 'פרק א׳ · יסודות (לדוגמה)', sort_order: 0 });
    modules.push({ id: cid + '-m2', course_id: cid, title: 'פרק ב׳ · עבודה מעשית (לדוגמה)', sort_order: 1 });
    for (var i = 0; i < c.n; i++) {
      var lid = cid + '-l' + (i + 1);
      lessons.push({
        id: lid, course_id: cid, module_id: cid + (i < half ? '-m1' : '-m2'),
        slug: 'lesson-' + (i + 1), title: 'שיעור ' + (i + 1) + ' לדוגמה',
        blurb: 'משפט תיאור קצר לשיעור לדוגמה.',
        duration_sec: 540 + ((i * 397) % 900), sort_order: i,
        is_free_preview: false,   /* דניאל: "אין פה נתינה". טעימה רק באישורו */ workbook_path: i % 3 === 0 ? 'demo.pdf' : null
      });
      if (c.slug === 'musician' && i < 3) progress.push({ lesson_slug: lid, completed_at: '2026-11-30T10:00:00Z', watched_seconds: 600 });
      if (c.slug === 'musician' && i === 3) progress.push({ lesson_slug: lid, completed_at: null, watched_seconds: 212 });
    }
  });
  w.SM_FIXTURE = { courses: courses, modules: modules, lessons: lessons, progress: progress, access: 'open' };
})(window);
