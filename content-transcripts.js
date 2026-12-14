/*
 * content-transcripts.js - הזרקת תמלולים לשיעורים (נוצר מתמלול אמיתי בלבד).
 * מבנה: T[slug] = "טקסט התמלול המלא"; משמש את האג'נט החי (אם מופעל) ואת בניית הסיכום/משחק.
 * בדמו סטטי הקובץ יכול להישאר ריק - זה תקין.
 */
(function(){
  var T = {};
  if(window.CONTENT && window.CONTENT.lessons){
    window.CONTENT.lessons.forEach(function(l){ if(T[l.slug]) l.transcript = T[l.slug]; });
  }
})();
