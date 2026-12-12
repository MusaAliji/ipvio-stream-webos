/**
 * Turns a downloaded playlist, chunk by chunk, into lines, so a 200 MB list never sits in memory
 * as one string. Android `LinePump.kt` (1.4.8 `f4a0360`) reads lines on a helper thread; the web
 * app has no threads, so lines are handed to [onLine] as each chunk arrives. Line ends as Java's
 * `BufferedReader.readLine`: "\n", "\r" or "\r\n".
 */
export class LinePump {
  private readonly dec: TextDecoder;
  private rest = '';
  /** Lines handed out so far. */
  lines = 0;

  constructor(
    private readonly onLine: (line: string) => void,
    charset = 'utf-8',
  ) {
    let dec: TextDecoder;
    try {
      dec = new TextDecoder(charset);
    } catch {
      dec = new TextDecoder(); // unknown label: UTF-8, like Android `charsetOf`
    }
    this.dec = dec;
  }

  push(bytes: Uint8Array): void {
    let t = this.rest + this.dec.decode(bytes, { stream: true });
    // A "\r" at the end may be the first half of "\r\n": keep it for the next chunk.
    const held = t.endsWith('\r');
    if (held) t = t.slice(0, -1);
    const parts = t.split(/\r\n|\r|\n/);
    this.rest = parts.pop()! + (held ? '\r' : '');
    for (const l of parts) this.emit(l);
  }

  /** The end of the input: hands out the last line. */
  end(): void {
    const parts = (this.rest + this.dec.decode()).split(/\r\n|\r|\n/);
    this.rest = '';
    const last = parts.pop()!;
    for (const l of parts) this.emit(l);
    if (last !== '') this.emit(last);
  }

  private emit(l: string): void {
    this.lines++;
    this.onLine(l);
  }
}
