"use client";

import { useState } from "react";
import { ModelBanner, useModelStatus } from "@/components/ModelStatus";
import PageHeader from "@/components/PageHeader";
import { BoxOverlay, ResultList } from "@/components/Results";
import { detectAndSave, errorMessage, type Detection } from "@/lib/api";

export default function DetectPage() {
  const model = useModelStatus();
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [result, setResult] = useState<Detection | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function choose(file: File | undefined) {
    if (!file) return;
    if (image) URL.revokeObjectURL(image.url);
    setImage({ file, url: URL.createObjectURL(file) });
    setResult(null);
    setError("");
  }

  async function detect() {
    if (!image) return;
    setBusy(true);
    setError("");
    try {
      setResult(await detectAndSave(image.file));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Deteksi Daun">
        Unggah foto daun jambu biji. Hasil deteksi otomatis tersimpan di riwayat.
      </PageHeader>
      <ModelBanner {...model} />

      <section className="card space-y-5">
        <label className="block">
          <span className="mb-2 block font-semibold">Gambar daun (JPG, PNG, atau WebP, maks. 10 MB)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => choose(e.target.files?.[0])}
            className="w-full rounded-lg border border-dashed border-moss bg-beige/50 p-4 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-midnight file:px-4 file:py-2 file:font-semibold file:text-beige"
          />
        </label>

        {image && (
          <>
            <BoxOverlay boxes={result?.boxes ?? []}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
              <img src={image.url} alt="Gambar yang dipilih" className="block max-h-[65vh] max-w-full" />
            </BoxOverlay>
            {!result && (
              <button onClick={detect} disabled={busy || !model.status?.available} className="btn">
                {busy ? "Mendeteksi…" : "Deteksi daun"}
              </button>
            )}
          </>
        )}
        <div aria-live="polite">
          {error && <p className="rounded-lg bg-rosy/20 p-3">{error}</p>}
          {result && <ResultList result={result} />}
        </div>
      </section>
    </>
  );
}
