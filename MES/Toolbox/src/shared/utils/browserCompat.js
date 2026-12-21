/**
 * Lightweight runtime compatibility shims for older factory Android tablet browsers
 * (Chrome / Android WebView < 122) where ES2024/ES2025 globals used by modern
 * dependencies (such as pdfjs-dist v5) may not exist yet.
 */
if (typeof globalThis.Iterator === 'undefined') {
  const arrayIter = [][Symbol.iterator]();
  const iterProto = Object.getPrototypeOf(Object.getPrototypeOf(arrayIter)) || {};
  function IteratorPolyfill() {}
  IteratorPolyfill.prototype = iterProto;
  globalThis.Iterator = IteratorPolyfill;
}

if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}
