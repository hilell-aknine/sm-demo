/*
 * game.js - מנוע משחק תרגול בסגנון דואלינגו לפורטל הדמו (תבנית המפעל).
 * חוזה: window.renderLessonGame(mountEl, lesson)
 *   - lesson.game === null  או  ללא questions  → מצב ידידותי "בהכנה".
 *   - אחרת → משחק אינטראקטיבי: שאלה-אחר-שאלה, משוב מיידי, פס התקדמות,
 *     XP, 3 לבבות, סטריק, מסך סיום עם ציון + "עוד סיבוב".
 * שמירת התקדמות: localStorage תחת  portal_game_<lesson.slug>.
 * עצמאי לחלוטין: מזריק CSS משלו, vanilla JS, אפס תלות חיצונית.
 * מקור אמת: המנוע רק מרנדר את מה שיוזן ב-content.js. אין המצאת שאלות.
 */
(function () {
  "use strict";

  var CSS_ID = "portal-game-styles";
  var HEARTS_TOTAL = 3;
  var XP_PER_CORRECT = 10;
  var XP_STREAK_BONUS = 5; // בונוס לכל תשובה נכונה ברצף מהשנייה והלאה

  /* ---------- הזרקת CSS פעם אחת ---------- */
  function injectStyles() {
    if (document.getElementById(CSS_ID)) return;
    var css =
      /* טוקנים: כל צבע טקסט במשחק נגזר מטוקן "on-*" של המיתוג (מוגדרים ב-theme.css,
         נדרסים ב-brand.css). :where = ספציפיות 0, כך שדריסה ב-brand.css תמיד מנצחת.
         --fg-surface אטום בכוונה: הטקסט לא יושב על רקע האווירה של העמוד. */
      ':where(.fg-root){' +
      '--fg-surface:var(--game-surface,var(--bg-surface,#103638));' +
      '--fg-surface-2:var(--bg-elevated,#14464A);' +
      '--fg-surface-3:var(--bg-primary,#0E2A2B);' +
      '--fg-on-surface:var(--on-surface,var(--text-primary,#F4F1EA));' +
      '--fg-on-surface-muted:var(--on-surface-muted,var(--text-muted,#B7C4C2));' +
      '--fg-accent:var(--accent-gold,#E9B949);' +
      '--fg-accent-soft:var(--accent-fill-2,var(--accent-gold-hover,#F2C766));' +
      '--fg-accent-deep:var(--accent-gold-deep,#B8941F);' +
      '--fg-accent-text:var(--accent-text,var(--accent-gold-hover,#F2C766));' +
      '--fg-on-accent:var(--on-accent,var(--text-on-gold,#1A1205));' +
      '--fg-green:var(--success-fill,#39B98A);--fg-on-green:var(--on-success,#03251A);' +
      '--fg-green-text:var(--success-text,#63D6AC);' +
      '--fg-red:var(--danger-fill,#E06A6A);--fg-on-red:var(--on-danger,#2A0707);' +
      '--fg-red-text:var(--danger-text,#F6A5A5);' +
      '--fg-line:color-mix(in srgb,var(--fg-accent) 18%,transparent);' +
      '--fg-tint:color-mix(in srgb,var(--fg-accent) 7%,transparent);' +
      '--fg-glow:color-mix(in srgb,var(--fg-accent) 45%,transparent);' +
      '--fg-ease:cubic-bezier(0.22,1,0.36,1);}' +
      '.fg-root{direction:rtl;text-align:right;font-family:var(--font-body,"Heebo",system-ui,sans-serif);' +
      'color:var(--fg-on-surface);position:relative;}' +
      '.fg-root *{box-sizing:border-box;}' +

      /* מצב "בהכנה" */
      '.fg-soon{display:flex;flex-direction:column;align-items:center;text-align:center;' +
      'gap:1rem;padding:clamp(2.4rem,7vw,4rem) 1.4rem;border:1px solid var(--fg-line);' +
      'border-radius:20px;background:linear-gradient(rgba(255,255,255,0.035),rgba(255,255,255,0.035)),var(--fg-surface);}' +
      '.fg-soon .fg-orb{width:74px;height:74px;border-radius:50%;display:grid;place-items:center;' +
      'font-size:2rem;color:var(--fg-on-accent);' +
      'background:radial-gradient(circle at 50% 30%,var(--fg-accent-soft),var(--fg-accent) 70%);' +
      'box-shadow:0 0 42px -6px var(--fg-glow);animation:fg-float 3.4s var(--fg-ease) infinite alternate;}' +
      '.fg-soon h3{font-family:var(--font-display,"Frank Ruhl Libre",Georgia,serif);font-weight:500;' +
      'font-size:clamp(1.4rem,4vw,1.9rem);margin:0;color:var(--fg-on-surface);}' +
      '.fg-soon p{margin:0;max-width:44ch;color:var(--fg-on-surface-muted);font-size:1.02rem;line-height:1.7;}' +
      '@keyframes fg-float{from{transform:translateY(0);}to{transform:translateY(-9px);}}' +

      /* פס עליון: התקדמות + לבבות */
      '.fg-top{display:flex;align-items:center;gap:0.9rem;margin-bottom:1.5rem;}' +
      '.fg-bar{flex:1;height:12px;border-radius:999px;background:rgba(255,255,255,0.07);' +
      'overflow:hidden;border:1px solid rgba(232,241,242,0.08);}' +
      '.fg-bar-fill{height:100%;width:0;border-radius:999px;' +
      'background:linear-gradient(90deg,var(--fg-accent-deep),var(--fg-accent) 60%,var(--fg-accent-soft));' +
      'box-shadow:0 0 18px -3px var(--fg-glow);transition:width 0.55s var(--fg-ease);}' +
      '.fg-hearts{display:flex;gap:0.3rem;font-size:1.1rem;flex:none;}' +
      '.fg-heart{transition:transform 0.4s var(--fg-ease),opacity 0.4s var(--fg-ease);' +
      'filter:drop-shadow(0 0 6px rgba(224,106,106,0.4));}' +
      '.fg-heart.fg-lost{opacity:0.22;filter:grayscale(1);transform:scale(0.82);}' +
      '.fg-heart.fg-pop{animation:fg-heartpop 0.5s var(--fg-ease);}' +
      '@keyframes fg-heartpop{0%{transform:scale(1);}40%{transform:scale(1.5);}100%{transform:scale(0.82);}}' +

      /* שורת מונים */
      '.fg-meters{display:flex;gap:0.7rem;margin-bottom:1.4rem;flex-wrap:wrap;}' +
      '.fg-chip{display:inline-flex;align-items:center;gap:0.4em;font-size:0.86rem;font-weight:700;' +
      'padding:0.4rem 0.9rem;border-radius:999px;border:1px solid var(--fg-line);' +
      'background:linear-gradient(var(--fg-tint),var(--fg-tint)),var(--fg-surface);color:var(--fg-accent-text);}' +
      '.fg-chip .fg-val{color:var(--fg-on-surface);font-variant-numeric:tabular-nums;}' +
      '.fg-chip.fg-bump{animation:fg-bump 0.45s var(--fg-ease);}' +
      '@keyframes fg-bump{0%{transform:scale(1);}45%{transform:scale(1.18);}100%{transform:scale(1);}}' +

      /* כרטיס שאלה */
      '.fg-card{border:1px solid var(--fg-line);border-radius:20px;' +
      'background:linear-gradient(160deg,rgba(255,255,255,0.05),rgba(255,255,255,0.012)),var(--fg-surface);' +
      'padding:clamp(1.4rem,4vw,2.1rem);box-shadow:0 34px 80px -40px rgba(0,0,0,0.7);}' +
      '.fg-qnum{font-size:0.76rem;letter-spacing:0.18em;font-weight:700;color:var(--fg-accent-text);' +
      'margin-bottom:0.7rem;}' +
      '.fg-q{font-family:var(--font-display,"Frank Ruhl Libre",Georgia,serif);font-weight:500;' +
      'font-size:clamp(1.25rem,3.4vw,1.7rem);line-height:1.45;color:var(--fg-on-surface);' +
      'margin:0 0 1.5rem;}' +
      '.fg-opts{display:flex;flex-direction:column;gap:0.75rem;}' +
      '.fg-opt{position:relative;width:100%;text-align:right;display:flex;align-items:center;' +
      'gap:0.85rem;padding:1rem 1.15rem;border-radius:14px;font-size:1.04rem;line-height:1.5;' +
      'color:var(--fg-on-surface);border:1px solid color-mix(in srgb,var(--fg-on-surface) 16%,transparent);background:rgba(255,255,255,0.028);' +
      'transition:transform 0.28s var(--fg-ease),border-color 0.28s var(--fg-ease),' +
      'background 0.28s var(--fg-ease),box-shadow 0.28s var(--fg-ease);}' +
      '.fg-opt:hover:not(:disabled){transform:translateY(-2px);border-color:var(--fg-accent);' +
      'background:var(--fg-tint);}' +
      '.fg-opt:disabled{cursor:default;}' +
      '.fg-opt .fg-key{flex:none;width:30px;height:30px;border-radius:9px;display:grid;place-items:center;' +
      'font-family:var(--font-display,"Frank Ruhl Libre",Georgia,serif);font-weight:600;font-size:0.95rem;' +
      'color:var(--fg-accent-text);border:1px solid var(--fg-line);background:var(--fg-tint);' +
      'transition:all 0.28s var(--fg-ease);}' +
      '.fg-opt .fg-txt{flex:1;}' +
      '.fg-opt .fg-tick{flex:none;font-size:1.15rem;opacity:0;transition:opacity 0.3s var(--fg-ease);}' +
      /* נכון */
      '.fg-opt.fg-correct{border-color:var(--fg-green);background:rgba(57,185,138,0.14);' +
      'box-shadow:0 0 26px -8px rgba(57,185,138,0.55);}' +
      '.fg-opt.fg-correct .fg-key{border-color:var(--fg-green);background:var(--fg-green);' +
      'color:var(--fg-on-green);}' +
      '.fg-opt.fg-correct .fg-tick{opacity:1;color:var(--fg-green-text);}' +
      /* שגוי */
      '.fg-opt.fg-wrong{border-color:var(--fg-red);background:rgba(224,106,106,0.12);' +
      'animation:fg-shake 0.45s var(--fg-ease);}' +
      '.fg-opt.fg-wrong .fg-key{border-color:var(--fg-red);background:var(--fg-red);color:var(--fg-on-red);}' +
      '.fg-opt.fg-wrong .fg-tick{opacity:1;color:var(--fg-red-text);}' +
      '@keyframes fg-shake{0%,100%{transform:translateX(0);}20%{transform:translateX(-7px);}' +
      '40%{transform:translateX(6px);}60%{transform:translateX(-4px);}80%{transform:translateX(3px);}}' +

      /* משוב + explain */
      '.fg-feedback{margin-top:1.3rem;border-radius:14px;padding:1rem 1.15rem;' +
      'border:1px solid transparent;opacity:0;transform:translateY(8px);' +
      'transition:opacity 0.4s var(--fg-ease),transform 0.4s var(--fg-ease);}' +
      '.fg-feedback.fg-show{opacity:1;transform:none;}' +
      '.fg-feedback.fg-ok{border-color:rgba(57,185,138,0.4);background:rgba(57,185,138,0.08);}' +
      '.fg-feedback.fg-no{border-color:rgba(224,106,106,0.4);background:rgba(224,106,106,0.08);}' +
      '.fg-feedback .fg-verdict{font-weight:700;font-size:1.02rem;margin-bottom:0.35rem;' +
      'display:flex;align-items:center;gap:0.4em;}' +
      '.fg-feedback.fg-ok .fg-verdict{color:var(--fg-green-text);}' +
      '.fg-feedback.fg-no .fg-verdict{color:var(--fg-red-text);}' +
      '.fg-feedback .fg-explain{color:var(--fg-on-surface-muted);font-size:0.98rem;line-height:1.65;margin:0;}' +

      /* כפתור המשך */
      '.fg-next{margin-top:1.3rem;display:flex;justify-content:flex-start;}' +
      '.fg-btn{display:inline-flex;align-items:center;justify-content:center;gap:0.5em;' +
      'padding:0.95rem 2.1rem;border-radius:999px;font-weight:700;font-size:1.02rem;' +
      'font-family:inherit;color:var(--fg-on-accent);' +
      'background:linear-gradient(135deg,var(--fg-accent-soft),var(--fg-accent) 70%);' +
      'box-shadow:0 0 42px -6px var(--fg-glow),0 14px 30px -12px rgba(0,0,0,0.6);' +
      'transition:transform 0.35s var(--fg-ease),box-shadow 0.35s var(--fg-ease);}' +
      '.fg-btn:hover{transform:translateY(-3px);box-shadow:0 0 60px -6px var(--fg-glow);}' +
      '.fg-btn.fg-ghost{color:var(--fg-on-surface);background:none;border:1px solid color-mix(in srgb,var(--fg-on-surface) 30%,transparent);' +
      'box-shadow:none;}' +
      '.fg-btn.fg-ghost:hover{border-color:var(--fg-accent);}' +

      /* מסך סיום */
      '.fg-done{text-align:center;padding:clamp(1.8rem,5vw,3rem) 1.2rem;border-radius:22px;' +
      'border:1px solid var(--fg-line);' +
      'background:radial-gradient(90% 120% at 50% 0%,color-mix(in srgb,var(--fg-accent) 14%,transparent),transparent 55%),' +
      'linear-gradient(180deg,var(--fg-surface-2),var(--fg-surface-3));' +
      'box-shadow:0 34px 80px -40px rgba(0,0,0,0.75);animation:fg-rise 0.6s var(--fg-ease);}' +
      '@keyframes fg-rise{from{opacity:0;transform:translateY(22px);}to{opacity:1;transform:none;}}' +
      '.fg-done .fg-crest{width:88px;height:88px;margin:0 auto 1.1rem;border-radius:50%;' +
      'display:grid;place-items:center;font-size:2.6rem;' +
      'background:radial-gradient(circle at 50% 30%,var(--fg-accent-soft),var(--fg-accent) 70%);' +
      'color:var(--fg-on-accent);box-shadow:0 0 50px -6px var(--fg-glow);' +
      'animation:fg-float 3.4s var(--fg-ease) infinite alternate;}' +
      '.fg-done h3{font-family:var(--font-display,"Frank Ruhl Libre",Georgia,serif);font-weight:500;' +
      'font-size:clamp(1.6rem,4.5vw,2.4rem);margin:0 0 0.4rem;color:var(--fg-on-surface);}' +
      '.fg-done .fg-sub{color:var(--fg-on-surface-muted);margin:0 0 1.6rem;font-size:1.02rem;}' +
      '.fg-score{display:flex;justify-content:center;gap:clamp(1.2rem,5vw,2.6rem);' +
      'margin-bottom:1.8rem;flex-wrap:wrap;}' +
      '.fg-score .fg-metric{text-align:center;}' +
      '.fg-score .fg-big{font-family:var(--font-display,"Frank Ruhl Libre",Georgia,serif);font-weight:600;' +
      'font-size:clamp(2rem,7vw,3rem);line-height:1;color:var(--fg-accent-text);' +
      'font-variant-numeric:tabular-nums;}' +
      '.fg-score .fg-cap{font-size:0.82rem;color:var(--fg-on-surface-muted);margin-top:0.4rem;' +
      'letter-spacing:0.06em;}' +
      '.fg-done .fg-best{font-size:0.88rem;color:var(--fg-accent-text);margin:0 0 1.4rem;}' +

      '@media (max-width:520px){.fg-top{gap:0.6rem;}.fg-opt{font-size:0.98rem;padding:0.9rem 1rem;}}' +
      '@media (prefers-reduced-motion:reduce){.fg-root *{animation:none !important;' +
      'transition-duration:0.01ms !important;}}';

    var style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* ---------- עזרים ---------- */
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  var KEYS = ["א", "ב", "ג", "ד", "ה", "ו", "ז", "ח"];

  function storageKey(lesson) {
    return "portal_game_" + (lesson && lesson.slug ? lesson.slug : "unknown");
  }
  function loadSaved(lesson) {
    try {
      var raw = localStorage.getItem(storageKey(lesson));
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveProgress(lesson, data) {
    try { localStorage.setItem(storageKey(lesson), JSON.stringify(data)); }
    catch (e) { /* localStorage לא זמין - המשחק עדיין עובד */ }
  }

  function hasQuestions(lesson) {
    return !!(lesson && lesson.game && Array.isArray(lesson.game.questions) &&
      lesson.game.questions.length > 0);
  }

  /* ---------- מצב "בהכנה" ---------- */
  function renderComingSoon(root) {
    var box = el("div", "fg-soon");
    box.appendChild(el("div", "fg-orb", "&#10024;"));
    box.appendChild(el("h3", null, "משחק התרגול לשיעור הזה בהכנה"));
    box.appendChild(el("p", null,
      "בקרוב יחכה לך כאן תרגול קצר וחוויתי שיבדוק את ההבנה שלך מהשיעור. " +
      "בינתיים אפשר להמשיך לצפות ולתרגל עם המורה AI."));
    root.appendChild(box);
  }

  /* ---------- המשחק ---------- */
  function renderGame(root, lesson) {
    var questions = lesson.game.questions;
    var total = questions.length;
    var saved = loadSaved(lesson) || {};

    var state = {
      idx: 0,
      xp: 0,
      streak: 0,
      hearts: HEARTS_TOTAL,
      correctCount: 0,
      answered: false,
      finished: false
    };

    // אלמנטים מתמשכים
    var barFill, heartsWrap, xpChip, streakChip, cardWrap;

    function shell() {
      root.innerHTML = "";

      var top = el("div", "fg-top");
      var bar = el("div", "fg-bar");
      barFill = el("div", "fg-bar-fill");
      bar.appendChild(barFill);
      top.appendChild(bar);

      heartsWrap = el("div", "fg-hearts");
      for (var h = 0; h < HEARTS_TOTAL; h++) {
        heartsWrap.appendChild(el("span", "fg-heart", "&#10084;"));
      }
      top.appendChild(heartsWrap);
      root.appendChild(top);

      var meters = el("div", "fg-meters");
      xpChip = el("span", "fg-chip", '&#9889; <span class="fg-val">0</span> XP');
      streakChip = el("span", "fg-chip", '&#128293; <span class="fg-val">0</span> ברצף');
      meters.appendChild(xpChip);
      meters.appendChild(streakChip);
      root.appendChild(meters);

      cardWrap = el("div");
      root.appendChild(cardWrap);
    }

    function updateMeters(bumpXp, bumpStreak) {
      barFill.style.width = ((state.idx / total) * 100) + "%";
      xpChip.querySelector(".fg-val").textContent = state.xp;
      streakChip.querySelector(".fg-val").textContent = state.streak;
      if (bumpXp) pulse(xpChip);
      if (bumpStreak) pulse(streakChip);
    }
    function pulse(node) {
      node.classList.remove("fg-bump");
      void node.offsetWidth;
      node.classList.add("fg-bump");
    }
    function updateHearts(popIndex) {
      var nodes = heartsWrap.querySelectorAll(".fg-heart");
      for (var i = 0; i < nodes.length; i++) {
        var lost = i >= state.hearts;
        nodes[i].classList.toggle("fg-lost", lost);
        if (i === popIndex) {
          nodes[i].classList.remove("fg-pop");
          void nodes[i].offsetWidth;
          nodes[i].classList.add("fg-pop");
        }
      }
    }

    function renderQuestion() {
      state.answered = false;
      var q = questions[state.idx];
      if (!q._shuffled && Array.isArray(q.options)) {
        var ord = q.options.map(function (_, k) { return k; });
        for (var s = ord.length - 1; s > 0; s--) { var r = Math.floor(Math.random() * (s + 1)); var t = ord[s]; ord[s] = ord[r]; ord[r] = t; }
        var opts0 = q.options; q.options = ord.map(function (k) { return opts0[k]; });
        q.correct = ord.indexOf(q.correct); q._shuffled = true;
      }
      updateMeters();

      cardWrap.innerHTML = "";
      var card = el("div", "fg-card");
      card.appendChild(el("div", "fg-qnum", "שאלה " + (state.idx + 1) + " מתוך " + total));
      card.appendChild(el("h3", "fg-q", esc(q.q)));

      var opts = el("div", "fg-opts");
      (q.options || []).forEach(function (optText, i) {
        var btn = el("button", "fg-opt");
        btn.type = "button";
        btn.appendChild(el("span", "fg-key", esc(KEYS[i] || String(i + 1))));
        btn.appendChild(el("span", "fg-txt", esc(optText)));
        btn.appendChild(el("span", "fg-tick", ""));
        btn.addEventListener("click", function () { onAnswer(i, btn, opts, card, q); });
        opts.appendChild(btn);
      });
      card.appendChild(opts);
      cardWrap.appendChild(card);
    }

    function onAnswer(chosen, btn, opts, card, q) {
      if (state.answered) return;
      state.answered = true;

      var correctIdx = q.correct;
      var isRight = chosen === correctIdx;

      // נעילת כל האופציות + סימון נכון/שגוי
      var all = opts.querySelectorAll(".fg-opt");
      for (var i = 0; i < all.length; i++) {
        all[i].disabled = true;
        all[i].querySelector(".fg-tick").innerHTML = "";
      }
      var correctBtn = all[correctIdx];
      if (correctBtn) {
        correctBtn.classList.add("fg-correct");
        correctBtn.querySelector(".fg-tick").innerHTML = "&#10003;";
      }
      if (!isRight) {
        btn.classList.add("fg-wrong");
        btn.querySelector(".fg-tick").innerHTML = "&#10007;";
      }

      // ניקוד
      if (isRight) {
        state.correctCount++;
        state.streak++;
        var gain = XP_PER_CORRECT + (state.streak > 1 ? (state.streak - 1) * XP_STREAK_BONUS : 0);
        state.xp += gain;
        updateMeters(true, true);
      } else {
        var prevHearts = state.hearts;
        state.streak = 0;
        state.hearts = Math.max(0, state.hearts - 1);
        updateHearts(prevHearts - 1);
        updateMeters(false, true);
      }

      // משוב + explain
      var fb = el("div", "fg-feedback " + (isRight ? "fg-ok" : "fg-no"));
      var verdict = isRight ? "&#10003; נכון" :
        (state.hearts > 0 ? "&#10007; לא מדויק" : "&#10007; לא מדויק, נגמרו הלבבות");
      fb.appendChild(el("div", "fg-verdict", verdict));
      if (q.explain) fb.appendChild(el("p", "fg-explain", esc(q.explain)));
      card.appendChild(fb);
      requestAnimationFrame(function () { fb.classList.add("fg-show"); });

      // כפתור המשך
      var nextWrap = el("div", "fg-next");
      var outOfHearts = state.hearts <= 0;
      var isLast = state.idx >= total - 1;
      var nextBtn = el("button", "fg-btn");
      nextBtn.type = "button";
      nextBtn.innerHTML = (outOfHearts || isLast) ? "לסיום &#8592;" : "השאלה הבאה &#8592;";
      nextBtn.addEventListener("click", function () {
        if (outOfHearts || isLast) {
          finish(outOfHearts && !isLast);
        } else {
          state.idx++;
          renderQuestion();
        }
      });
      nextWrap.appendChild(nextBtn);
      card.appendChild(nextWrap);

      persist();
    }

    function persist() {
      saveProgress(lesson, {
        lastIdx: state.idx,
        xp: state.xp,
        correct: state.correctCount,
        total: total,
        finished: state.finished,
        bestXp: Math.max(state.xp, (saved && saved.bestXp) || 0),
        bestCorrect: Math.max(state.correctCount, (saved && saved.bestCorrect) || 0),
        ts: Date.now()
      });
    }

    function finish(ranOutOfHearts) {
      state.finished = true;
      // התקדמות = השאלות שנענו בפועל
      var answeredCount = ranOutOfHearts ? (state.idx + 1) : total;
      barFill.style.width = "100%";

      var pct = total ? Math.round((state.correctCount / total) * 100) : 0;
      var best = {
        bestXp: Math.max(state.xp, (saved && saved.bestXp) || 0),
        bestCorrect: Math.max(state.correctCount, (saved && saved.bestCorrect) || 0)
      };
      saveProgress(lesson, {
        lastIdx: state.idx, xp: state.xp, correct: state.correctCount,
        total: total, finished: true, bestXp: best.bestXp,
        bestCorrect: best.bestCorrect, ts: Date.now()
      });

      var crest, headline, sub;
      if (ranOutOfHearts) {
        crest = "&#128148;"; // לב שבור
        headline = "נגמרו הלבבות";
        sub = "לא נורא, כל טעות היא צעד בתהליך. ננסה שוב?";
      } else if (pct >= 80) {
        crest = "&#127942;"; // גביע
        headline = "כל הכבוד, הפנמת את השיעור";
        sub = "הבנה מצוינת של החומר. אפשר להמשיך הלאה בביטחון.";
      } else if (pct >= 50) {
        crest = "&#10024;"; // ניצוצות
        headline = "יפה מאוד, יש בסיס טוב";
        sub = "עוד סבב תרגול קטן וזה יישב בול. שווה לחזור על השיעור.";
      } else {
        crest = "&#127793;"; // נבט
        headline = "התחלה יפה";
        sub = "כדאי לצפות שוב בשיעור ואז לחזור לתרגל. זה בונה את השריר.";
      }

      cardWrap.innerHTML = "";
      var done = el("div", "fg-done");
      done.appendChild(el("div", "fg-crest", crest));
      done.appendChild(el("h3", null, headline));
      done.appendChild(el("p", "fg-sub", sub));

      var score = el("div", "fg-score");
      score.appendChild(metric(state.correctCount + "/" + total, "תשובות נכונות"));
      score.appendChild(metric(pct + "%", "ציון"));
      score.appendChild(metric(String(state.xp), "XP שנצברו"));
      done.appendChild(score);

      if (best.bestXp > 0) {
        done.appendChild(el("p", "fg-best",
          "&#11088; שיא אישי: " + best.bestCorrect + "/" + total +
          " נכונות · " + best.bestXp + " XP"));
      }

      var again = el("button", "fg-btn");
      again.type = "button";
      again.innerHTML = "&#8635; עוד סיבוב";
      again.addEventListener("click", function () {
        saved = loadSaved(lesson) || {}; // רענון שיאים
        state.idx = 0; state.xp = 0; state.streak = 0;
        state.hearts = HEARTS_TOTAL; state.correctCount = 0;
        state.answered = false; state.finished = false;
        shell();
        for (var k = 0; k < HEARTS_TOTAL; k++) { /* לבבות מתאתחלים ב-shell */ }
        renderQuestion();
      });
      done.appendChild(again);

      cardWrap.appendChild(done);
    }

    function metric(big, cap) {
      var m = el("div", "fg-metric");
      m.appendChild(el("div", "fg-big", esc(big)));
      m.appendChild(el("div", "fg-cap", esc(cap)));
      return m;
    }

    // התחלה
    shell();
    renderQuestion();
  }

  /* ---------- רשת ביטחון לניגודיות (WCAG 4.5:1) ----------
   * אחרי ריסקין, אם טוקן טקסט לא עומד ב-4.5:1 מול הרקע שלו — מתקנים בזמן ריצה
   * (שחור/לבן, או טקסט המשטח הרגיל) ומדפיסים אזהרה לקונסול כדי שה-QA יראה.
   * זה לא תחליף להגדרה נכונה ב-brand.css — זה רק מונע טקסט בלתי קריא בפרודקשן. */
  function parseRgb(s) {
    var m = /rgba?\(([^)]+)\)/.exec(s || "");
    if (!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (p.length > 3 && p[3] < 0.999) return null; // שקוף - לא מכריעים
    return p.slice(0, 3);
  }
  function luminance(c) {
    var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function cr(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function ensureContrast() {
    if (!document.body || !window.getComputedStyle) return;
    var probe = el("div", "fg-root");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;";
    var dot = el("span");
    probe.appendChild(dot);
    document.body.appendChild(probe);
    function read(token) {
      // transition:none — otherwise a page-wide colour transition makes getComputedStyle lag one read behind
      dot.style.cssText = "transition:none !important;animation:none !important;color:var(" + token + ");";
      return parseRgb(getComputedStyle(dot).color);
    }
    function readA(token) {
      dot.style.cssText = "transition:none !important;animation:none !important;color:var(" + token + ");";
      var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(dot).color || "");
      if (!m) return null;
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    var root = document.documentElement.style;
    var BLACK = [17, 17, 17], WHITE = [255, 255, 255];
    function bestBW(bgs) {
      var minB = Math.min.apply(null, bgs.map(function (b) { return cr(BLACK, b); }));
      var minW = Math.min.apply(null, bgs.map(function (b) { return cr(WHITE, b); }));
      return minB >= minW ? "#111111" : "#ffffff";
    }
    // שומר על גוון המותג: מערבב את הצבע בהדרגה לכיוון שחור או לבן (מה שמרחיק מהרקע)
    // עד שהוא עומד ביעד מול כל הרקעים. אם אין דרך, חוזר לשחור/לבן.
    function shift(c, bgs, target) {
      var to = bestBW(bgs) === "#111111" ? BLACK : WHITE;
      for (var t = 0.05; t <= 1.0001; t += 0.05) {
        var m = [0, 1, 2].map(function (i) { return Math.round(c[i] * (1 - t) + to[i] * t); });
        if (bgs.every(function (b) { return cr(m, b) >= target; })) return "rgb(" + m.join(",") + ")";
      }
      return bestBW(bgs);
    }
    function fix(token, value, why) {
      root.setProperty(token, value);
      if (window.console) console.warn("[game.js] contrast guard: " + token + " → " + value + " (" + why + "). Fix it in brand.css.");
    }
    try {
      var surfaces = ["--fg-surface", "--fg-surface-2", "--fg-surface-3"].map(read).filter(Boolean);
      var accents = ["--fg-accent", "--fg-accent-soft"].map(read).filter(Boolean);
      var onAccent = read("--fg-on-accent");
      if (onAccent && accents.length && accents.some(function (b) { return cr(onAccent, b) < 4.5; })) {
        var bw = bestBW(accents);
        // גרדיאנט accent→hover שאין לו טקסט שחור/לבן קריא מול שני הקצוות: מילוי אחיד בצבע ההדגשה
        if (accents.some(function (b) { return cr(bw === "#111111" ? BLACK : WHITE, b) < 4.5; })) {
          fix("--accent-fill-2", "var(--accent-gold)", "accent gradient too wide for one text colour");
          accents = ["--fg-accent"].map(read).filter(Boolean);
          bw = bestBW(accents);
        }
        fix("--on-accent", bw, "on-accent < 4.5:1 vs accent");
        fix("--text-on-gold", bw, "legacy alias of --on-accent");
      }
      var onSurface = read("--fg-on-surface");
      if (onSurface && surfaces.length && surfaces.some(function (b) { return cr(onSurface, b) < 4.5; })) {
        fix("--on-surface", bestBW(surfaces), "on-surface < 4.5:1 vs surface");
        onSurface = read("--fg-on-surface");
      }
      // 5:1 ולא 4.5 — הטקסטים האלה יושבים על גוונים שקופים מעל המשטח (מרווח ביטחון)
      [["--fg-on-surface-muted", "--on-surface-muted"], ["--fg-accent-text", "--accent-text"],
       ["--fg-green-text", "--success-text"], ["--fg-red-text", "--danger-text"]].forEach(function (pair) {
        var c = read(pair[0]);
        if (c && surfaces.some(function (b) { return cr(c, b) < 5; })) {
          fix(pair[1], shift(c, surfaces, 5), pair[1] + " < 5:1 vs surface, hue kept");
        }
      });
      // סרגל הטאבים של השיעור: רקע שקוף-למחצה מעל העמוד, לכן בודקים מול bg-primary ו-bg-surface
      var pageBgs = ["--fg-surface-3", "--fg-surface"].map(read).filter(Boolean);
      // צבע ההדגשה כטקסט על הכרטיסים הבהירים (פרקים, סילבוס): מכהים/מבהירים עד 4.5 ושומרים גוון
      var onLight = read("--accent-text-on-light");
      var LIGHTS = [[255, 255, 255], [246, 243, 236]];
      if (onLight && LIGHTS.some(function (b) { return cr(onLight, b) < 4.6; })) {
        fix("--accent-text-on-light", shift(onLight, LIGHTS, 4.6), "accent-text-on-light < 4.5:1 vs light card, hue kept");
      }
      // רקע סרגל הטאבים שקוף-למחצה: מרכיבים אותו מעל רקע העמוד. רקע כהה על עמוד בהיר (או להפך) = משטח אטום של המותג
      var tb = readA("--tabbar-bg");
      if (tb && pageBgs.length) {
        var comp = pageBgs.map(function (b) { return [0, 1, 2].map(function (i) { return tb[i] * tb[3] + b[i] * (1 - tb[3]); }); });
        var tl = read("--on-tabbar");
        if (tl && comp.some(function (b) { return cr(tl, b) < 4.5; })) {
          fix("--tabbar-bg", "var(--bg-surface)", "tab labels unreadable on the tab bar");
        }
      }
      var tabActive = read("--on-tabbar-active");
      if (tabActive && pageBgs.some(function (b) { return cr(tabActive, b) < 5; })) {
        fix("--on-tabbar-active", bestBW(pageBgs), "on-tabbar-active < 5:1 vs page");
      }
      var tabIdle = read("--on-tabbar");
      if (tabIdle && pageBgs.some(function (b) { return cr(tabIdle, b) < 5; })) {
        fix("--on-tabbar", "var(--on-tabbar-active, var(--text-primary, #F4F1EA))", "on-tabbar < 5:1 vs page");
      }
    } catch (e) { /* לעולם לא שוברים את המשחק בגלל הבדיקה */ }
    document.body.removeChild(probe);
  }

  /* ---------- API ציבורי ---------- */
  function renderLessonGame(mountEl, lesson) {
    var mount = (typeof mountEl === "string") ? document.querySelector(mountEl) : mountEl;
    if (!mount) return;

    injectStyles();
    ensureContrast();
    mount.innerHTML = "";
    var root = el("div", "fg-root");
    mount.appendChild(root);

    if (!hasQuestions(lesson)) {
      renderComingSoon(root);
      return;
    }
    renderGame(root, lesson);
  }

  window.renderLessonGame = renderLessonGame;
  // גם טאב "משחק תרגול" (--on-accent) מוגן מרגע הטעינה, לפני שנכנסים למשחק.
  // game.js נטען defer, ולכן brand.css כבר הוחל כאן.
  try { injectStyles(); ensureContrast(); } catch (e) { /* no-op */ }
})();
