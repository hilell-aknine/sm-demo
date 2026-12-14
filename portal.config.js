// מזהים ציבוריים בלבד. סודות (service role, מפתחות AI) → Vercel env / Supabase secrets.
window.PORTAL_CONFIG = {
  "slug": "sound-master",
  "mode": "live",
  "portalName": "Sound Master",
  "shortName": "Sound Master",
  "ownerName": "אולפני TLV TV",
  "audience": "neutral",
  "siteUrl": "",
  "supabase": {
    "url": "",
    "anonKey": ""
  },
  "analytics": {
    "ga4": "",
    "metaPixel": "",
    "clarity": ""
  },
  "turnstileSiteKey": "",
  "pwa": {
    "cacheVersion": "v1",
    "themeColor": "#003B46",
    "backgroundColor": "#0b1416",
    "accentColor": "#D4AF37",
    "startUrl": "/",
    "installVideoAndroid": "",
    "installVideoIOS": ""
  },
  "gate": {
    "mode": "none",
    "freeSlugs": [],
    "intervalDays": 7,
    "upgradeUrl": ""
  },
  "admin": {
    "emails": [],
    "roles": [
      "student",
      "admin"
    ]
  },
  "contact": {
    "whatsapp": "",
    "email": ""
  },
  "auth": {
    "loginMode": "magic-link",
    "idleMinutes": 15
  },
  "privacyPolicyUrl": "/privacy-policy.html"
};
