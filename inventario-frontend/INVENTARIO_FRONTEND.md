# Inventario de Frontend — Repositorio UNIOR

> Investigación solo lectura sobre `C:\Users\Equipo\repositorio-unior`. No se modificó código de la aplicación. No se reproducen secretos.

### 1. Mapa de Rutas y Módulos

**Bootstrap / layout**

- `frontend/index.html`: monta React en `#root`.
- `frontend/src/main.tsx:15-25`: providers en orden `QueryClientProvider > AuthProvider > ToastProvider > App`.
- `frontend/src/App.tsx:54`: `BrowserRouter` con `future.v7_startTransition` y `v7_relativeSplatPath`.
- `frontend/src/App.tsx:55-56`: `ScrollToTop` + `RouteTitle`.
- `frontend/src/App.tsx:20-29`: títulos por ruta; `frontend/src/App.tsx:34-37`: `document.title = "${titulo} · UNIOR"`.
- `frontend/src/App.tsx:64,83`: `Navbar` y `Footer` globales.
- `frontend/src/App.tsx:66-81`: `ErrorBoundary` + `Suspense` con fallback animado.
- `frontend/src/components/ScrollToTop.tsx:4-13`: reset de scroll al cambiar `pathname`.
- Fallback SPA: `netlify.toml:9-12` y `frontend/nginx.conf:5`. El build también es servido por Express en `backend/src/app.ts`.

**Rutas**

| Ruta | Página | Acceso | Título | Ref. |
|---|---|---|---|---|
| `/` | `pages/public/HomePage.tsx` | Pública | `Repositorio institucional · UNIOR` | `frontend/src/App.tsx:69` |
| `/search` | `pages/public/SearchPage.tsx` | Pública | `Catálogo · UNIOR` | `frontend/src/App.tsx:70` |
| `/communities` | `pages/public/CommunitiesPage.tsx` | Pública | `Comunidades · UNIOR` | `frontend/src/App.tsx:71` |
| `/items/:id` | `pages/public/ItemDetailPage.tsx` | Pública | `Documento · UNIOR` | `frontend/src/App.tsx:72` |
| `/login` | `pages/auth/LoginPage.tsx` | Pública | `Iniciar sesión · UNIOR` | `frontend/src/App.tsx:73` |
| `/dashboard` | `pages/dashboard/MyDepositsPage.tsx` | Autenticado, cualquier rol | `Mis depósitos · UNIOR` | `frontend/src/App.tsx:74` |
| `/dashboard/review` | `pages/dashboard/ReviewInboxPage.tsx` | `REVISOR`, `ADMIN` | `Bandeja de revisión · UNIOR` | `frontend/src/App.tsx:75` |
| `/dashboard/review/:itemId` | `pages/dashboard/ReviewDetailPage.tsx` | `REVISOR`, `ADMIN` | `Revisión de documento · UNIOR` | `frontend/src/App.tsx:76` |
| `/dashboard/admin` | `pages/dashboard/AdminPage.tsx` | `ADMIN` | `Administración · UNIOR` | `frontend/src/App.tsx:77` |
| `*` | `pages/public/NotFoundPage.tsx` | Pública | `Repositorio institucional · UNIOR` | `frontend/src/App.tsx:78` |

**Módulos**

- **Público**: inicio, catálogo/búsqueda, comunidades, detalle de documento, 404.
- **Autenticación**: login; access/refresh/user en `localStorage` (`frontend/src/context/AuthContext.tsx:15-29`, `frontend/src/api/axios.ts:8-9`).
- **Dashboard depositante**: mis depósitos, subida/corrección.
- **Dashboard revisión**: bandeja, detalle, checklist, observaciones, historial, decisiones.
- **Administración**: estadísticas, asignación de revisores, alta de usuarios/colecciones.
- **Guard**: `frontend/src/routes/PrivateRoute.tsx:5-10`; sin token redirige a `/login?from=...`, con rol inválido redirige a `/`.
- **Lazy loading**: las 4 páginas dashboard se cargan con `lazy()` en `frontend/src/App.tsx:15-18`.

---

### 2. Inventario de Listados y Tablas

| Pantalla / componente | Qué muestra | Campos visibles | Paginación | Orden | Acciones |
|---|---|---|---|---|---|
| `HomePage.tsx:147-160` | Últimas publicaciones, vía `ItemCard` | Título, autor, año, tipo, comunidad, colección, resumen/ubicación (`ItemCard.tsx:49-87`) | Backend `limit: 6`, sin `page` (`HomePage.tsx:31-34`) | Ninguno | Ver detalle (`HomePage.tsx:151`) |
| `HomePage.tsx:190-220` | Comunidades destacadas | Índice, nombre, `shortDescription`, `_count.collections`, `_count.children` | Frontend `slice(0, 6)` (`HomePage.tsx:192`) | Ninguno | Ir a `/search?communityId=...` (`HomePage.tsx:195`) |
| `SearchPage.tsx:212-228` | Resultados del catálogo, vía `ItemCard` | Título, autor, año, tipo, comunidad, colección, resumen | Backend `page` + `limit` (`SearchPage.tsx:22,62-70,230-268`) | Ninguno | Ver detalle; quitar chips/filtros (`SearchPage.tsx:175-192,208`) |
| `CommunitiesPage.tsx:80-169` | Comunidades raíz | Nombre, `X subcomunidades · Y colecciones directas`, descripción | Ninguna | Ninguno | `Buscar aquí` → `/search?communityId=...` (`:103-105`) |
| `CommunitiesPage.tsx:113-130` | Subcomunidades | Nombre | Ninguna | Ninguno | Link filtrado (`:116-118`) |
| `CommunitiesPage.tsx:139-160` | Colecciones | Nombre, `Colección directa` / `En {owner}` | Ninguna | Ninguno | Link filtrado (`:143-145`) |
| `ItemDetailPage.tsx:156-163` | Palabras clave | Chips de `dc.subject` | Ninguna | Ninguno | Solo visualización |
| `ItemDetailPage.tsx:198-207` | Detalles del registro | Autor(es), Tutor/Asesor, Año, Tipo, Derechos, Estado, Publicado, Actualizado | Ninguna | Ninguno | Ver handle, PDF, compartir |
| `MyDepositsPage.tsx:196-206,221-267` | Mis depósitos, vía `DepositCard` | Estado, `Actualizado el`, `N observaciones`, título, comunidad/colección, descripción de estado | Ninguna; `limit: 100` (`:47-50`) | **Sí, frontend**: `recent/title/status` (`:44,68-70,159-166`) | Ver, editar/reenviar, nuevo depósito |
| `ReviewInboxPage.tsx:173-194,234-272` | Bandeja de revisión — **tabla principal** | **Documento, Autor, Programa/Área, Recepción, Responsable, Estado**, acciones | Backend `page:1`, `limit:10` (`:40-41,51-60,195-205`) | Ninguno; `<th>` estáticos (`:180-186`) | Link al documento, `Evaluar` (`:241,265-269`) |
| `ReviewDetailPage.tsx:174-190` | Keywords + metadatos Dublin Core | Chips y líneas `dc.{element}.{qualifier}` | Ninguna | Ninguno | Solo visualización |
| `ChecklistPanel.tsx:74-113` | Checklist | Checkbox, etiqueta, `Obligatorio`, `Evidencia encontrada/Sin evidencia`, notas | Ninguna | Ninguno | `Guardar checklist` (`:118-122`) |
| `ObservationPanel.tsx:99-127` | Observaciones pendientes/resueltas | Tipo, autor+rol, fecha, descripción, respuesta, resuelta por | Ninguna | Ninguno | Registrar, marcar resuelta |
| `ReviewHistory.tsx:43-65` | Historial/timeline | Acción, `Flujo/Observación`, actor, fecha, `fromStatus → toStatus`, comentario, respuesta | Ninguna | Ninguno | Solo visualización |
| `AdminPage.tsx:234-268` | Rankings | `Más visualizados`: título + `N vistas`; `Más descargados`: título + `N descargas` | Ninguna | Ninguno | Link a `/items/:id` |
| `AdminPage.tsx:270-298,323-337` | Usuarios del sistema — tabla | **Usuario, Correo, Rol, Estado, Último acceso** | Ninguna; `adminApi.users()` sin params (`:34`) | Ninguno | **Ninguna acción por fila** |

- No existe ningún header de columna ordenable en todo el frontend.
- El único control de orden es el `<select>` de `MyDepositsPage`.
- Los nombres de paginación del backend son `page` y `limit`, no `pageSize` (`frontend/src/types/index.ts:91-96`).

---

### 3. Inventario de Filtros y Búsquedas

| Pantalla | Filtros / búsquedas | Comportamiento | URL | Debounce | Reset de página |
|---|---|---|---|---|---|
| `SearchPage.tsx:15-22,62-70,110-134` + `FacetFilters.tsx:50-98` | `q`, `year`, `communityId`, `collectionId`, `page` | Servidor: `itemsApi.list()` → `GET /items` | **Sí**, `useSearchParams`, `replace: true` (`:15,47-55`) | No; submit o cambio inmediato | Sí: elimina `page` (`:53`) |
| `FacetFilters.tsx:29,42-46` | Año con conteo o input numérico, comunidad (raíces/hijos), colección filtrada por comunidad, `Limpiar` | Controlado por `SearchPage`; `Limpiar` **conserva `q`** | vía `SearchPage` | No | vía `apply()` |
| `ReviewInboxPage.tsx:31-55,104-159` | `q`, `author`, `communityId`, `collectionId`, `year`, `from`, `to`, `status`, `assignedToMe`, `page`, `limit` | Servidor: `reviewApi.inbox()` → `GET /review/inbox` | **No**, `useState` local (`:47`) | **Sí, 350 ms** en `q`/`author` (`:48-49`, `lib/useDebouncedValue.ts:3-11`) | Sí: `page: 1` en `set()` (`:69`) |
| `MyDepositsPage.tsx:41-71,124-168` | Tabs de estado, texto libre, `collectionId`, `sort` | **Cliente**: `useMemo().filter()/.sort()` sobre `GET /items?mine=true&limit=100` | No | No | N/A, sin paginación |
| `AdminPage.tsx:13,34-38,73-78` | Sin filtros interactivos; deriva revisores e ítems revisables en memoria | `GET /stats/admin`, `GET /users`, `GET /items`, `GET /communities` | No | No | N/A |
| `HomePage.tsx:62` + `SearchBar.tsx:9-13` | `q` | Navega a `/search?q=...` | Sí, saliente | No | N/A |
| `CommunitiesPage.tsx:103,117,145` | Sin filtros propios | Links que prefill `/search?communityId=...` / `?collectionId=...` | Sí, saliente | No | N/A |
| `ItemDetailPage.tsx:115,117,156-163` | Keywords solo visuales; breadcrumbs filtran catálogo | Sin filtro propio | Sí, saliente | No | N/A |
| `ReviewDetailPage.tsx:24,41,194-204`; `ObservationPanel.tsx:28,87-90` | Tabs locales `pdf/checks/observations/history`; `Pendientes/Resueltas` | Solo estado local, sin API | No | No | N/A |

**Asimetrías detectadas**

- Solo `SearchPage` conserva filtros en URL; `ReviewInboxPage` y `MyDepositsPage` los pierden al recargar/compartir.
- `SearchPage` no tiene debounce; `ReviewInboxPage` sí (350 ms); `MyDepositsPage` filtra en memoria.
- Dos significados de “Limpiar”: `FacetFilters` conserva `q`; `SearchPage` lo borra (`SearchPage.tsx:89`).
- No hay `status`, `from`, `to`, `limit` ni orden en el catálogo público, aunque `GET /items` los soporta (`backend/src/modules/items/items.dto.ts:15-26`).
- `GET /discovery/search` existe (`backend/src/modules/discovery/discovery.routes.ts:10`) pero el frontend nunca lo usa.

---

### 4. Inventario de Formularios y Modales

Stack: `react-hook-form` + `zodResolver`, esquemas **inline** en cada componente; el resto usa validación nativa/manual. No hay archivos de schemas separados.

| Formulario / modal | Campos | Requeridos | Validación | Endpoint al enviar |
|---|---|---|---|---|
| `pages/auth/LoginPage.tsx:113-180` | `email`, `password` | Ambos | Manual/nativo, `type=email`, `required` | `POST /auth/login` (`context/AuthContext.tsx:31-37`) |
| `components/dashboard/UploadWizard.tsx:15-27,168-246` | `collectionId`, `title`, `author`, `advisor`, `year`, `modality`, `type`, `customType`, `rights`, `abstract`, `keywords`, PDF | Todos salvo `advisor`, `customType`; PDF manual | Zod + RHF; PDF ≤20 MB, solo PDF | `POST /items`; `PATCH /items/:id/metadata`; `POST /files/items/:id`; `POST /workflow/items/:id/submit` (`:66-98`) |
| `components/dashboard/EditDepositPanel.tsx:17-26,198-236` | `title`, `author`, `advisor`, `year`, `type`, `rights`, `abstract`, `keywords`, PDF reemplazo | Todos salvo `advisor` y PDF | Zod + RHF | `PATCH /items/:id/metadata`; PDF opcional; `POST /workflow/items/:id/submit` solo con `submit: true` (`:96-120`) |
| `components/review/ChecklistPanel.tsx:12-18,82-107` | `checks[].key`, `checks[].passed`, `checks[].notes` | `key`, `passed`; `notes` opcional | Zod + RHF | `POST /review/items/:id/checks` (`services.ts:16-17`) |
| `components/review/ObservationPanel.tsx:13-16,53-84` | `type`, `description` | Ambos | Zod + RHF; `description` 5-5000 | `POST /review/items/:id/observations` |
| `ObservationPanel.tsx:137-154` | `response` | Manual (`trim()`) | Sin Zod | `PATCH /review/observations/:id/resolve` |
| `pages/dashboard/ReviewDetailPage.tsx:25,236-305` | `comment`, `embargoDate` | `comment` obligatorio | Zod + RHF | `POST /review/items/:id/approve`; botones `start/return/reject` (`:256-289`) |
| `components/dashboard/ReviewModal.tsx:31-56` | Ninguno | — | Sin validación | Confirmación genérica; ejecuta `PendingAction.run()` |
| `pages/public/CommunitiesPage.tsx:171-198` | `name`, `communityId` | Ambos | Nativo `required` | `POST /collections` (`:21-25`) |
| `pages/dashboard/AdminPage.tsx:139-163` | `itemId`, `reviewerId` | Ambos | Botón deshabilitado si faltan | `PATCH /items/:id/assign-reviewer` |
| `AdminPage.tsx:178-209` | `fullName`, `email`, `role`, `password` | `fullName`, `email`, `password` | Nativo; password `minLength=8` | `POST /users` |
| `AdminPage.tsx:211-231` | `name`, `communityId` | Ambos | Nativo | `POST /collections` |
| `SearchPage.tsx:110-134`; `SearchBar.tsx:16-41`; `FacetFilters.tsx:50-98`; `ReviewInboxPage.tsx:104-159`; `MyDepositsPage.tsx:124-168` | Controles de búsqueda/filtro | Ninguno | Sin validación fuerte | Solo lectura; detalle en sección 3 |

- `UploadWizard` y `EditDepositPanel` son paneles inline, no `role="dialog"`; se abren desde `MyDepositsPage.tsx:109-122`.
- `ReviewModal` es el único diálogo de confirmación accesible (`role="dialog"`, `aria-modal`, ESC/overlay).

---

### 5. Reportes, Gráficos y Exportaciones

**Librerías**: no hay `recharts`, `chart.js`, `d3`, `echarts`, `exceljs`, `pdfkit` ni generadores de CSV en `frontend/package.json:11-21` ni `backend/package.json:21-32`. No hay gráficos: todo son cards, listas, tablas y badges CSS.

| Origen | Métricas / reportes | Labels exactos | Endpoint | Datos |
|---|---|---|---|---|
| `HomePage.tsx:100-105,292-303` | 4 KPIs | `Publicados`, `Comunidades`, `Colecciones`, `Descargas` | `GET /stats/overview`, `/discovery/facets`, `/items?limit=6&status=PUBLICADO` | Reales |
| `SearchPage.tsx:161-173,232`; `FacetFilters.tsx:51-58` | Conteos | `N documento(s) encontrado(s)`, `página X de Y`, `Actualizando…`, `2024 (5)` | `GET /items`, `/discovery/facets` | Reales |
| `CommunitiesPage.tsx:46-50,203-211` | 3 KPIs | `Comunidades`, `Subcomunidades`, `Colecciones` | `GET /communities`, `/collections` | Reales |
| `ItemDetailPage.tsx:112,126-130,195-216` | Vistas, ficha, handle, PDF | `N vista(s)`, `Detalles del registro`, `Identificador permanente` | `GET /items/:id`, `/files/:id/preview` | Reales |
| `MyDepositsPage.tsx:97-101,212-219` | 3 KPIs + tabs + observaciones | `Depósitos`, `En proceso`, `Publicados`, tabs por estado, `N observaciones` | `GET /items?mine=true&limit=100` | Reales, agregados en cliente |
| `ReviewInboxPage.tsx:93-102,217-232,177-196` | 6 indicadores + tabla | `En revisión`, `Observados`, `Obs. pendientes`, `Aprobados`, `Rechazados`, `En bandeja`; columnas `Documento…Estado` | `GET /review/inbox` | Reales |
| `ReviewDetailPage.tsx:195-231` | Indicadores de preparación | `Requisitos para aprobar`, `N requisitos cumplidos`, `Faltan: ...`, `N observación(es) por resolver` | `GET /review/items/:id/*` | Reales |
| `ChecklistPanel.tsx:62-71,92-96` | Conteos de checklist | `Cumplidos N/N`, `Obligatorios N/N`, `Evidencia encontrada`, `Sin evidencia` | `GET /review/items/:id/checks` | Reales |
| `ObservationPanel.tsx:88-89` | Conteos por estado | `Pendientes (N)`, `Resueltas (N)` | `GET /review/items/:id/observations` | Reales |
| `ReviewHistory.tsx:5-17,43-65` | Timeline/auditoría | `Enviado a revisión`, `Revisión iniciada`, `Aprobado`, `Observado`, `Devuelto para corrección`, `Rechazado`, `Publicado`, `Embargado`, `Observación registrada`, etc. | `GET /review/items/:id/history` | Reales |
| `AdminPage.tsx:113-118,234-268,304-317` | 4 KPIs + 2 rankings + tabla usuarios | `Documentos`, `Publicados`, `Usuarios activos`, `Descargas`; `Más visualizados`, `Más descargados`; `Usuarios del sistema` | `GET /stats/admin`, `/users`, `/items`, `/communities` | Reales |

**Exportación / descarga**

- `components/review/PdfViewer.tsx:62-71`: `Abrir en nueva pestaña`, `Descargar PDF`; usa `<object>` + `<iframe>` sobre blob de `GET /files/:bitstreamId/preview` (`services.ts:75-78`).
- El enlace “Descargar PDF” usa el **object URL del preview**, no `GET /files/:bitstreamId/download` (`files.routes.ts:16`).
- `ItemDetailPage.tsx:69-90`: `Compartir documento` → copia `window.location.href`; no endpoint.
- **No hay** `window.print`, ni export CSV/XLSX/TXT, ni generación de reportes PDF, ni botones de impresión.
- `GET /files/:bitstreamId/download` existe en backend pero no se usa en UI.
- `stats.passedChecks` es devuelto por `backend/src/modules/stats/stats.service.ts:8,27` y tipado en `frontend/src/types/index.ts:159`, pero **no se renderiza**.

---

### 6. Vacíos y Contradicciones con el Backend

**Sin llamadas rotas**: no hay ningún path/método del frontend que no exista en backend. Las brechas son semánticas, de cobertura y de permisos.

**Endpoints backend sin uso frontend**

- `GET /health` (`backend/src/routes/index.ts:15-17`).
- `GET /auth/me` (`auth.routes.ts:12`).
- `GET/PATCH /users/:id`, `PUT /users/:id/faculties` (`users.routes.ts:14,16-17`).
- `GET/POST/PATCH /communities/:id` (`communities.routes.ts:12-14`).
- `GET/PATCH /collections/:id` (`collections.routes.ts:12,14`).
- `GET /files/:bitstreamId/download` (`files.routes.ts:16`).
- `POST /workflow/items/:id/approve|observe` (`workflow.routes.ts:15-16`).
- `GET /discovery/search` (`discovery.routes.ts:10`).

**Campos/params backend no expuestos en UI**

- Usuarios: `role`, `q`, `page`, `limit` en `GET /users` (`users.dto.ts:6-11`); `AdminPage.tsx:34` no envía params.
- Edición de usuario: `fullName`, `role`, `isActive` (`users.dto.ts:20-24`) sin UI; tabla solo lectura (`AdminPage.tsx:323-337`).
- Ámbitos de revisor: `communityIds[]` (`users.dto.ts:26-28`) sin formulario; solo se asigna revisor por ítem.
- Comunidades: `parentId`, `active`, `shortDescription`, `sortOrder` (`communities.dto.ts:5-15`); no hay creación/edición de comunidad.
- Colecciones: `active`, `shortDescription`, `licenseText`, `workflowEnabled`, `sortOrder` (`collections.dto.ts:5-19`); los forms solo envían `name` + `communityId`.
- Ítems: `from`, `to`, `status`, `limit` no se exponen en catálogo público (`items.dto.ts:15-26`).
- `metadata.lang` aceptado por backend (`items.dto.ts:7-13`) pero no enviado por `UploadWizard.tsx:31-43` ni `EditDepositPanel.tsx:51-69`.
- Upload: `bundle` y `description` (`files.dto.ts:3-6`) no se exponen; frontend fija `bundle='ORIGINAL'`.
- Decisión: backend valida `embargoDate` con regex y fecha futura (`review.dto.ts:37-48`); frontend solo usa `type=date` sin restricción (`ReviewDetailPage.tsx:250-254`).
- Checklist: backend exige `checks[] min(1)` y `key` no vacío (`review.dto.ts:20-26`); schema frontend no los valida.
- `StatsOverview` completo incluye `activeUsers`, `passedChecks`, `pendingObservations`, `topViewed`, `topDownloaded` (`stats.service.ts:24-32`), pero Home solo muestra `byStatus.PUBLICADO` y `totalDownloads`.

**Validaciones / contratos frontend vs backend**

- `modality` existe solo como metadata `dc.description.qualifier='modality'` (`UploadWizard.tsx:31-43`); backend no tiene check específico (`review/checks.ts:34-54`).
- Año: UI acepta 4 dígitos; backend exige `1900…año+1` (`review/checks.ts:35-36`).
- Tamaño PDF: UI fija 20 MB; backend usa `MAX_FILE_SIZE_BYTES` (`config/env.ts:32`, `config/multer.ts:18-20`).
- PDF: UI acepta MIME o extensión; backend exige MIME + firma `%PDF-` (`files.service.ts:13-26,33-34`).
- `MetadataValue.place` existe en tipos frontend (`types/index.ts:22-29`) pero no es campo de request; backend lo calcula (`items.service.ts:121-128,149-158`).
- Descarga: UI usa blob de `/preview`; backend tiene `/download` con `Content-Disposition: attachment`.

**Roles / access control**

- `PrivateRoute.tsx:5-10` solo valida rol local; backend exige además scope/asignación para revisores (`review.service.ts:27-43,85-102`, `shared/access.ts:17-23`).
- Existen dos APIs de decisión con control distinto: `/review/.../approve|return|reject` vs `/workflow/.../approve|observe` (`workflow.routes.ts:15-16`).
- Admin puede asignar revisores a ítems pero no configurar sus facultades/ámbitos.
- `files.routes.ts:13` permite `ADMIN, DEPOSITANTE, REVISOR`, pero `files.service.ts:37-44` exige owner o admin; un revisor sin propiedad recibe 403.
- `/stats/overview` es público/opcional (`stats.routes.ts:9`) y usa el mismo servicio que `/stats/admin` (`stats.controller.ts:6-9`), por lo que expone el objeto completo de stats aunque la UI pública solo use una parte.
- El frontend confía en rol guardado en `localStorage` y nunca llama a `/auth/me` para refrescar identidad.

**Vocabulario / workflow**

- UI dice “Rechazar documento” y muestra indicador `Rechazados`, pero `RECHAZADO` **no es `ItemStatus`** (`prisma/schema.prisma:21-27`); el ítem queda en `OBSERVADO` y se registra acción `WorkflowAction.RECHAZADO` (`workflow.service.ts:150-157,200-202`).
- Crear una observación de tipo `DEVOLUCION`/`RECHAZO` solo crea observation (`review.service.ts:211-221`); los botones de devolución/rechazo sí crean transición (`review.service.ts:263-301`). Mismo vocabulario, efectos distintos.
- “Aprobar y publicar” con `embargoDate` lleva a `EMBARGADO`, no a `PUBLICADO` (`workflow.service.ts:113-124,135-144`).
- Home se llama “Últimas publicaciones” y filtra solo `PUBLICADO`, pero backend considera públicos `PUBLICADO` y `EMBARGADO` (`items.service.ts:45-55,89-105`).
- `WORKFLOW_ACTION` en `shared/constants.ts:25-32` omite `REVISION_INICIADA` y `RECHAZADO`, aunque Prisma sí los incluye (`schema.prisma:35-44`); `ReviewHistory.tsx:5-17` ya los muestra.
- `review/approve` exige `comment` (`review.dto.ts:37-39`); `workflow/approve` lo hace opcional (`workflow.dto.ts:3-6`).

**Seguridad / configuración**

- Cuentas seed fijas por rol (`prisma/seed.ts:62-79`) con passwords desde env (`seed.ts:58-60`); README documenta cuentas (`README.md:46-51`) pero la fila `DEPOSITANTE` no coincide con el seed. No se reproducen secretos.
- Existe guard de seed contra passwords cortos/placeholders y bloqueo en producción salvo flag (`seed.ts:7-17,54-56`).
- `docker-compose.yml:19-25` usa defaults placeholder y omite el refresh secret separado; `config/security.ts:8-16` rechaza placeholders.
- CORS por defecto apunta a `localhost:5173` (`config/env.ts:24`), pero compose expone frontend en otro puerto y no define `CORS_ORIGIN`.
- Access/refresh/user se guardan en `localStorage` (`axios.ts:8-9,27-33,46-48`; `AuthContext.tsx:15-29,39-43`): riesgo XSS relevante.
- `backend/.env` existe y está ignorado por git (`.gitignore:3`); no se leyó ni se imprimió su contenido.
- Storage no se sirve estáticamente; se accede vía endpoints autorizados (`app.ts:22-25`, `files.routes.ts:16-17`).

---

**Estado de la investigación**: solo lectura; no se modificó código de la aplicación.
