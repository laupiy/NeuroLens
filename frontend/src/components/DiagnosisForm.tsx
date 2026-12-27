"use client";

import { useEffect, useState } from "react";
import { diagnose, errorMessage, getSymptoms, imageUrl, type Diagnosis, type Symptom } from "@/lib/api";

const choices = [
  { value: 0, label: "Tidak ada" },
  { value: 0.4, label: "Mungkin" },
  { value: 0.8, label: "Yakin" },
  { value: 1, label: "Sangat yakin" },
];

export default function DiagnosisForm({ detectionId }: { detectionId?: number }) {
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSymptoms().then(setSymptoms).catch((e) => setError(errorMessage(e)));
  }, []);

  async function run() {
    setBusy(true);
    setError("");
    const chosen = Object.fromEntries(Object.entries(answers).filter(([, v]) => v > 0));
    try {
      setDiagnosis(await diagnose(chosen, detectionId));
    } catch (e) {
      setDiagnosis(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card space-y-4">
        {detectionId && (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by the local backend */}
            <img src={imageUrl(detectionId)} alt="Foto yang dideteksi" className="w-24 rounded-lg" />
            <p>Gejala yang ditemukan YOLOv8 pada foto ini ikut dihitung otomatis.</p>
          </div>
        )}
        {symptoms.map(({ code, text }) => (
          <label key={code} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <span>{code}. {text}</span>
            <select
              value={answers[code] ?? 0}
              disabled={busy}
              onChange={(e) => {
                setAnswers({ ...answers, [code]: Number(e.target.value) });
                setDiagnosis(null);
              }}
              className="rounded-lg border border-moss bg-card px-3 py-2"
            >
              {choices.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        ))}
        <button onClick={run} disabled={busy || symptoms.length === 0} className="btn">
          {busy ? "Menganalisis…" : "Jalankan diagnosis"}
        </button>
        {error && <p role="alert" className="notice">{error}</p>}
      </section>

      {diagnosis && (
        <section aria-live="polite" className="space-y-4">
          <h2 className="text-xl font-semibold">Hasil diagnosis</h2>
          {diagnosis.detected.length > 0 && <p>Terdeteksi dari foto: {diagnosis.detected.join(", ")}</p>}
          {diagnosis.results.length === 0 && (
            <p className="card">Gejala ini belum cukup untuk menarik kesimpulan.</p>
          )}
          {diagnosis.results.map((r) => (
            <article key={r.code} className="card space-y-3">
              <h3 className="text-lg font-semibold">{r.name}</h3>
              <progress value={r.cf} max={1} className="w-full accent-moss" />
              <p>Keyakinan (CF): {(r.cf * 100).toFixed(1)}%</p>
              <p>{r.advice}</p>
              <details>
                <summary className="cursor-pointer font-semibold text-midnight">Aturan yang terpakai</summary>
                <ul className="mt-2 text-sm">
                  {r.rules.map((rule) => <li key={rule}>{rule}</li>)}
                </ul>
              </details>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
