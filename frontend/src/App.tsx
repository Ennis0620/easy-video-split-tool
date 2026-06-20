import React, { useMemo, useRef, useState } from 'react';
import './App.css';
import Timeline from './components/Timeline';
import {
  TimeRange,
  calculateKeepRanges,
  formatTime,
  normalizeDeleteRanges,
} from './videoSegments';

type ProcessResult = {
  output_dir: string;
  output_files: string[];
  keep_ranges: TimeRange[];
};

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || window.location.origin;

function App() {
  const [videoPath, setVideoPath] = useState('');
  const [loadedVideoPath, setLoadedVideoPath] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [deleteRanges, setDeleteRanges] = useState<TimeRange[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState('');
  const [processResult, setProcessResult] = useState<ProcessResult | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const normalizedDeleteRanges = useMemo(
    () => normalizeDeleteRanges(deleteRanges, duration),
    [deleteRanges, duration]
  );
  const keepRanges = useMemo(
    () => calculateKeepRanges(duration, normalizedDeleteRanges),
    [duration, normalizedDeleteRanges]
  );

  const loadVideo = async () => {
    if (!videoPath.trim()) {
      setMessage('請先輸入影片路徑。');
      return;
    }

    setIsLoading(true);
    setMessage('');
    setProcessResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/set_video`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: videoPath.trim() }),
      });

      if (!response.ok) {
        throw new Error('找不到影片，請確認路徑是否正確。');
      }

      const data = await response.json();
      setDuration(data.duration);
      setLoadedVideoPath(videoPath.trim());
      setDeleteRanges([]);
      setCurrentTime(0);

      if (videoRef.current) {
        videoRef.current.load();
      }
    } catch (error) {
      setDuration(0);
      setLoadedVideoPath('');
      setMessage(error instanceof Error ? error.message : '載入影片失敗。');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRangeSelect = (start: number, end: number) => {
    setProcessResult(null);
    setDeleteRanges((ranges) => normalizeDeleteRanges([...ranges, { start, end }], duration));
  };

  const handleSeek = (time: number) => {
    setCurrentTime(time);

    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const removeDeleteRange = (index: number) => {
    setProcessResult(null);
    setDeleteRanges((ranges) => ranges.filter((_, rangeIndex) => rangeIndex !== index));
  };

  const clearDeleteRanges = () => {
    setProcessResult(null);
    setDeleteRanges([]);
  };

  const processVideo = async () => {
    if (!loadedVideoPath || keepRanges.length === 0) {
      setMessage('沒有可輸出的片段。');
      return;
    }

    setIsProcessing(true);
    setMessage('正在輸出片段，請稍候...');
    setProcessResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delete_ranges: normalizedDeleteRanges }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || '輸出失敗。');
      }

      setProcessResult(data);
      setMessage(`完成，已輸出 ${data.output_files.length} 個片段。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '輸出失敗。');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>影片切片編輯器</h1>
          <p>標記不要的片段，批次輸出保留下來的影片切片。</p>
        </div>
      </header>

      <main className="editor-layout">
        <section className="workspace">
          <div className="path-bar">
            <input
              type="text"
              placeholder="輸入本機影片路徑，例如 D:\\Videos\\movie.mp4"
              value={videoPath}
              onChange={(event) => setVideoPath(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  loadVideo();
                }
              }}
              aria-label="影片路徑"
            />
            <button onClick={loadVideo} disabled={isLoading || isProcessing}>
              {isLoading ? '載入中' : '載入影片'}
            </button>
          </div>

          {message && <div className="status-message" role="status">{message}</div>}

          {(isLoading || isProcessing) && (
            <div className="progress-panel" role="status" aria-live="polite">
              <div className="progress-label">
                <span>{isLoading ? '載入影片' : '輸出切片'}</span>
                <strong>{isLoading ? '讀取影片資訊中' : 'FFmpeg 處理中'}</strong>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-bar" />
              </div>
            </div>
          )}

          {duration > 0 ? (
            <>
              <div className="video-frame">
                <video
                  ref={videoRef}
                  controls
                  src={`${API_BASE_URL}/video_stream`}
                  onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                />
              </div>

              <section className="timeline-section" aria-labelledby="timeline-title">
                <div className="section-heading">
                  <div>
                    <h2 id="timeline-title">時間軸</h2>
                    <p>在時間軸上拖曳，標記要刪除的區間。</p>
                  </div>
                  <div className="time-readout">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </div>
                </div>

                <Timeline
                  currentTime={currentTime}
                  deleteRanges={normalizedDeleteRanges}
                  duration={duration}
                  onRangeSelect={handleRangeSelect}
                  onSeek={handleSeek}
                />
              </section>
            </>
          ) : (
            <div className="empty-state">
              <h2>尚未載入影片</h2>
              <p>輸入完整路徑後載入，這裡會顯示預覽播放器與剪輯時間軸。</p>
            </div>
          )}
        </section>

        <aside className="side-panel" aria-label="切片設定">
          <section>
            <div className="section-heading compact">
              <h2>刪除區間</h2>
              <button className="ghost-button" onClick={clearDeleteRanges} disabled={deleteRanges.length === 0}>
                清空
              </button>
            </div>

            {normalizedDeleteRanges.length > 0 ? (
              <ul className="range-list">
                {normalizedDeleteRanges.map((range, index) => (
                  <li key={`${range.start}-${range.end}`}>
                    <span>刪除 {index + 1}</span>
                    <strong>{formatTime(range.start)} - {formatTime(range.end)}</strong>
                    <button onClick={() => removeDeleteRange(index)} aria-label={`移除刪除區間 ${index + 1}`}>
                      移除
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-text">目前沒有刪除區間。</p>
            )}
          </section>

          <section>
            <h2>將輸出的切片</h2>
            {keepRanges.length > 0 ? (
              <ul className="range-list output-list">
                {keepRanges.map((range, index) => (
                  <li key={`${range.start}-${range.end}`}>
                    <span>切片 {index + 1}</span>
                    <strong>{formatTime(range.start)} - {formatTime(range.end)}</strong>
                    <em>{formatTime(range.end - range.start)}</em>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-text">載入影片後會顯示輸出切片。</p>
            )}
          </section>

          <button
            className="primary-action"
            onClick={processVideo}
            disabled={duration <= 0 || keepRanges.length === 0 || isProcessing}
          >
            {isProcessing ? '輸出中' : '一次輸出所有切片'}
          </button>

          {processResult && (
            <section className="result-panel">
              <h2>輸出結果</h2>
              <p>資料夾：{processResult.output_dir}</p>
              <ul>
                {processResult.output_files.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}

export default App;
