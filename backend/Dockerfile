# ── Etapa 1: Construcción de wheels (compiladores solo en build-time) ─────────
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

# ── Etapa 2: Imagen de producción ligera y sin privilegios root (SEC-10) ──────
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Instalar solo librerías de ejecución mínimas (sin gcc)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Instalar dependencias Python desde los wheels construidos
COPY --from=builder /wheels /wheels
COPY requirements.txt .
RUN pip install --no-cache-dir --no-index --find-links=/wheels -r requirements.txt \
    && rm -rf /wheels

# Crear usuario dedicado sin privilegios root
RUN addgroup --system --gid 10001 appgroup \
    && adduser --system --uid 10001 --ingroup appgroup --no-create-home appuser

# Copiar el código fuente del backend asignando propietario no-root
COPY --chown=appuser:appgroup . .

USER appuser

EXPOSE 5000

# Arrancar: ejecutar migraciones con Alembic e iniciar servidor WSGI Gunicorn (sin ejecutar seed demo en producción)
CMD ["sh", "-c", "alembic upgrade head && gunicorn --bind 0.0.0.0:${PORT:-5000} --workers 3 --timeout 120 --access-logfile - --error-logfile - run:app"]
