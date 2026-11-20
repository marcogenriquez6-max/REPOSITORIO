# Sistema de Repositorio Institucional UNIOR

Repositorio institucional universitario con metadatos Dublin Core.

## Stack

- **Frontend:** React + TypeScript + Tailwind CSS (Vite)
- **Backend:** Node.js 20 + Express 4 + TypeScript + Prisma (`/api/v1`)
- **Base de datos:** PostgreSQL 16 (citext, pg_trgm)
- **Almacenamiento:** sistema de archivos local (`backend/storage`) con hash SHA-256

---

## Perfiles de entorno

| Perfil | Uso | Reglas principales |
|---|---|---|
| `development` | Desarrollo local | Defaults seguros; `PORT=4000`; CORS local |
| `test` | Pruebas automatizadas | Igual que desarrollo, sin producción |
| `production` | Fly.io y Compose | `DATABASE_URL`, `CORS_ORIGIN`, `PUBLIC_BASE_URL`, `JWT_SECRET` y `JWT_REFRESH_SECRET` obligatorios; sin comodines CORS |

Variables adicionales: `LOG_LEVEL` (default `info`) y `SHUTDOWN_DRAIN_TIMEOUT_MS` (default `30000`).

Los secretos se generan fuera del repositorio:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Nunca se versionan valores de secretos.

---

## `VITE_API_URL` se resuelve al compilar

Vite sustituye `import.meta.env.VITE_API_URL` durante `npm run build`. Cambiar la variable en el contenedor ya construido **no** cambia el bundle.

| Flujo | Valor de build | Resultado |
|---|---|---|
| Desarrollo con Vite | `http://localhost:4000/api/v1` | Frontend `:5173` → backend `:4000` |
| Oficial (backend sirve SPA) | `/api/v1` | Backend `:8080` sirve SPA + API |
| nginx alternativo | `/api/v1` | nginx `:3000` hace proxy `/api` → backend `:8080` |

El Dockerfile del backend ya usa `ARG VITE_API_URL=/api/v1`. El Dockerfile de nginx acepta el mismo build arg.

---

## Inicio con Docker Compose

1. Copiar la plantilla y completar valores reales fuera del control de versiones:

```bash
cp .env.compose.example .env
```

2. Validar la configuración sin imprimir secretos:

```bash
docker compose config --quiet
```

3. Levantar el flujo oficial:

```bash
docker compose up -d db backend
```

- Backend: `http://localhost:8080`
- Health: `http://localhost:8080/api/v1/health`
- PostgreSQL: interno `5432`, **sin puerto publicado en el host**.
- Compose no ejecuta migraciones automáticamente; ejecutarlas solo con autorización:

```bash
docker compose exec backend npm run prisma:migrate:deploy
```

### Frontend nginx alternativo

No se inicia por defecto. Para probarlo:

```bash
docker compose --profile frontend-alternative up -d
```

- Frontend: `http://localhost:3000` (interno `80`)
- `/api` se proxya a `http://backend:8080/api/v1/`
- Backend: interno/externo `8080`
- No usar `8080` para nginx para evitar colisión con el backend oficial.

---

## Desarrollo local sin contenedores

### Backend

```bash
cd backend
cp .env.example .env
npm ci
npm run prisma:seed
npm run dev
```

API: `http://localhost:4000/api/v1/health`

Antes del seed, completar `JWT_SECRET`, `JWT_REFRESH_SECRET` y las contraseñas `SEED_*` con valores aleatorios y distintos.

### Frontend

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

App: `http://localhost:5173`

---

## Healthchecks

| Endpoint | Tipo | Depende de PostgreSQL | Uso |
|---|---|---:|---|
| `GET /api/v1/health` | Liveness | No | Fly check y Compose healthcheck |
| `GET /api/v1/health/ready` | Readiness | Sí (`SELECT 1`) | Arranque/dependencias |
| `GET /api/v1/health/diagnostics` | Diagnóstico profundo | Sí | Solo direcciones internas/privadas; sin credenciales ni errores crudos |

Ningún healthcheck ejecuta migraciones.

---

## Logging y apagado

- Logs JSON con `timestamp`, `level`, `event`, `requestId`, `method`, `path`, `status` y `durationMs`.
- Un único registro por resultado: `request.completed` o `request.failed`.
- Redacción de `Authorization`, cookies, tokens, passwords, `DATABASE_URL`, correos y nombres completos.
- Toda respuesta incluye `X-Request-Id`.
- `SIGTERM`/`SIGINT` cierran el servidor, drenan requests activas —incluidas descargas PDF— y solo después desconectan Prisma.
- `SHUTDOWN_DRAIN_TIMEOUT_MS=30000` por defecto; Fly usa `kill_timeout = 35`.

---

## Plataformas

| Plataforma | Rol | Estado |
|---|---|---|
| Fly.io (`repositorio-g-g5xq`) | **Producción oficial** | Imagen backend sirviendo SPA; `release_command` propietario de migraciones |
| Railway | Alternativa PaaS | Config documentada; no modificada en Sprint 1 |
| Netlify | Alternativa estática | Config documentada; no modificada en Sprint 1 |

No se ejecutan despliegues ni migraciones desde este repositorio sin aprobación expresa.

---

## Usuarios seed

| Rol | Email |
| --- | --- |
| ADMIN | admin@unior.edu.bo |
| REVISOR | postgrado@unior.edu.bo |
| DEPOSITANTE | estudiante@unior.edu.bo |

Las contraseñas se leen desde `backend/.env`; no se publican credenciales por defecto.

---

## Candidatos a retirar del control de versiones

Solicitan autorización expresa; **no se eliminan en Sprint 1**:

- `frontend/tsconfig.tsbuildinfo`
- `frontend/tsconfig.node.tsbuildinfo`
- Cualquier `*.log` que aparezca trackeado.
- Cualquier archivo bajo `storage/` que se confirme como artefacto generado.
- `frontend/.netlify/netlify.toml` como candidato a consolidación, no a eliminación automática.

`.gitignore` ya evita nuevos artefactos, pero no descarta archivos previamente versionados.
