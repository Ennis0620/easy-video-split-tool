import { calculateKeepRanges, formatTime, normalizeDeleteRanges } from './videoSegments';

describe('video segment helpers', () => {
  it('turns delete ranges into kept output ranges', () => {
    expect(
      calculateKeepRanges(100, [
        { start: 10, end: 20 },
        { start: 40, end: 50 },
      ])
    ).toEqual([
      { start: 0, end: 10 },
      { start: 20, end: 40 },
      { start: 50, end: 100 },
    ]);
  });

  it('merges overlapping delete ranges before calculating output ranges', () => {
    expect(
      calculateKeepRanges(60, [
        { start: 10, end: 25 },
        { start: 20, end: 35 },
      ])
    ).toEqual([
      { start: 0, end: 10 },
      { start: 35, end: 60 },
    ]);
  });

  it('clips delete ranges to the video duration', () => {
    expect(
      normalizeDeleteRanges(
        [
          { start: -5, end: 3 },
          { start: 18, end: 25 },
        ],
        20
      )
    ).toEqual([
      { start: 0, end: 3 },
      { start: 18, end: 20 },
    ]);
  });

  it('formats seconds as minutes and seconds', () => {
    expect(formatTime(75.34)).toBe('01:15.3');
  });
});
