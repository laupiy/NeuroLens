import logging
import os
from collections import OrderedDict
from contextlib import asynccontextmanager
from typing import Annotated

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(64_000_000))  # read when cv2 is imported

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Path, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from . import db, detector, expert, video
from .tracking import TrackSession

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 200 * 1024 * 1024
MAX_LIVE_SESSIONS = 8

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(_: FastAPI):
    video.clear()
    try:
        detector.detect(np.zeros((640, 640, 3), np.uint8))  # load and warm up before the first request
    except detector.ModelUnavailable as error:
        logger.warning("Starting without a model: %s", error)
    yield
    video.cancel_all()


app = FastAPI(title="NeuroLens API", lifespan=lifespan)


@app.exception_handler(detector.ModelUnavailable)
def model_unavailable(_: Request, error: detector.ModelUnavailable):
    return JSONResponse({"detail": str(error)}, status_code=503)


def decode_image(data: bytes) -> np.ndarray:
    supported = data.startswith((b"\xff\xd8\xff", b"\x89PNG")) or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")
    try:
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if supported else None
    except cv2.error:
        image = None
    if image is None:
        raise HTTPException(400, "File bukan gambar yang didukung. Gunakan JPG, PNG, atau WebP.")
    return image


@app.get("/api/model")
def model_status():
    try:
        detector.check()
    except detector.ModelUnavailable as error:
        return {"available": False, "message": str(error)}
    return {"available": True, "message": "Model YOLOv8 siap digunakan."}


class DiagnosisRequest(BaseModel):
    symptoms: dict[str, float] = {}
    detection_id: int | None = None


@app.get("/api/symptoms")
def list_symptoms():
    return [{"code": c, "text": t} for c, (t, _) in expert.SYMPTOMS.items() if c.startswith("G")]


@app.post("/api/diagnoses")
def create_diagnosis(request: DiagnosisRequest):
    """Combine the user's answers with what YOLOv8 found in a saved detection."""
    if any(not c.startswith("G") or c not in expert.SYMPTOMS or not 0 < v <= 1 for c, v in request.symptoms.items()):
        raise HTTPException(422, "Gejala atau nilai keyakinan tidak valid.")
    facts = dict(request.symptoms)
    detected = []
    if request.detection_id is not None:
        detection = db.get(request.detection_id)
        if detection is None:
            raise HTTPException(404, "Hasil deteksi tidak ditemukan.")
        for code, (text, label) in expert.SYMPTOMS.items():
            scores = [b["confidence"] for b in detection["boxes"] if b["label"] == label]
            if scores:
                detected.append(text)
                facts[code] = max(facts.get(code, 0), *scores)
    if not facts:
        raise HTTPException(400, "Pilih minimal satu gejala.")
    return {"detected": detected, "results": expert.diagnose(facts)}


@app.get("/api/stats")
def get_stats():
    return db.stats()


@app.get("/api/detections")
def list_detections(limit: int = Query(12, ge=1, le=100), before: int | None = None):
    return db.history(limit, before)


def read_image(file: UploadFile) -> np.ndarray:
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Ukuran gambar maksimal 10 MB.")
    return decode_image(data)


@app.post("/api/detections")
def create_detection(file: UploadFile, save: bool = True):
    """Detect leaves; save=false keeps the result out of the history."""
    image = read_image(file)
    boxes = detector.detect(image)
    label = detector.classify(boxes)
    if not save:
        return {"label": label, "boxes": boxes}
    return db.save(label, boxes, cv2.imencode(".jpg", image)[1].tobytes())


@app.get("/api/detections/{detection_id}/image")
def get_image(detection_id: int):
    path = db.image_path(detection_id)
    if not path.exists():
        raise HTTPException(404, "Gambar tidak ditemukan.")
    return FileResponse(path)


@app.delete("/api/detections/{detection_id}", status_code=204)
def delete_detection(detection_id: int):
    try:
        found = db.delete(detection_id)
    except PermissionError:  # Windows: the image is still being sent to a browser
        raise HTTPException(409, "Gambar sedang dibuka. Coba lagi sebentar.")
    if not found:
        raise HTTPException(404, "Riwayat tidak ditemukan.")


live_sessions: OrderedDict[str, TrackSession] = OrderedDict()
SessionId = Annotated[str, Path(min_length=8, max_length=64)]


@app.post("/api/live/{session_id}")
def detect_live(session_id: SessionId, file: UploadFile):
    """Detect and track one webcam frame. Frames of a session must be sent one after another."""
    image = read_image(file)
    detector.check()
    session = live_sessions.get(session_id) or TrackSession()
    live_sessions[session_id] = session
    live_sessions.move_to_end(session_id)
    while len(live_sessions) > MAX_LIVE_SESSIONS:  # browsers that closed without ending their session
        live_sessions.popitem(last=False)
    boxes = session.update(image)
    return {"label": detector.classify(boxes), "boxes": boxes, "unique": session.unique()}


@app.delete("/api/live/{session_id}", status_code=204)
def end_live(session_id: SessionId):
    live_sessions.pop(session_id, None)


def find_job(job_id: str) -> video.Job:
    job = video.jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "Video tidak ditemukan.")
    return job


@app.post("/api/videos", status_code=202)
def create_video(file: UploadFile):
    """Queue an MP4 for detection in the background; poll GET /api/videos/{id} for progress."""
    if (file.size or 0) > MAX_VIDEO_BYTES:
        raise HTTPException(413, "Ukuran video maksimal 200 MB.")
    is_mp4 = file.file.read(12)[4:8] == b"ftyp"
    file.file.seek(0)
    if not is_mp4:
        raise HTTPException(400, "File bukan video MP4.")
    detector.check()
    try:
        return video.submit(file.file).to_dict()
    except video.InvalidVideo:
        raise HTTPException(400, "Video rusak atau codec-nya tidak didukung.")
    except video.QueueFull:
        raise HTTPException(429, "Antrean video penuh. Coba lagi setelah video lain selesai.")


@app.get("/api/videos/{job_id}")
def get_video(job_id: str):
    return find_job(job_id).to_dict()


@app.get("/api/videos/{job_id}/file")
def get_video_file(job_id: str):
    job = find_job(job_id)
    if job.status != "done":
        raise HTTPException(409, "Video belum selesai diproses.")
    name = f"neurolens-hasil{job.output.suffix}"  # the type follows from the extension
    return FileResponse(job.output, filename=name, content_disposition_type="inline")


@app.delete("/api/videos/{job_id}", status_code=204)
def delete_video(job_id: str):
    if not video.remove(job_id):
        raise HTTPException(404, "Video tidak ditemukan.")
