"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { errorMessage, imageUrl, type Detection } from "@/lib/api";
import { BoxOverlay, LabelBadge, ResultList } from "./Results";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

/* Images come from the local backend, so next/image optimisation adds nothing here. */
/* eslint-disable @next/next/no-img-element */
export default function HistoryGrid({
  detections,
  onDelete,
}: {
  detections: Detection[];
  /** Without it the delete button is hidden. */
  onDelete?: (id: number) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Detection | null>(null);
  const [step, setStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [error, setError] = useState("");

  async function remove(id: number) {
    setStep("deleting");
    setError("");
    try {
      await onDelete?.(id);
      dialog.current?.close();
    } catch (e) {
      setError(errorMessage(e));
    }
    setStep("idle");
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {detections.map((detection) => (
          <li key={detection.id}>
            <button
              onClick={() => {
                setSelected(detection);
                setStep("idle");
                setError("");
                dialog.current?.showModal();
              }}
              className="w-full cursor-pointer overflow-hidden rounded-xl border border-line bg-card text-left hover:border-moss"
            >
              <img
                src={imageUrl(detection.id)}
                alt={`Daun dari deteksi ${detection.id}`}
                loading="lazy"
                className="aspect-4/3 w-full object-cover"
              />
              <span className="block space-y-2 p-3">
                <LabelBadge label={detection.label} />
                <time dateTime={detection.created_at} className="block text-sm text-dark-green/80">
                  {formatDate(detection.created_at)}
                </time>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label="Detail deteksi"
        className="m-auto w-[min(48rem,calc(100%-2rem))] rounded-xl bg-card p-5 text-dark-green backdrop:bg-ink/60"
      >
        {selected && (
          <div className="space-y-4">
            <BoxOverlay boxes={selected.boxes}>
              <img
                src={imageUrl(selected.id)}
                alt={`Daun dari deteksi ${selected.id}`}
                className="block max-h-[60vh] max-w-full"
              />
            </BoxOverlay>
            <p className="text-dark-green/80">{formatDate(selected.created_at)}</p>
            <ResultList result={selected} />
            <div className="flex flex-wrap gap-3">
              <Link href={`/diagnosa?id=${selected.id}`} className="btn">Diagnosis dari foto ini</Link>
              {onDelete && step === "idle" && (
                <button onClick={() => setStep("confirm")} className="btn bg-rosy hover:bg-rosy/85">
                  Hapus
                </button>
              )}
            </div>
            {step !== "idle" && (
              <div role="group" aria-label="Konfirmasi hapus" className="notice space-y-3">
                <p>Hapus foto dan hasil deteksi ini? Tindakan ini tidak bisa dibatalkan.</p>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => remove(selected.id)}
                    disabled={step === "deleting"}
                    className="btn bg-rosy hover:bg-rosy/85"
                  >
                    {step === "deleting" ? "Menghapus…" : "Ya, hapus"}
                  </button>
                  <button
                    autoFocus
                    onClick={() => setStep("idle")}
                    disabled={step === "deleting"}
                    className="btn btn-secondary"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
            {error && <p role="alert" className="notice">Gagal menghapus: {error}</p>}
          </div>
        )}
        <form method="dialog" className="mt-5 text-right">
          <button className="btn btn-secondary">Tutup</button>
        </form>
      </dialog>
    </>
  );
}
