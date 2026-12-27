"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { imageUrl, type Detection } from "@/lib/api";
import { BoxOverlay, LabelBadge, ResultList } from "./Results";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

/* Images come from the local backend, so next/image optimisation adds nothing here. */
/* eslint-disable @next/next/no-img-element */
export default function HistoryGrid({ detections }: { detections: Detection[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Detection | null>(null);

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {detections.map((detection) => (
          <li key={detection.id}>
            <button
              onClick={() => {
                setSelected(detection);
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
            <Link href={`/diagnosa?id=${selected.id}`} className="btn">Diagnosis dari foto ini</Link>
          </div>
        )}
        <form method="dialog" className="mt-5 text-right">
          <button className="btn btn-secondary">Tutup</button>
        </form>
      </dialog>
    </>
  );
}
