export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-6 py-16">
      <p className="font-mono text-sm text-muted-chalk">Interactive mystery stage</p>
      <h1 className="mt-4 max-w-3xl font-serif text-5xl leading-tight text-stage-chalk sm:text-6xl">
        Step Theater
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-chalk">
        A structured-state noir theater directed in real time by Step 5. The playbill and live stage
        arrive in the next wave.
      </p>
    </main>
  );
}
