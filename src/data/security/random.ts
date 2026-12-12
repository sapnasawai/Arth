// React Native's types don't declare Web Crypto; this is the one function we use.
// It's provided by react-native-get-random-values (imported first in index.js),
// backed by the OS's secure random source.
declare const crypto: {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
};

export function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** RFC 4122 version-4 UUID, for record ids that never collide across devices. */
export function newId(): string {
  const b = randomBytes(16);
  // Setting the version/variant bits is what RFC 4122 specifies; bitwise is correct here.
  // eslint-disable-next-line no-bitwise
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  // eslint-disable-next-line no-bitwise
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(
    16,
    20,
  )}-${h.slice(20)}`;
}
