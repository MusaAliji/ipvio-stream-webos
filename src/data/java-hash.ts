/**
 * Java `String.hashCode()`, ported exactly. Item ids are the hash of the stream
 * URL as a decimal string (see [urlId]), so favourites, history and resume
 * points match the Android app byte for byte (ADR 0004). Any difference here
 * would break backup and Google Drive sync compatibility.
 *
 * The algorithm is `s[0]*31^(n-1) + s[1]*31^(n-2) + … + s[n-1]`, evaluated with
 * 32-bit signed integer overflow (the JVM `int`). It runs over UTF-16 code units
 * (Java `char`), which is exactly what `charCodeAt` returns: a character outside
 * the Basic Multilingual Plane (an emoji, for example) is two surrogate units in
 * both languages, so the result is identical.
 */
export function javaHashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    // Math.imul is a true 32-bit multiply; the final `| 0` keeps the running
    // value a signed 32-bit int, matching Java's wrap-around arithmetic.
    h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  }
  return h;
}
