export type TimeRange = {
  start: number;
  end: number;
};

const MIN_SEGMENT_SECONDS = 0.1;

export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '00:00.0';
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${seconds.toFixed(1).padStart(4, '0')}`;
}

export function normalizeDeleteRanges(ranges: TimeRange[], duration: number): TimeRange[] {
  const validRanges = ranges
    .map((range) => ({
      start: Math.max(0, Math.min(duration, range.start)),
      end: Math.max(0, Math.min(duration, range.end)),
    }))
    .filter((range) => range.end - range.start > MIN_SEGMENT_SECONDS)
    .sort((a, b) => a.start - b.start);

  return validRanges.reduce<TimeRange[]>((merged, range) => {
    const previous = merged[merged.length - 1];

    if (!previous || range.start > previous.end) {
      merged.push({ ...range });
      return merged;
    }

    previous.end = Math.max(previous.end, range.end);
    return merged;
  }, []);
}

export function calculateKeepRanges(duration: number, deleteRanges: TimeRange[]): TimeRange[] {
  if (!Number.isFinite(duration) || duration <= 0) {
    return [];
  }

  const normalizedDeleteRanges = normalizeDeleteRanges(deleteRanges, duration);
  const keepRanges: TimeRange[] = [];
  let cursor = 0;

  normalizedDeleteRanges.forEach((range) => {
    if (range.start - cursor > MIN_SEGMENT_SECONDS) {
      keepRanges.push({ start: cursor, end: range.start });
    }

    cursor = Math.max(cursor, range.end);
  });

  if (duration - cursor > MIN_SEGMENT_SECONDS) {
    keepRanges.push({ start: cursor, end: duration });
  }

  return keepRanges;
}
