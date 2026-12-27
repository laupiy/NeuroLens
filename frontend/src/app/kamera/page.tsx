"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import ModeNav from "@/components/ModeNav";
import { ModelBanner, useModelStatus } from "@/components/ModelStatus";
import PageHeader from "@/components/PageHeader";
import { BoxOverlay, CountSummary, ResultList } from "@/components/Results";
import { detectAndSave, detectLive, endLive, errorMessage, type LiveResult } from "@/lib/api";

function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Gambar kamera gagal diambil."))),
      "image/jpeg",
      0.85,
    ),
  );
}

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Izin kamera ditolak. Izinkan kamera di pengaturan browser.";
  if (name === "NotFoundError") return "Kamera tidak ditemukan.";
  if (name === "NotReadableError") return "Kamera sedang dipakai aplikasi lain.";
  return "Kamera gagal dibuka.";
}

export default function CameraPage() {
  const model = useModelStatus();
  const available = model.status?.available ?? false;
  const video = useRef<HTMLVideoElement>(null);
  // The camera is on while there is a session; the backend keeps object IDs per session.
  const [session, setSession] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<LiveResult | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  function stop(reason = "") {
    setSession(null);
    setPlaying(false);
    setPaused(false);
    setResult(null);
    setMessage(reason);
  }

  function start() {
    if (!navigator.mediaDevices) {
      setMessage("Browser hanya mengizinkan kamera melalui localhost atau HTTPS.");
      return;
    }
    setMessage("");
    setSession(crypto.randomUUID());
  }

  function togglePause() {
    if (paused) {
      video.current?.play();
    } else {
      video.current?.pause();
      setPlaying(false);
      setPaused(true);
    }
  }

  // The camera lives as long as `session`, so leaving the page also turns it off.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((opened) => {
        stream = opened;
        if (cancelled || !video.current) return opened.getTracks().forEach((track) => track.stop());
        opened.getVideoTracks()[0].onended = () => stop("Kamera terputus.");
        video.current.srcObject = opened;
      })
      .catch((error) => !cancelled && stop(cameraError(error)));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      endLive(session);
    };
  }, [session]);

  // One frame at a time: the next is sent only after the previous answer arrives.
  useEffect(() => {
    if (!session || !playing || !available) return;
    let cancelled = false;
    async function loop(id: string) {
      while (!cancelled && video.current) {
        try {
          const next = await detectLive(id, await captureFrame(video.current));
          if (!cancelled) setResult(next);
        } catch (error) {
          if (!cancelled) {
            setResult(null);
            setMessage(errorMessage(error));
          }
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    }
    loop(session);
    return () => {
      cancelled = true;
    };
  }, [session, playing, available]);

  async function save() {
    if (!video.current) return;
    setSaving(true);
    try {
      await detectAndSave(await captureFrame(video.current));
      setMessage("Hasil tersimpan di riwayat.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Kamera">
        Arahkan kamera ke daun jambu biji untuk mendeteksi kondisinya secara langsung.
      </PageHeader>
      <ModeNav />
      <ModelBanner {...model} />

      <section className="card space-y-5">
        {session ? (
          <BoxOverlay boxes={result?.boxes ?? []}>
            <video
              ref={video}
              autoPlay
              playsInline
              muted
              onPlaying={() => {
                setPlaying(true);
                setPaused(false);
              }}
              aria-label="Tampilan kamera"
              className="block max-h-[65vh] max-w-full bg-ink"
            />
          </BoxOverlay>
        ) : (
          <div className="grid aspect-video place-content-center justify-items-center gap-2 rounded-xl bg-dark-green p-4 text-center text-beige">
            <Icon name="camera" />
            <p className="font-semibold">Kamera belum aktif</p>
            <p className="text-sm text-beige/75">Siapkan satu daun di tempat yang terang.</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {session ? (
            <>
              <button
                onClick={togglePause}
                disabled={!playing && !paused}
                className="btn"
              >
                {paused ? "Lanjutkan" : "Jeda"}
              </button>
              <button
                onClick={save}
                disabled={(!playing && !paused) || !available || saving}
                className="btn btn-secondary"
              >
                {saving ? "Menyimpan…" : "Simpan ke riwayat"}
              </button>
              <button onClick={() => stop()} className="btn btn-secondary">
                Berhenti
              </button>
            </>
          ) : (
            <button onClick={start} className="btn">
              Mulai deteksi
            </button>
          )}
        </div>
        <p role="status">{message}</p>
        {session && playing && !available && (
          <p>Kamera aktif tanpa deteksi karena model belum siap.</p>
        )}
        {result && (
          <CountSummary title="Objek unik selama sesi" counts={result.unique} />
        )}
        {result && <ResultList result={result} />}
      </section>
    </>
  );
}
