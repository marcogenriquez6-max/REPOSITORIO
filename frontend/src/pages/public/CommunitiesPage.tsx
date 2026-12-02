import type { ReactNode } from 'react';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, FolderOpen, Plus, Search, X } from 'lucide-react';
import { catalogApi } from '../../api/services';
import { getErrorMessage } from '../../api/errors';
import { useAuth } from '../../context/AuthContext';
import EmptyState from '../../components/ui/EmptyState';
import Alert from '../../components/ui/Alert';
import { Skeleton } from '../../components/ui/Skeleton';

export default function CommunitiesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [error, setError] = useState('');
  const {
    data: communities = [],
    isLoading,
    isError: communitiesError,
    error: communitiesQueryError,
    refetch: refetchCommunities,
  } = useQuery({
    queryKey: ['communities', 'hierarchy'],
    queryFn: () => catalogApi.communities({ includeParents: true }),
  });
  const {
    data: collections = [],
    isError: collectionsError,
    error: collectionsQueryError,
    refetch: refetchCollections,
  } = useQuery({ queryKey: ['collections'], queryFn: () => catalogApi.collections() });

  const createCollection = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await catalogApi.createCollection({ name: name.trim(), communityId });
      setName('');
      setCommunityId('');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    } catch {
      setError('No se pudo crear la colección.');
    }
  };
  const roots = communities.filter((community) => !community.parentId);

  return (
    <main className="page-shell">
      <div className="page-hero editorial-page-hero mb-7">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-cover bg-center opacity-[0.18]"
          style={{ backgroundImage: 'url(/unior-hero-poster.webp)' }}
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white via-white/80 to-transparent" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-10 -top-10 h-48 w-48 rounded-full bg-brand-400/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-8 right-10 h-36 w-36 rounded-full bg-unior-700/15 blur-2xl" aria-hidden="true" />
        <div className="relative grid gap-7 lg:grid-cols-[1fr_.72fr] lg:items-end">
          <div>
            <p className="eyebrow">Organización académica</p>
            <h1 className="mt-2 page-title">Carreras y colecciones</h1>
            <p className="page-subtitle">Explore las carreras y colecciones del repositorio institucional.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <SummaryStat icon={<Building2 className="h-4 w-4" />} value={communitiesError ? '—' : roots.length} label="Carreras" />
            <SummaryStat icon={<FolderOpen className="h-4 w-4" />} value={collectionsError ? '—' : collections.length} label="Colecciones" />
          </div>
          {user?.role === 'ADMIN' && (
            <button type="button" onClick={() => setModalOpen(true)} className="btn-primary mt-2 inline-flex w-fit items-center gap-2">
              <Plus className="h-4 w-4" aria-hidden="true" /> Nueva colección
            </button>
          )}
        </div>
      </div>

      {communitiesError && (
        <div className="mb-5">
          <Alert tone="error" title="No se pudieron cargar las carreras">
            <p>{getErrorMessage(communitiesQueryError)}</p>
            <button type="button" onClick={() => { void refetchCommunities(); }} className="btn-secondary mt-2 !px-3 !py-1.5 text-xs">
              Reintentar
            </button>
          </Alert>
        </div>
      )}

      {collectionsError && (
        <div className="mb-5">
          <Alert tone="error" title="No se pudieron cargar las colecciones">
            <p>{getErrorMessage(collectionsQueryError)}</p>
            <button type="button" onClick={() => { void refetchCollections(); }} className="btn-secondary mt-2 !px-3 !py-1.5 text-xs">
              Reintentar
            </button>
          </Alert>
        </div>
      )}

      {isLoading && (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="card space-y-4 p-6">
              <Skeleton className="h-6 w-1/3" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && !communitiesError && roots.length === 0 && (
        <EmptyState
          icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
          title="Aún no hay carreras registradas"
          description="Las carreras y colecciones se mostrarán aquí cuando estén disponibles."
        />
      )}

      <div className="space-y-5">
        {roots.map((community) => {
          const descendantIds = getCommunityBranchIds(community.id, communities);
          const communityCollections = collections.filter((collection) => descendantIds.includes(collection.communityId ?? ''));

          return (
            <section key={community.id} className="community-card card overflow-hidden">
              <div className="surface-hero relative overflow-hidden px-5 py-6 text-white sm:px-7">
                <div
                  className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20"
                  style={{ backgroundImage: 'url(/unior-hero-poster.webp)' }}
                  aria-hidden="true"
                />
                <div className="grid-lines absolute inset-0" aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-brand-300 backdrop-blur-sm">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-2xl font-semibold leading-tight text-white">{community.name}</h2>
                      <p className="mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-unior-200/60">
                        {community._count?.collections ?? communityCollections.length} colecciones
                      </p>
                      {community.shortDescription && <p className="mt-2 max-w-2xl text-sm leading-6 text-unior-100/65">{community.shortDescription}</p>}
                    </div>
                  </div>
                  <Link to={`/search?communityId=${community.id}`} className="btn border border-white/15 bg-white/10 px-4 py-2 text-xs text-white backdrop-blur-sm hover:bg-white/20">
                    <Search className="h-3.5 w-3.5" aria-hidden="true" /> Buscar aquí
                  </Link>
                </div>
              </div>

              <div className="p-5 sm:p-7">
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-soft/45">Colecciones</h3>
                  {collectionsError ? null : communityCollections.length > 0 ? (
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {communityCollections.map((collection) => (
                        <Link
                          key={collection.id}
                          to={`/search?collectionId=${collection.id}`}
                          className="group flex items-start gap-3 rounded-xl border border-unior-900/10 bg-white/60 p-3.5 transition hover:border-brand-400/40 hover:bg-white hover:shadow-card hover:-translate-y-0.5"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-300/20 text-brand-600">
                            <FolderOpen className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="block min-w-0">
                            <span className="block text-sm font-bold text-unior-950 group-hover:text-unior-700">{collection.name}</span>
                            {collection.community?.name && collection.community.id !== community.id && (
                              <span className="mt-1 block truncate text-[10px] font-medium text-ink-soft/45">{collection.community.name}</span>
                            )}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-ink-soft/50">Sin colecciones registradas.</p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-7 grid gap-4 sm:grid-cols-2">
        <a
          href="https://www.unior.edu.bo/noticias"
          target="_blank"
          rel="noreferrer"
          className="community-card group relative flex min-h-48 items-end overflow-hidden rounded-3xl bg-unior-950 text-white transition duration-300 hover:-translate-y-1 hover:shadow-card-xl"
          style={{ backgroundImage: 'url(/unior-noticias.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          <span className="absolute inset-0 bg-gradient-to-t from-unior-950/95 via-unior-950/45 to-transparent" aria-hidden="true" />
          <span className="relative w-full p-6">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold-300">Vida UNIOR</span>
            <span className="mt-2 block font-display text-xl font-semibold">Actualidad universitaria</span>
            <span className="mt-1 flex items-center gap-1.5 text-sm text-unior-100/75">
              Noticias oficiales <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </span>
          </span>
        </a>
        <a
          href="https://www.unior.edu.bo/eventos"
          target="_blank"
          rel="noreferrer"
          className="community-card group relative flex min-h-48 items-end overflow-hidden rounded-3xl bg-unior-950 text-white transition duration-300 hover:-translate-y-1 hover:shadow-card-xl"
          style={{ backgroundImage: 'url(/unior-eventos.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          <span className="absolute inset-0 bg-gradient-to-t from-unior-950/95 via-unior-950/45 to-transparent" aria-hidden="true" />
          <span className="relative w-full p-6">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold-300">Agenda UNIOR</span>
            <span className="mt-2 block font-display text-xl font-semibold">Eventos y actividades</span>
            <span className="mt-1 flex items-center gap-1.5 text-sm text-unior-100/75">
              Calendario oficial <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </span>
          </span>
        </a>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-unior-950/50 p-4">
          <form onSubmit={createCollection} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-unior-950">Nueva colección</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Nombre
              <input value={name} onChange={(event) => setName(event.target.value)} required className="input mt-2" placeholder="Nombre de la colección" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Carrera
              <select value={communityId} onChange={(event) => setCommunityId(event.target.value)} required className="input mt-2">
                <option value="">Seleccione una carrera…</option>
                {communities.map((community) => <option key={community.id} value={community.id}>{community.name}</option>)}
              </select>
            </label>
            {error && <p className="text-sm font-semibold text-red-700" role="alert">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
              <button type="submit" className="btn-primary">Crear colección</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function getCommunityBranchIds(rootId: string, communities: Array<{ id: string; parentId?: string | null }>): string[] {
  const ids = [rootId];
  let added = true;
  while (added) {
    added = false;
    for (const community of communities) {
      if (community.parentId && ids.includes(community.parentId) && !ids.includes(community.id)) {
        ids.push(community.id);
        added = true;
      }
    }
  }
  return ids;
}

function SummaryStat({ icon, value, label }: { icon: ReactNode; value: number | string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/70 bg-white/80 p-3.5 shadow-sm backdrop-blur-sm transition hover:border-brand-400/30 hover:bg-white hover:shadow-card">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-200/60 text-brand-600">{icon}</span>
      <p className="mt-2.5 font-display text-2xl font-semibold leading-none text-unior-950">{value}</p>
      <p className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-ink-soft/45">{label}</p>
    </div>
  );
}
