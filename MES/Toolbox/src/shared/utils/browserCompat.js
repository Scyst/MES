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

// HTML Living Standard: structuredClone (Chrome < 98) — needed by Recharts & pdfjs-dist
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = function structuredClone(value, seen = new WeakMap()) {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof RegExp) return new RegExp(value.source, value.flags);
    if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) {
      return value.slice(0);
    }
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(value)) {
      if (value instanceof DataView) {
        return new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      }
      return new value.constructor(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    }
    if (value instanceof Map) {
      const out = new Map();
      seen.set(value, out);
      value.forEach((v, k) => out.set(globalThis.structuredClone(k, seen), globalThis.structuredClone(v, seen)));
      return out;
    }
    if (value instanceof Set) {
      const out = new Set();
      seen.set(value, out);
      value.forEach((v) => out.add(globalThis.structuredClone(v, seen)));
      return out;
    }
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      seen.set(value, out);
      for (let i = 0; i < value.length; i++) {
        if (i in value) out[i] = globalThis.structuredClone(value[i], seen);
      }
      return out;
    }
    const out = {};
    seen.set(value, out);
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      out[k] = globalThis.structuredClone(value[k], seen);
    }
    return out;
  };
}

// Web Crypto API: crypto.randomUUID (Chrome < 92 or insecure HTTP contexts)
if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID !== 'function') {
  globalThis.crypto.randomUUID = function randomUUID() {
    if (typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

// AbortSignal.any (Chrome < 116)
if (typeof globalThis.AbortSignal !== 'undefined' && typeof globalThis.AbortSignal.any !== 'function') {
  globalThis.AbortSignal.any = function any(signals) {
    const controller = new AbortController();
    const list = Array.from(signals || []);
    const onAbort = (src) => {
      if (!controller.signal.aborted) {
        controller.abort(src.reason);
      }
    };
    for (let i = 0; i < list.length; i++) {
      const sig = list[i];
      if (!sig) continue;
      if (sig.aborted) {
        onAbort(sig);
        return controller.signal;
      }
      sig.addEventListener('abort', () => onAbort(sig), { once: true });
    }
    return controller.signal;
  };
}
