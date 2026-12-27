"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import HistoryGrid from "@/components/HistoryGrid";
import PageHeader from "@/components/PageHeader";
import { deleteDetection, errorMessage, getHistory, type Detection } from "@/lib/api";

const PAGE_SIZE = 12;

export default function HistoryPage() {
  const [detections, setDetections] = useState<Detection[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    (before?: number) =>
      getHistory(PAGE_SIZE, before)
        .then((page) => {
          setDetections((current) => (before && current ? [...current, ...page] : page));
          setHasMore(page.length === PAGE_SIZE);
          setError("");
        })
        .catch((e) => setError(errorMessage(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    setLoading(true);
    await load(detections?.at(-1)?.id);
    setLoading(false);
  }

  async function remove(id: number) {
    await deleteDetection(id);
    setDetections((current) => current && current.filter((detection) => detection.id !== id));
  }

  return (
    <>
      <PageHeader title="Riwayat">
        Semua hasil deteksi yang tersimpan. Pilih gambar untuk melihat detail atau menghapusnya.
      </PageHeader>
      {error && (
        <p role="alert" className="rounded-lg bg-rosy/20 p-3">
          Riwayat gagal dimuat: {error}
        </p>
      )}
      {!detections && !error && <p>Memuat riwayat…</p>}
      {detections?.length === 0 && !hasMore && (
        <div className="card space-y-4">
          <p>Belum ada hasil deteksi.</p>
          <Link href="/deteksi" className="btn">
            Deteksi gambar
          </Link>
        </div>
      )}
      {detections && <HistoryGrid detections={detections} onDelete={remove} />}
      {hasMore && (
        <button onClick={loadMore} disabled={loading} className="btn btn-secondary">
          {loading ? "Memuat…" : "Muat lebih banyak"}
        </button>
      )}
    </>
  );
}
