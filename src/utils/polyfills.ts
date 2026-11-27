/**
 * Lightweight compatibility polyfills for browsers lacking ES2024/ES2025 globals
 * (such as global Iterator, Promise.withResolvers, or URL.parse).
 */

const g = globalThis as Record<string, unknown>;

if (typeof g.Iterator === 'undefined') {
  const arrayIterProto = Object.getPrototypeOf([][Symbol.iterator]());
  const iterProto = arrayIterProto ? Object.getPrototypeOf(arrayIterProto) : {};

  function IteratorPolyfill() {
    throw new TypeError('Abstract class Iterator not directly constructable');
  }

  if (iterProto && iterProto !== Object.prototype) {
    IteratorPolyfill.prototype = iterProto;
  }

  g.Iterator = IteratorPolyfill;
}

if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return {promise, resolve, reject};
  };
}

if (typeof URL.parse !== 'function') {
  (URL as unknown as {parse: (u: string, b?: string | URL) => URL | null}).parse =
    function parse(url: string, base?: string | URL): URL | null {
      try {
        return base !== undefined ? new URL(url, base) : new URL(url);
      } catch {
        return null;
      }
    };
}
