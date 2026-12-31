// Imitates the exports of mymtv.wasm so the host can be tested without the real core.
// Injected into the page before app.js; app.js only honours it on 127.0.0.1 / localhost.
(function () {
  var memory = new WebAssembly.Memory({ initial: 1 });
  var encoder = new TextEncoder(), decoder = new TextDecoder();
  var top = 16, waiting = null;

  function text(p, n) { return decoder.decode(new Uint8Array(memory.buffer, p, n)); }

  var fake = {
    memory: memory,
    events: [],          // every event the host sent, in order
    cfg: null,
    catalog: null,
    catalogResult: 1,
    growEveryAlloc: false,
    respond: function () { return ''; }, // tests replace this: event -> command text; may throw
    blood_alloc: function (n) {
      var p = top;
      top = (top + n + 15) & ~15;
      if (fake.growEveryAlloc) memory.grow(1); // detaches every view the host holds
      while (top > memory.buffer.byteLength) memory.grow(1);
      return p;
    },
    blood_free: function () {},
    mm_open: function (p, n) { fake.cfg = text(p, n); return BigInt(7); },
    mm_catalog: function (h, p, n) {
      fake.catalog = Array.from(new Uint8Array(memory.buffer, p, n));
      return fake.catalogResult;
    },
    mm_send: function (h, p, n) {
      var event = text(p, n);
      fake.events.push(event);
      waiting = encoder.encode(fake.respond(event) || '');
      return waiting.length;
    },
    mm_take: function (h, p, n) {
      new Uint8Array(memory.buffer).set(waiting.subarray(0, n), p);
      return Math.min(n, waiting.length);
    }
  };
  window.__mymtvTestCore = fake;
})();
