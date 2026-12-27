"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import ModeNav from "@/components/ModeNav";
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
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Format tidak didukung. Gunakan JPG, PNG, atau WebP.");
      return;
    }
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
      <ModeNav />
      <ModelBanner {...model} />

      <section className="card space-y-5">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) choose(e.dataTransfer.files[0]);
          }}
          className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-moss bg-beige/50 p-8 text-center hover:bg-beige focus-within:outline-2 focus-within:outline-midnight"
        >
          <Icon name="leaf" />
          <span className="font-semibold">
            {image ? "Ganti gambar daun" : "Pilih atau seret foto daun ke sini"}
          </span>
          <span className="text-sm">JPG, PNG, atau WebP, maks. 10 MB</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="sr-only"
          />
        </label>

        {image && (
          <>
            <BoxOverlay boxes={result?.boxes ?? []}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
              <img src={image.url} alt="Gambar yang dipilih" className="block max-h-[65vh] max-w-full" />
              {busy && <span aria-hidden className="scan" />}
            </BoxOverlay>
            {!result && (
              <button onClick={detect} disabled={busy || !model.status?.available} className="btn">
                {busy ? "Mendeteksi…" : "Deteksi daun"}
              </button>
            )}
          </>
        )}
        <div aria-live="polite">
          {error && <p className="notice">{error}</p>}
          {result && (
            <div className="space-y-4">
              <ResultList result={result} />
              <Link href={`/diagnosa?id=${result.id}`} className="btn">Lanjutkan ke diagnosis</Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
