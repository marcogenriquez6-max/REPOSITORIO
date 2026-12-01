import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Clock3, Eye, FilePlus, FileText, Layers, MessageSquare, Pencil, Plus, Search, type LucideIcon } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import UploadWizard from '../../components/dashboard/UploadWizard';
import EditDepositPanel from '../../components/dashboard/EditDepositPanel';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import StatusBadge from '../../components/ui/StatusBadge';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { catalogApi, itemsApi } from '../../api/services';
import { formatDate, meta, STATUS_DESCRIPTIONS, STATUS_LABELS } from '../../lib/format';
import type { Item, ItemStatus } from '../../types';

type TabValue = 'TODOS' | ItemStatus;

const TABS: Array<{ value: TabValue; label: string }> = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'BORRADOR', label: STATUS_LABELS.BORRADOR },
  { value: 'EN_REVISION', label: STATUS_LABELS.EN_REVISION },
  { value: 'OBSERVADO', label: STATUS_LABELS.OBSERVADO },
  { value: 'PUBLICADO', label: STATUS_LABELS.PUBLICADO },
  { value: 'EMBARGADO', label: STATUS_LABELS.EMBARGADO },
];

const STATUS_ACCENTS: Record<ItemStatus, string> = {
  BORRADOR: 'bg-slate-400',
  EN_REVISION: 'bg-gold-500',
  OBSERVADO: 'bg-amber-500',
  PUBLICADO: 'bg-emerald-500',
  EMBARGADO: 'bg-purple-500',
};

export default function MyDepositsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabValue>('TODOS');
  const [query, setQuery] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [sort, setSort] = useState('recent');
  const { data: collections = [] } = useQuery({ queryKey: ['collections'], queryFn: () => catalogApi.collections() });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['my-deposits'],
    queryFn: () => itemsApi.list({ mine: true, limit: 100 }),
  });

  const items = data?.items ?? [];
  const counts = useMemo(() => {
    const result: Record<string, number> = { TODOS: items.length };
    items.forEach((item) => { result[item.status] = (result[item.status] ?? 0) + 1; });
    return result;
  }, [items]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (tab !== 'TODOS' && item.status !== tab) return false;
      if (collectionId && item.collection?.id !== collectionId) return false;
      if (!term) return true;
      return meta(item, 'title').toLowerCase().includes(term) ||
        (item.collection?.name ?? '').toLowerCase().includes(term);
    });
    if (sort === 'title') return [...filtered].sort((a, b) => meta(a, 'title').localeCompare(meta(b, 'title')));
    if (sort === 'status') return [...filtered].sort((a, b) => a.status.localeCompare(b.status));
    return [...filtered].sort((a, b) => new Date(b.updatedAt ?? b.createdAt ?? 0).getTime() - new Date(a.updatedAt ?? a.createdAt ?? 0).getTime());
  }, [items, query, tab, collectionId, sort]);

  const openDeposit = () => {
    setWizardOpen(true);
    setEditingId(null);
  };

  const handleDone = (message: string) => {
    setWizardOpen(false);
    setEditingId(null);
    notify(message, 'success');
    queryClient.invalidateQueries({ queryKey: ['my-deposits'] });
  };
  const formOpen = wizardOpen || Boolean(editingId);

  return (
    <div className="page-shell mx-auto box-border w-full max-w-7xl flex min-w-0 flex-col gap-6 md:flex-row">
      <Sidebar />
      <main className="min-w-0 w-full flex-1 space-y-5">
        {!formOpen && (
        <>
          <header className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#4A1214] via-[#64141A] to-[#8A1424] px-5 py-5 text-white shadow-[0_12px_30px_-18px_rgba(74,18,20,.75)] sm:px-7 sm:py-6">
            <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-2 -top-8 h-44 w-44 rounded-full border border-white/[0.06]" aria-hidden="true" />
            <BookOpen className="pointer-events-none absolute -bottom-8 right-7 h-36 w-36 -rotate-6 text-white/[0.08] sm:right-14" aria-hidden="true" />
            <div className="relative flex items-center gap-4">
              <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 sm:flex">
                <FilePlus className="h-8 w-8 text-white" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/75">Área del depositante</p>
                <h1 className="mt-1 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">Mis depósitos</h1>
                <p className="mt-1 max-w-2xl text-sm leading-5 text-white/80">Gestione sus documentos, corrija observaciones y siga el estado de la revisión.</p>
              </div>
            </div>
          </header>

          <section className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]" aria-label="Resumen de depósitos">
            <MiniStat value={counts.TODOS ?? 0} label="Depósitos" icon={Layers} tone="wine" />
            <MiniStat value={(counts.EN_REVISION ?? 0) + (counts.OBSERVADO ?? 0)} label="En proceso" icon={Clock3} tone="gold" />
            <MiniStat value={counts.PUBLICADO ?? 0} label="Publicados" icon={CheckCircle2} tone="green" />
            <div className="flex items-center">
              <button type="button" onClick={openDeposit} className="btn-primary w-full shrink-0 shadow-sm sm:w-auto">
                <Plus className="h-4 w-4" aria-hidden="true" /> Nuevo depósito <span className="hidden xl:inline">→</span>
              </button>
            </div>
          </section>
        </>
        )}

        {formOpen && (
          <button
            type="button"
            onClick={() => { setWizardOpen(false); setEditingId(null); }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E8E2D9] bg-white px-4 py-2.5 text-sm font-bold text-[#4A1214] shadow-sm transition hover:border-[#C87D32] hover:bg-[#FAF7F2]"
          >
            <span aria-hidden="true">←</span> Volver a mis depósitos
          </button>
        )}

        {wizardOpen && (
          <UploadWizard
            onDone={handleDone}
          />
        )}

        {editingId && (
          <EditDepositPanel
            itemId={editingId}
            onClose={() => setEditingId(null)}
            onDone={handleDone}
          />
        )}

        {!formOpen && (
        <>
        <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[#E8E2D9] bg-white p-2.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Filtrar depósitos por estado">
            {TABS.map((current) => {
              const active = tab === current.value;
              const count = counts[current.value] ?? 0;
              return (
                <button
                  key={current.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(current.value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    active ? 'bg-unior-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-unior-950'
                  }`}
                >
                  {current.label}
                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${active ? 'bg-white/15 text-white' : 'bg-unior-900/5 text-ink-soft/50'}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative block sm:w-56">
              <span className="sr-only">Buscar en mis depósitos</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/35" aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por título o colección…" className="input py-2 pl-9 text-xs" />
            </label>
            <label className="block sm:w-52">
              <span className="sr-only">Filtrar por colección</span>
              <select value={collectionId} onChange={(event) => setCollectionId(event.target.value)} className="input py-2 text-xs">
                <option value="">Todas las colecciones</option>
                {collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
              </select>
            </label>
            <label className="block sm:w-44">
              <span className="sr-only">Ordenar depósitos</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)} className="input py-2 text-xs">
                <option value="recent">Más recientes</option>
                <option value="title">Por título</option>
                <option value="status">Por estado</option>
              </select>
            </label>
          </div>
        </div>

        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => <CardSkeleton key={index} />)}
          </div>
        )}

        {isError && <Alert tone="error" title="No se pudieron cargar sus depósitos">Verifique la conexión e intente nuevamente.</Alert>}

        {!isLoading && !isError && visible.length === 0 && (
          items.length === 0 ? (
            <div className="relative flex min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#C87D32]/50 bg-gradient-to-br from-white via-white to-[#FAF7F2] px-5 py-10 text-center shadow-sm sm:min-h-[340px]">
              <div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-64 -rotate-12 rounded-[50%] bg-[#C87D32]/[0.06]" aria-hidden="true" />
              <div className="pointer-events-none absolute -bottom-28 -right-10 h-52 w-72 rotate-12 rounded-[50%] bg-[#5E1719]/[0.05]" aria-hidden="true" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-[#5E1719] text-white shadow-lg shadow-[#5E1719]/20 ring-8 ring-[#5E1719]/5">
                <FilePlus className="h-10 w-10" aria-hidden="true" />
              </div>
              <h2 className="relative mt-6 font-display text-xl font-bold text-[#4A1214] sm:text-2xl">Aún no tiene depósitos</h2>
              <p className="relative mt-2 max-w-md text-sm leading-6 text-[#6B7280]">Cargue su tesis, proyecto o trabajo académico para iniciar el proceso de revisión.</p>
              <button type="button" onClick={openDeposit} className="btn-primary relative mt-5">
                <Plus className="h-4 w-4" aria-hidden="true" /> Crear mi primer depósito
              </button>
            </div>
          ) : (
            <EmptyState
              icon={<FileText className="h-6 w-6" aria-hidden="true" />}
              title="No hay depósitos con este criterio"
              description="Cambie el estado seleccionado o limpie la búsqueda para ver todos sus documentos."
              action={<button type="button" onClick={() => { setTab('TODOS'); setQuery(''); setCollectionId(''); setSort('recent'); }} className="btn-secondary">Ver todos mis depósitos</button>}
            />
          )
        )}

        {!isLoading && visible.length > 0 && (
          <div className="stagger-fade space-y-3">
            {visible.map((item) => (
              <DepositCard
                key={item.id}
                item={item}
                onEdit={() => { setEditingId(item.id); setWizardOpen(false); }}
              />
            ))}
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );
}

function MiniStat({ value, label, icon: Icon, tone }: { value: number; label: string; icon: LucideIcon; tone: 'wine' | 'gold' | 'green' }) {
  const styles = {
    wine: 'bg-[#5E1719]/[0.04] text-[#5E1719] ring-[#5E1719]/10',
    gold: 'bg-[#C87D32]/[0.08] text-[#A65F16] ring-[#C87D32]/15',
    green: 'bg-emerald-700/[0.06] text-emerald-700 ring-emerald-700/10',
  }[tone];
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-2xl border border-white bg-white px-4 py-3 shadow-sm ring-1 ${styles}`}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-current/10">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-2xl font-bold leading-none text-[#251719]">{value}</p>
        <p className="mt-1 truncate text-xs font-semibold text-[#6B7280]">{label}</p>
      </div>
    </div>
  );
}

function DepositCard({ item, onEdit }: { item: Item; onEdit: () => void }) {
  const title = meta(item, 'title') || 'Documento sin título';
  const editable = item.status === 'BORRADOR' || item.status === 'OBSERVADO';
  const observations = item._count?.observations ?? 0;

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5
      shadow-[0_1px_3px_rgba(6,22,47,.05),0_6px_20px_-10px_rgba(6,22,47,.1)]
      transition-all duration-200 hover:border-slate-300 hover:shadow-[0_4px_16px_-4px_rgba(6,22,47,.14)]">
      {/* Barra lateral de estado */}
      <span className={`absolute inset-y-0 left-0 w-[3px] rounded-l-2xl transition-all duration-200 group-hover:w-1 ${STATUS_ACCENTS[item.status]}`} aria-hidden="true" />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} />
            <span className="text-[10px] font-semibold text-ink-soft/40">
              Actualizado el {formatDate(item.updatedAt ?? item.createdAt)}
            </span>
            {observations > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/60 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                <MessageSquare className="h-3 w-3" aria-hidden="true" /> {observations} observaciones
              </span>
            )}
          </div>
          <h3 className="mt-2.5 font-sans text-[15px] font-bold leading-snug text-unior-950 transition-colors duration-200 group-hover:text-unior-700">
            {title}
          </h3>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-soft/35">
            {item.collection?.community?.name ?? 'Comunidad'} / {item.collection?.name ?? 'Colección'}
          </p>
          <p className="mt-2.5 max-w-2xl text-xs leading-5 text-ink-soft/55">{STATUS_DESCRIPTIONS[item.status]}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 md:justify-end">
          <Link to={`/items/${item.id}`} className="btn-secondary px-4 py-2 text-xs">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Ver
          </Link>
          {editable && (
            <button type="button" onClick={onEdit} className="btn-primary px-4 py-2 text-xs shadow-sm">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {item.status === 'OBSERVADO' ? 'Corregir y reenviar' : 'Editar y enviar'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
