import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { SITE_CONFIG } from "@/lib/site-config";

export function LandingFooter() {
  return (
    <footer className="border-t border-subtle bg-surface text-primary">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Columna de identidad y responsable */}
          <div className="md:col-span-5">
            <BrandLogo size="md" />
            <p className="mt-3 max-w-[44ch] text-[0.9375rem] leading-[1.55] text-muted">
              {SITE_CONFIG.tagline}
            </p>

            <dl className="mt-5 flex flex-col gap-1.5 text-[0.875rem] text-muted">
              <div>
                <dt className="inline font-medium text-primary">
                  Responsable:{" "}
                </dt>
                <dd className="inline">{SITE_CONFIG.ownerName}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-primary">
                  Ubicación:{" "}
                </dt>
                <dd className="inline">{SITE_CONFIG.businessLocation}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-primary">Correo: </dt>
                <dd className="inline">
                  <a
                    href={`mailto:${SITE_CONFIG.contactEmail}`}
                    className="underline decoration-strong underline-offset-4 hover:text-accent"
                  >
                    {SITE_CONFIG.contactEmail}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="inline font-medium text-primary">WhatsApp: </dt>
                <dd className="inline">
                  <a
                    href={SITE_CONFIG.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tabular-nums underline decoration-strong underline-offset-4 hover:text-accent"
                  >
                    {SITE_CONFIG.whatsappDisplay}
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          {/* Enlaces de demostración */}
          <div className=" sm:col-span-4 md:col-span-3">
            <h2 className="text-[0.9375rem] font-semibold text-primary">
              Negocios de prueba
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-[0.9375rem] text-muted">
              <li>
                <Link
                  href="/estudio-pulso-fitness"
                  className="hover:text-accent"
                >
                  Estudio Pulso Fitness
                </Link>
              </li>
              <li>
                <Link
                  href="/consultorio-norte-demo"
                  className="hover:text-accent"
                >
                  Consultorio Norte Demo
                </Link>
              </li>
              <li>
                <a
                  href="#ejemplos"
                  className="hover:text-accent"
                >
                  Ver giros compatibles
                </a>
              </li>
            </ul>
          </div>

          {/* Cuenta y plataforma */}
          <div className="sm:col-span-4 md:col-span-2">
            <h2 className="text-[0.9375rem] font-semibold text-primary">
              Tu cuenta
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-[0.9375rem] text-muted">
              <li>
                <Link href="/registro" className="hover:text-accent">
                  Crear cuenta
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-accent">
                  Iniciar sesión
                </Link>
              </li>
              <li>
                <a
                  href={SITE_CONFIG.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-accent"
                >
                  Código en GitHub
                </a>
              </li>
            </ul>
          </div>

          {/* Documentos legales */}
          <div className="sm:col-span-4 md:col-span-2">
            <h2 className="text-[0.9375rem] font-semibold text-primary">
              Privacidad y uso
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-[0.9375rem] text-muted">
              <li>
                <Link href="/privacidad" className="hover:text-accent">
                  Aviso de privacidad
                </Link>
              </li>
              <li>
                <Link href="/terminos" className="hover:text-accent">
                  Términos del servicio
                </Link>
              </li>
              <li>
                <a
                  href={`mailto:${SITE_CONFIG.arcoEmail}`}
                  className="hover:text-accent"
                >
                  Derechos ARCO
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-subtle pt-6 text-[0.8125rem] leading-[1.5] text-muted">
          <p>
            Los negocios de prueba mostrados en este sitio utilizan nombres,
            horarios, tarifas y registros ficticios únicamente con fines de
            demostración.
          </p>
        </div>
      </div>
    </footer>
  );
}
