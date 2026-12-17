/**
 * Punto de entrada del worker de colas sobre PostgreSQL (pg-boss).
 * Procesará recordatorios, expiraciones de reservas y webhooks entrantes.
 */
async function startWorker(): Promise<void> {
  const databaseUrl = process.env["DATABASE_URL"];

  if (!databaseUrl) {
    console.warn("[worker] DATABASE_URL no definida; worker en espera de configuración.");
    return;
  }

  console.info("[worker] Esqueleto listo para inicializar colas pg-boss sobre PostgreSQL.");
}

startWorker().catch((error: unknown) => {
  console.error("[worker] Error fatal al iniciar:", error);
  process.exit(1);
});
