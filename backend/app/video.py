import logging
import shutil
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from threading import Event, Lock
from typing import BinaryIO
from uuid import uuid4

import cv2
import numpy as np

from . import db, detector
from .tracking import TrackSession

MAX_JOBS = 5  # results kept on disk; the oldest finished one makes room for a new upload
MAX_SIDE = 1280  # longest side of the annotated video
COLORS = {  # BGR, same as the web UI
    "healthy_leaf": (88, 153, 131),
    "color_anomaly": (74, 168, 224),
    "chewing_damage": (140, 150, 211),
}
INK = (19, 28, 5)
# Both play in browsers. Windows' own H.264 encoder is about 25x faster; VP8 ships with opencv-python everywhere.
ENCODERS = (("mp4", cv2.CAP_MSMF, "H264"), ("webm", cv2.CAP_FFMPEG, "VP80"))

logger = logging.getLogger("uvicorn.error")


class InvalidVideo(Exception):
    pass


class QueueFull(Exception):
    pass


@dataclass
class Job:
    id: str = field(default_factory=lambda: uuid4().hex)
    status: str = "queued"  # queued, processing, done, error
    message: str = ""
    frames: int = 0
    total: int = 0  # estimate from the file header; 0 when unknown
    stats: dict | None = None
    output: Path | None = None
    cancelled: Event = field(default_factory=Event)

    @property
    def source(self) -> Path:
        return _dir() / f"{self.id}.upload"

    def to_dict(self) -> dict:
        keys = ("id", "status", "message", "frames", "total", "stats")
        return {key: getattr(self, key) for key in keys}


jobs: dict[str, Job] = {}
_jobs_lock = Lock()
_worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="video")


def _dir() -> Path:
    return db.DATA_DIR / "videos"


def _delete(path: Path | None) -> None:
    if path is None:
        return
    try:
        path.unlink(missing_ok=True)
    except PermissionError:  # Windows: still being streamed to a browser; clear() removes it at next start
        logger.warning("Could not delete %s yet", path)


def clear() -> None:
    """Delete files left behind by an earlier run."""
    shutil.rmtree(_dir(), ignore_errors=True)


def submit(upload: BinaryIO) -> Job:
    """Store and validate an MP4, then queue it for the background worker."""
    job = Job()
    with _jobs_lock:
        if len(jobs) >= MAX_JOBS:
            finished = next((j for j in list(jobs.values()) if j.status in ("done", "error")), None)
            if finished is None:
                raise QueueFull
            del jobs[finished.id]
            _delete(finished.output)
        jobs[job.id] = job
    try:
        _dir().mkdir(parents=True, exist_ok=True)
        with job.source.open("wb") as file:
            shutil.copyfileobj(upload, file)
        capture = cv2.VideoCapture(str(job.source), cv2.CAP_FFMPEG)
        try:
            if not capture.read()[0]:
                raise InvalidVideo
            job.total = max(0, int(capture.get(cv2.CAP_PROP_FRAME_COUNT)))
        finally:
            capture.release()
    except BaseException:
        jobs.pop(job.id, None)
        _delete(job.source)
        raise
    _worker.submit(_run, job)
    return job


def remove(job_id: str) -> bool:
    """Cancel a job if it is still active and delete its files."""
    job = jobs.pop(job_id, None)
    if job is None:
        return False
    job.cancelled.set()  # an active job deletes its own files when the worker sees this
    if job.status in ("done", "error"):
        _delete(job.output)
    return True


def cancel_all() -> None:
    for job in list(jobs.values()):
        job.cancelled.set()


def _run(job: Job) -> None:
    try:
        if not job.cancelled.is_set():
            job.status = "processing"
            job.stats = _annotate(job)
    except detector.ModelUnavailable as error:
        job.message = str(error)
    except Exception:
        logger.exception("Video job %s failed", job.id)
        job.message = "Video gagal diproses. Periksa log backend."
    finally:
        _delete(job.source)
        if job.cancelled.is_set() or job.stats is None:
            _delete(job.output)
        job.status = "done" if job.stats else "error"
        if job.cancelled.is_set():
            _delete(job.output)  # cancelled between the check above and the status change


def _open_writer(job: Job, fps: float, size: tuple[int, int]) -> cv2.VideoWriter:
    for extension, backend, codec in ENCODERS:
        job.output = _dir() / f"{job.id}.{extension}"
        writer = cv2.VideoWriter(str(job.output), backend, cv2.VideoWriter_fourcc(*codec), fps, size)
        if writer.isOpened():
            return writer
        writer.release()
        _delete(job.output)
    raise RuntimeError("No video encoder could be opened")


def _annotate(job: Job) -> dict | None:
    """Detect, track and draw one frame at a time, so memory does not grow with video length."""
    capture = cv2.VideoCapture(str(job.source), cv2.CAP_FFMPEG)
    writer = None
    started = time.monotonic()
    session = TrackSession()
    detections: Counter = Counter()
    frames_with_detections = 0
    try:
        fps = capture.get(cv2.CAP_PROP_FPS)
        fps = fps if 1 <= fps <= 240 else 25
        while not job.cancelled.is_set():
            ok, frame = capture.read()
            if not ok:
                break
            if writer is None:
                height, width = frame.shape[:2]
                scale = min(1, MAX_SIDE / max(height, width))
                size = (max(2, int(width * scale) & ~1), max(2, int(height * scale) & ~1))
                writer = _open_writer(job, fps, size)
            if (frame.shape[1], frame.shape[0]) != size:
                frame = cv2.resize(frame, size, interpolation=cv2.INTER_AREA)
            boxes = session.update(frame)
            detections.update(box["label"] for box in boxes)
            frames_with_detections += bool(boxes)
            writer.write(draw(frame, boxes))
            job.frames += 1
    finally:
        capture.release()
        if writer is not None:
            writer.release()
    if job.cancelled.is_set():
        return None
    if not job.frames:
        raise RuntimeError("No frame could be read")
    if not job.output.stat().st_size:  # OpenCV does not report failed writes
        raise RuntimeError("The annotated video is empty")
    return {
        "unique": session.unique(),
        "detections": dict(detections),
        "frames_with_detections": frames_with_detections,
        "duration": round(job.frames / fps, 2),
        "processing_seconds": round(time.monotonic() - started, 2),
    }


def draw(image: np.ndarray, boxes: list[dict]) -> np.ndarray:
    """Draw labelled boxes onto a BGR image, in place."""
    height, width = image.shape[:2]
    unit = max(height, width) / 1280
    font, font_scale, thickness = cv2.FONT_HERSHEY_SIMPLEX, max(0.4, 0.7 * unit), max(1, round(2 * unit))
    for box in boxes:
        color = COLORS[box["label"]]
        x1, y1 = round(box["x1"] * width), round(box["y1"] * height)
        x2, y2 = round(box["x2"] * width), round(box["y2"] * height)
        text = f"#{box['track_id']} {box['label']} {box['confidence']:.0%}"
        (text_width, text_height), _ = cv2.getTextSize(text, font, font_scale, thickness)
        cv2.rectangle(image, (x1, y1), (x2, y2), color, max(2, round(3 * unit)))
        cv2.rectangle(image, (x1, y1), (x1 + text_width + 8, y1 + text_height + 10), color, -1)
        cv2.putText(image, text, (x1 + 4, y1 + text_height + 4), font, font_scale, INK, thickness, cv2.LINE_AA)
    return image
