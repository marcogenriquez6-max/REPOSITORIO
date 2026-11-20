import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-unior-900/10 bg-gradient-to-b from-paper-100 to-paper-50">
      <span className="footer-wordmark pointer-events-none absolute -bottom-10 right-2 hidden lg:block" aria-hidden="true">UNIOR</span>

      <div className="page-shell-wide relative grid gap-10 py-12 md:grid-cols-[1.4fr_0.7fr_0.9fr] md:py-16">
        <div>
          <Link to="/" className="inline-flex items-center" aria-label="Ir al inicio del Repositorio UNIOR">
            <img src="/unior-logo-dark.png" alt="Universidad Privada de Oruro" width={400} height={177} className="h-12 w-auto object-contain" />
          </Link>
          <p className="mt-5 max-w-md font-display text-xl font-semibold leading-snug text-unior-950">
            El archivo digital que conserva y proyecta la producción académica de UNIOR.
          </p>
          <p className="mt-3 max-w-md text-sm leading-6 text-ink-soft/70">
            Un espacio de acceso abierto para la investigación, la docencia y la memoria institucional.
          </p>
          <div className="mt-5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-brand-400/20 bg-white/70 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink-soft/75 shadow-sm backdrop-blur-sm">
            <span>Preservación</span>
            <span className="text-brand-400">·</span>
            <span>Acceso abierto</span>
            <span className="text-brand-400">·</span>
            <span>Dublin Core</span>
          </div>
        </div>

        <div>
          <p className="eyebrow">Explorar</p>
          <ul className="mt-5 space-y-3 text-sm font-semibold text-ink-soft/75">
            <li>
              <Link to="/search" className="group inline-flex items-center gap-1.5 transition-colors hover:text-unior-950">
                Catálogo <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link to="/communities" className="group inline-flex items-center gap-1.5 transition-colors hover:text-unior-950">
                Comunidades <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link to="/login" className="group inline-flex items-center gap-1.5 transition-colors hover:text-unior-950">
                Acceso al sistema <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">Contacto</p>
          <ul className="mt-5 space-y-3.5 text-sm text-ink-soft/75">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />
              <span className="leading-6">
                Av. 6 de Octubre s/n, Oruro, Bolivia
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />
              <a href="mailto:repositorio@unior.edu.bo" className="font-semibold transition-colors hover:text-unior-950">repositorio@unior.edu.bo</a>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />
              <span>+591 5 04 10000</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="page-shell-wide flex flex-col gap-3 py-5 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Universidad Privada de Oruro. Todos los derechos reservados.</p>
          <p className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
            Repositorio institucional UNIOR
            <Building2 className="ml-2 h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
            Oruro, Bolivia
          </p>
        </div>
      </div>
    </footer>
  );
}
