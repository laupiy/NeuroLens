import PageHeader from "@/components/PageHeader";

export default function AboutPage() {
  return (
    <>
      <PageHeader title="Tentang NeuroLens">
        Aplikasi Computer Vision untuk mendeteksi kondisi daun jambu biji (<i>Psidium guajava</i>).
      </PageHeader>

      <section className="card space-y-2">
        <h2 className="text-xl font-semibold">Tujuan dan fungsi</h2>
        <p>
          NeuroLens membantu mengenali kelainan visual pada daun jambu biji sejak dini. Model
          YOLOv8 menandai letak daun pada gambar, video, atau kamera, menentukan kelasnya, dan
          menampilkan tingkat keyakinannya. Hasilnya tersimpan agar bisa dilihat kembali.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card border-t-4 border-t-moss">
          <h2 className="text-xl font-semibold">Daun sehat</h2>
          <code className="text-sm text-midnight">healthy_leaf</code>
          <p className="mt-2">Daun tanpa kelainan visual.</p>
        </div>
        <div className="card border-t-4 border-t-ochre">
          <h2 className="text-xl font-semibold">Anomali warna</h2>
          <code className="text-sm text-midnight">color_anomaly</code>
          <p className="mt-2">Perubahan warna: bercak, klorosis, dan nekrosis.</p>
        </div>
        <div className="card border-t-4 border-t-rosy">
          <h2 className="text-xl font-semibold">Kerusakan gigitan</h2>
          <code className="text-sm text-midnight">chewing_damage</code>
          <p className="mt-2">Lubang dan tepi daun yang rusak dimakan hama.</p>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="text-xl font-semibold">Batasan</h2>
        <p>
          NeuroLens hanya ditujukan untuk daun jambu biji. Aplikasi ini menunjukkan adanya
          kelainan visual, lalu sistem pakar memperkirakan hama atau penyakitnya. Hasilnya adalah
          perkiraan, bukan pengganti pemeriksaan ahli.
        </p>
      </section>
    </>
  );
}
