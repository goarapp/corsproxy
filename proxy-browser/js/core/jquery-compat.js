"use strict";

/* jQuery is an optional UI utility only. Core browser, media, SW, and transport
 * paths intentionally continue to use native APIs. Keep the existing lexical
 * `$` DOM helper untouched by removing jQuery's global aliases after loading. */
(() => {
  const loaded = window.jQuery;
  if (!loaded || !loaded.fn) return;

  const jq = loaded.noConflict(true);
  const adapter = {
    version: jq.fn.jquery,
    ready: (callback) => jq(callback),
    query: (selector, root) => jq(selector, root || document),
    each: (items, callback) => jq.each(items, callback),
    library: jq
  };

  if (window.PB && typeof window.PB.register === "function") {
    window.PB.register("jQuery", adapter);
  } else {
    window.PB = window.PB || {};
    window.PB.jQuery = adapter;
  }
})();
