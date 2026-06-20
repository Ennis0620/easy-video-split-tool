from pathlib import Path
import os
import subprocess
from typing import Any

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

VIDEO_PATH = ""
MIN_SEGMENT_SECONDS = 0.1
STREAM_CHUNK_SIZE = 1024 * 1024
OUTPUT_DIR = (Path(__file__).resolve().parent.parent / "output").resolve()


def get_video_duration(path: str) -> float:
    command = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        path,
    ]
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    try:
        duration = float(result.stdout.strip())
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="無法讀取影片長度，請確認 FFmpeg 已安裝。") from exc

    if duration <= 0:
        raise HTTPException(status_code=500, detail="影片長度無效。")

    return duration


def normalize_delete_ranges(ranges: list[dict[str, Any]], duration: float) -> list[dict[str, float]]:
    valid_ranges = []

    for range_item in ranges:
        try:
            start = float(range_item["start"])
            end = float(range_item["end"])
        except (KeyError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail="刪除區間格式錯誤。") from exc

        start = max(0.0, min(duration, start))
        end = max(0.0, min(duration, end))

        if end - start > MIN_SEGMENT_SECONDS:
            valid_ranges.append({"start": start, "end": end})

    valid_ranges.sort(key=lambda item: item["start"])

    merged_ranges: list[dict[str, float]] = []
    for range_item in valid_ranges:
        previous = merged_ranges[-1] if merged_ranges else None

        if previous is None or range_item["start"] > previous["end"]:
            merged_ranges.append(dict(range_item))
        else:
            previous["end"] = max(previous["end"], range_item["end"])

    return merged_ranges


def calculate_keep_ranges(duration: float, delete_ranges: list[dict[str, float]]) -> list[dict[str, float]]:
    keep_ranges = []
    cursor = 0.0

    for range_item in delete_ranges:
        if range_item["start"] - cursor > MIN_SEGMENT_SECONDS:
            keep_ranges.append({"start": cursor, "end": range_item["start"]})

        cursor = max(cursor, range_item["end"])

    if duration - cursor > MIN_SEGMENT_SECONDS:
        keep_ranges.append({"start": cursor, "end": duration})

    return keep_ranges


@app.get("/video_stream")
async def video_stream(request: Request):
    if not VIDEO_PATH or not os.path.exists(VIDEO_PATH):
        raise HTTPException(status_code=404, detail="找不到影片。")

    file_size = os.path.getsize(VIDEO_PATH)
    range_header = request.headers.get("Range")

    if not range_header:
        def get_file():
            with open(VIDEO_PATH, "rb") as video_file:
                while True:
                    chunk = video_file.read(STREAM_CHUNK_SIZE)
                    if not chunk:
                        break

                    yield chunk

        return StreamingResponse(
            get_file(),
            headers={
                "Accept-Ranges": "bytes",
                "Content-Length": str(file_size),
                "Content-Type": "video/mp4",
            },
        )

    try:
        start_text, end_text = range_header.replace("bytes=", "").split("-")
        start = int(start_text)
        end = int(end_text) if end_text else file_size - 1
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Range header 格式錯誤。") from exc

    end = min(end, file_size - 1)
    if start < 0 or start >= file_size or end < start:
        raise HTTPException(status_code=416, detail="Range header 超出影片大小。")

    def get_file_range():
        remaining = end - start + 1
        with open(VIDEO_PATH, "rb") as video_file:
            video_file.seek(start)
            while remaining > 0:
                chunk = video_file.read(min(STREAM_CHUNK_SIZE, remaining))
                if not chunk:
                    break

                remaining -= len(chunk)
                yield chunk

    return StreamingResponse(
        get_file_range(),
        status_code=206,
        headers={
            "Content-Range": f"bytes {start}-{end}/{file_size}",
            "Accept-Ranges": "bytes",
            "Content-Length": str(end - start + 1),
            "Content-Type": "video/mp4",
        },
    )


@app.post("/set_video")
async def set_video(data: dict):
    global VIDEO_PATH

    path = data.get("path", "")
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=400, detail="影片路徑不存在。")

    VIDEO_PATH = path
    return {"status": "ok", "duration": get_video_duration(path)}


@app.get("/get_duration")
async def get_duration():
    if not VIDEO_PATH:
        raise HTTPException(status_code=400, detail="尚未設定影片。")

    return {"duration": get_video_duration(VIDEO_PATH)}


@app.post("/process")
async def process(data: dict):
    if not VIDEO_PATH or not os.path.exists(VIDEO_PATH):
        raise HTTPException(status_code=400, detail="尚未載入有效影片。")

    duration = get_video_duration(VIDEO_PATH)
    delete_ranges = normalize_delete_ranges(data.get("delete_ranges", []), duration)
    keep_ranges = calculate_keep_ranges(duration, delete_ranges)

    if not keep_ranges:
        raise HTTPException(status_code=400, detail="沒有可輸出的片段。")

    OUTPUT_DIR.mkdir(exist_ok=True)
    input_path = Path(VIDEO_PATH)
    output_files = []

    for index, range_item in enumerate(keep_ranges, start=1):
        output_path = OUTPUT_DIR / f"{input_path.stem}_part{index}{input_path.suffix}"
        command = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{range_item['start']:.3f}",
            "-to",
            f"{range_item['end']:.3f}",
            "-i",
            VIDEO_PATH,
            "-c:v",
            "libx264",
            "-c:a",
            "aac",
            "-preset",
            "veryfast",
            str(output_path),
        ]
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

        if result.returncode != 0:
            raise HTTPException(status_code=500, detail=f"輸出第 {index} 個片段失敗：{result.stdout}")

        output_files.append(str(output_path))

    return {
        "status": "ok",
        "output_dir": str(OUTPUT_DIR),
        "output_files": output_files,
        "keep_ranges": keep_ranges,
    }


# Serve React frontend build files statically if they exist
FRONTEND_BUILD_DIR = (Path(__file__).resolve().parent.parent / "frontend" / "build").resolve()
if FRONTEND_BUILD_DIR.exists():
    static_dir = FRONTEND_BUILD_DIR / "static"
    if static_dir.exists():
        app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

    @app.get("/{catchall:path}")
    async def serve_frontend(catchall: str):
        # Exclude API endpoints from routing back to frontend
        if catchall in ["set_video", "process", "video_stream", "get_duration", "docs", "openapi.json"]:
            raise HTTPException(status_code=404)
        index_file = FRONTEND_BUILD_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404)





if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
