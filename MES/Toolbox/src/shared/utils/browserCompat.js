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

// ES2022: Object.hasOwn (Chrome < 93)
if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    value: function hasOwn(obj, prop) {
      if (obj === null || obj === undefined) {
        throw new TypeError('Cannot convert undefined or null to object');
      }
      return Object.prototype.hasOwnProperty.call(Object(obj), prop);
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2022: Array.prototype.at (Chrome < 92)
if (typeof Array.prototype.at !== 'function') {
  Object.defineProperty(Array.prototype, 'at', {
    value: function at(n) {
      const len = this.length >>> 0;
      let idx = Math.trunc(Number(n)) || 0;
      if (idx < 0) idx += len;
      if (idx < 0 || idx >= len) return undefined;
      return this[idx];
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2022: String.prototype.at (Chrome < 92)
if (typeof String.prototype.at !== 'function') {
  Object.defineProperty(String.prototype, 'at', {
    value: function at(n) {
      const str = String(this);
      const len = str.length;
      let idx = Math.trunc(Number(n)) || 0;
      if (idx < 0) idx += len;
      if (idx < 0 || idx >= len) return undefined;
      return str.charAt(idx);
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2023: Array.prototype.findLast (Chrome < 97)
if (typeof Array.prototype.findLast !== 'function') {
  Object.defineProperty(Array.prototype, 'findLast', {
    value: function findLast(predicate, thisArg) {
      if (typeof predicate !== 'function') {
        throw new TypeError('predicate must be a function');
      }
      for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return this[i];
      }
      return undefined;
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2023: Array.prototype.findLastIndex (Chrome < 97)
if (typeof Array.prototype.findLastIndex !== 'function') {
  Object.defineProperty(Array.prototype, 'findLastIndex', {
    value: function findLastIndex(predicate, thisArg) {
      if (typeof predicate !== 'function') {
        throw new TypeError('predicate must be a function');
      }
      for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return i;
      }
      return -1;
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2023: Array.prototype.toSorted (Chrome < 110)
if (typeof Array.prototype.toSorted !== 'function') {
  Object.defineProperty(Array.prototype, 'toSorted', {
    value: function toSorted(compareFn) {
      return Array.prototype.slice.call(this).sort(compareFn);
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}

// ES2023: Array.prototype.toReversed (Chrome < 110)
if (typeof Array.prototype.toReversed !== 'function') {
  Object.defineProperty(Array.prototype, 'toReversed', {
    value: function toReversed() {
      return Array.prototype.slice.call(this).reverse();
    },
    configurable: true,
    writable: true,
    enumerable: false,
  });
}
