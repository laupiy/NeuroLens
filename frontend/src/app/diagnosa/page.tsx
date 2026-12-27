import DiagnosisForm from "@/components/DiagnosisForm";
import PageHeader from "@/components/PageHeader";

export default async function DiagnosisPage({ searchParams }: PageProps<"/diagnosa">) {
  const id = Number((await searchParams).id) || undefined;
  return (
    <>
      <PageHeader title="Diagnosis">
        Jawab gejala yang kamu lihat. Sistem pakar menelusuri aturan (forward chaining) dan
        menghitung tingkat keyakinannya (certainty factor).
      </PageHeader>
      <DiagnosisForm key={id ?? 0} detectionId={id} />
    </>
  );
}
