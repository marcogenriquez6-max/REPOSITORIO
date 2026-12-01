import type { ReactNode } from 'react';
import { BookOpen, type LucideIcon } from 'lucide-react';

interface Props {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  children?: ReactNode;
}

export default function DashboardHero({ eyebrow, title, description, icon: Icon, children }: Props) {
  return (
    <header className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#4A1214] via-[#64141A] to-[#8A1424] px-5 py-5 text-white shadow-[0_12px_30px_-18px_rgba(74,18,20,.75)] sm:px-7 sm:py-6">
      <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-2 -top-8 h-44 w-44 rounded-full border border-white/[0.06]" aria-hidden="true" />
      <BookOpen className="pointer-events-none absolute -bottom-8 right-7 h-36 w-36 -rotate-6 text-white/[0.08] sm:right-14" aria-hidden="true" />
      <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 sm:flex">
            <Icon className="h-8 w-8 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/75">{eyebrow}</p>
            <h1 className="mt-1 break-words font-display text-2xl font-bold leading-tight text-white [overflow-wrap:anywhere] sm:text-3xl">{title}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-white/80">{description}</p>
          </div>
        </div>
        {children && <div className="relative min-w-0 max-w-full">{children}</div>}
      </div>
    </header>
  );
}
