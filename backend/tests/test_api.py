import sys
import time
from threading import Event

import cv2
import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient
from ultralytics import YOLO
from ultralytics.engine.results import Results
from ultralytics.nn.tasks import DetectionModel

from app import db, detector, main, video

REAL_MODEL = detector.MODEL_PATH

JPEG_LARGE = cv2.imencode(".jpg", np.zeros((240, 320, 3), np.uint8))[1].tobytes()
JPEG = cv2.imencode(".jpg", np.zeros((40, 60, 3), np.uint8))[1].tobytes()


def box(label):
    return {"label": label, "confidence": 0.9, "x1": 0.1, "y1": 0.1, "x2": 0.5, "y2": 0.5}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path / "data")
    monkeypatch.setattr(detector, "MODEL_PATH", tmp_path / "best.pt")
    monkeypatch.setattr(video, "jobs", {})
    main.live_sessions.clear()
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

    write_model(["healthy_leaf", "color_anomaly", "chewing_damage"])
    assert client.get("/api/model").json()["available"] is True
    first = detector._model
    boxes = post(client).json()["boxes"]
    assert boxes
    for b in boxes:
        assert b["label"] in detector.CLASSES
        assert all(0 <= b[key] <= 1 for key in ("confidence", "x1", "y1", "x2", "y2"))
    assert detector._model is first  # unchanged file is not reloaded

    write_model(["chewing_damage", "healthy_leaf", "color_anomaly"])  # class order may differ between trainings
    assert post(client).status_code == 200
    assert detector._model.names == {0: "chewing_damage", 1: "healthy_leaf", 2: "color_anomaly"}

    write_model(["cat", "dog"])
    assert "tidak cocok" in client.get("/api/model").json()["message"]
    assert post(client).status_code == 503


def test_results_are_saved_counted_and_paged(client, monkeypatch):
    for boxes in ([box("healthy_leaf")], [box("healthy_leaf"), box("chewing_damage")], []):
        monkeypatch.setattr(detector, "detect", lambda _, boxes=boxes: boxes)
        assert post(client).status_code == 200
    assert client.get("/api/stats").json() == {"total": 3, "healthy": 1, "anomaly": 1}

    newest = client.get("/api/detections", params={"limit": 2}).json()
    assert [d["label"] for d in newest] == [None, "leaf_anomaly"]
    older = client.get("/api/detections", params={"before": newest[-1]["id"]}).json()
    assert older[0]["boxes"] == [box("healthy_leaf")]
    assert client.get(f"/api/detections/{older[0]['id']}/image").content[:2] == b"\xff\xd8"


def test_history_can_be_deleted(client, monkeypatch):
    monkeypatch.setattr(detector, "detect", lambda _: [box("healthy_leaf")])
    kept, removed = post(client).json()["id"], post(client).json()["id"]

    def locked(*_, **__):
        raise PermissionError

    with monkeypatch.context() as patch:
        patch.setattr("pathlib.Path.unlink", locked)
        assert client.delete(f"/api/detections/{removed}").status_code == 409
    assert client.get("/api/stats").json()["total"] == 2  # nothing is half deleted

    assert client.delete(f"/api/detections/{removed}").status_code == 204
    assert not db.image_path(removed).exists()
    assert client.delete(f"/api/detections/{removed}").status_code == 404
    assert [d["id"] for d in client.get("/api/detections").json()] == [kept]
    assert db.image_path(kept).exists()


def test_live_frames_are_not_saved(client, monkeypatch):
    monkeypatch.setattr(detector, "detect", lambda _: [box("color_anomaly")])
    assert post(client, save=False).json()["label"] == "leaf_anomaly"
    assert client.get("/api/stats").json()["total"] == 0


def test_bad_uploads_are_rejected(client):
    assert post(client, b"not an image").status_code == 400
    assert post(client, b"").status_code == 400
    bmp = cv2.imencode(".bmp", np.zeros((40, 60, 3), np.uint8))[1].tobytes()
    assert post(client, bmp).status_code == 400
    assert post(client, b"x" * (main.MAX_UPLOAD_BYTES + 1)).status_code == 413


@pytest.mark.parametrize("extension", [".jpg", ".png", ".webp"])
def test_photo_formats(client, monkeypatch, extension):
    monkeypatch.setattr(detector, "detect", lambda _: [])
    data = cv2.imencode(extension, np.zeros((40, 60, 3), np.uint8))[1].tobytes()
    assert post(client, data).status_code == 200


@pytest.mark.skipif(not REAL_MODEL.exists(), reason="backend/models/best.pt is not in git")
def test_installed_model_has_expected_classes():
    assert YOLO(REAL_MODEL).names == {0: "healthy_leaf", 1: "color_anomaly", 2: "chewing_damage"}


class FakeModel:
    """Finds one leaf moving right 5 px per call; its class flickers to color_anomaly on every fourth call."""

    names = {0: "healthy_leaf", 1: "color_anomaly", 2: "chewing_damage"}

    def __init__(self):
        self.calls = 0

    def predict(self, image, **_):
        x = 20 + 5 * self.calls
        self.calls += 1
        data = torch.tensor([[x, 40.0, x + 100, 140.0, 0.9, float(self.calls % 4 == 0)]])
        return [Results(image, path="", names=self.names, boxes=data)]


@pytest.fixture
def fake_model(monkeypatch):
    model = FakeModel()
    monkeypatch.setattr(detector, "_load", lambda: model)
    return model


def make_video(path, frames=20):
    writer = cv2.VideoWriter(str(path), cv2.CAP_FFMPEG, cv2.VideoWriter_fourcc(*"mp4v"), 10, (320, 240))
    for i in range(frames):
        writer.write(np.full((240, 320, 3), i, np.uint8))
    writer.release()
    return path.read_bytes()


def post_video(client, data):
    return client.post("/api/videos", files={"file": ("leaf.mp4", data)})


def wait(client, job_id):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        job = client.get(f"/api/videos/{job_id}").json()
        if job["status"] in ("done", "error"):
            return job
        time.sleep(0.05)
    raise AssertionError("video job did not finish")


@pytest.mark.parametrize("encoder", video.ENCODERS, ids=lambda encoder: encoder[0])
def test_video_counts_a_tracked_leaf_once(client, fake_model, monkeypatch, tmp_path, encoder):
    if encoder[1] == cv2.CAP_MSMF and sys.platform != "win32":
        pytest.skip("Media Foundation is Windows only")
    monkeypatch.setattr(video, "ENCODERS", (encoder,))
    response = post_video(client, make_video(tmp_path / "in.mp4"))
    assert response.status_code == 202
    job = wait(client, response.json()["id"])
    assert (job["status"], job["frames"], job["total"]) == ("done", 20, 20)
    assert job["stats"]["unique"] == {"healthy_leaf": 1}
    assert job["stats"]["detections"] == {"healthy_leaf": 15, "color_anomaly": 5}

    result = client.get(f"/api/videos/{job['id']}/file")
    assert result.headers["content-type"] == f"video/{encoder[0]}"
    out = tmp_path / f"out.{encoder[0]}"
    out.write_bytes(result.content)
    capture = cv2.VideoCapture(str(out))
    ok, frame = capture.read()
    capture.release()
    assert ok and frame.max() > 100  # the source is almost black, so bright pixels are the drawn box

    assert [p.suffix for p in video._dir().iterdir()] == [f".{encoder[0]}"]  # the upload is gone
    assert client.delete(f"/api/videos/{job['id']}").status_code == 204
    assert list(video._dir().iterdir()) == []
    assert client.get(f"/api/videos/{job['id']}").status_code == 404


def test_bad_videos_are_rejected(client, fake_model, monkeypatch):
    assert post_video(client, b"not a video").status_code == 400
    assert post_video(client, b"\x00\x00\x00\x18ftypmp42 broken").status_code == 400
    monkeypatch.setattr(main, "MAX_VIDEO_BYTES", 10)
    assert post_video(client, b"x" * 11).status_code == 413
    assert video.jobs == {}
    assert list(video._dir().iterdir()) == []


def test_video_without_model(client, tmp_path):
    assert post_video(client, make_video(tmp_path / "in.mp4")).status_code == 503


def test_video_failure_cancel_and_full_queue(client, fake_model, monkeypatch, tmp_path):
    data = make_video(tmp_path / "in.mp4")

    def broken(*_):
        raise RuntimeError("inference failed")

    with monkeypatch.context() as patch:
        patch.setattr(detector, "track", broken)
        job = wait(client, post_video(client, data).json()["id"])
    assert job["status"] == "error" and job["message"]
    client.delete(f"/api/videos/{job['id']}")

    monkeypatch.setattr(video, "MAX_JOBS", 1)
    release = Event()
    monkeypatch.setattr(detector, "track", lambda *_: release.wait(30) and [])  # keeps the job active
    try:
        active = post_video(client, data).json()["id"]
        assert post_video(client, data).status_code == 429
        assert client.get(f"/api/videos/{active}/file").status_code == 409
        assert client.delete(f"/api/videos/{active}").status_code == 204
    finally:
        release.set()
    video._worker.submit(lambda: None).result(timeout=30)
    assert list(video._dir().iterdir()) == []


def test_live_sessions_track_separately(client, fake_model):
    def frame(session):
        response = client.post(f"/api/live/{session}", files={"file": ("frame.jpg", JPEG_LARGE)})
        assert response.status_code == 200
        return response.json()

    for _ in range(4):
        assert frame("session-a")["unique"] == {}  # too short to count as an object yet
    result = frame("session-a")
    assert result["boxes"][0]["track_id"] == 1
    assert result["unique"] == {"healthy_leaf": 1}
    assert frame("session-b")["boxes"][0]["track_id"] == 1
    assert client.get("/api/stats").json()["total"] == 0

    assert client.delete("/api/live/session-a").status_code == 204
    assert list(main.live_sessions) == ["session-b"]
    for i in range(main.MAX_LIVE_SESSIONS + 2):
        frame(f"abandoned-{i}")
    assert len(main.live_sessions) == main.MAX_LIVE_SESSIONS


def test_model_is_loaded_at_startup(client, monkeypatch):
    calls = []
    monkeypatch.setattr(detector, "detect", lambda image: calls.append(image.shape) or [])
    with client:
        assert len(calls) == 1
