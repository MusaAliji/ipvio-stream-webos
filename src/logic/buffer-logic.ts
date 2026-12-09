/**
 * Buffer byte limit, port of `BufferLogic.byteLimit` (Android `Round17Logic.kt`,
 * 1.4.8 `f4a0360`). The buffer levels of the same object come with the buffer
 * setting (T-053).
 */
export const BufferLogic = {
  /**
   * The time targets only work if the byte limit leaves room for them, so the
   * limit grows with the heap (12 %, at most 64 MB) but never drops below the
   * planned value. -1 = no limit of our own.
   */
  byteLimit(planned: number, maxHeapBytes: number): number {
    if (planned <= 0) return planned;
    const share = Math.min(Math.floor(maxHeapBytes / 100) * 12, 64 * 1024 * 1024);
    return Math.max(planned, share);
  },
};
