export default function PageHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header>
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl leading-relaxed text-dark-green/80">{children}</p>
    </header>
  );
}
