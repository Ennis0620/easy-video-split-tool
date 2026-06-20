import React, { useMemo, useRef, useState } from 'react';
import { TimeRange, formatTime } from '../videoSegments';

interface TimelineProps {
  currentTime: number;
  deleteRanges: TimeRange[];
  duration: number;
  onRangeSelect: (start: number, end: number) => void;
  onSeek: (time: number) => void;
}

const Timeline: React.FC<TimelineProps> = ({
  currentTime,
  deleteRanges,
  duration,
  onRangeSelect,
  onSeek,
}) => {
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const previewRange = useMemo(() => {
    if (dragStart === null || dragEnd === null || Math.abs(dragEnd - dragStart) < 0.1) {
      return null;
    }

    return {
      start: Math.min(dragStart, dragEnd),
      end: Math.max(dragStart, dragEnd),
    };
  }, [dragEnd, dragStart]);

  const getTimeFromPointer = (clientX: number) => {
    if (!timelineRef.current || duration <= 0) {
      return 0;
    }

    const rect = timelineRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };

  const rangeStyle = (range: TimeRange) => ({
    left: `${(range.start / duration) * 100}%`,
    width: `${((range.end - range.start) / duration) * 100}%`,
  });

  const handleMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    const time = getTimeFromPointer(event.clientX);
    setDragStart(time);
    setDragEnd(time);
    onSeek(time);
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (dragStart === null) {
      return;
    }

    setDragEnd(getTimeFromPointer(event.clientX));
  };

  const handleMouseUp = () => {
    if (previewRange) {
      onRangeSelect(previewRange.start, previewRange.end);
    } else if (dragEnd !== null) {
      onSeek(dragEnd);
    }

    setDragStart(null);
    setDragEnd(null);
  };

  const playheadLeft = duration > 0 ? `${(currentTime / duration) * 100}%` : '0%';

  return (
    <div className="timeline-panel">
      <div
        ref={timelineRef}
        className="timeline"
        role="slider"
        aria-label="影片時間軸，拖曳可標記要刪除的片段"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseUp}
        onMouseUp={handleMouseUp}
      >
        <div className="timeline-track" />

        {deleteRanges.map((range, index) => (
          <div
            key={`${range.start}-${range.end}-${index}`}
            className="timeline-range timeline-range-delete"
            style={rangeStyle(range)}
            title={`刪除 ${formatTime(range.start)} - ${formatTime(range.end)}`}
          />
        ))}

        {previewRange && (
          <div
            className="timeline-range timeline-range-preview"
            style={rangeStyle(previewRange)}
            title={`準備刪除 ${formatTime(previewRange.start)} - ${formatTime(previewRange.end)}`}
          />
        )}

        <div className="timeline-playhead" style={{ left: playheadLeft }} />
      </div>

      <div className="timeline-scale" aria-hidden="true">
        <span>00:00.0</span>
        <span>{formatTime(duration / 2)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
};

export default Timeline;
