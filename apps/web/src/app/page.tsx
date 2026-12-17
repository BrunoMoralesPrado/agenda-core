export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12">
      <section className="rounded-2xl border border-slate-200 bg-surface p-6 shadow-sm sm:p-8">
        <p className="text-sm font-medium text-accent">Agenda Core</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-primary sm:text-3xl">
          Aparta tu cita o clase sin vueltas
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Abre el enlace de tu estudio o consultorio para ver los horarios
          libres en tiempo real y confirmar tu lugar desde el celular.
        </p>
      </section>
    </main>
  );
}
