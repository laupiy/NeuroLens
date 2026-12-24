"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HistoryGrid from "@/components/HistoryGrid";
import Icon from "@/components/Icon";
import { ModelBanner, useModelStatus } from "@/components/ModelStatus";
import PageHeader from "@/components/PageHeader";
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

  const cards = [
    { title: "Total deteksi", value: data?.stats.total, accent: "border-t-midnight" },
    { title: "Daun sehat", value: data?.stats.healthy, accent: "border-t-moss" },
    { title: "Daun anomali", value: data?.stats.anomaly, accent: "border-t-rosy" },
  ];

  return (
    <>
      <PageHeader title="Dashboard">
        NeuroLens mengenali kondisi daun jambu biji (<i>Psidium guajava</i>) dari gambar dan
        kamera, lalu menandai daun yang sehat dan yang memiliki anomali.
      </PageHeader>
      <ModelBanner {...model} />
      {error && <p role="alert">Statistik gagal dimuat: {error}</p>}

      <dl className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ title, value, accent }) => (
          <div key={title} className={`card border-t-4 ${accent}`}>
            <dt className="text-dark-green/80">{title}</dt>
            <dd className="mt-1 text-4xl font-semibold tabular-nums">{value ?? "–"}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
        <Link href="/deteksi" className="btn">
          <Icon name="leaf" /> Deteksi gambar
        </Link>
        <Link href="/kamera" className="btn btn-secondary">
          <Icon name="camera" /> Buka kamera
        </Link>
      </div>

      {data && data.recent.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Deteksi terbaru</h2>
          <HistoryGrid detections={data.recent} />
        </section>
      )}
    </>
  );
}
