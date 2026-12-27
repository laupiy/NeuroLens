export type LeafClass = "healthy_leaf" | "color_anomaly" | "chewing_damage";
/** Symptom classes the diagnosis page is prepared for; the current model does not produce them. */
export type SymptomClass =
  | "bercak_nekrotik"
  | "karat_alga"
  | "kutu_putih"
  | "lubang_gigitan"
  | "embun_jelaga";
/** leaf_anomaly is the verdict for a whole image, and the box class in history from the old 2-class model. */
export type Label = LeafClass | "leaf_anomaly" | SymptomClass;

/** Coordinates are fractions (0-1) of the image size. */
export type Box = {
  label: Label;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Only from video and webcam: the same object keeps its ID between frames. */
  track_id?: number;
};

/** A null label means no leaf was found in the image. */
export type Result = { label: Label | null; boxes: Box[] };
export type Counts = Partial<Record<Label, number>>;
export type LiveResult = Result & { unique: Counts };
export type Detection = Result & { id: number; created_at: string };
export type Stats = { total: number; healthy: number; anomaly: number };
export type ModelStatus = { available: boolean; message: string };
export type VideoJob = {
  id: string;
  status: "queued" | "processing" | "done" | "error";
  message: string;
  frames: number;
  /** Estimate from the file header; 0 when unknown. */
  total: number;
  stats: {
    unique: Counts;
    detections: Counts;
    frames_with_detections: number;
    duration: number;
    processing_seconds: number;
  } | null;
};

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
export const deleteDetection = (id: number) =>
  request<null>(`/detections/${id}`, { method: "DELETE" });
export const imageUrl = (id: number) => `/api/detections/${id}/image`;

const upload = <T>(path: string, file: Blob, name = "image.jpg") => {
  const body = new FormData();
  body.append("file", file, name);
  return request<T>(path, { method: "POST", body });
};
export const detectAndSave = (image: Blob) => upload<Detection>("/detections?save=true", image);
export const detectLive = (session: string, image: Blob) =>
  upload<LiveResult>(`/live/${session}`, image);
export const uploadVideo = (video: Blob) => upload<VideoJob>("/videos", video, "video.mp4");
export const getVideo = (id: string) => request<VideoJob>(`/videos/${id}`);
export const videoUrl = (id: string) => `/api/videos/${id}/file`;

/** Fire and forget: keepalive lets it finish even when the page is being closed. */
const discard = (path: string) => {
  fetch(`/api${path}`, { method: "DELETE", keepalive: true }).catch(() => {});
};
export const endLive = (session: string) => discard(`/live/${session}`);
export const deleteVideo = (id: string) => discard(`/videos/${id}`);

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
