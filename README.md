# NeuroLens

Deteksi kondisi daun jambu biji (*Psidium guajava*) dengan YOLOv8.

- `frontend/`: Next.js, TypeScript, Tailwind CSS
- `backend/`: FastAPI, OpenCV, Ultralytics YOLOv8, SQLite

## Menjalankan

Backend (terminal 1, Python 3.11):

```powershell
cd backend
py -3.11 -m venv .venv          # sekali saja
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

Frontend (terminal 2):

```powershell
cd frontend
npm install                     # sekali saja
npm run dev
```

Buka http://localhost:3000. Kamera hanya berfungsi lewat `localhost` atau HTTPS.

## Training di Google Colab

Training dilakukan terpisah dari aplikasi. Nama kelas di `data.yaml` harus persis seperti ini:

```yaml
names:
  0: healthy_leaf
  1: leaf_anomaly
```

Pakai runtime GPU dan versi Ultralytics yang sama dengan `backend/requirements.txt`. Sesuaikan
path dataset dan jumlah epoch:

```python
!pip install ultralytics==8.4.240
from ultralytics import YOLO
from google.colab import files

model = YOLO("yolov8n.pt")
model.train(data="/content/dataset/data.yaml", epochs=100, imgsz=640)
files.download(str(model.trainer.best))  # best.pt
```

## Memasang model

Salin bobot hasil training ke `backend/models/best.pt`, lalu tekan **Periksa lagi** di aplikasi.
Untuk mengganti model, timpa file itu. Backend memuat versi baru pada permintaan berikutnya tanpa restart.
Model harus berupa model deteksi dengan tepat dua kelas: `healthy_leaf` dan `leaf_anomaly`.
Gunakan hanya file `.pt` buatan sendiri atau tepercaya, karena file itu dapat menjalankan kode saat dimuat.

Satu gambar dihitung anomali jika ada minimal satu `leaf_anomaly`. Batas confidence diatur lewat
`MIN_CONFIDENCE` di `backend/app/detector.py`. Gambar dan riwayat disimpan di `backend/data/`.

## API prediksi

`POST /api/detections` menerima gambar di field form `file`. Tambahkan `?save=false` agar hasil tidak
masuk riwayat (dipakai kamera). Koordinat adalah pecahan 0-1 dari lebar dan tinggi gambar:

```json
{"label": "leaf_anomaly", "boxes": [{"label": "leaf_anomaly", "confidence": 0.91, "x1": 0.12, "y1": 0.2, "x2": 0.64, "y2": 0.83}]}
```

Jika disimpan, respons juga berisi `id` dan `created_at`. Tanpa model, API menjawab 503.
`GET /api/model` memberi status model.

## Pemeriksaan

```powershell
cd backend; .venv\Scripts\python -m pytest
cd frontend; npx tsc --noEmit; npm run lint; npm run build
```
