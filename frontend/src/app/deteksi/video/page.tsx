"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ModeNav from "@/components/ModeNav";
import { ModelBanner, useModelStatus } from "@/components/ModelStatus";
import PageHeader from "@/components/PageHeader";
import { CountSummary } from "@/components/Results";
import {
  deleteVideo,
  errorMessage,
  getVideo,
  uploadVideo,
  videoUrl,
  type VideoJob,
} from "@/lib/api";

const MAX_BYTES = 200 * 1024 * 1024;

export default function VideoPage() {
  const model = useModelStatus();
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [job, setJob] = useState<VideoJob | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const jobId = job?.id;
  const running = job?.status === "queued" || job?.status === "processing";

  // Replacing the video or leaving the page cancels the job and deletes its files.
  useEffect(() => {
    if (jobId) return () => deleteVideo(jobId);
  }, [jobId]);

  useEffect(() => {
    if (!jobId || !running) return;
    let cancelled = false;
    async function poll(id: string) {
      while (!cancelled) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        if (cancelled) return;
        try {
          const next = await getVideo(id);
          if (!cancelled) {
            setJob(next);
            setError("");
          }
        } catch (e) {
          if (!cancelled) setError(errorMessage(e));
        }
      }
    }
    poll(jobId);
    return () => {
      cancelled = true;
    };
  }, [jobId, running]);

  function choose(file: File | undefined) {
    if (!file) return;
    if (source) URL.revokeObjectURL(source.url);
    setJob(null);
    const valid = file.size <= MAX_BYTES;
    setSource(valid ? { file, url: URL.createObjectURL(file) } : null);
    setError(valid ? "" : "Ukuran video maksimal 200 MB.");
  }

  async function detect() {
    if (!source) return;
    setUploading(true);
    setJob(null);
    setError("");
    try {
      setJob(await uploadVideo(source.file));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  const progress = job?.total ? Math.min(99, Math.floor((job.frames / job.total) * 100)) : null;
  const stats = job?.stats;

  return (
    <>
      <PageHeader title="Deteksi Video">
        Unggah video daun jambu biji. Setiap daun diikuti antar-frame agar tidak terhitung dua kali.
      </PageHeader>
      <ModeNav />
      <ModelBanner {...model} />

      <section className="card space-y-5">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!uploading && !running) choose(e.dataTransfer.files[0]);
          }}
          className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-moss bg-beige/50 p-8 text-center hover:bg-beige focus-within:outline-2 focus-within:outline-midnight"
        >
          <Icon name="video" />
          <span className="font-semibold">
            {source ? "Ganti video daun" : "Pilih atau seret video daun ke sini"}
          </span>
          <span className="text-sm">MP4, maks. 200 MB</span>
          <input
            type="file"
            accept="video/mp4"
            disabled={uploading || running}
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="sr-only"
          />
        </label>

        {source && (
          <video
            key={job?.status === "done" ? "result" : "source"}
            src={job?.status === "done" ? videoUrl(job.id) : source.url}
            controls
            playsInline
            muted
            aria-label={job?.status === "done" ? "Video hasil deteksi" : "Video yang dipilih"}
            className="mx-auto block max-h-[65vh] max-w-full rounded-lg bg-ink"
          />
        )}

        {source && !running && job?.status !== "done" && (
          <button onClick={detect} disabled={uploading || !model.status?.available} className="btn">
            {uploading ? "Mengunggah…" : "Deteksi video"}
          </button>
        )}

        {running && (
          <div className="space-y-3">
            <div className="flex justify-between gap-4 tabular-nums">
              <span>
                {job.status === "queued"
                  ? "Menunggu giliran…"
                  : `Memproses frame ${job.frames}${job.total ? ` dari ${job.total}` : ""}`}
              </span>
              {progress !== null && <span className="font-semibold">{progress}%</span>}
            </div>
            <progress
              value={progress ?? undefined}
              max={100}
              aria-label="Progres pemrosesan video"
              className="block h-2 w-full overflow-hidden rounded-full bg-line accent-moss [&::-moz-progress-bar]:bg-moss [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-moss"
            />
            <p className="text-sm text-dark-green/80">
              Tetap di halaman ini. Berpindah halaman membatalkan proses.
            </p>
            <button onClick={() => setJob(null)} className="btn btn-secondary">
              Batalkan
            </button>
          </div>
        )}

        <div aria-live="polite" className="space-y-4">
          {(error || job?.status === "error") && (
            <p className="notice">{error || job?.message}</p>
          )}
          {job && stats && (
            <>
              <CountSummary title="Objek unik" counts={stats.unique} />
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-4">
                {[
                  ["Durasi", `${stats.duration.toLocaleString("id-ID")} dtk`],
                  ["Frame diproses", job.frames.toLocaleString("id-ID")],
                  ["Frame berisi daun", stats.frames_with_detections.toLocaleString("id-ID")],
                  ["Waktu proses", `${stats.processing_seconds.toLocaleString("id-ID")} dtk`],
                ].map(([title, value]) => (
                  <div key={title}>
                    <dt className="text-sm text-dark-green/80">{title}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <a href={videoUrl(job.id)} download className="btn btn-secondary">
                Unduh video hasil
              </a>
            </>
          )}
        </div>
      </section>
    </>
  );
}
