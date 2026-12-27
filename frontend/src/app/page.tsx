"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HistoryGrid from "@/components/HistoryGrid";
import Icon from "@/components/Icon";
import { ModelBanner, useModelStatus } from "@/components/ModelStatus";
import { errorMessage, getHistory, getStats, type Detection, type Stats } from "@/lib/api";

export default function Dashboard() {
  const model = useModelStatus();
  const [data, setData] = useState<{ stats: Stats; recent: Detection[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getStats(), getHistory(4)])
      .then(([stats, recent]) => setData({ stats, recent }))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const { healthy = 0, anomaly = 0 } = data?.stats ?? {};
  const leaves = healthy + anomaly;

  const cards = [
    { title: "Total deteksi", value: data?.stats.total, accent: "border-t-midnight" },
    { title: "Daun sehat", value: data?.stats.healthy, accent: "border-t-moss" },
    { title: "Daun anomali", value: data?.stats.anomaly, accent: "border-t-rosy" },
  ];

  return (
    <>
      <header className="grid items-center gap-6 overflow-hidden rounded-3xl bg-dark-green p-6 text-beige md:grid-cols-[1fr_auto] md:p-10">
        <div>
          <h1 className="text-3xl leading-tight font-semibold tracking-tight md:text-4xl">
            Periksa daun jambu bijimu sejak dini
          </h1>
          <p className="mt-3 max-w-xl leading-relaxed text-beige/80">
            Unggah foto atau video, atau arahkan kamera. NeuroLens menandai daun <i>Psidium guajava</i> yang
            sehat dan yang menunjukkan anomali.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/deteksi" className="btn focus-visible:outline-beige">
              <Icon name="leaf" /> Deteksi gambar
            </Link>
            <Link href="/deteksi/video" className="btn bg-beige hover:bg-beige/90 focus-visible:outline-beige">
              <Icon name="video" /> Deteksi video
            </Link>
            <Link href="/kamera" className="btn bg-beige hover:bg-beige/90 focus-visible:outline-beige">
              <Icon name="camera" /> Buka kamera
            </Link>
          </div>
        </div>
        <svg viewBox="0 0 200 200" className="hidden w-52 md:block" aria-hidden>
          <path d="M100 25C160 60 160 140 100 175C40 140 40 60 100 25Z" fill="#839958" />
          <path d="M100 45V188M100 85l28-20M100 115l-30-22M100 140l26-18" stroke="#f7f4d5" strokeWidth="3" fill="none" />
          <circle cx="122" cy="101" r="9" fill="#d3968c" />
          <path d="M105 90V83h9M130 83h9v7M139 112v8h-9M114 120h-9v-8" stroke="#d3968c" strokeWidth="3" fill="none" />
          <path d="M20 45V20h25M155 20h25v25M180 155v25h-25M45 180H20v-25" stroke="#f7f4d5" strokeWidth="3" fill="none" />
        </svg>
      </header>
      <ModelBanner {...model} />
      {error && <p role="alert" className="notice">Statistik gagal dimuat: {error}</p>}

      <dl className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ title, value, accent }) => (
          <div key={title} className={`card border-t-4 ${accent}`}>
            <dt className="text-dark-green/80">{title}</dt>
            <dd className="mt-1 text-4xl font-semibold tabular-nums">{value ?? "–"}</dd>
          </div>
        ))}
      </dl>

      {leaves > 0 && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Perbandingan daun terdeteksi</h2>
          <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-rosy">
            <span className="bg-moss" style={{ width: `${(healthy / leaves) * 100}%` }} />
          </div>
          <p className="text-sm">
            Sehat {Math.round((healthy / leaves) * 100)}%, anomali{" "}
            {100 - Math.round((healthy / leaves) * 100)}%
          </p>
        </section>
      )}

      {data && data.recent.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Deteksi terbaru</h2>
          <HistoryGrid detections={data.recent} />
        </section>
      )}
    </>
  );
}
