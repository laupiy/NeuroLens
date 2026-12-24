import os

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(64_000_000))  # read when cv2 is imported

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse

from . import db, detector

MAX_UPLOAD_BYTES = 10 * 1024 * 1024

app = FastAPI(title="NeuroLens API")


@app.exception_handler(detector.ModelUnavailable)
def model_unavailable(_: Request, error: detector.ModelUnavailable):
    return JSONResponse({"detail": str(error)}, status_code=503)


def decode_image(data: bytes) -> np.ndarray:
    try:
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if data else None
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


@app.get("/api/stats")
def get_stats():
    return db.stats()


@app.get("/api/detections")
def list_detections(limit: int = Query(12, ge=1, le=100), before: int | None = None):
    return db.history(limit, before)


@app.post("/api/detections")
def create_detection(file: UploadFile, save: bool = True):
    """Detect leaves; the live camera passes save=false so frames do not fill the history."""
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Ukuran gambar maksimal 10 MB.")
    image = decode_image(data)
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
