# 🧪 Guía Rápida de Pruebas y Docker · Las Glorias de Azomalli

Esta guía resume la arquitectura, comandos y funcionamiento general de la suite de pruebas automatizadas y los entornos Docker del proyecto.

---

## ⚡ Comandos Rápidos (Cheat Sheet)

| Nivel de Prueba | Comando | Tiempo aprox. | ¿Requiere Docker? |
| :--- | :--- | :--- | :---: |
| **Unitarias Backend** | `pytest backend/tests/test_models.py -v` | ~1 segundo | ❌ No |
| **Unitarias Frontend** | `cd frontend && npm test` | ~3 segundos | ❌ No |
| **Integración Backend** | `pytest backend/tests/ -v` | ~2 segundos | ⚠️ Requiere PostgreSQL |
| **End-to-End (E2E)** | `docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from e2e_runner` | ~7 segundos | ✅ Sí (Docker Compose) |
| **Limpiar entorno E2E** | `docker compose -f docker-compose.e2e.yml down -v` | ~2 segundos | ✅ Sí |

---

## 🏗️ 1. Arquitectura de la Suite de Pruebas

Las pruebas están organizadas en tres niveles independientes para garantizar velocidad y cobertura completa:

```text
Azomalli/
├── backend/tests/              # 🔹 Pruebas de Backend (Python / Pytest)
│   ├── conftest.py             # Configuración, fixtures y rollback de base de datos
│   ├── test_models.py          # Unitarias: Enums, Hashing Bcrypt, Cuenta, Producto, Pedido y DetallePedido
│   ├── test_api_products.py    # Integración: Endpoints /api/products, filtros y CRUD (crear, editar, archivar, reactivar)
│   ├── test_api_auth.py        # Integración: Flujo de registro, login y tokens JWT
│   ├── test_api_orders.py      # Integración: Endpoints /api/orders, flujo efectivo/Mercado Pago, JSONB y notificaciones WhatsApp
│   ├── test_api_payments.py    # Integración: Endpoints /api/payments/mercadopago/* (preferencia, webhook HMAC e idempotencia, confirm)
│   ├── test_mercadopago_service.py # Unitarias: Servicio Mercado Pago (payload Checkout Pro, sandbox/prod, firma HMAC y mapeo de estados)
│   ├── test_whatsapp_service.py # Unitarias: Servicio WhatsApp Cloud API (normalización E.164, payload plantilla y tolerancia a fallos)
│   └── test_api_clients.py     # Integración: Endpoints /api/clients, CRUD, búsqueda/filtros y ciclo desactivar/activar cuenta
│
├── frontend/src/__tests__/     # 🔹 Pruebas de Frontend (React / Jest + RTL)
│   ├── ProductCard.test.js     # Componente: Render de tarjeta de pan y comprobación interna al agregar al carrito
│   ├── useCart.test.js         # Custom Hook: Lógica del carrito, subtotales y localStorage
│   ├── Navbar.test.js          # Componente: Navegación, enlace Catálogo (/catalogo), botón Mi Perfil y dropdown de usuario
│   ├── CatalogPage.test.js     # Pantalla: Catálogo completo (Figma 229:2), De Temporada (229:203) y Sin resultados (229:406)
│   ├── LoginPage.test.js       # Pantalla: Formulario, diseño Figma, credenciales y errores
│   ├── ProductCustomizationModal.test.js # Modal: Pop-up de personalización (Figma 25:154)
│   ├── CartPage.test.js        # Pantalla: Vista completa de carrito (Figma 15:10487)
│   ├── CheckoutPage.test.js    # Pantalla: Calendario, selector Efectivo vs Mercado Pago, redirección y manejo de error 503
│   ├── paymentService.test.js  # Servicio: Llamadas a /api/payments/mercadopago/preference y /confirm + helpers de estado de pago
│   ├── OrdersPage.test.js      # Pantalla: Mis pedidos en Tabla (Figma 15:10586) y Calendario (Figma 81:1619)
│   ├── OrderDetailPage.test.js # Pantalla: Detalle del pedido, confirmación automática (?payment_id), badge estado_pago y reintento MP
│   ├── AdminCatalogPage.test.js# Pantalla: Catálogo de administración (Figma 15:10955), métricas y acciones
│   ├── AdminProductCreatePage.test.js # Pantalla: Agregar producto (Figma 15:11113), formulario y vista previa
│   ├── AdminProductEditPage.test.js   # Pantalla: Editar y archivar producto (Figma 15:11272)
│   ├── AdminClientsPage.test.js       # Pantalla: Cartera de clientes (Figma 15:11664, 228:383, 228:571, 228:947)
│   ├── AdminClientCreatePage.test.js  # Pantalla: Agregar cliente (Figma 228:7)
│   ├── AdminClientEditPage.test.js    # Pantalla: Editar cliente (Figma 228:195)
│   └── AdminOrdersPage.test.js        # Pantalla: Gestión administrativa de pedidos, actualización de estado y badges de estado_pago
│
└── tests_e2e/                  # 🔹 Pruebas End-to-End (Playwright en Chromium Headless + Docker)
    ├── Dockerfile              # Runner oficial Playwright Python de Microsoft
    ├── requirements.txt        # Dependencias (pytest, playwright, pytest-playwright)
    ├── conftest.py             # Fixtures, viewport y argumentos de navegador
    ├── test_cart_and_catalog.py# Flujos reales de catálogo, filtros y carrito
    ├── test_login.py           # Flujos de inicio de sesión, Mi Perfil en navbar y logout
    ├── test_order_flow.py      # Flujo completo de personalización, carrito, agendar pedido, Mis pedidos y Detalle
    ├── test_admin_products.py  # Flujos de gestión administrativa: catálogo, agregar, editar y archivar producto
    ├── test_admin_clients.py   # Flujos de gestión administrativa: directorio de clientes, crear, editar, desactivar y activar cuenta
    └── test_admin_orders.py    # Flujo completo: actualización de estado por administrador y reflejo en el perfil del cliente
```

---

## 🧩 2. Funcionamiento de Cada Nivel de Prueba

### A. Pruebas Unitarias de Backend (`backend/tests/test_models.py`)
* **Objetivo:** Verificar la lógica pura de negocio, reglas de seguridad y modelos sin interactuar con la red.
* **Qué valida:**
  1. Integridad de los ENUMs de PostgreSQL (`CategoriaProducto` y `RolDeUsuario`).
  2. Encriptación segura de contraseñas con **Flask-Bcrypt** (`set_password` y `check_password`).
  3. Protección de privacidad en `to_dict()` (evita exponer el hash de la contraseña en las respuestas JSON).
* **Ejecución:**
  ```bash
  pytest backend/tests/test_models.py -v
  ```

---

### B. Pruebas Unitarias de Frontend (`frontend/src/__tests__/`)
* **Objetivo:** Verificar los componentes visuales de React y el estado de la aplicación en memoria (`jsdom`).
* **Qué valida:**
  1. Renderizado de precios formateados en pesos mexicanos (`$XX.XX MXN`) y etiquetas (`PAN DULCE`, `DE TEMPORADA`).
  2. Emisión de eventos al presionar el botón `Agregar al carrito`.
  3. Lógica del hook `useCart`: adición acumulativa de productos, cálculo reactivo del subtotal y persistencia automática en `localStorage`.
  4. Vistas de administración (`AdminCatalogPage`, `AdminProductCreatePage`, `AdminProductEditPage`): catálogo con métricas (Figma `15:10955`), filtros activos/archivados, formulario de agregar producto con vista previa (Figma `15:11113`), y edición con panel visible de confirmación de archivo (Figma `15:11272`).
* **Ejecución:**
  ```bash
  cd frontend
  npm test
  ```

---

### C. Pruebas de Integración de Backend (`backend/tests/`)
* **Objetivo:** Validar que los controladores de Flask realicen consultas reales a la base de datos PostgreSQL y gestionen sesiones y tokens de forma adecuada.
* **Qué valida:**
  1. Catálogo `/api/products` con filtrado por categoría (`?category=DULCE`), temporada (`?filter=seasonal`), búsqueda y estado (`?status=archived`).
  2. CRUD de productos: creación (`POST /api/products`), actualización (`PUT /api/products/<id>`), archivado (`POST /api/products/<id>/archive`) y reactivación (`POST /api/products/<id>/restore`).
  3. Autenticación `/api/auth`: validación de campos obligatorios, prevención de correos duplicados, inicio de sesión y protección de rutas privadas mediante tokens JWT Bearer.
  4. Aislamiento transaccional: cada prueba aplica un rollback al finalizar para no ensuciar la base de datos.
* **Ejecución local:**
  ```bash
  # Con PostgreSQL activo localmente o mediante Docker (docker compose up -d db)
  pytest backend/tests/ -v
  ```

---

### D. Pruebas End-to-End con Playwright (`tests_e2e/`)
* **Objetivo:** Probar la aplicación web completa de extremo a extremo simulando a un usuario real en **Chromium headless** con auto-waiting nativo y mayor velocidad.
* **Ventajas frente a Selenium:**
  * Eliminación del contenedor independiente `selenium/standalone-chrome` (ahorro de ~2GB de RAM en el host).
  * Auto-espera nativa de elementos (elimina la necesidad de `time.sleep` y clics forzados por JavaScript).
  * Aislamiento hermético de contextos y mayor velocidad de ejecución.
* **Escenarios que ejecuta:**
  * **E2E-01:** Carga de la aplicación web, verificación del encabezado y renderizado del catálogo entregado por la API de Flask.
  * **E2E-02:** Interacción reactiva con las pestañas de filtro ("Dulces" / "Salados") sin recargar la página.
  * **E2E-03:** Clic en *"Agregar al carrito"*, actualización del contador dinámico (`#cart-counter`), apertura del panel lateral (*CartDrawer*), incremento de cantidad (`+`), cálculo del nuevo subtotal y persistencia del carrito tras recargar la página (`F5`).
  * **E2E-AUTH-01 a E2E-AUTH-06:** Renderizado fiel del diseño Figma de inicio de sesión (`15:10367`), autocompletado demo, validación de credenciales inválidas, login exitoso con cuenta semilla (`ana@example.com`), actualización reactiva del Navbar con **`Mi Perfil` y el nombre del usuario**, menú desplegable de usuario, persistencia tras recarga y cierre de sesión seguro.
  * **E2E-ORDER-01:** Comprobación interna al agregar al carrito: eliminación del botón redundante "Personalizar" y apertura automática del modal solo en productos personalizables (Figma `25:154`).
  * **E2E-ORDER-02 y 03:** Pantalla de Carrito (Figma `15:10487`), agendado con selección de fecha en calendario y confirmación con pago en efectivo (Figma `81:1413`).
  * **E2E-ORDER-04:** Pantalla de Mis pedidos (Figma `15:10586`), tabla de pedidos, filtros de estado ("Todos" / "En curso") y conmutación reactiva a vista Calendario con entregas mensuales (Figma `81:1619`).
  * **E2E-ORDER-05:** Detalle del pedido (Figma `81:1829`), banner de estado de preparación, datos de cuenta/entrega/pago, desglose de opciones conservadas por producto y total general.
  * **E2E-ADMIN-01 a 04:** Catálogo administrativo (Figma `15:10955`), resumen con métricas de activos/archivados, filtrado y búsqueda, formulario de agregar producto con vista previa reactiva (Figma `15:11113`), y edición con panel de confirmación visible de archivo (Figma `15:11272`).
* **Ejecución:**
  ```bash
  docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from e2e_runner
  ```

---

## 🐳 3. Entornos Docker del Proyecto

El repositorio cuenta con dos orquestadores Docker Compose según la tarea a realizar:

### 1. Entorno de Desarrollo Local (`docker-compose.yml`)
Levanta el proyecto completo para programar con sincronización de código en caliente (*hot-reload*):
* **Servicios:**
  * `azomalli_db`: PostgreSQL 16 (puerto `5432`).
  * `azomalli_backend`: API Flask con recarga automática y Swagger (puerto `5000`).
  * `azomalli_frontend`: SPA React en desarrollo (puerto `3000`).
* **Comandos:**
  ```bash
  # Iniciar todos los servicios
  docker compose up --build

  # Iniciar en segundo plano
  docker compose up -d

  # Detener conservando los datos
  docker compose down

  # Ver logs en vivo del backend
  docker compose logs -f backend
  ```

---

### 2. Entorno de Pruebas E2E (`docker-compose.e2e.yml`)
Crea una red interna hermética e independiente para ejecutar las pruebas automatizadas de Playwright:
* **Servicios coordinados:**
  1. `azomalli_e2e_db`: Base de datos temporal con healthcheck `pg_isready`.
  2. `azomalli_e2e_backend`: API Flask servida por **Gunicorn** con migraciones automáticas (`alembic upgrade head`) y poblamiento semilla (`seed.py`), incluyendo cuenta demo.
  3. `azomalli_e2e_frontend`: Aplicación React configurada para aceptar peticiones internas sin bloqueo de host.
  4. `azomalli_e2e_runner`: Contenedor oficial de Playwright Python de Microsoft (`mcr.microsoft.com/playwright/python:v1.44.0-jammy`) que ejecuta Pytest y Chromium headless directamente, apagando todo el stack al finalizar (`exit-code-from e2e_runner`).
* **Comandos:**
  ```bash
  # Ejecutar suite E2E completa con Playwright
  docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from e2e_runner

  # Limpiar contenedores y volúmenes de prueba al finalizar
  docker compose -f docker-compose.e2e.yml down -v
  ```

---

## 🚀 4. Integración Continua (Pipeline de GitHub Actions)

Toda la suite se encuentra conectada al archivo [`.github/workflows/pipeline.yml`](.github/workflows/pipeline.yml) para el equipo (**Leny, Beto y Enrique**):

1. **Al abrir un Pull Request a `main`:**
   * Se levanta un *Service Container* efímero de PostgreSQL 16.
   * Se ejecutan las migraciones de Alembic.
   * Se ejecutan las pruebas unitarias e integración de backend y frontend.
   * Si todo está verde, GitHub autoriza el botón de **Merge**.
2. **Al fusionar a `main`:**
   * Se compila la imagen Docker del backend y frontend y se publica en Docker Hub con la etiqueta `:latest`.
3. **Al crear un Git Tag (`v*.*.*`):**
   * Se empaqueta y publica la versión inmutable en Docker Hub (ej. `:v2.3.1`) para su despliegue a producción en **Railway**.

