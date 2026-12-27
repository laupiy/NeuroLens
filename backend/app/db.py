import json
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def image_path(detection_id: int) -> Path:
    return DATA_DIR / "images" / f"{detection_id}.jpg"


def _connect() -> sqlite3.Connection:
    (DATA_DIR / "images").mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATA_DIR / "neurolens.db")
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS detections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            label TEXT,
            boxes TEXT NOT NULL
        )"""
    )
    return conn


def _to_dict(row: sqlite3.Row) -> dict:
    return {**dict(row), "boxes": json.loads(row["boxes"])}


def save(label: str | None, boxes: list[dict], jpeg: bytes) -> dict:
    created_at = datetime.now(timezone.utc).isoformat()
    # The image is written inside the transaction: if it fails, the row rolls back.
    with closing(_connect()) as conn, conn:
        detection_id = conn.execute(
            "INSERT INTO detections (created_at, label, boxes) VALUES (?, ?, ?)",
            (created_at, label, json.dumps(boxes)),
        ).lastrowid
        image_path(detection_id).write_bytes(jpeg)
    return {"id": detection_id, "created_at": created_at, "label": label, "boxes": boxes}


def history(limit: int, before: int | None) -> list[dict]:
    with closing(_connect()) as conn:
        rows = conn.execute(
            "SELECT * FROM detections WHERE ? IS NULL OR id < ? ORDER BY id DESC LIMIT ?",
            (before, before, limit),
        ).fetchall()
    return [_to_dict(row) for row in rows]


def delete(detection_id: int) -> bool:
    # The image is deleted inside the transaction: if it fails, the row stays.
    with closing(_connect()) as conn, conn:
        found = conn.execute("DELETE FROM detections WHERE id = ?", (detection_id,)).rowcount > 0
        if found:
            image_path(detection_id).unlink(missing_ok=True)
    return found


def get(detection_id: int) -> dict | None:
    with closing(_connect()) as conn:
        row = conn.execute("SELECT * FROM detections WHERE id = ?", (detection_id,)).fetchone()
    return _to_dict(row) if row else None


def stats() -> dict:
    with closing(_connect()) as conn:
        row = conn.execute(
            """SELECT COUNT(*) AS total,
                      COUNT(CASE WHEN label = 'healthy_leaf' THEN 1 END) AS healthy,
                      COUNT(CASE WHEN label = 'leaf_anomaly' THEN 1 END) AS anomaly
               FROM detections"""
        ).fetchone()
    return dict(row)
