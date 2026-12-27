import logging
from pathlib import Path
from threading import Lock

import numpy as np

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "best.pt"
CLASSES = {"healthy_leaf", "color_anomaly", "chewing_damage"}
MIN_CONFIDENCE = 0.25
# ByteTrack uses weaker detections only to keep following objects it already knows.
TRACK_MIN_CONFIDENCE = 0.1

logger = logging.getLogger("uvicorn.error")


class ModelUnavailable(Exception):
    pass


# YOLO inference is not thread-safe and FastAPI runs sync endpoints in threads.
_lock = Lock()
_model = None
_loaded_file: tuple[int, int] | None = None  # (mtime, size) of the loaded best.pt


def _load():
    """Return the model, reloading it when best.pt is added or replaced."""
    global _model, _loaded_file
    if not MODEL_PATH.exists():
        _model = _loaded_file = None
        raise ModelUnavailable("Model belum tersedia. Letakkan bobot YOLOv8 di backend/models/best.pt.")

    stat = MODEL_PATH.stat()
    current_file = (stat.st_mtime_ns, stat.st_size)
    if _model is not None and current_file == _loaded_file:
        return _model

    # Failures are not remembered: best.pt may have been read while still being copied.
    _model = None
    try:
        from ultralytics import YOLO  # slow import, only needed once weights exist

        model = YOLO(MODEL_PATH)
        valid = model.task == "detect" and set(model.names.values()) == CLASSES
    except Exception as error:
        logger.exception("Failed to load %s", MODEL_PATH)
        raise ModelUnavailable("File model gagal dimuat. Periksa log backend.") from error
    if not valid:
        raise ModelUnavailable(
            f"Model tidak cocok: harus model deteksi dengan kelas {', '.join(sorted(CLASSES))}."
        )
    _model, _loaded_file = model, current_file
    return _model


def check() -> None:
    """Raise ModelUnavailable if detection cannot run."""
    with _lock:
        _load()


def detect(image: np.ndarray) -> list[dict]:
    """Detect leaves in a BGR image. Box coordinates are fractions (0-1) of the image size."""
    with _lock:
        model = _load()
        boxes = model.predict(image, conf=MIN_CONFIDENCE, verbose=False)[0].boxes
    return [
        {"label": model.names[int(cls)], "confidence": conf, "x1": x1, "y1": y1, "x2": x2, "y2": y2}
        for (x1, y1, x2, y2), conf, cls in zip(
            boxes.xyxyn.tolist(), boxes.conf.tolist(), boxes.cls.tolist()
        )
    ]


def new_tracker():
    from ultralytics.trackers.byte_tracker import BYTETracker
    from ultralytics.utils import YAML, IterableSimpleNamespace
    from ultralytics.utils.checks import check_yaml

    return BYTETracker(IterableSimpleNamespace(**YAML.load(check_yaml("bytetrack.yaml"))))


def track(image: np.ndarray, tracker) -> list[dict]:
    """Like detect(), with a track_id per box that stays the same between frames given to one tracker."""
    with _lock:
        model = _load()
        boxes = model.predict(image, conf=TRACK_MIN_CONFIDENCE, verbose=False)[0].boxes.cpu().numpy()
        rows = tracker.update(boxes)
    results = []
    for *_, track_id, conf, cls, index in rows.tolist():
        x1, y1, x2, y2 = boxes.xyxyn[int(index)].tolist()
        results.append(
            {"label": model.names[int(cls)], "confidence": conf, "x1": x1, "y1": y1, "x2": x2, "y2": y2,
             "track_id": int(track_id)}
        )
    return results


def classify(boxes: list[dict]) -> str | None:
    """One label per image: any anomaly class gives leaf_anomaly; None means no leaf was found."""
    labels = {box["label"] for box in boxes}
    if labels - {"healthy_leaf"}:
        return "leaf_anomaly"
    return "healthy_leaf" if labels else None
