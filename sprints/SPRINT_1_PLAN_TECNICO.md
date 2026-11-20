# SPRINT 1 — Plan Técnico: Estabilización y Configuración

**Proyecto:** Repositorio Institucional UNIOR
**Estado:** Sprint 1 implementado y verificado.
**Archivos principales:** plan técnico, inventario frontend e implementación en `backend/`, `frontend/`, Docker Compose y Fly.io.
**Restricción aplicada:** solo validación de secretos JWT; sin cambios de autenticación, refresh ni revocación. Sin Railway/Netlify, sin migraciones ni despliegues, sin eliminación de archivos y sin secretos expuestos.

---

## Resumen ejecutivo

El Sprint 1 queda limitado a estabilizar configuración, secretos, contenedores, healthchecks, logging y ciclo de vida del proceso. Se elimina del sprint todo cambio de autenticación: `issuer`, `audience`, `algorithms`, claims obligatorios, refresh token y revocación pasan al Sprint 2.

La plataforma oficial de producción es **Fly.io**. Railway y Netlify se documentan como alternativas, sin modificarlas simultáneamente. Docker deja explícito que el backend sirve la SPA en el flujo oficial y que nginx es una alternativa con otro puerto y contrato de API. Healthcheck separa liveness, readiness y diagnóstico profundo sin filtrar información sensible. El logging garantiza redacción, un único registro por resultado y conservación de `X-Request-Id`. El graceful shutdown se revisa contra Node 20/Express 4 y drena descargas PDF en curso antes de desconectar Prisma.

La limpieza no elimina nada: solo identifica candidatos a salir del control de versiones y espera autorización expresa. El orden de ejecución elimina la dependencia circular anterior entre `S1-03` y `S1-04`: los Dockerfiles definen el contrato y Compose lo consume.

---

## 1. Clasificación general

| ID | Tarea | Clasificación | Cambio respecto al plan anterior |
|---|---|---|---|
| S1-01 | Variables de entorno y contrato de build | Imprescindible | Se añade contrato de `VITE_API_URL` en tiempo de compilación |
| S1-02 | Validación segura de secretos JWT | Imprescindible | Alcance reducido; solo secretos, sin cambios de auth |
| S1-03 | Docker Compose | Imprescindible | Puertos internos/externos y comunicación frontend-backend explícitos |
| S1-04 | Dockerfiles | Imprescindible | Pasa a definir el contrato antes de Compose |
| S1-05 | CORS | Imprescindible | Solo Fly oficial y Compose; alternativas documentadas |
| S1-06 | Plataformas | Imprescindible en Fly; documental en alternativas | Fly oficial; Railway/Netlify diferidos |
| S1-07 | Healthcheck y PostgreSQL | Imprescindible | Liveness, readiness y diagnóstico profundo diferenciados |
| S1-08 | Logging estructurado | Imprescindible | Redacción, no duplicación y request ID |
| S1-09 | Graceful Shutdown | Recomendado | Compatibilidad Node 20/Express 4 y drenaje de PDFs |
| S1-10 | Configuración, documentación y limpieza | Imprescindible | Sin eliminación; candidatos listados por separado |

---

## 2. Plan detallado por tarea

### S1-01 — Variables de entorno y contrato de build

- **Identificador:** S1-01
- **Clasificación:** Imprescindible
- **Problema detectado:** la configuración está distribuida, con defaults de desarrollo que pueden heredarse en producción. `CORS_ORIGIN` y `PUBLIC_BASE_URL` caen a valores por defecto aunque `NODE_ENV=production`; `PORT`, `MAX_FILE_SIZE_BYTES` y expiraciones JWT se aceptan sin validación estricta. Además, `VITE_API_URL` depende del momento del build y no del arranque.
- **Evidencia y ruta del archivo:**
  - `backend/src/config/env.ts:20-34` — `corsOrigin` y `publicBaseUrl` usan `||`; `port` y `maxFileSizeBytes` usan `Number(...)` sin validar `NaN`.
  - `backend/.env.example:1-24` — plantilla con placeholders, sin perfil por entorno.
  - `frontend/.env.example:1` — solo `VITE_API_URL`, sin documentar que se resuelve al compilar.
  - `frontend/src/api/axios.ts:4` — fallback a `http://localhost:4000/api/v1`.
  - `docker-compose.yml:18-25` — mezcla variables de app, DB y seed con valores literales.
- **Causa raíz:** no existe una única capa de validación con reglas por `development`/`test`/`production`, ni una convención de build args para el frontend.
- **Solución propuesta:**
  1. Centralizar en `env.ts` un esquema por `NODE_ENV` usando Zod, ya disponible.
  2. Hacer obligatorias en producción: `DATABASE_URL`, `CORS_ORIGIN`, `PUBLIC_BASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`.
  3. Validar `PORT`, `API_PREFIX` (debe empezar con `/`), `MAX_FILE_SIZE_BYTES > 0`, `LOG_LEVEL` y durations JWT.
  4. Definir `VITE_API_URL` como valor de **tiempo de compilación** de Vite: debe inyectarse como `ARG`/env antes de `npm run build`; no puede corregirse cambiando variables del contenedor ya construido.
  5. Establecer valor de build oficial `/api/v1` para el flujo en que el backend sirve la SPA; documentar valor absoluto solo para el frontend nginx alternativo o Netlify.
  6. Emitir errores de configuración sin imprimir valores de secretos.
- **Archivos que se modificarían:**
  - `backend/src/config/env.ts`
  - `backend/.env.example`
  - `frontend/.env.example`
  - `README.md`
  - Nuevo: `backend/src/config/env.test.ts`
- **Riesgos:** esquema demasiado estricto rompe arranques locales. Mitigación: reglas duras solo en producción y defaults seguros en desarrollo.
- **Dependencias:** ninguna nueva librería; base del resto de tareas.
- **Pruebas necesarias:**
  - Unitarias: falta de variable obligatoria en producción falla sin mostrar valor.
  - Unitarias: `PORT=abc`, `MAX_FILE_SIZE_BYTES=0`, `API_PREFIX=api` son rechazados.
  - Unitarias: defaults de desarrollo continúan funcionando.
  - Estática: `npm run build` y `npm test` en backend.
- **Criterios de aceptación:**
  - Producción no arranca con CORS por defecto ni sin variables obligatorias.
  - `VITE_API_URL` queda documentado como build arg, no como variable runtime.
  - Ningún mensaje incluye secretos.

---

### S1-02 — Validación segura de secretos JWT

- **Identificador:** S1-02
- **Clasificación:** Imprescindible
- **Alcance:** **únicamente** validación y configuración segura de `JWT_SECRET` y `JWT_REFRESH_SECRET`.
- **Problema detectado:** la validación de longitud y placeholder ya existe en `security.ts`, pero Compose inyecta un secreto placeholder rechazable y omite `JWT_REFRESH_SECRET`. También falta documentar generación/rotación sin versionar valores.
- **Evidencia y ruta del archivo:**
  - `backend/src/config/security.ts:10-17` — longitud mínima 32 y rechazo de placeholders.
  - `backend/src/config/env.ts:13-18` — ambos secrets obligatorios y distintos.
  - `docker-compose.yml:22` — valor placeholder para `JWT_SECRET`; ausencia de `JWT_REFRESH_SECRET`.
- **Causa raíz:** la validación de secrets no se propagó de forma consistente a todos los entornos de ejecución ni a la documentación operativa.
- **Solución propuesta:**
  1. Mantener ambos secrets obligatorios, distintos, con longitud mínima y rechazo de placeholders en producción.
  2. Referenciarlos siempre como `${JWT_SECRET}` y `${JWT_REFRESH_SECRET}` en Compose; nunca como literales.
  3. Documentar procedimiento de generación y rotación fuera del repositorio, sin mostrar valores.
  4. Añadir tests de validación de secrets y de ausencia de secretos en mensajes/logs.
  5. No tocar firma/verificación JWT, claims, refresh ni revocación.
- **Archivos que se modificarían:**
  - `backend/src/config/env.ts` (solo reglas secret-specific; S1-01 posee el esquema general)
  - `backend/src/config/security.test.ts`
  - `backend/.env.example`
  - `docker-compose.yml`
  - `README.md`
  - Nuevo: `.env.compose.example`
- **Riesgos:** rotación real de secrets invalidaría sesiones activas. Mitigación: este sprint solo documenta el procedimiento; cualquier rotación requiere aprobación y ventana de gracia separada.
- **Dependencias:** S1-01. Sin nuevas librerías.
- **Pruebas necesarias:**
  - Unitarias: secret corto, placeholder e igualdad entre access/refresh son rechazados.
  - Unitarias: mensaje de error no contiene el valor del secret.
  - Estática: Compose contiene referencias `${...}`, no valores literales.
- **Criterios de aceptación:**
  - No se modifica `auth.middleware.ts` ni `auth.service.ts`.
  - No se añaden `iss`, `aud`, `algorithms`, claims obligatorios ni rotación/revocación.
  - Compose referencia secrets sin valores reales.

---

### S1-03 — Docker Compose

- **Identificador:** S1-03
- **Clasificación:** Imprescindible
- **Problema detectado:** Compose no puede arrancar con las validaciones actuales: falta `JWT_REFRESH_SECRET`, usa un placeholder inválido, no configura CORS, no define build args de Vite y no alinea puertos con `backend/Dockerfile` (`EXPOSE 8080` vs `PORT=4000`). Además, frontend y backend no deben asumirse en el mismo puerto.
- **Evidencia y ruta del archivo:**
  - `docker-compose.yml:18-25` — entorno del backend con credenciales literales y secret inválido.
  - `docker-compose.yml:27-29` — `depends_on` espera solo PostgreSQL; backend sin healthcheck.
  - `docker-compose.yml:31-34` — frontend sin `build.args` ni `VITE_API_URL`.
  - `backend/Dockerfile:29` — `EXPOSE 8080`, mientras Compose usa `4000:4000`.
  - `frontend/nginx.conf:1-7` — sirve SPA pero no proxy `/api`.
- **Causa raíz:** Compose fue escrito con valores de ejemplo y no consume el contrato definido por los Dockerfiles.
- **Solución propuesta:**
  1. Usar `env_file` externo e ignorado por git; referenciar secretos con `${...}`.
  2. Aceptar el contrato de S1-04: backend escucha `8080`, nginx escucha `80`, PostgreSQL escucha `5432`.
  3. Publicar backend en host `8080`; si se habilita nginx, publicarlo en host `3000`, nunca en `8080`.
  4. No publicar PostgreSQL en el host por defecto; solo exposición opcional `5432` para depuración local con autorización.
  5. Para el flujo oficial local, el backend sirve la SPA en `http://localhost:8080` con `VITE_API_URL=/api/v1`.
  6. Para el flujo alternativo nginx, usar `http://localhost:3000` y proxy `location /api/ → http://backend:8080/api/v1/`; si no se usa proxy, CORS debe incluir `http://localhost:3000`.
  7. Pasar `VITE_API_URL` como `build.arg` antes del `npm run build`; cambiarlo en runtime no altera el bundle.
  8. Añadir healthcheck del backend usando liveness, no diagnóstico profundo.
- **Archivos que se modificarían:**
  - `docker-compose.yml`
  - `backend/.env.example`
  - `frontend/.env.example`
  - `README.md`
  - Nuevo: `.env.compose.example`
- **Riesgos:** cambiar puertos rompe flujos locales previos. Mitigación: documentar migración `4000 → 8080` y validar con `docker compose config`.
- **Dependencias:** S1-01, S1-02, S1-04, S1-07. No depende de S1-05 ni de plataformas externas.
- **Pruebas necesarias:**
  - `docker compose config` sin errores.
  - Verificación de mapeos: `8080:8080` backend, `3000:80` nginx si aplica, PostgreSQL sin puerto host por defecto.
  - `curl http://localhost:8080/api/v1/health` → 200.
  - Inspección del bundle: contiene `/api/v1`, no `localhost:4000`.
  - Preflight CORS solo si se usa API absoluta desde `localhost:3000`.
- **Criterios de aceptación:**
  - No hay colisión de puertos entre backend y frontend.
  - Queda documentado cuál flujo es oficial y cuál alternativo.
  - No aparecen secretos ni placeholders inválidos en el archivo versionado.

---

### S1-04 — Dockerfiles

- **Identificador:** S1-04
- **Clasificación:** Imprescindible
- **Problema detectado:** falta `.dockerignore`, las imágenes ejecutan como root, la imagen backend copia `node_modules` completo con devDependencies y tests compilados, y el Dockerfile frontend no declara `VITE_API_URL` ni proxy `/api`.
- **Evidencia y ruta del archivo:**
  - `backend/Dockerfile:17` — `COPY backend/ ./` sin `.dockerignore`.
  - `backend/Dockerfile:25` — copia `node_modules` completo.
  - `backend/Dockerfile:24` + `backend/tsconfig.json:17` — `dist` incluye `*.test.ts`.
  - `backend/Dockerfile:20-30` — sin `USER` no root.
  - `frontend/Dockerfile:1-11` — sin `ARG VITE_API_URL`.
  - `frontend/nginx.conf:1-7` — sin `/api` proxy.
- **Causa raíz:** no hay política de build context, usuario runtime ni contrato de build args entre Dockerfiles y Compose.
- **Dirección de dependencia corregida:** S1-04 define el contrato de imágenes; S1-03 lo consume. No hay dependencia inversa.
- **Solución propuesta:**
  1. Declarar `ARG VITE_API_URL=/api/v1` antes del `npm run build` en ambas imágenes que compilen frontend.
  2. Backend como imagen oficial: compila React con `/api/v1` y sirve `frontend-dist`; `EXPOSE 8080`; `CMD ["node","dist/app.js"]`.
  3. Frontend nginx como alternativa: `EXPOSE 80`; proxy `/api/` a `http://backend:8080/api/v1/`; no publicar 8080 en este contenedor.
  4. Crear `.dockerignore` en backend y frontend excluyendo `.env`, `node_modules`, `dist`, `*.log`, `storage/`, `.git`.
  5. Instalar solo dependencias de producción en runtime, conservando Prisma CLI en la etapa que ejecuta migraciones.
  6. Excluir tests del build mediante `tsconfig.build.json`.
  7. Usar usuario no root y garantizar permisos de escritura solo sobre `STORAGE_ROOT`.
  8. `HEALTHCHECK` opcional debe apuntar a liveness, nunca a diagnóstico profundo.
- **Archivos que se modificarían:**
  - `backend/Dockerfile`
  - `frontend/Dockerfile`
  - `frontend/nginx.conf`
  - `backend/tsconfig.json` o nuevo `backend/tsconfig.build.json`
  - Nuevos: `backend/.dockerignore`, `frontend/.dockerignore`
- **Riesgos:** `npm ci --omit=dev` puede romper `release_command` si no se conserva Prisma CLI en la etapa correcta; usuario no root puede fallar al escribir storage. Mitigación: verificar capas y permisos con build local.
- **Dependencias:** S1-01 y S1-07. Puede ejecutarse en paralelo con S1-02 y S1-08.
- **Pruebas necesarias:**
  - `docker build` local de ambas imágenes.
  - Inspección de capas: ausencia de `.env`, tests, devDependencies y storage.
  - `docker inspect` del usuario efectivo distinto de root.
  - Verificación de `VITE_API_URL` dentro del bundle.
  - Smoke de SPA fallback y `/api/v1/health`.
- **Criterios de aceptación:**
  - Backend `8080`, frontend nginx `80`; contrato documentado y consumido por Compose.
  - No se asume que ambos servicios usan el mismo puerto.
  - Imagen oficial sigue siendo la del backend sirviendo SPA.

---

### S1-05 — CORS

- **Identificador:** S1-05
- **Clasificación:** Imprescindible
- **Problema detectado:** `CORS_ORIGIN` por defecto es `http://localhost:5173` incluso en producción; Fly no define la variable, por lo que la política real depende del despliegue.
- **Evidencia y ruta del archivo:**
  - `backend/src/config/env.ts:24` — default `http://localhost:5173`.
  - `backend/src/app.ts:18` — `cors({ origin: env.corsOrigin, credentials: true, ... })`.
  - `fly.toml:10-13` — `[env]` sin `CORS_ORIGIN`.
  - `docker-compose.yml:18-25` — sin `CORS_ORIGIN`.
- **Causa raíz:** CORS se trata como opcional con default de desarrollo en lugar de política explícita por entorno.
- **Solución propuesta:**
  1. `CORS_ORIGIN` obligatorio en producción; lista separada por comas, normalizada, sin `*`.
  2. `credentials: true` solo con orígenes explícitos.
  3. Fly oficial: configurar el origen público real de la app; no depender del default.
  4. Compose oficial local: mismo origen del backend (`http://localhost:8080`) porque la SPA se sirve desde él.
  5. Compose alternativo nginx: `http://localhost:3000` solo si se usa API absoluta; con proxy `/api` no es necesario para el navegador.
  6. Railway/Netlify: documentar valores requeridos, sin aplicar cambios en este sprint.
- **Archivos que se modificarían:**
  - `backend/src/config/env.ts`
  - `backend/src/app.ts`
  - `backend/.env.example`
  - `docker-compose.yml`
  - `fly.toml`
  - `README.md`
  - Nuevo: `backend/src/config/env.test.ts`
- **Riesgos:** lista mal formada bloquea el frontend real. Mitigación: validar en arranque y probar preflight antes de cualquier despliegue aprobado.
- **Dependencias:** S1-01 y S1-06. No modifica `railway.json` ni configs Netlify.
- **Pruebas necesarias:**
  - Unitarias de parsing y normalización de orígenes.
  - `OPTIONS /api/v1/auth/login` con origen permitido → headers correctos.
  - Origen no permitido → sin `Access-Control-Allow-Origin`.
  - Verificación de que no se usa `*` con `credentials: true`.
- **Criterios de aceptación:**
  - Producción no arranca con CORS por defecto.
  - Solo Fly y Compose reciben cambios efectivos.
  - Alternativas quedan documentadas, no modificadas.

---

### S1-06 — Fly.io, Railway y Netlify

- **Identificador:** S1-06
- **Clasificación:** Imprescindible en Fly.io; documental en Railway y Netlify.
- **Problema detectado:** Fly expone `/api/v1/health` pero no declara checks HTTP; el servicio usa migraciones en `release_command`; Railway repite migración en `startCommand`; existen dos configs de Netlify, una con ruta absoluta local, y ninguna define claramente la API URL de build.
- **Evidencia y ruta del archivo:**
  - `fly.toml:7-8` — `release_command = 'npx prisma migrate deploy'`.
  - `fly.toml:15-26` — sin `[http_service.checks]`.
  - `railway.json:8-9` — `startCommand` con migrate + healthcheckPath.
  - `netlify.toml:1-17` — config canónica sin `VITE_API_URL`.
  - `frontend/.netlify/netlify.toml:10` — `publish` con ruta absoluta local.
- **Decisión de plataforma:**
  - **Oficial de producción:** Fly.io, app `repositorio-g-g5xq`, imagen backend que sirve SPA.
  - **Alternativa PaaS:** Railway, misma imagen backend; cambio diferido.
  - **Alternativa estática:** Netlify, solo frontend; requiere API externa y CORS explícito; cambio diferido.
  - No se modifican las tres simultáneamente sin justificación y aprobación.
- **Solución propuesta:**
  1. Modificar solo `fly.toml` en este sprint: check de liveness, `CORS_ORIGIN`, `PUBLIC_BASE_URL` y señales/timeouts coherentes con S1-09.
  2. Mantener `release_command` como único propietario de migraciones en Fly; **no ejecutar migraciones ahora**.
  3. Documentar en README la matriz oficial/alternativas: builder, env vars, puerto interno, health, propietario de migraciones.
  4. Railway: solo lectura y documentación de la duplicidad de migración; corrección pendiente de aprobación.
  5. Netlify: solo lectura y documentación de la duplicidad de config y `VITE_API_URL`; consolidación pendiente de aprobación.
- **Archivos que se modificarían:**
  - `fly.toml`
  - `README.md`
- **Archivos solo leídos/documentados en este sprint:**
  - `railway.json`
  - `netlify.toml`
  - `frontend/.netlify/netlify.toml`
- **Riesgos:** cambiar plataforma oficial sin aprobación genera despliegues no deseados. Mitigación: no desplegar; validar sintaxis localmente. Fly trial apaga máquinas a los 5 min; solo documentar, no resolver con tarjeta aquí.
- **Dependencias:** S1-01, S1-07 y S1-09 para el valor de `kill_timeout`.
- **Pruebas necesarias:**
  - Validación sintáctica de `fly.toml`.
  - Revisión de matriz README sin valores secretos.
  - Verificación de variables configuradas sin imprimirlas.
  - Confirmación de que no se ejecutó `fly deploy`, `railway up` ni build Netlify.
- **Criterios de aceptación:**
  - Queda explícito que Fly es la producción oficial.
  - Railway y Netlify figuren como alternativas no modificadas.
  - No se ejecutan migraciones ni despliegues.

---

### S1-07 — Healthcheck, readiness y diagnóstico PostgreSQL

- **Identificador:** S1-07
- **Clasificación:** Imprescindible
- **Problema detectado:** `/api/v1/health` es estático; Compose verifica PostgreSQL con `pg_isready` pero no la disponibilidad real de la API; no existe separación entre liveness, readiness y diagnóstico profundo.
- **Evidencia y ruta del archivo:**
  - `backend/src/routes/index.ts:15-17` — handler estático `{status:'ok', timestamp}`.
  - `backend/src/config/prisma.ts:8-17` — reintentos de conexión al arranque.
  - `fly.toml:15-26` — sin checks.
  - `docker-compose.yml:10-14,27-29` — DB healthcheck, backend sin healthcheck.
- **Definición obligatoria:**
  - **Liveness:** `GET /api/v1/health`. Sin consultas a PostgreSQL. Contrato actual backward-compatible: `status`, `service`, `timestamp`. Lo usa Fly y el check de proceso de Compose. Nunca debe marcar unhealthy por DB caída.
  - **Readiness:** `GET /api/v1/health/ready` propuesto. Ejecuta `prisma.$queryRaw\`SELECT 1\``. Responde `200` con `{status:'ready', checks:{database:'ok'}}` o `503` con `{status:'not_ready', checks:{database:'error'}}`. Sin `DATABASE_URL`, mensajes crudos de Prisma, stack traces ni versión del motor. Lo usa Compose para `depends_on: condition: service_healthy` y diagnóstico de arranque.
  - **Diagnóstico profundo:** `GET /api/v1/health/diagnostics` propuesto, **no incluido en el check público de la plataforma**. Solo se habilita si se aprueba exponerlo detrás de red interna/Compose o de autorización ADMIN existente, sin cambios de JWT. Devuelve como máximo `db: ok|error`, `latency_ms` y `checkedAt`. Si no se aprueba ese control, Sprint 1 deja solo readiness y documenta el diagnóstico como procedimiento manual.
- **Causa raíz:** un único endpoint estático intentaba cubrir tres necesidades distintas.
- **Solución propuesta:**
  1. Extraer helper de ping en `prisma.ts` reutilizable por readiness y diagnóstico.
  2. Mantener `/health` sin cambios de forma.
  3. Añadir `/ready` y, solo si se aprueba su control de acceso, `/diagnostics`.
  4. Compose usa `/health` para el contenedor y `/ready` como señal de dependencia.
  5. Fly usa `/health` como check de liveness; no usa diagnóstico profundo.
  6. No ejecutar migraciones desde ningún healthcheck.
- **Archivos que se modificarían:**
  - `backend/src/routes/index.ts`
  - `backend/src/config/prisma.ts`
  - `docker-compose.yml`
  - `fly.toml`
  - `README.md`
  - Nuevo: `backend/src/routes/index.test.ts`
- **Riesgos:** exigir DB en liveness provoca falsos unhealthy durante cold start. Mitigación: separación estricta de endpoints. Riesgo de filtrado: mitigado con respuesta cerrada y sin errores crudos.
- **Dependencias:** S1-01. Puede ejecutarse en paralelo con S1-02, S1-04 y S1-08.
- **Pruebas necesarias:**
  - Unitarias: `/health` responde 200 sin llamar a Prisma.
  - Unitarias: `/ready` 200/503 según `SELECT 1`.
  - Unitarias: `/diagnostics` no contiene `DATABASE_URL`, stack, query ni mensaje crudo.
  - Smoke local: `curl /api/v1/health` y `curl /api/v1/health/ready`.
  - Revisión: checks de Fly apuntan solo a liveness.
- **Criterios de aceptación:**
  - Tres conceptos documentados y no mezclados.
  - Liveness sobrevive a DB caída; readiness la detecta.
  - Diagnóstico profundo no expone información sensible.

---

### S1-08 — Logging estructurado

- **Identificador:** S1-08
- **Clasificación:** Imprescindible
- **Problema detectado:** el middleware de errores solo llama a `console.error` cuando no es producción; no hay request ID, method, path ni sanitización centralizada. También existe riesgo de duplicar logs entre request context y error handler.
- **Evidencia y ruta del archivo:**
  - `backend/src/middlewares/error.middleware.ts:27-29` — logging condicionado a `!env.isProd`.
  - `backend/src/app.ts:14-37` — sin middleware de request id ni access log.
  - `backend/package.json:21-44` — sin logger estructurado.
  - `frontend/src/components/ErrorBoundary.tsx:19-21` — solo `console.error`, fuera del alcance backend de este sprint.
- **Causa raíz:** no existe una capa de observabilidad con políticas de redacción y propiedad única del registro.
- **Solución propuesta:**
  1. Crear logger interno JSON sin nueva dependencia: `timestamp`, `level`, `requestId`, `method`, `path`, `status`, `code`, `message`.
  2. Middleware de request ID usando UUID nativo de Node; propagar header `X-Request-Id`.
  3. Redacción obligatoria de `Authorization`, `Cookie`, `Set-Cookie`, `password`, `token`, `secret`, `JWT_*`, `DATABASE_URL`, correos y nombres completos. El body de la request no se registra por defecto.
  4. Encabezados permitidos solo: `content-type`, `user-agent`, `accept`, `x-request-id`.
  5. **Un único registro por resultado:** `request.completed` para respuestas `<500` emitido por request context; `request.failed` para `>=500` emitido por error handler, con el mismo `requestId`. Request context suprime su log de completado cuando el status final es `>=500`.
  6. Logs de arranque/cierre son eventos de proceso, no duplican logs de request.
  7. El envelope de error al cliente se mantiene; `requestId` en el body solo si se aprueba como adición backward-compatible. El header siempre presente.
- **Archivos que se modificarían:**
  - `backend/src/middlewares/error.middleware.ts`
  - `backend/src/app.ts`
  - `backend/src/config/env.ts` (`LOG_LEVEL`)
  - Nuevos: `backend/src/config/logger.ts`, `backend/src/middlewares/request-context.middleware.ts`, tests de logger/redacción
- **Riesgos:** PII o secretos en logs; duplicidad de eventos. Mitigación: allowlist de headers, redacción y tests de “exactly one”.
- **Dependencias:** S1-01 y S1-07. No depende de auth.
- **Pruebas necesarias:**
  - Unitarias: redacción elimina claves sensibles y patrones de token.
  - Unitarias: 500 en producción genera un solo `request.failed`.
  - Unitarias: 200 genera un solo `request.completed`; 500 no genera `request.completed`.
  - Integración: respuesta incluye `X-Request-Id`.
  - Revisión manual: logs sin secretos ni bodies.
- **Criterios de aceptación:**
  - Todo 5xx en producción queda registrado una sola vez.
  - Secretos y datos sensibles nunca aparecen.
  - `X-Request-Id` se conserva de extremo a extremo.

---

### S1-09 — Graceful Shutdown

- **Identificador:** S1-09
- **Clasificación:** Recomendado
- **Problema detectado:** `app.listen(...)` no guarda el `Server`; no hay `SIGTERM`/`SIGINT`; `prisma.$disconnect()` solo se llama en fallo de arranque. Con auto-stop de Fly, las conexiones pueden cortarse abruptamente, especialmente durante descargas PDF.
- **Evidencia y ruta del archivo:**
  - `backend/src/app.ts:39-54` — bootstrap sin cierre controlado.
  - `backend/src/config/prisma.ts:4-6` — cliente Prisma global.
  - `fly.toml:18-20` — `auto_stop_machines = 'stop'`, `auto_start_machines = true`.
- **Compatibilidad revisada:**
  - Runtime existente: Node 20 Alpine y CommonJS.
  - Express 4: `app.listen()` devuelve `http.Server`, válido para `server.close()`.
  - Node 18+: `server.closeIdleConnections()` disponible; no requiere nueva dependencia.
  - Se mantiene `export default app` y el guardián `require.main === module`.
  - No se cambia el patrón de imports, módulos ni librerías.
- **Solución propuesta:**
  1. Capturar el `Server` devuelto por `app.listen`.
  2. Registrar `SIGTERM`/`SIGINT`: dejar de aceptar nuevas conexiones, drenar requests activas, cerrar servidor, desconectar Prisma y salir con código 0.
  3. Seguir `req`/`res` con contador de requests activas usando eventos `finish`/`close` de la respuesta.
  4. No desconectar Prisma mientras una descarga PDF esté en curso; el helper de PDF usa el mismo cliente Prisma y necesita drenaje.
  5. Timeout configurable `SHUTDOWN_DRAIN_TIMEOUT_MS`, por defecto `30000` ms, superior al tiempo prudente de una descarga de 20 MB. Si vence, registrar warning y forzar cierre controlado.
  6. Usar el logger de S1-08 para inicio/fin del shutdown y motivo de señal.
  7. S1-06 documenta/aplica en Fly `kill_signal = SIGTERM` y `kill_timeout` >= timeout de drenaje, sujeto a aprobación.
- **Archivos que se modificarían:**
  - `backend/src/app.ts`
  - `backend/src/config/env.ts` (`SHUTDOWN_DRAIN_TIMEOUT_MS`)
  - `backend/src/config/logger.ts`
  - Nuevo: `backend/src/app.shutdown.test.ts`
- **Riesgos:** timeout corto corta PDFs; demasiado largo retrasa despliegues. Mitigación: 30 s por defecto y configuración por entorno. Prisma no debe desconectarse antes del drenaje.
- **Dependencias:** S1-06, S1-07 y S1-08. Sin nuevas librerías.
- **Pruebas necesarias:**
  - Enviar `SIGTERM` a proceso local y verificar logs de shutdown.
  - Simular request larga/PDF y verificar que termina antes de `prisma.$disconnect()`.
  - Verificar que no quedan conexiones Prisma abiertas.
  - Verificar que nuevas conexiones son rechazadas tras iniciar drenaje.
  - Verificar exit code 0 tras drenaje.
- **Criterios de aceptación:**
  - Compatible con Node 20/Express 4 sin cambios de patrón de módulos.
  - Descargas PDF en curso no se cortan prematuramente.
  - No se pierden logs durante el apagado.

---

### S1-10 — Configuración, documentación y limpieza controlada

- **Identificador:** S1-10
- **Clasificación:** Imprescindible
- **Problema detectado:** no existe una guía única que distinga desarrollo, pruebas y producción; hay artefactos de build versionados y doble config Netlify. El plan anterior proponía eliminar archivos trackeados sin autorización.
- **Evidencia y ruta del archivo:**
  - `frontend/tsconfig.tsbuildinfo`, `frontend/tsconfig.node.tsbuildinfo` — artefactos de build versionados.
  - `frontend/.netlify/netlify.toml` — config duplicada con ruta absoluta local.
  - `.gitignore:1-8` — no cubre `*.tsbuildinfo`, `storage/` ni `.env.*.local`.
  - `backend/src/config/env.ts:21,33` — `NODE_ENV` por defecto `development`.
- **Causa raíz:** falta una Convención de Configuración como Código y una política explícita de artefacts versionados.
- **Solución propuesta:**
  1. Documentar perfiles `development`, `test`, `production`, con variables obligatorias, build args y comandos de verificación.
  2. Ajustar `.gitignore` para `*.tsbuildinfo`, `storage/`, `.env.*.local` y `*.log`, sin eliminar nada.
  3. Añadir `backend/tsconfig.build.json` para excluir tests y source maps de producción.
  4. Unificar documentación de `VITE_API_URL`: `/api/v1` en build oficial; valor absoluto solo en alternativas.
  5. Listar candidatos a retirar del control de versiones en sección separada; **no retirarlos en este sprint**.
  6. README con matriz: entorno → comandos → variables → puerto → health → propietario de migraciones.
- **Archivos que se modificarían:**
  - `README.md`
  - `.gitignore`
  - `backend/tsconfig.build.json` (nuevo)
  - `backend/package.json` y `frontend/package.json` (solo scripts de verificación, sin instalar dependencias)
  - `backend/.env.example`
  - `frontend/.env.example`
- **Riesgos:** tocar `.gitignore` no elimina archivos ya trackeados; puede dar falsa sensación de limpieza. Mitigación: sección explícita de candidatos y autorización separada.
- **Dependencias:** todas las tareas anteriores.
- **Pruebas necesarias:**
  - Verificación de builds backend/frontend.
  - `npm test` backend.
  - `docker compose config`.
  - Revisión de que no hay secretos en archivos trackeados.
  - Confirmación de que no se ejecutó ningún `git rm`.
- **Criterios de aceptación:**
  - Un desarrollador puede levantar el entorno siguiendo solo README.
  - Candidatos a retirar están listados, no eliminados.
  - No se elimina funcionalidad ni archivo versionado sin aprobación.

---

## 3. Contrato Docker y comunicación

### 3.1 Puertos

| Servicio / flujo | Puerto interno | Puerto externo | URL | Uso |
|---|---:|---:|---|---|
| PostgreSQL en Compose | `5432` | ninguno por defecto | `postgres://...@db:5432/...` | Solo backend; exposición host opcional para depuración |
| Backend oficial (Compose y Fly) | `8080` | host `8080` / Fly `443` vía proxy | `http://localhost:8080` / `https://repositorio-g-g5xq.fly.dev` | API + SPA estática |
| Frontend nginx alternativo | `80` | host `3000` | `http://localhost:3000` | Solo alternativa; nunca `8080` |
| Fly check | `8080` | `443` externo | `/api/v1/health` | Liveness únicamente |

### 3.2 Comunicación frontend-backend

- **Flujo oficial:** navegador → backend `8080`; la misma respuesta sirve SPA y API. `VITE_API_URL=/api/v1`, sin CORS entre orígenes distintos.
- **Flujo nginx alternativo:** navegador → `localhost:3000` → `location /api/` → `backend:8080/api/v1`. `VITE_API_URL=/api/v1` para que el bundle use ruta relativa.
- **Flujo con API absoluta:** solo si se decide no usar proxy; `VITE_API_URL=http://localhost:8080/api/v1` y `CORS_ORIGIN=http://localhost:3000`. No es el default.
- No se asume puerto compartido entre frontend y backend.

### 3.3 `VITE_API_URL` durante compilación

- Vite sustituye `import.meta.env.VITE_API_URL` al generar el bundle.
- Debe pasarse como `ARG VITE_API_URL=...` o variable de entorno **antes** de `npm run build`.
- Cambiar `VITE_API_URL` en el contenedor ya construido no cambia el JavaScript servido.
- El fallback `http://localhost:4000/api/v1` de `frontend/src/api/axios.ts:4` es solo de desarrollo y no debe aparecer en bundles de producción.
- Cada plataforma debe documentar el valor exacto usado en su build.

---

## 4. Plataformas: oficial y alternativas

| Plataforma | Rol | Acción en Sprint 1 | Migraciones | Acción diferida |
|---|---|---|---|---|
| Fly.io | **Producción oficial** | Modificar `fly.toml`: liveness, CORS, PUBLIC_BASE_URL, señales/timeouts | `release_command` sigue siendo propietario; no ejecutar | Ninguna dentro de Sprint 1 |
| Railway | Alternativa PaaS | Solo lectura y documentación | Documentar duplicidad actual; no corregir aún | Corregir `startCommand` en aprobación separada |
| Netlify | Alternativa estática | Solo lectura y documentación | No aplica | Consolidar configs y `VITE_API_URL` en aprobación separada |

No se ejecutan `fly deploy`, `railway up`, builds Netlify, migraciones ni reinicios de plataforma durante la planificación ni como parte autorizada de este sprint.

---

## 5. Orden de ejecución y paralelismo

| Fase | Tareas | Regla |
|---|---|---|
| A — Base | S1-01 | Bloquea a todas; define esquema y contrato de build |
| B — Paralelo | S1-02, S1-04, S1-07, S1-08 | Todas dependen solo de S1-01; no se tocan entre sí |
| C — Paralelo | S1-03, S1-06 | S1-03 requiere S1-02/S1-04/S1-07; S1-06 requiere S1-07 |
| D — Paralelo | S1-05, S1-09 | S1-05 requiere S1-06; S1-09 requiere S1-06/S1-07/S1-08 |
| E — Cierre | S1-10 | Consolida documentación y candidatos de limpieza |

Dependencias correctas, sin ciclos:

```text
S1-01 → S1-02 → S1-03
S1-01 → S1-04 → S1-03
S1-01 → S1-07 → S1-03
S1-01 → S1-07 → S1-06 → S1-05
S1-01 → S1-08 → S1-09
S1-01 → S1-07 → S1-06 → S1-09
S1-01..S1-09 → S1-10
```

Se elimina la dependencia inversa `S1-03 → S1-04` del plan anterior. Compose nunca define el contrato de imágenes; lo consume.

---

## 6. Criterios de aceptación globales

- No se elimina ninguna funcionalidad existente.
- No se modifica código fuente, Dockerfiles, configuraciones, dependencias ni base de datos sin aprobación posterior.
- No se ejecutan migraciones, instalaciones ni despliegues.
- No se eliminan archivos versionados; los candidatos se listan y esperan autorización.
- No se muestran secretos ni valores sensibles.
- JWT en Sprint 1 se limita a secretos; auth y claims quedan para Sprint 2.
- Fly es la única plataforma modificada; Railway y Netlify solo documentadas.
- Liveness, readiness y diagnóstico profundo no se mezclan.
- Logging no filtra secretos, no duplica registros y conserva `X-Request-Id`.
- Shutdown es compatible con Node 20/Express 4 y drena PDFs.
- Cada tarea se verifica con prueba documentada antes de marcarse completada.

---

## 7. Registro de cambios de planificación

1. **JWT separado:** S1-02 se limitó a validación/configuración de secretos. Se eliminaron de Sprint 1 `issuer`, `audience`, `algorithms`, claims obligatorios, cambios en autenticación, refresh y revocación. Esos puntos pasan a **Tareas expresamente excluidas / Sprint 2**.
2. **Docker:** se invirtió la dependencia `S1-04 → S1-03`. Se definieron puertos internos/externos, se prohibió asumir puerto compartido y se aclaró que `VITE_API_URL` se resuelve en tiempo de build de Vite.
3. **Plataformas:** Fly.io quedó como producción oficial; Railway y Netlify como alternativas documentadas. Se eliminó la modificación simultánea de las tres. No hay migraciones ni despliegues.
4. **Healthcheck:** se sustituyó el único endpoint por liveness, readiness y diagnóstico profundo; este último Sin exponer información sensible y sujeto a control de acceso/aprobación.
5. **Logging:** se añadieron redacción de secretos/PII, allowlist de headers, un único registro por resultado y conservación obligatoria de `X-Request-Id`.
6. **Graceful Shutdown:** se revisó compatibilidad con Node 20/Express 4 y se añadió drenaje de descargas PDF antes de `prisma.$disconnect()`.
7. **Limpieza:** se prohibió eliminar archivos versionados. Los artefactos candidatos ahora figuran por separado y requieren autorización expresa.
8. **Dependencias:** se corrigió el orden, se eliminó la circularidad y se identificaron los grupos paralelos A–E.

---

## 8. Alcance definitivo propuesto

**Incluido en Sprint 1:**
- S1-01 entorno y contrato de build.
- S1-02 secretos JWT, sin cambios de auth.
- S1-03 Compose con puertos y comunicación explícitos.
- S1-04 Dockerfiles como contrato de imágenes.
- S1-05 CORS solo para Fly y Compose.
- S1-06 Fly oficial; alternativas documentadas.
- S1-07 liveness, readiness y diagnóstico profundo sin datos sensibles.
- S1-08 logger con redacción, no duplicación y request ID.
- S1-09 graceful shutdown compatible y con drenaje de PDFs.
- S1-10 documentación, `.gitignore` y lista de candidatos a retirar, sin eliminación.

**No incluido:** cualquier cambio funcional de autenticación, migraciones, despliegues, instalación de dependencias, modificación simultánea de plataformas alternativas y eliminación de archivos.

---

## 9. Archivos afectados

### 9.1 Modificación propuesta — requiere aprobación

**Backend**
- `backend/src/config/env.ts`
- `backend/src/config/security.test.ts`
- `backend/src/config/prisma.ts`
- `backend/src/config/env.test.ts` (nuevo)
- `backend/src/config/logger.ts` (nuevo)
- `backend/src/app.ts`
- `backend/src/app.shutdown.test.ts` (nuevo)
- `backend/src/middlewares/error.middleware.ts`
- `backend/src/middlewares/request-context.middleware.ts` (nuevo)
- `backend/src/routes/index.ts`
- `backend/src/routes/index.test.ts` (nuevo)
- `backend/tsconfig.json` o `backend/tsconfig.build.json` (nuevo)
- `backend/package.json` (solo scripts)
- `backend/.env.example`
- `backend/Dockerfile`
- `backend/.dockerignore` (nuevo)

**Frontend / plataforma**
- `frontend/.env.example`
- `frontend/Dockerfile`
- `frontend/nginx.conf`
- `frontend/.dockerignore` (nuevo)
- `frontend/package.json` (solo scripts)
- `docker-compose.yml`
- `.env.compose.example` (nuevo)
- `fly.toml`
- `.gitignore`
- `README.md`

### 9.2 Solo lectura / documentación en este sprint

- `backend/src/middlewares/auth.middleware.ts`
- `backend/src/modules/auth/auth.service.ts`
- `frontend/src/api/axios.ts`
- `railway.json`
- `netlify.toml`
- `frontend/.netlify/netlify.toml`

### 9.3 Candidatos a retirar del control de versiones — NO retirar sin autorización expresa

- `frontend/tsconfig.tsbuildinfo`
- `frontend/tsconfig.node.tsbuildinfo`
- Cualquier `*.log` que aparezca trackeado tras la auditoría.
- Cualquier archivo bajo `storage/` que se confirme como artefacto generado y no como contenido institucional.
- `frontend/.netlify/netlify.toml` solo como candidato a consolidación, no a eliminación automática.

No se ejecutará `git rm`, `rm`, ni equivalente sobre estos archivos.

---

## 10. Dependencias

| Tarea | Depende de | Bloquea a | Paralela con |
|---|---|---|---|
| S1-01 | — | Todas | — |
| S1-02 | S1-01 | S1-03 | S1-04, S1-07, S1-08 |
| S1-04 | S1-01 | S1-03 | S1-02, S1-07, S1-08 |
| S1-07 | S1-01 | S1-03, S1-06, S1-09 | S1-02, S1-04, S1-08 |
| S1-08 | S1-01 | S1-09 | S1-02, S1-04, S1-07 |
| S1-03 | S1-02, S1-04, S1-07 | S1-10 | S1-06 |
| S1-06 | S1-07 | S1-05, S1-09 | S1-03 |
| S1-05 | S1-06 | S1-10 | S1-09 |
| S1-09 | S1-06, S1-07, S1-08 | S1-10 | S1-05 |
| S1-10 | S1-01–S1-09 | — | — |

No existen dependencias circulares. La relación Docker/Compose es unidireccional: Dockerfile define, Compose consume.

---

## 11. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Defaults de producción inseguros | CORS abierto o API URL local en bundle | Validación fail-fast y build arg documentado |
| Secretos en Compose o logs | Exposición de credenciales | `${...}`, redacción y tests estáticos |
| Confusión de puertos Docker | Frontend no alcanza API o colisión `8080` | Tabla de puertos y smoke de comunicación |
| `VITE_API_URL` cambiado en runtime | Bundle sigue apuntando a otra API | Inyectar antes del build; verificar bundle |
| Múltiples plataformas modificadas | Despliegues no deseados | Solo Fly; alternativas documentadas |
| Liveness dependiente de DB | Falsos unhealthy en cold start | Liveness simple, readiness separada |
| Diagnóstico con datos sensibles | Fuga de `DATABASE_URL`/stack | Respuesta cerrada y control de acceso |
| Logs duplicados o con PII | Ruido y exposición | Un evento por resultado, allowlist y redacción |
| Shutdown corta PDFs | Pérdida de descargas | Contador de requests y timeout 30 s |
| Prisma desconectado antes de drenar | Errores 500 al cerrar | Desconectar después de `finish`/`close` |
| Eliminación no autorizada | Pérdida de archivos versionados | Prohibición explícita y lista separada |
| Fly trial de 5 min | Interrupción entre pruebas | Documentado; no se compra tarjeta en este sprint |

---

## 12. Pruebas

Todas las pruebas están **pendientes de ejecutar tras aprobación**. No se han ejecutado pruebas en esta revisión y no se inventan resultados.

| ID | Tipo | Prueba | Estado |
|---|---|---|---|
| T-01 | Unitaria | Validación de entorno por perfil y mensajes sin secretos | Pendiente |
| T-02 | Unitaria | Secrets: longitud, placeholder, diferencia access/refresh | Pendiente |
| T-03 | Estática | Ausencia de cambios en `auth.middleware.ts`/`auth.service.ts` | Pendiente |
| T-04 | Configuración | `docker compose config` y mapeos `8080:8080` / `3000:80` | Pendiente |
| T-05 | Build | `VITE_API_URL` presente en bundle; sin `localhost:4000` | Pendiente |
| T-06 | Integración | Backend sirve SPA y `/api/v1/health` en `8080` | Pendiente |
| T-07 | Integración | nginx `/api` proxy alcanza backend, si se habilita | Pendiente |
| T-08 | Unitaria | Liveness no llama a Prisma | Pendiente |
| T-09 | Unitaria | Readiness 200/503 con `SELECT 1` | Pendiente |
| T-10 | Seguridad | Diagnóstico sin `DATABASE_URL`, stack ni errores crudos | Pendiente |
| T-11 | Unitaria | Logger redacta headers, tokens, passwords y PII | Pendiente |
| T-12 | Unitaria | Un solo log por resultado; 500 no genera `request.completed` | Pendiente |
| T-13 | Integración | `X-Request-Id` presente en respuesta y logs | Pendiente |
| T-14 | Integración | `SIGTERM` drena request/PDF antes de desconectar Prisma | Pendiente |
| T-15 | Configuración | `fly.toml` válido; sin deploy ejecutado | Pendiente |
| T-16 | Documental | Matriz Fly/Railway/Netlify sin secretos | Pendiente |
| T-17 | Seguridad estática | No hay secretos en archivos trackeados | Pendiente |
| T-18 | Control | No se ejecutó `git rm`, migración ni instalación | Pendiente |

---

## 13. Criterios de aceptación

1. Sprint 1 no contiene cambios de `issuer`, `audience`, `algorithms`, claims, autenticación, refresh ni revocación.
2. Secretos JWT se validan y referencian sin valores literales ni exposición en logs.
3. Docker define backend `8080`, nginx `80`/host `3000`, PostgreSQL `5432` sin exposición en el host por defecto.
4. Comunicación frontend-backend queda demostrada para flujo oficial y, si aplica, alternativo.
5. `VITE_API_URL` se documenta e inyecta en build, no en runtime.
6. Solo Fly.io se modifica; Railway y Netlify quedan como alternativas documentadas.
7. No se ejecutan migraciones ni despliegues durante la tarea ni sin aprobación posterior.
8. Liveness, readiness y diagnóstico profundo están separados y sin datos sensibles.
9. Logging redacta secretos/PII, evita duplicación y mantiene `X-Request-Id`.
10. Graceful shutdown funciona en Node 20/Express 4 y drena descargas PDF antes de desconectar Prisma.
11. No se elimina ningún archivo versionado; los candidatos están listados y pendientes de autorización.
12. El orden de ejecución no tiene ciclos y declara tareas paralelas.
13. Cada criterio se verifica con una prueba del apartado anterior antes de cerrar la tarea.

---

## 14. Tareas expresamente excluidas

**Trasladas al Sprint 2 o aprobación separada:**
- Añadir `issuer` e `iss` a tokens.
- Añadir `audience` y `aud` a tokens.
- Fijar `algorithms` en firma/verificación JWT.
- Hacer obligatoria la validación de claims.
- Cualquier cambio en `auth.middleware.ts` o `auth.service.ts`.
- Cambios de refresh token, rotación, revocación o logout server-side.
- Cualquier cambio en el flujo de autenticación de usuarios.

**Plataformas:**
- Modificar Railway en este sprint.
- Modificar `netlify.toml` o `frontend/.netlify/netlify.toml` en este sprint.
- Ejecutar migraciones desde `release_command`, `startCommand` o healthcheck.
- Ejecutar `fly deploy`, `railway up` o despliegues Netlify.

**Operaciones prohibidas sin autorización expresa:**
- Instalar dependencias nuevas.
- Ejecutar `npm install` o equivalente con cambios de lockfile.
- Modificar base de datos o Prisma schema.
- Eliminar archivos versionados, incluidos los candidatos listados.
- Mostrar secretos reales.
- Eliminar funcionalidades existentes.
- Sustituir la imagen oficial del backend por nginx como arquitectura de producción sin decisión aprobada.
- Introducir Sentry/APM u otros servicios externos.

---

**Estado final del documento:** propuesta reorganizada, lista para revisión y aprobación expresa. No autoriza implementación.
