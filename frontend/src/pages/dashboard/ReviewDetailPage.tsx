import type { KeyboardEvent, ReactNode } from 'react';
import { useId, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import DashboardHero from '../../components/dashboard/DashboardHero';
import ReviewModal from '../../components/dashboard/ReviewModal';
import PdfViewer from '../../components/review/PdfViewer';
import ChecklistPanel from '../../components/review/ChecklistPanel';
import ObservationPanel from '../../components/review/ObservationPanel';
import ReviewHistory from '../../components/review/ReviewHistory';
import Alert from '../../components/ui/Alert';
import RetryAlert from '../../components/ui/RetryAlert';
import { useToast } from '../../components/ui/Toast';
import StatusBadge from '../../components/ui/StatusBadge';
import { Skeleton } from '../../components/ui/Skeleton';
import { formatDate, STATUS_DESCRIPTIONS } from '../../lib/format';
import { reviewApi } from '../../api/services';
import { getErrorMessage } from '../../api/errors';
import { useAuth } from '../../context/AuthContext';
import type { Item, MetadataValue } from '../../types';

type Tab = 'pdf' | 'checks' | 'observations' | 'history';
const decisionSchema = z.object({ comment: z.string().trim().min(1, 'La justificación es obligatoria'), embargoDate: z.string().optional() });
type Decision = z.infer<typeof decisionSchema>;

interface PendingAction {
  title: string;
  message: string;
  confirmLabel: string;
  preserveFormOnSuccess?: boolean;
  run: () => Promise<unknown>;
}

export default function ReviewDetailPage() {
  const { itemId = '' } = useParams();
  return <ReviewDetailContent key={itemId} itemId={itemId} />;
}

function ReviewDetailContent({ itemId }: { itemId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState<Tab>('pdf');
  const [visitedTabs, setVisitedTabs] = useState<Set<Tab>>(() => new Set(['pdf']));
  const [pending, setPending] = useState<PendingAction | null>(null);
  const tabListId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reviewContentRef = useRef<HTMLElement>(null);
  const { register, handleSubmit, getValues, reset, trigger, formState: { errors } } = useForm<Decision>({
    resolver: zodResolver(decisionSchema),
    defaultValues: { comment: '', embargoDate: '' },
  });

  const refresh = (preserveForm: boolean) => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['review-detail', itemId] }),
    ...(!preserveForm ? [
      queryClient.invalidateQueries({ queryKey: ['review-checks', itemId] }),
      queryClient.invalidateQueries({ queryKey: ['review-observations', itemId] }),
    ] : []),
    queryClient.invalidateQueries({ queryKey: ['review-history', itemId] }),
    queryClient.invalidateQueries({ queryKey: ['review-inbox'] }),
  ]);

  const mutation = useMutation({
    mutationFn: async (action: PendingAction) => action.run(),
    onSuccess: async (_result, action) => {
      await refresh(Boolean(action.preserveFormOnSuccess));
      setPending(null);
      if (!action.preserveFormOnSuccess) reset();
      notify('La acción se ejecutó correctamente. El historial del documento quedó actualizado.', 'success');
    },
  });

  const { data: item, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ['review-detail', itemId], queryFn: () => reviewApi.detail(itemId) });
  const {
    data: checksData,
    isLoading: checksLoading,
    isFetching: checksFetching,
    isError: checksError,
    error: checksQueryError,
    refetch: refetchChecks,
  } = useQuery({ queryKey: ['review-checks', itemId], queryFn: () => reviewApi.checks(itemId) });
  const {
    data: observationsData,
    isLoading: observationsLoading,
    isFetching: observationsFetching,
    isError: observationsError,
    error: observationsQueryError,
    refetch: refetchObservations,
  } = useQuery({ queryKey: ['review-observations', itemId], queryFn: () => reviewApi.observations(itemId) });
  const {
    data: historyData,
    isLoading: historyLoading,
    isFetching: historyFetching,
    isError: historyError,
    error: historyQueryError,
    refetch: refetchHistory,
  } = useQuery({ queryKey: ['review-history', itemId], queryFn: () => reviewApi.history(itemId) });
  const checks = checksData ?? [];
  const observations = observationsData ?? [];
  const history = historyData ?? [];

  const requestAction = (action: PendingAction) => {
    mutation.reset();
    setPending(action);
  };

  const runWithComment = async (action: PendingAction) => {
    const valid = await trigger('comment');
    if (!valid) return;
    requestAction(action);
  };

  const selectTab = (nextTab: Tab) => {
    setTab(nextTab);
    setVisitedTabs((current) => current.has(nextTab) ? current : new Set(current).add(nextTab));
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs: Tab[] = ['pdf', 'checks', 'observations', 'history'];
    const currentIndex = tabs.indexOf(tab);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    selectTab(tabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  };

  const openReviewTab = (nextTab: Tab) => {
    selectTab(nextTab);
    reviewContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const canReview = user?.role === 'ADMIN' || user?.role === 'REVISOR';
  const inReview = item?.status === 'EN_REVISION';
  const assignedToCurrentUser = item?.assignedReviewer?.id === user?.id;

  if (isLoading) {
    return (
      <div className="page-shell flex flex-col gap-6 md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 space-y-4">
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </main>
      </div>
    );
  }

  if (isError || !item) {
    return (
      <div className="page-shell flex flex-col gap-6 md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 space-y-3">
          <RetryAlert title="No se pudo cargar la revisión" error={error} onRetry={() => { void refetch(); }} isRetrying={isFetching} />
          <button type="button" onClick={() => navigate('/dashboard/review')} className="btn-secondary">Volver a la bandeja</button>
        </main>
      </div>
    );
  }

  const title = value(item, 'dc', 'title', null);
  const authors = values(item, 'dc', 'contributor', 'author');
  const advisors = values(item, 'dc', 'contributor', 'advisor');
  const abstract = value(item, 'dc', 'description', 'abstract');
  const keywords = values(item, 'dc', 'subject');
  const year = value(item, 'dc', 'date', 'issued');
  const primaryPdf = item.bitstreams?.find((bitstream) => bitstream.bundle === 'ORIGINAL' && bitstream.isPrimary)
    ?? item.bitstreams?.find((bitstream) => bitstream.bundle === 'ORIGINAL');
  const mandatoryChecks = checks.filter((check) => check.mandatory);
  const missingChecks = mandatoryChecks.filter((check) => !(check.passed && check.computed));
  const pendingObservations = observations.filter((observation) => observation.status === 'PENDIENTE');
  const approvalBlockReason = !inReview
    ? 'El documento ya no está en revisión.'
    : checksLoading || observationsLoading
      ? 'Espere mientras se verifican el checklist y las observaciones.'
      : checksError
        ? 'No se pudo verificar el checklist. Reintente desde la pestaña Checklist.'
        : observationsError
          ? 'No se pudieron verificar las observaciones. Reintente desde esa pestaña.'
          : !checksData?.length
            ? 'Aún no hay requisitos del checklist verificados.'
            : missingChecks.length > 0
              ? `Complete los ${missingChecks.length} requisito(s) pendiente(s) del checklist.`
              : pendingObservations.length > 0
                ? `Resuelva las ${pendingObservations.length} observación(es) pendiente(s).`
                : '';
  const canApprove = approvalBlockReason.length === 0;

  return (
    <div className="page-shell flex flex-col gap-6 md:flex-row">
      <Sidebar />
      <main className="min-w-0 flex-1 space-y-5">
        <button onClick={() => navigate('/dashboard/review')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5E1719] transition hover:gap-2 hover:text-[#8A1424]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver a la bandeja
        </button>
        <DashboardHero
          eyebrow="Revisión de documento"
          title={title || 'Documento sin título'}
          description={`${item.collection?.community?.name ?? 'Comunidad'} / ${item.collection?.name ?? 'Colección'}`}
          icon={ClipboardCheck}
        >
            <StatusBadge status={item.status} />
        </DashboardHero>

        <section className="card card-body">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Información general</p>
              <h2 className="mt-1.5 section-title">Datos del depósito</h2>
            </div>
            <span className="chip">Dublin Core</span>
          </div>

          <dl className="mt-5 grid gap-4 rounded-2xl border border-unior-900/10 bg-paper-50/60 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Info label="Autores" value={authors.join(', ') || '—'} />
            <Info label="Tutor / Asesor" value={advisors.join(', ') || '—'} />
            <Info label="Programa" value={item.collection?.community?.name ?? '—'} />
            <Info label="Área" value={item.collection?.name ?? '—'} />
            <Info label="Año" value={year || '—'} />
            <Info label="Responsable de revisión" value={item.assignedReviewer?.fullName ?? 'Sin asignar'} />
            <Info label="Fecha de recepción" value={formatDate(item.submittedAt, true)} />
            <Info label="Depositante" value={item.creator?.fullName ?? '—'} />
          </dl>

          <div className="mt-5">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-soft/45">Resumen</h3>
            <p className="mt-2 max-w-4xl whitespace-pre-wrap text-sm leading-7 text-ink-soft/65">{abstract || 'Sin resumen registrado.'}</p>
          </div>

          <div className="mt-5">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-soft/45">Palabras clave</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {keywords.length ? keywords.map((keyword, index) => <span key={`${keyword}-${index}`} className="chip">{keyword}</span>) : <span className="text-sm text-ink-soft/50">Sin palabras clave.</span>}
            </div>
          </div>

          <details className="group mt-5 rounded-2xl border border-unior-900/10 bg-white/60">
            <summary className="cursor-pointer list-none px-4 py-3 text-xs font-bold text-ink-soft/65 transition hover:text-unior-950">
              Metadatos Dublin Core extendidos
            </summary>
            {item.metadata?.length ? (
              <ul className="max-h-80 space-y-1.5 overflow-y-auto border-t border-unior-900/10 px-4 py-3 text-xs leading-5 text-ink-soft/60">
                {item.metadata.map((metadata, index) => (
                  <li key={`${metadata.schema}-${metadata.element}-${metadata.qualifier ?? ''}-${metadata.place ?? index}`} className="break-words">
                    <span className="font-mono text-[10px] text-brand-600">
                      {metadata.schema}.{metadata.element}{metadata.qualifier ? `.${metadata.qualifier}` : ''}
                    </span>: {metadata.value}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-unior-900/10 px-4 py-3 text-xs text-ink-soft/55">No hay metadatos extendidos registrados.</p>
            )}
          </details>
        </section>

        <section ref={reviewContentRef} className="card overflow-hidden scroll-mt-4">
          <div
            role="tablist"
            aria-label="Contenido de la revisión"
            onKeyDown={handleTabKeyDown}
            className="flex flex-wrap gap-1 border-b border-unior-900/10 bg-paper-50/50 p-2.5"
          >
            <TabButton id={`${tabListId}-pdf`} controls={`${tabListId}-panel`} active={tab === 'pdf'} buttonRef={(element) => { tabRefs.current[0] = element; }} onClick={() => selectTab('pdf')}>PDF</TabButton>
            <TabButton id={`${tabListId}-checks`} controls={`${tabListId}-panel`} active={tab === 'checks'} buttonRef={(element) => { tabRefs.current[1] = element; }} onClick={() => selectTab('checks')}>Checklist ({checksData ? `${checks.filter((check) => check.passed && check.computed).length}/${checks.length}` : checksError ? '—' : '…'})</TabButton>
            <TabButton id={`${tabListId}-observations`} controls={`${tabListId}-panel`} active={tab === 'observations'} buttonRef={(element) => { tabRefs.current[2] = element; }} onClick={() => selectTab('observations')}>Observaciones ({observationsData ? pendingObservations.length : observationsError ? '—' : '…'})</TabButton>
            <TabButton id={`${tabListId}-history`} controls={`${tabListId}-panel`} active={tab === 'history'} buttonRef={(element) => { tabRefs.current[3] = element; }} onClick={() => selectTab('history')}>Historial</TabButton>
          </div>
          <div
            id={`${tabListId}-panel`}
            role="tabpanel"
            aria-labelledby={`${tabListId}-${tab}`}
            tabIndex={0}
            className="p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 sm:p-5"
          >
            {visitedTabs.has('pdf') && <div hidden={tab !== 'pdf'}><PdfViewer bitstreamId={primaryPdf?.id} fileName={primaryPdf?.originalName} /></div>}
            {visitedTabs.has('checks') && <div hidden={tab !== 'checks'}>
              <>
                {checksLoading && <Alert tone="info" title="Cargando checklist">Espere mientras se consultan los requisitos del documento.</Alert>}
                {checksError && <RetryAlert title="No se pudo cargar el checklist" error={checksQueryError} onRetry={() => { void refetchChecks(); }} isRetrying={checksFetching} />}
                {checksData && <ChecklistPanel itemId={itemId} checks={checks} canEdit={Boolean(canReview && inReview && !checksError)} />}
              </>
            </div>}
            {visitedTabs.has('observations') && <div hidden={tab !== 'observations'}>
              <>
                {observationsLoading && <Alert tone="info" title="Cargando observaciones">Espere mientras se consulta el estado de las observaciones.</Alert>}
                {observationsError && <RetryAlert title="No se pudieron cargar las observaciones" error={observationsQueryError} onRetry={() => { void refetchObservations(); }} isRetrying={observationsFetching} />}
                {observationsData && <ObservationPanel itemId={itemId} observations={observations} canEdit={Boolean(canReview && inReview && !observationsError)} />}
              </>
            </div>}
            {visitedTabs.has('history') && <div hidden={tab !== 'history'}>
              <>
                {historyLoading && <Alert tone="info" title="Cargando historial">Espere mientras se consulta el historial de decisiones.</Alert>}
                {historyError && <RetryAlert title="No se pudo cargar el historial" error={historyQueryError} onRetry={() => { void refetchHistory(); }} isRetrying={historyFetching} />}
                {historyData && <ReviewHistory entries={history} />}
              </>
            </div>}
          </div>
        </section>

        {canReview && (
          <section className="card card-body space-y-4">
            <div>
              <p className="eyebrow">Decisión</p>
              <h2 className="mt-1.5 section-title">Acciones de revisión</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft/55">Toda decisión queda registrada en la auditoría del documento.</p>
            </div>

            {inReview && (
              <div className="rounded-2xl border border-unior-900/10 bg-paper-50/60 p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-ink-soft/70">
                  <ClipboardCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> Requisitos para aprobar
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <ReadinessItem
                    ok={checks.length > 0 && missingChecks.length === 0}
                    label="Checklist obligatorio"
                    detail={checksError ? 'No se pudo verificar; reintente desde la pestaña Checklist.' : checksLoading ? 'Cargando checklist…' : checks.length === 0 ? 'No hay requisitos verificados.' : missingChecks.length === 0 ? `${mandatoryChecks.length} requisitos cumplidos` : `Faltan: ${missingChecks.map((check) => check.label).join(', ')}`}
                    onClick={() => openReviewTab('checks')}
                  />
                  <ReadinessItem
                    ok={Boolean(observationsData) && !observationsError && pendingObservations.length === 0}
                    label="Observaciones pendientes"
                    detail={observationsError ? 'No se pudo verificar el estado de las observaciones.' : observationsLoading ? 'Cargando observaciones…' : pendingObservations.length === 0 ? 'Sin observaciones pendientes' : `${pendingObservations.length} observación(es) por resolver`}
                    onClick={() => openReviewTab('observations')}
                  />
                </div>
              </div>
            )}

            {inReview ? <form onSubmit={handleSubmit((decision) => {
              const embargoDate = decision.embargoDate || undefined;
              requestAction({
                title: 'Confirmar aprobación',
                message: `Se publicará el documento "${title}". Esta decisión quedará registrada en la auditoría.`,
                confirmLabel: 'Aprobar y publicar',
                run: () => reviewApi.approve(itemId, { comment: decision.comment, embargoDate }),
              });
            })} className="space-y-3">
              <label className="block">
                <span className="text-xs font-bold text-ink-soft/65">
                  Justificación / comentario de la decisión <span className="text-red-600">*</span>
                </span>
                <textarea
                  id="review-comment"
                  {...register('comment')}
                  rows={2}
                  aria-invalid={Boolean(errors.comment)}
                  aria-describedby={errors.comment ? 'review-comment-error' : undefined}
                  className="input mt-2"
                  placeholder="Obligatorio para aprobar, devolver o rechazar"
                />
              </label>
              {errors.comment && <p id="review-comment-error" role="alert" className="text-xs font-semibold text-red-600">{errors.comment.message}</p>}
              <label className="block">
                <span className="text-xs font-bold text-ink-soft/65">Fecha de embargo (opcional)</span>
                <input type="date" {...register('embargoDate')} className="input mt-2 w-auto" />
                <span className="field-hint">Si indica una fecha futura, el documento se publica con descarga restringida hasta esa fecha.</span>
              </label>
              <div className="flex flex-wrap gap-2 border-t border-unior-900/10 pt-4">
                <button
                  type="button"
                  disabled={assignedToCurrentUser || mutation.isPending}
                  onClick={() => requestAction({
                    title: 'Asignarme la revisión',
                    message: item.assignedReviewer
                      ? `La revisión pasará de ${item.assignedReviewer.fullName} a tu cuenta.`
                      : 'El documento quedará asignado a tu cuenta para su evaluación.',
                    confirmLabel: 'Asignarme',
                    preserveFormOnSuccess: true,
                    run: () => reviewApi.start(itemId),
                  })}
                  className="btn-secondary"
                >
                  {assignedToCurrentUser ? 'Ya tienes asignada esta revisión' : 'Asignarme la revisión'}
                </button>
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => runWithComment({
                    title: 'Devolver para corrección',
                    message: 'El documento volverá al depositante para que corrija las observaciones y lo reenvíe a revisión.',
                    confirmLabel: 'Devolver',
                    run: () => reviewApi.returnForCorrection(itemId, getValues('comment')),
                  })}
                  className="btn-secondary"
                >
                  Devolver
                </button>
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => runWithComment({
                    title: 'Rechazar documento',
                    message: 'El documento será marcado como rechazado con la justificación registrada.',
                    confirmLabel: 'Rechazar',
                    run: () => reviewApi.reject(itemId, getValues('comment')),
                  })}
                  className="btn-danger"
                >
                  Rechazar
                </button>
                <button
                  type="submit"
                  disabled={!canApprove || mutation.isPending}
                  title={canApprove ? 'Aprobar y publicar el documento' : approvalBlockReason}
                  className="btn-success"
                >
                  Aprobar documento
                </button>
              </div>
              {!canApprove && (
                <p role="status" className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {approvalBlockReason}
                </p>
              )}
            </form> : (
              <Alert tone="info" title="Acciones de revisión no disponibles">
                {STATUS_DESCRIPTIONS[item.status]}
              </Alert>
            )}
          </section>
        )}
      </main>

      <ReviewModal
        open={Boolean(pending)}
        title={pending?.title ?? ''}
        message={pending?.message ?? ''}
        confirmLabel={pending?.confirmLabel}
        busy={mutation.isPending}
        errorMessage={mutation.isError ? getErrorMessage(mutation.error, 'No se pudo ejecutar la acción. Puede reintentar.') : undefined}
        onCancel={() => {
          if (mutation.isPending) return;
          setPending(null);
          mutation.reset();
        }}
        onConfirm={() => { if (pending) mutation.mutate(pending); }}
      />
    </div>
  );
}

function TabButton({
  id,
  controls,
  active,
  buttonRef,
  onClick,
  children,
}: {
  id: string;
  controls: string;
  active: boolean;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      id={id}
      role="tab"
      aria-controls={controls}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200 ${
        active
          ? 'bg-unior-950 text-white shadow-sm'
          : 'text-ink-soft/50 hover:bg-white hover:text-unior-950 hover:shadow-sm'
      }`}
    >
      {children}
    </button>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-ink-soft/40">{label}</dt>
      <dd className="mt-0.5 text-xs font-semibold text-ink-soft/80">{value}</dd>
    </div>
  );
}

function ReadinessItem({ ok, label, detail, onClick }: { ok: boolean; label: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${ok ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300' : 'border-amber-200 bg-amber-50/70 text-amber-900 hover:border-amber-300'}`}
    >
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        <span className="mt-0.5 block text-[10px] leading-4 opacity-80">{detail}</span>
      </span>
      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:translate-x-0.5 group-hover:opacity-80" aria-hidden="true" />
    </button>
  );
}

function matchesMetadata(metadata: MetadataValue, schema: string, element: string, qualifier?: string | null): boolean {
  return metadata.schema === schema
    && metadata.element === element
    && (qualifier === undefined || (metadata.qualifier ?? null) === qualifier);
}

function value(item: Item, schema: string, element: string, qualifier?: string | null): string {
  return item.metadata?.find((metadata) => matchesMetadata(metadata, schema, element, qualifier))?.value ?? '';
}

function values(item: Item, schema: string, element: string, qualifier?: string | null): string[] {
  return (item.metadata ?? [])
    .filter((metadata) => matchesMetadata(metadata, schema, element, qualifier))
    .map((metadata) => metadata.value);
}
