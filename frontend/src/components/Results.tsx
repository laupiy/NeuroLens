import type { Box, Label, Result } from "@/lib/api";

const names: Record<Label, string> = { healthy_leaf: "Daun sehat", leaf_anomaly: "Anomali daun",
  bercak_nekrotik: "Bercak nekrotik", karat_alga: "Karat alga", kutu_putih: "Kutu putih", lubang_gigitan: "Lubang gigitan", embun_jelaga: "Embun jelaga",
};
const colors: Record<Label, string> = { healthy_leaf: "bg-moss", leaf_anomaly: "bg-rosy",
  bercak_nekrotik: "bg-rosy", karat_alga: "bg-rosy", kutu_putih: "bg-rosy", lubang_gigitan: "bg-rosy", embun_jelaga: "bg-rosy",
};
const borders: Record<Label, string> = { healthy_leaf: "border-moss", leaf_anomaly: "border-rosy",
  bercak_nekrotik: "border-rosy", karat_alga: "border-rosy", kutu_putih: "border-rosy", lubang_gigitan: "border-rosy", embun_jelaga: "border-rosy",
};

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

export function LabelBadge({ label }: { label: Label | null }) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-semibold text-ink ${label ? colors[label] : "bg-line"}`}
    >
      {label ? names[label] : "Tidak ada daun"}
    </span>
  );
}

/** Draws boxes over an <img> or <video>, which must fill the wrapper. */
export function BoxOverlay({ boxes, children }: { boxes: Box[]; children: React.ReactNode }) {
  return (
    <div className="relative mx-auto w-fit overflow-hidden rounded-lg">
      {children}
      {boxes.map((box, i) => (
        <div
          key={i}
          className={`pointer-events-none absolute border-3 ${borders[box.label]}`}
          style={{
            left: percent(box.x1),
            top: percent(box.y1),
            width: percent(box.x2 - box.x1),
            height: percent(box.y2 - box.y1),
          }}
        >
          <span
            className={`absolute top-0 left-0 px-1.5 text-xs font-semibold whitespace-nowrap text-ink ${colors[box.label]}`}
          >
            {box.label} {percent(box.confidence)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ResultList({ result }: { result: Result }) {
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-3 text-lg font-semibold">
        Hasil: <LabelBadge label={result.label} />
      </p>
      {!result.label && <p>Coba foto lebih dekat, terang, dan fokus pada satu daun.</p>}
      {result.boxes.length > 0 && (
        <table className="w-full text-left">
          <thead className="text-sm text-dark-green/80">
            <tr>
              <th className="py-2 font-medium">Kelas</th>
              <th className="py-2 text-right font-medium">Confidence</th>
            </tr>
          </thead>
          <tbody>
            {result.boxes.map((box, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-2">
                  {names[box.label]} <code className="text-sm text-midnight">{box.label}</code>
                </td>
                <td className="w-2/5 py-2 text-right tabular-nums">
                  {percent(box.confidence)}
                  <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line">
                    <span
                      className={`block h-full ${colors[box.label]}`}
                      style={{ width: percent(box.confidence) }}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
