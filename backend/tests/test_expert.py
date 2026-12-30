from fastapi.testclient import TestClient

from app import db, expert
from app.main import app


def test_chaining():
    result = {r["code"]: r for r in expert.diagnose({"G03": 1.0, "G08": 1.0})}
    assert result["P03"]["cf"] == round(0.7 + 0.48 * 0.3, 4)
    assert expert.diagnose({"V01": 0.9}) == []  # a colour change alone names no disease


def test_diagnosis_uses_detection(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    box = {"label": "chewing_damage", "confidence": 0.9, "x1": 0, "y1": 0, "x2": 1, "y2": 1}
    saved = db.save("leaf_anomaly", [box], b"x")
    client = TestClient(app)
    body = client.post("/api/diagnoses", json={"detection_id": saved["id"]}).json()
    assert body["results"][0]["code"] == "P04"
    assert client.post("/api/diagnoses", json={}).status_code == 400
    assert client.post("/api/diagnoses", json={"symptoms": {"V01": 1}}).status_code == 422
