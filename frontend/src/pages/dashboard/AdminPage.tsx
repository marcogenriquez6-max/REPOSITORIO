import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, ClipboardCheck, Download, FileText, Pencil, Search, Trash2, Users, type LucideIcon } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import EditDepositPanel from '../../components/dashboard/EditDepositPanel';
import { adminApi, itemsApi, catalogApi, usersApi, reviewApi } from '../../api/services';
import { getErrorMessage } from '../../api/errors';
import { useToast } from '../../components/ui/Toast';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { formatDate, itemTitle, ROLE_LABELS, STATUS_LABELS } from '../../lib/format';
import type { Item, ItemStatus, User } from '../../types';

const ROLE_BADGES: Record<User['role'], string> = {
  ADMIN: 'badge-navy',
  REVISOR: 'badge-blue',
  DEPOSITANTE: 'badge-slate',
};

export default function AdminPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [itemId, setItemId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionCommunity, setNewCollectionCommunity] = useState('');
  const [newCommunityName, setNewCommunityName] = useState('');
  const [newCommunityParent, setNewCommunityParent] = useState('');
  const [editingCommunityId, setEditingCommunityId] = useState('');
  const [editingCommunityName, setEditingCommunityName] = useState('');
  const [editingCollectionId, setEditingCollectionId] = useState('');
  const [editingCollectionName, setEditingCollectionName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserRole, setNewUserRole] = useState('DEPOSITANTE');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [itemSearch, setItemSearch] = useState('');
  const [itemPage, setItemPage] = useState(1);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const { data: stats, isLoading: statsLoading } = useQuery({ queryKey: ['admin-stats'], queryFn: adminApi.stats });
  const { data: communities = [] } = useQuery({
    queryKey: ['communities', 'admin'],
    queryFn: () => catalogApi.communities({ active: 'all', includeParents: true }),
  });
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['admin-users', userSearch, userPage],
    queryFn: () => adminApi.users({ q: userSearch || undefined, page: userPage, limit: 20 }),
  });
  const { data: reviewerUsers = [] } = useQuery({
    queryKey: ['admin-reviewers'],
    queryFn: async () => {
      const [reviewers, admins] = await Promise.all([
        adminApi.users({ role: 'REVISOR', limit: 100 }),
        adminApi.users({ role: 'ADMIN', limit: 100 }),
      ]);
      return [...reviewers.users, ...admins.users].filter((user) => user.isActive);
    },
  });
  const { data: reviewInbox, isLoading: reviewInboxLoading } = useQuery({
    queryKey: ['admin-reviewable-items', itemSearch],
    queryFn: () => reviewApi.inbox({ q: itemSearch || undefined, limit: 100 }),
  });
  const { data: itemsData, isLoading: itemsLoading } = useQuery({
    queryKey: ['admin-items', itemSearch, itemPage],
    queryFn: () => itemsApi.list({ page: itemPage, limit: 20, q: itemSearch || undefined }),
  });
  const { data: collections = [] } = useQuery({
    queryKey: ['collections', 'admin'],
    queryFn: () => catalogApi.collections(undefined, 'all'),
  });

  const updateUser = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof usersApi.update>[1] }) => usersApi.update(id, data),
    onSuccess: () => {
      notify('Usuario actualizado correctamente.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reviewers'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo actualizar el usuario'), 'error'),
  });

  const removeUser = useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: () => {
      notify('Usuario eliminado.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo eliminar el usuario'), 'error'),
  });

  const removeItem = useMutation({
    mutationFn: (id: string) => itemsApi.remove(id),
    onSuccess: () => {
      notify('Documento eliminado.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-items'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo eliminar el documento'), 'error'),
  });

  const removeCommunity = useMutation({
    mutationFn: (id: string) => catalogApi.deleteCommunity(id),
    onSuccess: () => {
      notify('Comunidad eliminada.', 'success');
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo eliminar la comunidad'), 'error'),
  });

  const removeCollection = useMutation({
    mutationFn: (id: string) => catalogApi.deleteCollection(id),
    onSuccess: () => {
      notify('Colección eliminada.', 'success');
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo eliminar la colección'), 'error'),
  });

  const toggleCommunity = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => catalogApi.updateCommunity(id, { isActive }),
    onSuccess: () => {
      notify('Estado de la comunidad actualizado.', 'success');
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo actualizar la comunidad'), 'error'),
  });

  const toggleCollection = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => catalogApi.updateCollection(id, { isActive }),
    onSuccess: () => {
      notify('Estado de la colección actualizado.', 'success');
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo actualizar la colección'), 'error'),
  });

  const editCommunity = useMutation({
    mutationFn: () => catalogApi.updateCommunity(editingCommunityId, { name: editingCommunityName.trim() }),
    onSuccess: () => {
      notify('Carrera actualizada correctamente.', 'success');
      setEditingCommunityId('');
      setEditingCommunityName('');
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo actualizar la carrera'), 'error'),
  });

  const editCollection = useMutation({
    mutationFn: () => catalogApi.updateCollection(editingCollectionId, { name: editingCollectionName.trim() }),
    onSuccess: () => {
      notify('Colección actualizada correctamente.', 'success');
      setEditingCollectionId('');
      setEditingCollectionName('');
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo actualizar la colección'), 'error'),
  });

  const assign = useMutation({
    mutationFn: () => adminApi.assignReviewer(itemId, reviewerId),
    onSuccess: () => {
      notify('Revisor asignado correctamente. Ya puede acceder al documento desde su bandeja.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-items'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reviewable-items'] });
      queryClient.invalidateQueries({ queryKey: ['review-inbox'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo asignar el revisor'), 'error'),
  });

  const createCollection = useMutation({
    mutationFn: () => catalogApi.createCollection({ name: newCollectionName.trim(), communityId: newCollectionCommunity }),
    onSuccess: () => {
      notify('Colección creada correctamente.', 'success');
      setNewCollectionName('');
      setNewCollectionCommunity('');
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo crear la colección'), 'error'),
  });

  const createCommunity = useMutation({
    mutationFn: () => catalogApi.createCommunity({
      name: newCommunityName.trim(),
      parentId: newCommunityParent || null,
    }),
    onSuccess: () => {
      notify('Comunidad creada correctamente.', 'success');
      setNewCommunityName('');
      setNewCommunityParent('');
      queryClient.invalidateQueries({ queryKey: ['communities'] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo crear la comunidad'), 'error'),
  });

  const createUser = useMutation({
    mutationFn: () => usersApi.create({ email: newUserEmail.trim(), fullName: newUserFullName.trim(), role: newUserRole, password: newUserPassword }),
    onSuccess: () => {
      notify('Usuario creado correctamente.', 'success');
      setNewUserEmail('');
      setNewUserFullName('');
      setNewUserPassword('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (error) => notify(getErrorMessage(error, 'No se pudo crear el usuario'), 'error'),
  });

  const users = usersData?.users ?? [];
  const reviewers = reviewerUsers;
  const reviewableItems = useMemo(() => reviewInbox?.items ?? [], [reviewInbox]);
  const selectedItem = reviewableItems.find((item) => item.id === itemId);

  const count = (status: ItemStatus) => Number(stats?.byStatus[status] ?? 0);
  const total = Object.values(stats?.byStatus ?? {}).reduce((sum, value) => sum + Number(value ?? 0), 0);

  const selectItem = (nextId: string) => {
    setItemId(nextId);
    const item = reviewableItems.find((entry) => entry.id === nextId);
    setReviewerId(item?.assignedReviewer?.id ?? '');
  };

  return (
    <div className="page-shell flex flex-col gap-6 md:flex-row">
      <Sidebar />
      <main className="min-w-0 flex-1 space-y-5">
        <header className="card-premium relative overflow-hidden p-6 sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold-200/35 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Control institucional</p>
              <h1 className="mt-2 page-title">Administración</h1>
              <p className="page-subtitle">Supervise la operación del repositorio y asigne responsables de revisión.</p>
            </div>
            <Link to="/dashboard/review" className="link-arrow">
              Ir a la bandeja <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {editingItemId && (
          <EditDepositPanel
            itemId={editingItemId}
            onClose={() => setEditingItemId(null)}
            onDone={(message) => {
              setEditingItemId(null);
              notify(message, 'success');
              queryClient.invalidateQueries({ queryKey: ['admin-items'] });
            }}
          />
        )}

        {statsLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => <div key={key} className="stat-card h-28 animate-pulse bg-white/40" />)}
          </div>
        ) : (
          <div className="stagger-fade grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard icon={FileText} label="Documentos" value={total} hint={`${count('BORRADOR')} en borrador`} />
            <MetricCard icon={ClipboardCheck} label="Publicados" value={count('PUBLICADO') + count('EMBARGADO')} hint={`${count('EN_REVISION')} en revisión`} />
            <MetricCard icon={Users} label="Usuarios activos" value={Number(stats?.activeUsers ?? 0)} hint={`${reviewers.length} revisores`} />
            <MetricCard icon={Download} label="Descargas" value={Number(stats?.totalDownloads ?? 0)} hint={`${stats?.pendingObservations ?? 0} observaciones pendientes`} />
          </div>
        )}

        <section className="card card-body">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="eyebrow">Asignación</p>
              <h2 className="mt-1.5 section-title">Responsable de revisión</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft/55">Seleccione un documento en revisión y el revisor que lo atenderá.</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/40" aria-hidden="true" />
                <input
                  value={itemSearch}
                  onChange={(event) => { setItemSearch(event.target.value); setItemPage(1); }}
                  className="input py-2 pl-9"
                  placeholder="Buscar documentos…"
                  aria-label="Buscar documentos"
                />
              </label>
              <span className="chip">{reviewableItems.length} pendientes</span>
            </div>
          </div>

          {reviewInboxLoading ? (
            <TableSkeleton rows={2} />
          ) : reviewableItems.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-unior-900/15 bg-paper-50/60 p-5 text-sm text-ink-soft/55">
              No hay documentos pendientes de asignación en este momento.
            </p>
          ) : (
            <>
              <div className="grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
                <label className="block">
                  <span className="label">Documento</span>
                  <select value={itemId} onChange={(event) => selectItem(event.target.value)} className="input mt-2">
                    <option value="">Seleccione un documento…</option>
                    {reviewableItems.map((item) => <ItemOption key={item.id} item={item} />)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Revisor</span>
                  <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} className="input mt-2">
                    <option value="">Seleccione un revisor…</option>
                    {reviewers.map((user) => (
                      <option key={user.id} value={user.id}>{user.fullName} · {ROLE_LABELS[user.role]}</option>
                    ))}
                  </select>
                </label>
                <button
                  onClick={() => assign.mutate()}
                  disabled={!itemId || !reviewerId || assign.isPending}
                  className="btn-primary"
                >
                  {assign.isPending ? 'Asignando…' : 'Asignar revisor'}
                </button>
              </div>

              {selectedItem && (
                <div className="mt-4 rounded-2xl border border-brand-500/20 bg-brand-300/10 px-4 py-3 text-xs leading-5 text-ink-soft/65">
                  <span className="font-bold text-unior-950">{itemTitle(selectedItem)}</span>
                  <span className="mx-1.5 text-unior-900/20">·</span>{STATUS_LABELS[selectedItem.status]}
                  <span className="mx-1.5 text-unior-900/20">·</span>Asignado actualmente: {selectedItem.assignedReviewer?.fullName ?? 'sin asignar'}
                </div>
              )}
            </>
          )}

        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <form className="card card-body space-y-4" onSubmit={(event) => { event.preventDefault(); createCommunity.mutate(); }}>
            <div>
              <p className="eyebrow">Jerarquía</p>
              <h2 className="mt-1.5 section-title">Nueva comunidad</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft/55">Cree una facultad, programa o categoría desde una base vacía.</p>
            </div>
            <label className="block">
              <span className="label">Nombre</span>
              <input value={newCommunityName} onChange={(event) => setNewCommunityName(event.target.value)} required minLength={2} className="input mt-2" placeholder="Ej. Facultad de Ciencias" />
            </label>
            <label className="block">
              <span className="label">Comunidad padre</span>
              <select value={newCommunityParent} onChange={(event) => setNewCommunityParent(event.target.value)} className="input mt-2">
                <option value="">Ninguna — nivel principal</option>
                {communities.filter((community) => community.isActive).map((community) => <option key={community.id} value={community.id}>{community.name}</option>)}
              </select>
            </label>
            <button type="submit" disabled={createCommunity.isPending} className="btn-primary">
              {createCommunity.isPending ? 'Creando…' : 'Crear comunidad'}
            </button>
          </form>
          <form className="card card-body space-y-4" onSubmit={(event) => { event.preventDefault(); createUser.mutate(); }}>
            <div>
              <p className="eyebrow">Altas</p>
              <h2 className="mt-1.5 section-title">Nuevo usuario</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft/55">Registre una cuenta para el repositorio.</p>
            </div>
            <label className="block">
              <span className="label">Nombre completo</span>
              <input value={newUserFullName} onChange={(event) => setNewUserFullName(event.target.value)} required className="input mt-2" placeholder="Nombre y apellidos" />
            </label>
            <label className="block">
              <span className="label">Correo electrónico</span>
              <input type="email" value={newUserEmail} onChange={(event) => setNewUserEmail(event.target.value)} required className="input mt-2" placeholder="correo@unior.edu.bo" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Rol</span>
                <select value={newUserRole} onChange={(event) => setNewUserRole(event.target.value)} className="input mt-2">
                  <option value="DEPOSITANTE">Depositante</option>
                  <option value="REVISOR">Revisor</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </label>
              <label className="block">
                <span className="label">Contraseña</span>
                <input type="password" value={newUserPassword} onChange={(event) => setNewUserPassword(event.target.value)} required minLength={8} className="input mt-2" placeholder="Mínimo 8 caracteres" />
              </label>
            </div>
            <button type="submit" disabled={createUser.isPending} className="btn-primary">
              {createUser.isPending ? 'Creando…' : 'Crear usuario'}
            </button>
          </form>

          <form className="card card-body space-y-4" onSubmit={(event) => { event.preventDefault(); createCollection.mutate(); }}>
            <div>
              <p className="eyebrow">Organización</p>
              <h2 className="mt-1.5 section-title">Nueva colección</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft/55">Cree una colección dentro de una comunidad.</p>
            </div>
            <label className="block">
              <span className="label">Nombre de la colección</span>
              <input value={newCollectionName} onChange={(event) => setNewCollectionName(event.target.value)} required className="input mt-2" placeholder="Ej. Ingeniería de Sistemas" />
            </label>
            <label className="block">
              <span className="label">Comunidad</span>
              <select value={newCollectionCommunity} onChange={(event) => setNewCollectionCommunity(event.target.value)} required className="input mt-2">
                <option value="">Seleccione una comunidad…</option>
                {communities.filter((community) => community.isActive).map((community) => <option key={community.id} value={community.id}>{community.name}</option>)}
              </select>
            </label>
            <button type="submit" disabled={createCollection.isPending} className="btn-primary">
              {createCollection.isPending ? 'Creando…' : 'Crear colección'}
            </button>
          </form>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="border-b border-unior-900/10 bg-paper-50/60 px-5 py-4">
              <h2 className="section-title">Comunidades</h2>
              <p className="mt-0.5 text-[11px] text-ink-soft/45">{communities.length} registros</p>
            </div>
            <div className="divide-y divide-unior-900/[0.06]">
              {communities.length === 0 ? (
                <p className="p-5 text-sm text-ink-soft/50">No hay comunidades. Cree la primera desde el formulario anterior.</p>
              ) : communities.map((community) => (
                <div key={community.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  {editingCommunityId === community.id ? (
                    <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(event) => { event.preventDefault(); editCommunity.mutate(); }}>
                      <input
                        value={editingCommunityName}
                        onChange={(event) => setEditingCommunityName(event.target.value)}
                        required
                        minLength={2}
                        className="input min-w-0 flex-1"
                        aria-label="Nombre de carrera"
                      />
                      <button type="submit" disabled={editCommunity.isPending} className="btn-primary !px-3 !py-2 text-xs">Guardar</button>
                      <button type="button" onClick={() => { setEditingCommunityId(''); setEditingCommunityName(''); }} className="btn-secondary !px-3 !py-2 text-xs">Cancelar</button>
                    </form>
                  ) : (
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-unior-950">{community.name}</p>
                      <p className="mt-0.5 text-[10px] text-ink-soft/45">{community.isActive ? 'Activa' : 'Inactiva'}</p>
                    </div>
                  )}
                  <div className="flex shrink-0 gap-2">
                    {editingCommunityId !== community.id && (
                      <button type="button" onClick={() => { setEditingCommunityId(community.id); setEditingCommunityName(community.name); }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-unior-900/10 text-unior-800 hover:bg-unior-50" aria-label={`Editar ${community.name}`}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => toggleCommunity.mutate({ id: community.id, isActive: !community.isActive })} className="btn-secondary !px-3 !py-1.5 text-xs">
                      {community.isActive ? 'Desactivar' : 'Activar'}
                    </button>
                    <button type="button" onClick={() => {
                      if (window.confirm(`¿Eliminar la comunidad ${community.name}?`)) removeCommunity.mutate(community.id);
                    }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50" aria-label={`Eliminar ${community.name}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-unior-900/10 bg-paper-50/60 px-5 py-4">
              <h2 className="section-title">Colecciones</h2>
              <p className="mt-0.5 text-[11px] text-ink-soft/45">{collections.length} registros</p>
            </div>
            <div className="divide-y divide-unior-900/[0.06]">
              {collections.length === 0 ? (
                <p className="p-5 text-sm text-ink-soft/50">No hay colecciones. Cree la primera usando una comunidad activa.</p>
              ) : collections.map((collection) => (
                <div key={collection.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  {editingCollectionId === collection.id ? (
                    <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(event) => { event.preventDefault(); editCollection.mutate(); }}>
                      <input
                        value={editingCollectionName}
                        onChange={(event) => setEditingCollectionName(event.target.value)}
                        required
                        minLength={2}
                        className="input min-w-0 flex-1"
                        aria-label="Nombre de colección"
                      />
                      <button type="submit" disabled={editCollection.isPending} className="btn-primary !px-3 !py-2 text-xs">Guardar</button>
                      <button type="button" onClick={() => { setEditingCollectionId(''); setEditingCollectionName(''); }} className="btn-secondary !px-3 !py-2 text-xs">Cancelar</button>
                    </form>
                  ) : (
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-unior-950">{collection.name}</p>
                      <p className="mt-0.5 truncate text-[10px] text-ink-soft/45">{collection.community?.name ?? 'Sin comunidad'} · {collection.isActive ? 'Activa' : 'Inactiva'}</p>
                    </div>
                  )}
                  <div className="flex shrink-0 gap-2">
                    {editingCollectionId !== collection.id && (
                      <button type="button" onClick={() => { setEditingCollectionId(collection.id); setEditingCollectionName(collection.name); }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-unior-900/10 text-unior-800 hover:bg-unior-50" aria-label={`Editar ${collection.name}`}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => toggleCollection.mutate({ id: collection.id, isActive: !collection.isActive })} className="btn-secondary !px-3 !py-1.5 text-xs">
                      {collection.isActive ? 'Desactivar' : 'Activar'}
                    </button>
                    <button type="button" onClick={() => {
                      if (window.confirm(`¿Eliminar la colección ${collection.name}?`)) removeCollection.mutate(collection.id);
                    }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50" aria-label={`Eliminar ${collection.name}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-unior-900/10 bg-paper-50/60 px-5 py-4">
            <div>
              <h2 className="section-title">Documentos del repositorio</h2>
              <p className="mt-0.5 text-[11px] text-ink-soft/45">{itemsData?.pagination.total ?? 0} registros encontrados</p>
            </div>
            <label className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/40" aria-hidden="true" />
              <input
                value={itemSearch}
                onChange={(event) => { setItemSearch(event.target.value); setItemPage(1); }}
                className="input min-w-56 py-2 pl-9"
                placeholder="Buscar por título…"
                aria-label="Buscar documentos del repositorio"
              />
            </label>
          </div>
          {itemsLoading ? <div className="p-4"><TableSkeleton rows={3} /></div> : (
            <div className="overflow-x-auto">
              <table className="table-unior">
                <thead>
                  <tr>
                    <th className="th-unior">Documento</th>
                    <th className="th-unior">Depositante</th>
                    <th className="th-unior">Carrera / colección</th>
                    <th className="th-unior">Estado</th>
                    <th className="th-unior">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(itemsData?.items ?? []).map((item) => (
                    <tr key={item.id} className="border-t border-unior-900/[0.06]">
                      <td className="td-unior max-w-xs font-bold text-unior-950">{itemTitle(item)}</td>
                      <td className="td-unior text-xs">{item.creator?.fullName ?? '—'}</td>
                      <td className="td-unior text-xs">{item.collection?.community?.name ?? '—'} / {item.collection?.name ?? '—'}</td>
                      <td className="td-unior"><span className="text-xs font-semibold">{STATUS_LABELS[item.status]}</span></td>
                      <td className="td-unior">
                        <div className="flex items-center gap-2">
                          {(item.status === 'BORRADOR' || item.status === 'OBSERVADO') && (
                            <button type="button" onClick={() => setEditingItemId(item.id)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-unior-900/10 text-unior-800 hover:bg-unior-50" aria-label={`Editar ${itemTitle(item)}`}>
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          {item.status === 'BORRADOR' && (
                            <button type="button" onClick={() => {
                              if (window.confirm(`¿Eliminar el borrador "${itemTitle(item)}"?`)) removeItem.mutate(item.id);
                            }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50" aria-label={`Eliminar ${itemTitle(item)}`}>
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          <Link to={`/items/${item.id}`} className="btn-secondary !px-3 !py-1.5 text-xs">Ver</Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!itemsLoading && (itemsData?.items.length ?? 0) === 0 && (
                    <tr><td colSpan={5} className="p-6 text-center text-sm text-ink-soft/50">No hay documentos con ese criterio.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {itemsData && itemsData.pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-unior-900/10 px-5 py-3 text-xs text-ink-soft/55">
              <span>Página {itemsData.pagination.page} de {itemsData.pagination.pages}</span>
              <div className="flex gap-2">
                <button type="button" disabled={itemPage <= 1} onClick={() => setItemPage((page) => page - 1)} className="btn-secondary !px-3 !py-1.5 disabled:opacity-40">Anterior</button>
                <button type="button" disabled={itemPage >= itemsData.pagination.pages} onClick={() => setItemPage((page) => page + 1)} className="btn-secondary !px-3 !py-1.5 disabled:opacity-40">Siguiente</button>
              </div>
            </div>
          )}
        </section>

        <section className="card card-body">
          <div>
            <p className="eyebrow">Uso del repositorio</p>
            <h2 className="mt-1.5 section-title">Documentos más consultados</h2>
            <p className="mt-1 text-xs leading-5 text-ink-soft/55">Ranking de visualizaciones y descargas.</p>
          </div>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-soft/45">Más visualizados</h3>
              {(stats?.topViewed ?? []).length === 0 ? <p className="text-sm text-ink-soft/50">Sin datos.</p> : (
                <ul className="space-y-2">
                  {stats?.topViewed.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-unior-900/10 bg-paper-50/60 px-3 py-2 text-xs">
                      <Link to={`/items/${entry.id}`} className="min-w-0 truncate font-semibold text-unior-950 hover:text-unior-700">{entry.title}</Link>
                      <span className="shrink-0 font-bold text-unior-700">{entry.views} vistas</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-soft/45">Más descargados</h3>
              {(stats?.topDownloaded ?? []).length === 0 ? <p className="text-sm text-ink-soft/50">Sin datos.</p> : (
                <ul className="space-y-2">
                  {stats?.topDownloaded.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-unior-900/10 bg-paper-50/60 px-3 py-2 text-xs">
                      <Link to={`/items/${entry.id}`} className="min-w-0 truncate font-semibold text-unior-950 hover:text-unior-700">{entry.title}</Link>
                      <span className="shrink-0 font-bold text-unior-700">{entry.downloads} descargas</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-unior-900/10 bg-paper-50/60 px-5 py-4">
            <div>
              <h2 className="section-title">Usuarios del sistema</h2>
              <p className="mt-0.5 text-[11px] text-ink-soft/45">{usersData?.pagination.total ?? 0} cuentas registradas</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/40" aria-hidden="true" />
                <input
                  value={userSearch}
                  onChange={(event) => { setUserSearch(event.target.value); setUserPage(1); }}
                  className="input min-w-56 py-2 pl-9"
                  placeholder="Buscar usuarios…"
                  aria-label="Buscar usuarios"
                />
              </label>
              <span className="chip"><Users className="h-3.5 w-3.5" aria-hidden="true" /> {reviewers.length} revisores</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr>
                  <th className="th-unior">Usuario</th>
                  <th className="th-unior">Correo</th>
                  <th className="th-unior">Rol</th>
                  <th className="th-unior">Estado</th>
                  <th className="th-unior">Último acceso</th>
                  <th className="th-unior">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usersLoading && <tr><td colSpan={6} className="p-4"><TableSkeleton rows={3} /></td></tr>}
                {!usersLoading && users.length === 0 && (
                  <tr><td colSpan={6} className="p-6 text-center text-ink-soft/50">No hay usuarios registrados.</td></tr>
                )}
                {users.map((user) => (
                  <UserRow
                    key={user.id}
                    user={user}
                    onToggle={(isActive) => updateUser.mutate({ id: user.id, data: { isActive } })}
                    onEdit={async (data) => { await updateUser.mutateAsync({ id: user.id, data }); }}
                    onDelete={() => {
                      if (window.confirm(`¿Eliminar el usuario ${user.fullName}?`)) removeUser.mutate(user.id);
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {usersData && usersData.pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-unior-900/10 px-5 py-3 text-xs text-ink-soft/55">
              <span>Página {usersData.pagination.page} de {usersData.pagination.pages}</span>
              <div className="flex gap-2">
                <button type="button" disabled={userPage <= 1} onClick={() => setUserPage((page) => page - 1)} className="btn-secondary !px-3 !py-1.5 disabled:opacity-40">Anterior</button>
                <button type="button" disabled={userPage >= usersData.pagination.pages} onClick={() => setUserPage((page) => page + 1)} className="btn-secondary !px-3 !py-1.5 disabled:opacity-40">Siguiente</button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: number; hint: string }) {
  return (
    <div className="stat-card p-5">
      <div className="relative flex items-center justify-between">
        <span className="stat-label">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-unior-800 to-unior-950 text-brand-300 shadow-sm">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <div className="stat-value mt-2">{value.toLocaleString('es')}</div>
      <p className="mt-1 text-[10px] font-semibold text-ink-soft/40">{hint}</p>
    </div>
  );
}

function ItemOption({ item }: { item: Item }) {
  return <option value={item.id}>{itemTitle(item)} · {STATUS_LABELS[item.status]}</option>;
}

function UserRow({
  user,
  onToggle,
  onEdit,
  onDelete,
}: {
  user: User;
  onToggle: (isActive: boolean) => void;
  onEdit: (data: Partial<{ email: string; fullName: string; role: User['role'] }>) => void | Promise<void>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<User['role']>(user.role);

  if (editing) {
    return (
      <tr className="border-t border-unior-900/[0.06] bg-brand-300/5">
        <td className="td-unior"><input value={fullName} onChange={(event) => setFullName(event.target.value)} className="input py-2" aria-label="Nombre completo" /></td>
        <td className="td-unior"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="input py-2" aria-label="Correo electrónico" /></td>
        <td className="td-unior">
          <select value={role} onChange={(event) => setRole(event.target.value as User['role'])} className="input py-2">
            <option value="DEPOSITANTE">Depositante</option>
            <option value="REVISOR">Revisor</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </td>
        <td className="td-unior">{user.isActive ? 'Activo' : 'Inactivo'}</td>
        <td className="td-unior text-xs text-ink-soft/55">{user.lastLoginAt ? formatDate(user.lastLoginAt, true) : 'Nunca'}</td>
        <td className="td-unior">
          <div className="flex gap-2">
            <button type="button" onClick={async () => { await onEdit({ fullName: fullName.trim(), email: email.trim(), role }); setEditing(false); }} className="btn-primary !px-3 !py-1.5 text-xs">Guardar</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary !px-3 !py-1.5 text-xs">Cancelar</button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-t border-unior-900/[0.06] transition-colors duration-150 hover:bg-brand-200/[0.08]">
      <td className="td-unior font-bold text-unior-950">{user.fullName}</td>
      <td className="td-unior text-xs text-ink-soft/70">{user.email}</td>
      <td className="td-unior"><span className={ROLE_BADGES[user.role]}>{ROLE_LABELS[user.role]}</span></td>
      <td className="td-unior">
        <span className={`${user.isActive ? 'badge-green' : 'badge-slate'} inline-flex items-center gap-1`}>
          <span className={`h-1 w-1 rounded-full ${user.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
          {user.isActive ? 'Activo' : 'Inactivo'}
        </span>
      </td>
      <td className="td-unior text-xs text-ink-soft/55">{user.lastLoginAt ? formatDate(user.lastLoginAt, true) : 'Nunca'}</td>
      <td className="td-unior">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setEditing(true)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-unior-900/10 text-unior-800 hover:bg-unior-50" aria-label={`Editar a ${user.fullName}`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onToggle(!user.isActive)} className="btn-secondary !px-3 !py-1.5 text-xs">
            {user.isActive ? 'Desactivar' : 'Activar'}
          </button>
          <button type="button" onClick={onDelete} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50" aria-label={`Eliminar a ${user.fullName}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}
