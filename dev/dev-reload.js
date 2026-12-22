/* grist-widget-sdk dev channel: auto-reload when a newer build is published. */
(function () {
  var CURRENT = document.currentScript && document.currentScript.dataset.sha;
  if (!CURRENT) return;
  var POLL_MS = 5000;
  async function check() {
    try {
      var res = await fetch("version.json?ts=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      var data = await res.json();
      if (data && data.sha && data.sha !== CURRENT) {
        var url = new URL(location.href);
        url.searchParams.set("__dev", data.sha); // unique => busts Pages CDN + browser cache
        location.replace(url.toString());        // preserves Grist's own iframe query params
      }
    } catch (e) { /* transient offline / 404 during publish: keep polling */ }
  }
  check(); // don't wait a full POLL_MS for the first check -- a plain
           // (non-cache-busted) request for this very page can hit a stale
           // CDN-cached index.html referencing JS assets a newer deploy
           // already deleted, producing a blank/black screen until this
           // fires; found live, waiting the full interval left that
           // black screen up for ~5s on a fresh visit.
  setInterval(check, POLL_MS);
})();
