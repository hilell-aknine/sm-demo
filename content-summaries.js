/*
 * content-summaries.js - הזרקת סיכומי שיעורים. נוצר מהתמלול האמיתי, אפס המצאה.
 * מבנה: S[slug] = { paragraph: "פסקת פתיחה", points: ["נקודה", ...] }
 * לפחות שיעור ההדגמה (showcaseSlug) חייב סיכום מלא.
 */
(function(){
  var S = {
    "lesson-1": {
      paragraph: "פסקת סיכום לדוגמה של שיעור ההדגמה. במפעל היא נכתבת מהתמלול האמיתי של השיעור, בקול של המומחה.",
      points: [
        "נקודת מפתח ראשונה מהשיעור, לדוגמה.",
        "נקודת מפתח שנייה מהשיעור, לדוגמה.",
        "נקודת מפתח שלישית מהשיעור, לדוגמה."
      ]
    }
  };
  if(window.CONTENT && window.CONTENT.lessons){
    window.CONTENT.lessons.forEach(function(l){ if(S[l.slug]) l.summary = S[l.slug]; });
  }
})();
