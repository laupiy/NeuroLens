import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from ultralytics import YOLO
from ultralytics.nn.tasks import DetectionModel

from app import db, detector, main

JPEG = cv2.imencode(".jpg", np.zeros((40, 60, 3), np.uint8))[1].tobytes()


def box(label):
    return {"label": label, "confidence": 0.9, "x1": 0.1, "y1": 0.1, "x2": 0.5, "y2": 0.5}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path / "data")
    monkeypatch.setattr(detector, "MODEL_PATH", tmp_path / "best.pt")
    return TestClient(main.app)


def post(client, data=JPEG, **params):
    return client.post("/api/detections", files={"file": ("leaf.jpg", data)}, params=params)


def test_without_model_nothing_is_predicted_or_saved(client):
    assert client.get("/api/model").json()["available"] is False
    assert post(client).status_code == 503
    assert client.get("/api/detections").json() == []


def test_corrupt_model_is_reported(client):
    detector.MODEL_PATH.write_bytes(b"not a model")
    assert client.get("/api/model").json()["available"] is False
    assert post(client).status_code == 503


def write_model(names):
    """Save untrained YOLOv8 weights to best.pt, like a new Colab result being copied in."""
    yolo = YOLO("yolov8n.yaml")
    yolo.model = DetectionModel("yolov8n.yaml", nc=len(names), verbose=False)
    yolo.model.names = dict(enumerate(names))
    yolo.model.args = dict(yolo.overrides)
    yolo.save(detector.MODEL_PATH)


def test_best_pt_can_be_replaced_while_running(client, monkeypatch):
    monkeypatch.setattr(detector, "MIN_CONFIDENCE", 0.0)  # untrained scores are near zero

    detector.MODEL_PATH.write_bytes(b"partial copy")
    assert client.get("/api/model").json()["available"] is False

    write_model(["healthy_leaf", "leaf_anomaly"])
    assert client.get("/api/model").json()["available"] is True
    first = detector._model
    boxes = post(client).json()["boxes"]
    assert boxes
    for b in boxes:
        assert b["label"] in detector.CLASSES
        assert all(0 <= b[key] <= 1 for key in ("confidence", "x1", "y1", "x2", "y2"))
    assert detector._model is first  # unchanged file is not reloaded

    write_model(["leaf_anomaly", "healthy_leaf"])  # class order may differ between trainings
    assert post(client).status_code == 200
    assert detector._model.names == {0: "leaf_anomaly", 1: "healthy_leaf"}

    write_model(["cat", "dog"])
    assert "tidak cocok" in client.get("/api/model").json()["message"]
    assert post(client).status_code == 503


def test_results_are_saved_counted_and_paged(client, monkeypatch):
    for boxes in ([box("healthy_leaf")], [box("healthy_leaf"), box("leaf_anomaly")], []):
        monkeypatch.setattr(detector, "detect", lambda _, boxes=boxes: boxes)
        assert post(client).status_code == 200
    assert client.get("/api/stats").json() == {"total": 3, "healthy": 1, "anomaly": 1}

    newest = client.get("/api/detections", params={"limit": 2}).json()
    assert [d["label"] for d in newest] == [None, "leaf_anomaly"]
    older = client.get("/api/detections", params={"before": newest[-1]["id"]}).json()
    assert older[0]["boxes"] == [box("healthy_leaf")]
    assert client.get(f"/api/detections/{older[0]['id']}/image").content[:2] == b"\xff\xd8"


def test_live_frames_are_not_saved(client, monkeypatch):
    monkeypatch.setattr(detector, "detect", lambda _: [box("leaf_anomaly")])
    assert post(client, save=False).json()["label"] == "leaf_anomaly"
    assert client.get("/api/stats").json()["total"] == 0


def test_bad_uploads_are_rejected(client):
    assert post(client, b"not an image").status_code == 400
    assert post(client, b"").status_code == 400
    assert post(client, b"x" * (main.MAX_UPLOAD_BYTES + 1)).status_code == 413
