export default function PageHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header>
      <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
      <p className="mt-1 max-w-2xl text-dark-green/80">{children}</p>
    </header>
  );
}
