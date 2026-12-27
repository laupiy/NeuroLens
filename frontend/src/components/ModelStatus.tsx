"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage, getModelStatus, type ModelStatus } from "@/lib/api";

/** Null while the status is still loading. */
export function useModelStatus() {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const refresh = useCallback(
    () =>
      getModelStatus()
        .catch((error) => ({ available: false, message: errorMessage(error) }))
        .then(setStatus),
    [],
  );
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { status, refresh };
}

export function ModelBanner({ status, refresh }: ReturnType<typeof useModelStatus>) {
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 ${
        status && !status.available ? "border-rosy bg-rosy/20" : "border-line bg-card"
      }`}
    >
      <span
        aria-hidden
        className={`size-2.5 rounded-full ${!status ? "animate-pulse bg-line" : status.available ? "bg-moss" : "bg-rosy"}`}
      />
      <span className="min-w-0 flex-1 break-words">
        {status ? status.message : "Memeriksa status model…"}
      </span>
      {status && !status.available && (
        <button onClick={refresh} className="cursor-pointer font-semibold text-midnight underline">
          Periksa lagi
        </button>
      )}
    </div>
  );
}
