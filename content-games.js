/*
 * content-games.js - הזרקת משחקי תרגול. נוצר מהתמלול האמיתי, אפס המצאת שאלות.
 * מבנה: G[slug] = { questions: [{ q, options: [4], correct: index, explain }] }
 * לשיעור ההדגמה: 8-10 שאלות. שאר השיעורים יכולים להישאר בלי (יוצג "בהכנה").
 */
(function(){
  var G = {
    "lesson-1": { questions: [
      { q: "שאלת תרגול לדוגמה על השיעור?", options: ["התשובה הנכונה לדוגמה","מסיח לדוגמה","מסיח שני","מסיח שלישי"], correct: 0, explain: "הסבר קצר לתשובה, מעוגן בתמלול." },
      { q: "שאלת תרגול שנייה לדוגמה?", options: ["התשובה הנכונה","מסיח","מסיח","מסיח"], correct: 0, explain: "הסבר קצר לדוגמה." },
      { q: "שאלת תרגול שלישית לדוגמה?", options: ["התשובה הנכונה","מסיח","מסיח","מסיח"], correct: 0, explain: "הסבר קצר לדוגמה." }
    ] }
  };
  if(window.CONTENT && window.CONTENT.lessons){
    window.CONTENT.lessons.forEach(function(l){ if(G[l.slug]) l.game = G[l.slug]; });
  }
})();
