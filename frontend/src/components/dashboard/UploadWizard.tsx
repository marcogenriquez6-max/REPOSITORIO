import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FilePlus, FileText, Send, UploadCloud, X } from 'lucide-react';
import { catalogApi, depositApi, itemsApi } from '../../api/services';
import { getErrorMessage } from '../../api/errors';
import { useAuth } from '../../context/AuthContext';
import Alert from '../ui/Alert';
import { formatBytes } from '../../lib/format';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const schema = z.object({
  collectionId: z.string().uuid('Seleccione una colección'),
  title: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres').max(300),
  author: z.string().trim().min(3, 'El autor es obligatorio'),
  advisor: z.string().trim().optional(),
  year: z.string().regex(/^\d{4}$/, 'Ingrese un año válido de 4 dígitos'),
  abstract: z.string().trim().min(10, 'El resumen debe tener al menos 10 caracteres'),
  keywords: z.string().trim().min(3, 'Registre al menos una palabra clave'),
  modality: z.string().trim().min(2, 'Seleccione la modalidad de titulación'),
  type: z.string().trim().min(2, 'Seleccione el tipo de documento'),
  customType: z.string().trim().optional(),
  rights: z.string().trim().min(2, 'Los derechos son obligatorios'),
});

type FormValues = z.infer<typeof schema>;
type DraftSnapshot = {
  values: FormValues;
  publishDirectly: boolean;
  itemId: string | null;
  uploaded: boolean;
};

function readDraft(key: string): DraftSnapshot | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const draft = parsed as Partial<DraftSnapshot>;
    const values = schema.safeParse(draft.values);
    if (!values.success) return null;
    return {
      values: values.data,
      publishDirectly: draft.publishDirectly === true,
      itemId: typeof draft.itemId === 'string' ? draft.itemId : null,
      uploaded: draft.uploaded === true,
    };
  } catch {
    return null;
  }
}

function buildMetadata(values: FormValues) {
  return [
    { element: 'title', value: values.title },
    { element: 'contributor', qualifier: 'author', value: values.author },
    ...(values.advisor ? [{ element: 'contributor', qualifier: 'advisor', value: values.advisor }] : []),
    { element: 'date', qualifier: 'issued', value: values.year },
    { element: 'description', qualifier: 'abstract', value: values.abstract },
    ...values.keywords.split(',').map((keyword) => ({ element: 'subject', value: keyword.trim() })).filter((keyword) => keyword.value),
    { element: 'type', value: values.type === 'Otro' ? (values.customType || 'Otro') : values.type },
    { element: 'description', qualifier: 'modality', value: values.modality },
    { element: 'rights', value: values.rights },
  ];
}

export default function UploadWizard({ onDone }: { onDone: (message: string) => void }) {
  const { user } = useAuth();
  const draftKey = `unior:deposit-draft:${user?.id ?? 'unknown'}`;
  const [restoredDraft] = useState(() => readDraft(draftKey));
  const queryClient = useQueryClient();
  const itemIdRef = useRef<string | null>(restoredDraft?.itemId ?? null);
  const uploadedRef = useRef(restoredDraft?.uploaded ?? false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [publishDirectly, setPublishDirectly] = useState(restoredDraft?.publishDirectly ?? false);
  const [stage, setStage] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const { register, handleSubmit, watch, control, getValues, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: restoredDraft?.values ?? { rights: 'Uso académico', type: 'Trabajo académico', modality: 'Tesis de Grado', year: String(new Date().getFullYear()) },
  });
  const formValues = useWatch({ control });
  const { data: collections = [] } = useQuery({ queryKey: ['collections'], queryFn: () => catalogApi.collections() });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({
          values: getValues(),
          publishDirectly,
          itemId: itemIdRef.current,
          uploaded: uploadedRef.current,
        } satisfies DraftSnapshot));
        setDraftSaved(true);
      } catch {
        setDraftSaved(false);
        setDraftSaveFailed(true);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftKey, formValues, publishDirectly]);

  const groupedCollections = collections.reduce<Record<string, typeof collections>>((groups, collection) => {
    const key = collection.community?.name ?? 'Otras colecciones';
    groups[key] = groups[key] ?? [];
    groups[key].push(collection);
    return groups;
  }, {});

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      if (!file && !uploadedRef.current) throw new Error('Debe adjuntar el archivo PDF del documento.');
      const metadata = buildMetadata(values);
      let itemId = itemIdRef.current;
      if (!itemId) {
        setStage('Creando el registro…');
        const item = await itemsApi.create({ collectionId: values.collectionId, metadata });
        itemId = item.id;
        itemIdRef.current = itemId;
        try {
          sessionStorage.setItem(draftKey, JSON.stringify({ values, publishDirectly, itemId, uploaded: false } satisfies DraftSnapshot));
        } catch {
          setDraftSaved(false);
          setDraftSaveFailed(true);
        }
        queryClient.invalidateQueries({ queryKey: ['my-deposits'] });
      } else {
        setStage('Actualizando los metadatos…');
        await itemsApi.updateMetadata(itemId, metadata);
      }
      if (!uploadedRef.current) {
        if (!file) throw new Error('Seleccione nuevamente el archivo PDF para continuar con su borrador.');
        setStage('Subiendo el archivo PDF…');
        setUploadProgress(0);
        await depositApi.upload(itemId, file, 'ORIGINAL', setUploadProgress);
        uploadedRef.current = true;
        try {
          sessionStorage.setItem(draftKey, JSON.stringify({ values, publishDirectly, itemId, uploaded: true } satisfies DraftSnapshot));
        } catch {
          setDraftSaved(false);
          setDraftSaveFailed(true);
        }
      }
      setStage('Enviando a revisión…');
      await depositApi.submit(itemId, publishDirectly);
      return itemId;
    },
    onSuccess: () => {
      setStage('');
      itemIdRef.current = null;
      uploadedRef.current = false;
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        setDraftSaved(false);
        setDraftSaveFailed(true);
      }
      queryClient.invalidateQueries({ queryKey: ['my-deposits'] });
      onDone(publishDirectly ? 'Documento publicado directamente correctamente.' : 'Documento enviado a revisión correctamente.');
    },
    onError: () => {
      setStage('');
      setUploadProgress(0);
    },
  });

  const selectFile = (selected: File | null) => {
    setFileError('');
    uploadedRef.current = false;
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Solo se permiten archivos PDF.');
      setFile(null);
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFileError('El archivo supera el máximo permitido de 20 MB.');
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const submit = handleSubmit((values) => {
    if (!file && !uploadedRef.current) {
      setFileError('Debe adjuntar el archivo PDF antes de enviar el depósito.');
      return;
    }
    mutation.mutate(values);
  });

  return (
    <form onSubmit={submit} className="box-border w-full space-y-4">
      <header className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#4A1214] via-[#64141A] to-[#8A1424] px-5 py-5 text-white shadow-[0_12px_30px_-18px_rgba(74,18,20,.75)] sm:px-7 sm:py-6">
        <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" />
        <BookOpen className="pointer-events-none absolute -bottom-8 right-7 h-36 w-36 -rotate-6 text-white/[0.08] sm:right-14" aria-hidden="true" />
        <div className="relative flex items-center gap-4">
          <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 sm:flex">
            <FilePlus className="h-8 w-8 text-white" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/75">Nuevo depósito</p>
            <h2 className="mt-1 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">Describa su trabajo</h2>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-white/80">Complete los datos académicos y adjunte el PDF para enviarlo a revisión.</p>
          </div>
        </div>
      </header>

      <ol className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E8E2D9] bg-white/90 p-3 shadow-sm sm:grid-cols-2" aria-label="Pasos para crear el depósito">
          <li aria-current="step" className="flex items-center gap-2.5 rounded-xl border border-[#5E1719]/20 bg-[#FAF7F2] px-3 py-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#5E1719] text-xs font-extrabold text-white">1</span>
            <span className="text-xs font-bold text-[#4A1214]">Datos del trabajo</span>
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-[#E8E2D9] bg-white px-3 py-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C87D32]/50 text-xs font-bold text-[#6B7280]">2</span>
            <span className="text-xs font-semibold text-[#6B7280]">Archivo PDF</span>
          </li>
      </ol>

      <div className="overflow-hidden rounded-2xl border border-[#E8E2D9] bg-white shadow-sm">
        <p className={`border-b border-[#E8E2D9] px-5 py-3 text-xs sm:px-7 ${draftSaveFailed ? 'bg-red-50 text-red-700' : 'bg-[#FAF7F2]/60 text-[#6B7280]'}`} role="status" aria-live="polite">
          {draftSaveFailed
            ? 'No se pudo guardar el borrador en esta pestaña. Mantenga esta pantalla abierta para no perder sus cambios.'
            : draftSaved
              ? 'Borrador guardado en esta pestaña automáticamente. El archivo PDF no se guarda en el navegador.'
              : 'Guardando el borrador en esta pestaña…'}
        </p>

      <div className="space-y-6 p-5 sm:p-7">
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#5E1719]"><FileText className="h-4 w-4" aria-hidden="true" /></span>
            <div>
              <h3 className="text-sm font-bold text-unior-950">Información del documento</h3>
              <p className="mt-0.5 text-xs leading-5 text-slate-500">Los campos con * son obligatorios. Ayudan a que otras personas encuentren su trabajo.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-12">
          <Field label="Colección" error={errors.collectionId?.message} className="md:col-span-8">
            <select {...register('collectionId')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm">
              <option value="">Seleccione una colección…</option>
              {Object.entries(groupedCollections).map(([communityName, group]) => (
                <optgroup key={communityName} label={communityName}>
                  {group.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Año" error={errors.year?.message} className="md:col-span-4">
            <input {...register('year')} inputMode="numeric" placeholder="AAAA" className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" />
          </Field>
          <Field label="Título completo del trabajo" error={errors.title?.message} className="md:col-span-12">
            <input {...register('title')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Escriba el título completo de la tesis o trabajo" />
          </Field>
          <Field label="Autor(es)" error={errors.author?.message} className="md:col-span-6">
            <input {...register('author')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Nombre y apellidos" />
          </Field>
          <Field label="Tutor o asesor" optional className="md:col-span-6">
            <input {...register('advisor')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Nombre del tutor o asesor (opcional)" />
          </Field>
          <Field label="Modalidad de titulación" error={errors.modality?.message} className="md:col-span-6">
              <select {...register('modality')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm">
                <option value="Tesis de Grado">Tesis de Grado</option>
                <option value="Proyecto de Grado">Proyecto de Grado</option>
                <option value="Examen de grado">Examen de grado</option>
                <option value="Trabajo de Diplomado">Trabajo de Diplomado</option>
                <option value="Trabajo de Titulación">Trabajo de Titulación</option>
                <option value="Otra">Otra</option>
              </select>
          </Field>
          <Field label="Tipo de documento" error={errors.type?.message} className="md:col-span-6">
              <select {...register('type')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm">
                <option value="Tesis de Grado">Tesis de Grado</option>
                <option value="Proyecto de Grado">Proyecto de Grado</option>
                <option value="Trabajo de Diplomado">Trabajo de Diplomado</option>
                <option value="Trabajo de Titulación">Trabajo de Titulación</option>
                <option value="Trabajo académico">Trabajo académico</option>
                <option value="Examen de grado">Examen de grado</option>
                <option value="Tesis de Maestría">Tesis de Maestría</option>
                <option value="Tesis Doctoral">Tesis Doctoral</option>
                <option value="Monografía">Monografía</option>
                <option value="Artículo">Artículo</option>
                <option value="Informe">Informe</option>
                <option value="Otro">Otro (especificar)</option>
              </select>
              {watch('type') === 'Otro' && (
                <input {...register('customType')} className="input mt-2 !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Especifique el tipo de documento" />
              )}
          </Field>
          <Field label="Derechos" error={errors.rights?.message} className="md:col-span-6">
            <input {...register('rights')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Ej. Uso académico" />
          </Field>
          </div>

          <Field label="Resumen" error={errors.abstract?.message}>
            <textarea {...register('abstract')} rows={5} className="input !rounded-lg !border-[#E8E2D9] text-sm" placeholder="Explique brevemente el tema, objetivo y principales aportes del trabajo." />
          </Field>
          <Field label="Palabras clave (separadas por coma)" error={errors.keywords?.message}>
            <input {...register('keywords')} className="input !h-11 !rounded-lg !border-[#E8E2D9] !px-3 !py-0 text-sm" placeholder="Ej. repositorio institucional, gestión documental" />
          </Field>
        </section>

        <section className="space-y-4 border-t border-[#E8E2D9] pt-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#5E1719]"><UploadCloud className="h-4 w-4" aria-hidden="true" /></span>
            <div>
              <h3 className="text-sm font-bold text-unior-950">Archivo del documento <span className="text-red-600" aria-hidden="true">*</span></h3>
              <p className="mt-0.5 text-xs leading-5 text-[#6B7280]">Adjunte el documento final en PDF. Tamaño máximo: 20 MB.</p>
            </div>
          </div>

          <label
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-7 text-center transition ${
              fileError ? 'border-red-400 bg-red-50' : dragging ? 'border-[#C87D32] bg-[#FAF7F2]' : 'border-[#E8E2D9] bg-[#FAF7F2]/60 hover:border-[#C87D32] hover:bg-[#FAF7F2]'
            }`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files?.[0] ?? null); }}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#5E1719] shadow-sm ring-1 ring-[#E8E2D9]">
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-bold text-unior-950">{file ? 'Cambiar archivo PDF' : 'Seleccione un archivo o arrástrelo aquí'}</span>
            <span className="text-xs text-[#6B7280]">Formato PDF · hasta 20 MB</span>
            <input type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Seleccionar archivo PDF" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} />
          </label>

          {itemIdRef.current && !uploadedRef.current && !file && (
            <p className="text-xs text-[#6B7280]">Su borrador está recuperado. Seleccione el PDF nuevamente para continuar la carga.</p>
          )}
          {uploadedRef.current && !file && (
            <p className="text-xs font-semibold text-emerald-800">El PDF ya se había cargado. Puede continuar con el envío.</p>
          )}
          {file && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-sm text-emerald-800">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-xs font-semibold">{file.name}</span>
              <span className="text-[10px] font-bold">{formatBytes(file.size)}</span>
              <button type="button" onClick={() => setFile(null)} className="rounded p-0.5 hover:bg-emerald-100" aria-label="Quitar archivo">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          {fileError && <p className="text-sm font-semibold text-red-700" role="alert">{fileError}</p>}
          {stage === 'Subiendo el archivo PDF…' && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex justify-between text-xs font-semibold text-[#4A1214]">
                <span>Progreso de carga</span>
                <span>{uploadProgress}%</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-[#E8E2D9]"
                role="progressbar"
                aria-label="Progreso de carga del archivo PDF"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div className="h-full rounded-full bg-[#5E1719] transition-[width] duration-200" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}
        </section>

        <fieldset className="space-y-3 border-t border-[#E8E2D9] pt-5">
          <legend className="px-1 text-sm font-bold text-unior-950">Tipo de envío</legend>
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${!publishDirectly ? 'border-[#5E1719]/35 bg-[#FAF7F2]' : 'border-[#E8E2D9]'}`}>
            <input type="radio" name="submissionMode" checked={!publishDirectly} onChange={() => setPublishDirectly(false)} className="mt-1" />
            <span>
              <span className="block text-sm font-bold text-unior-950">Enviar a revisión</span>
              <span className="mt-1 block text-xs leading-5 text-[#6B7280]">El revisor evaluará el documento antes de publicarlo.</span>
            </span>
          </label>
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${publishDirectly ? 'border-emerald-500 bg-emerald-50' : 'border-[#E8E2D9]'}`}>
            <input type="radio" name="submissionMode" checked={publishDirectly} onChange={() => setPublishDirectly(true)} className="mt-1" />
            <span>
              <span className="block text-sm font-bold text-unior-950">Publicar directamente</span>
              <span className="mt-1 block text-xs leading-5 text-[#6B7280]">El documento se publica sin pasar por revisión si cumple todos los requisitos.</span>
            </span>
          </label>
        </fieldset>

        {mutation.isError && <Alert tone="error" title="No se pudo completar el depósito">{getErrorMessage(mutation.error)}</Alert>}
        {stage && <Alert tone="info">{stage}</Alert>}
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-[#E8E2D9] bg-[#FAF7F2]/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <p className="text-xs leading-5 text-[#6B7280]">{publishDirectly ? 'El trabajo se publicará directamente si cumple los requisitos.' : 'Al enviar, el comité recibirá su trabajo para revisión.'}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button type="submit" disabled={mutation.isPending} className="btn-primary px-4 py-2.5 text-sm">
            <Send className="h-4 w-4" aria-hidden="true" /> {mutation.isPending ? (stage || 'Procesando…') : (publishDirectly ? 'Publicar documento' : 'Enviar a revisión')}
          </button>
        </div>
      </div>
      </div>
    </form>
  );
}

function Field({ label, error, optional = false, className = '', children }: { label: string; error?: string; optional?: boolean; className?: string; children: ReactNode }) {
  return (
    <label className={`block text-xs font-semibold text-[#4A1214] ${className}`}>
      <span>{label}{optional ? <span className="ml-1 font-normal text-slate-500">(opcional)</span> : <span className="ml-1 text-red-600" aria-hidden="true">*</span>}</span>
      <div className="mt-2 font-normal">{children}</div>
      {error && <span className="mt-1.5 block text-xs font-semibold text-red-700" role="alert">{error}</span>}
    </label>
  );
}
