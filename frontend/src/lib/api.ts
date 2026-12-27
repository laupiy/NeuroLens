export type Label =
  | "healthy_leaf"
  | "leaf_anomaly"
  | "bercak_nekrotik"
  | "karat_alga"
  | "kutu_putih"
  | "lubang_gigitan"
  | "embun_jelaga";

/** Coordinates are fractions (0-1) of the image size. */
export type Box = {
  label: Label;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/** A null label means no leaf was found in the image. */
export type Result = { label: Label | null; boxes: Box[] };
export type Detection = Result & { id: number; created_at: string };
export type Stats = { total: number; healthy: number; anomaly: number };
export type ModelStatus = { available: boolean; message: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (!response?.ok) {
    // Errors from FastAPI carry a text detail; a proxy failure has no JSON body.
    throw new Error(
      typeof body?.detail === "string" ? body.detail : "Backend tidak dapat dihubungi.",
    );
  }
  return body;
}

export const getModelStatus = () => request<ModelStatus>("/model");
export const getStats = () => request<Stats>("/stats");
export const getHistory = (limit: number, before?: number) =>
  request<Detection[]>(`/detections?limit=${limit}${before ? `&before=${before}` : ""}`);
export const imageUrl = (id: number) => `/api/detections/${id}/image`;

const upload = <T>(image: Blob, save: boolean) => {
  const body = new FormData();
  body.append("file", image, "image.jpg");
  return request<T>(`/detections?save=${save}`, { method: "POST", body });
};
export const detectAndSave = (image: Blob) => upload<Detection>(image, true);
export const detectLive = (image: Blob) => upload<Result>(image, false);

export type Symptom = { code: string; text: string };
export type Diagnosis = {
  detected: string[];
  results: { code: string; name: string; advice: string; cf: number; rules: string[] }[];
};
export const getSymptoms = () => request<Symptom[]>("/symptoms");
export const diagnose = (symptoms: Record<string, number>, detectionId?: number) =>
  request<Diagnosis>("/diagnoses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symptoms, detection_id: detectionId ?? null }),
  });

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
