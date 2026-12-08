/*
 * Google Analytics 4 (property G-TGH0EWDTE4) with Consent Mode v2.
 * Loaded synchronously in <head>, before the async gtag.js loader, so the
 * consent defaults are queued before any hit. External file (not inline) so
 * the Content Security Policy can forbid inline scripts.
 *
 * Consent:
 *  - EEA, UK and Switzerland: analytics cookies OFF until the visitor accepts
 *    (Google applies the region rule from the visitor's IP).
 *  - Elsewhere: analytics ON by default; anyone can opt out via
 *    "Cookie settings" in the footer.
 *  - Ad storage is always OFF: the site shows no ads.
 *
 * window.track(name, params) sends a custom event. Never pass personal data
 * or free text typed by visitors.
 */
(function () {
  "use strict";

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  var CONSENT_KEY = "analytics-consent";
  var CONSENT_REGIONS = [
    "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
    "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
    "IS", "LI", "NO", "GB", "CH"
  ];
  var NO_ADS = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };

  function withNoAds(extra) {
    var out = {};
    var k;
    for (k in NO_ADS) out[k] = NO_ADS[k];
    for (k in extra) out[k] = extra[k];
    return out;
  }

  gtag("consent", "default", withNoAds({ analytics_storage: "denied", region: CONSENT_REGIONS, wait_for_update: 500 }));
  gtag("consent", "default", withNoAds({ analytics_storage: "granted" }));

  var saved = null;
  try {
    saved = window.localStorage.getItem(CONSENT_KEY);
  } catch (e) {
    /* storage blocked: Google's regional defaults apply */
  }
  if (saved === "granted" || saved === "denied") {
    gtag("consent", "update", { analytics_storage: saved });
  }

  gtag("js", new Date());
  gtag("config", "G-TGH0EWDTE4");

  window.siteConsent = {
    get: function () {
      return saved;
    },
    set: function (value) {
      if (value !== "granted" && value !== "denied") return;
      saved = value;
      try {
        window.localStorage.setItem(CONSENT_KEY, value);
      } catch (e) {
        /* choice still applies for this visit */
      }
      gtag("consent", "update", { analytics_storage: value });
    }
  };

  window.track = function (name, params) {
    gtag("event", name, params || {});
  };
})();
