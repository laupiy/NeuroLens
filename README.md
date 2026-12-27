# NeuroLens

Deteksi kondisi daun jambu biji (*Psidium guajava*) dengan YOLOv8 dari foto, video, dan webcam.

- `frontend/`: Next.js, TypeScript, Tailwind CSS
- `backend/`: FastAPI, OpenCV, Ultralytics YOLOv8, SQLite

## Menjalankan

Pasang dulu [Python 3.11](https://www.python.org/downloads/release/python-3119/) dan [Node.js](https://nodejs.org) (LTS).
Di Windows, klik dua kali `start.bat`, lalu buka http://localhost:3000. Pertama kali butuh internet dan agak
lama karena mengunduh dependensi. Model `backend/models/best.pt` sudah ikut di repo.

Atau jalankan manual:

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
  1: color_anomaly
  2: chewing_damage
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
Backend memuat model sekali saat dimulai. Untuk mengganti model, timpa file itu. Versi baru dimuat pada
permintaan berikutnya tanpa restart.
Model harus berupa model deteksi dengan tepat tiga kelas: `healthy_leaf`, `color_anomaly`, dan `chewing_damage`.
Gunakan hanya file `.pt` buatan sendiri atau tepercaya, karena file itu dapat menjalankan kode saat dimuat.

Satu gambar dihitung anomali (`leaf_anomaly`) jika ada minimal satu `color_anomaly` atau `chewing_damage`.
Riwayat dari model dua kelas yang lama tetap terbaca. Batas confidence diatur lewat
`MIN_CONFIDENCE` di `backend/app/detector.py`. Gambar dan riwayat disimpan di `backend/data/`.

## API prediksi

`POST /api/detections` menerima gambar di field form `file`. Tambahkan `?save=false` agar hasil tidak
masuk riwayat. Koordinat adalah pecahan 0-1 dari lebar dan tinggi gambar:

```json
{"label": "leaf_anomaly", "boxes": [{"label": "color_anomaly", "confidence": 0.91, "x1": 0.12, "y1": 0.2, "x2": 0.64, "y2": 0.83}]}
```

Jika disimpan, respons juga berisi `id` dan `created_at`. Tanpa model, API menjawab 503.
`GET /api/model` memberi status model.
`DELETE /api/detections/{id}` menghapus satu riwayat beserta gambarnya secara permanen.

## API video dan webcam

- `POST /api/videos`: unggah MP4 (maks. 200 MB) di field `file`, lalu pantau `GET /api/videos/{id}` sampai
  `status` bernilai `done` atau `error`. Video hasil ada di `GET /api/videos/{id}/file`.
  `DELETE /api/videos/{id}` membatalkan proses dan menghapus hasilnya.
- `POST /api/live/{sesi}`: kirim frame webcam satu per satu. `DELETE /api/live/{sesi}` mengakhiri sesi.

ByteTrack memberi tiap objek `track_id` yang tetap antar-frame. `unique` hanya menghitung objek yang terlihat
minimal 5 frame. Objek yang keluar lalu masuk lagi ke gambar dapat dihitung sebagai objek baru. Video hasil
berupa MP4 di Windows dan WebM di sistem lain, tanpa suara. Maksimal lima hasil video disimpan sementara, dan
semuanya dihapus saat backend dimulai ulang.

## Pemeriksaan

```powershell
cd backend; .venv\Scripts\python -m pytest
cd frontend; npx tsc --noEmit; npm run lint; npm run build
```

## Sistem pakar (Kecerdasan Buatan: reasoning)

Forward chaining dan certainty factor di `backend/app/expert.py`, lewat `GET /api/symptoms` dan `POST /api/diagnoses`.
`chewing_damage` menjadi gejala G04. `color_anomaly` hanya menguatkan jawaban pengguna (V01).
Nilai CF adalah draf dan wajib divalidasi pakar. Rujukan daftar hama dan penyakit:

- https://repository.ipb.ac.id/handle/123456789/52832
- https://repository.ipb.ac.id/handle/123456789/79548

Notebook untuk laporan: `training/NeuroLens_training.ipynb`.
