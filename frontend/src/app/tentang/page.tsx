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
          YOLOv8 menandai letak daun pada gambar atau kamera, menentukan kelasnya, dan
          menampilkan tingkat keyakinannya. Hasilnya tersimpan agar bisa dilihat kembali.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card border-t-4 border-t-moss">
          <h2 className="text-xl font-semibold">Daun sehat</h2>
          <code className="text-sm text-midnight">healthy_leaf</code>
          <p className="mt-2">Daun tanpa kelainan visual.</p>
        </div>
        <div className="card border-t-4 border-t-rosy">
          <h2 className="text-xl font-semibold">Anomali daun</h2>
          <code className="text-sm text-midnight">leaf_anomaly</code>
          <p className="mt-2">
            Semua kelainan visual: bercak, klorosis, nekrosis, lubang, kerusakan hama, dan
            perubahan warna.
          </p>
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
