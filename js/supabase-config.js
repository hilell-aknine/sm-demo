/*
 * js/supabase-config.js — יוצר את הלקוח היחיד של Supabase בפורטל: window.sb
 * ============================================================================
 * סדר טעינה חובה (סינכרוני, ב-<head>):
 *   1. portal.config.js                     (window.PORTAL_CONFIG)
 *   2. supabase-js@2.45.4 מ-jsdelivr        (window.supabase)
 *   3. הקובץ הזה                             (window.sb)
 *   4. js/supabase-client.js                 (window.PortalAuth)
 *
 * ⚠️ כאן אין שום מפתח. url + anonKey נקראים מ-PORTAL_CONFIG.supabase.
 *    ה-anon key אינו סוד (ההגנה היא RLS), אבל service_role לעולם לא בדפדפן.
 *
 * fail-closed: חסר url/anonKey או שה-SDK לא נטען → window.sb = null.
 * כל בלוק שנשען על sb (gate, admin) מפרש null כ"אין גישה" במצב live.
 * ============================================================================
 */
(function (w) {
  'use strict';

  // נטען פעמיים (הזרקה + עמוד שכבר כולל אותו)? לא יוצרים לקוח שני.
  if (w.sb) return;

  var CFG = w.PORTAL_CONFIG || {};
  var SB = CFG.supabase || {};
  var slug = String(CFG.slug || 'portal').replace(/[^a-z0-9_-]/gi, '') || 'portal';

  w.sb = null;
  w.PORTAL_SB_STATUS = 'missing-config';

  if (!SB.url || !SB.anonKey) {
    if (CFG.mode !== 'demo') {
      console.warn('[supabase-config] חסר PORTAL_CONFIG.supabase.url/anonKey. אין חיבור למסד (fail-closed).');
    }
    return;
  }
  if (!w.supabase || typeof w.supabase.createClient !== 'function') {
    w.PORTAL_SB_STATUS = 'sdk-missing';
    console.error('[supabase-config] supabase-js לא נטען. יש לטעון את @supabase/supabase-js@2.45.4 לפני הקובץ הזה.');
    return;
  }

  try {
    w.sb = w.supabase.createClient(SB.url, SB.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // מפתח אחסון פר-פורטל: שני פורטלים על localhost לא דורסים סשן אחד של השני.
        storageKey: 'portal-auth-' + slug
      }
    });
    // alias לקוד ישן בצי שמחפש את השם הזה.
    w.supabaseClient = w.sb;
    w.PORTAL_SB_STATUS = 'ready';
  } catch (e) {
    w.sb = null;
    w.PORTAL_SB_STATUS = 'error';
    console.error('[supabase-config] יצירת הלקוח נכשלה', e);
  }
})(window);
