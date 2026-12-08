// Counts visits for the shop's own analytics: no cookies, nothing sent anywhere but this site.
(() => {
  const ss = window.sessionStorage;
  let session = ss.getItem("ns_s");
  if (!session) { session = Math.random().toString(36).slice(2, 12); ss.setItem("ns_s", session); }
  const qs = new URLSearchParams(location.search);
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) if (qs.get(k)) ss.setItem("ns_" + k, qs.get(k));
  if (!ss.getItem("ns_ref") && document.referrer && !document.referrer.startsWith(location.origin)) ss.setItem("ns_ref", document.referrer);
  const send = (type) => navigator.sendBeacon("/cups/t", JSON.stringify({
    type, session, path: location.pathname,
    referrer: document.referrer.startsWith(location.origin) ? "" : document.referrer,
    utm_source: ss.getItem("ns_utm_source"), utm_medium: ss.getItem("ns_utm_medium"), utm_campaign: ss.getItem("ns_utm_campaign"),
  }));
  window.nsTrack = send;
  send("pageview");
})();

// Looping clips hold still, with play controls, for visitors who ask for reduced motion.
(() => {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const v of document.querySelectorAll("video[autoplay]")) { v.pause(); v.removeAttribute("autoplay"); v.controls = true; }
})();
