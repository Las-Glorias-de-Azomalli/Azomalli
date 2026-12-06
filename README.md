# Las Glorias de Azomalli · E-commerce de Panadería Artesanal

Plataforma de comercio electrónico para la panadería artesanal **"Las Glorias de Azomalli"**. El proyecto cuenta con una arquitectura desacoplada que separa claramente la interfaz de usuario (**Frontend en React**) de la lógica de negocio y persistencia (**Backend en Flask con PostgreSQL**), facilitando el trabajo en equipo mediante contenedorización completa con **Docker y Docker Compose**.

---

## 🛠️ Tecnologías Utilizadas

### Backend
* **Python 3.12+** con **Flask 3.0** (Arquitectura REST API / Headless).
* **Flask-CORS** para habilitar la comunicación cross-origin segura.
* **Neon Database (PostgreSQL 16 en la nube)** como motor de base de datos relacional (con soporte de pooling vía PgBouncer, ENUMs nativos y tipos JSONB).
* **SQLAlchemy 2.0** como ORM para el modelado de datos.
* **Alembic** para el control de versiones y migraciones del esquema.
* **psycopg 3** como adaptador de conexión a PostgreSQL.

### Frontend
* **React 18** (Single Page Application - SPA).
* **JavaScript (ES6+)** y **CSS3** nativo modular.
* **Capa de Servicios Centralizada**: Rutas y clientes HTTP unificados en `src/config/api.js` y `src/services/`.
* Sistema de diseño basado en especificaciones de Figma con variables de tokens y tipografías Google Fonts (*DM Serif Display* e *Inter*).
* **Custom Hooks** para gestión desacoplada del estado del carrito (`useCart`), catálogo de productos (`useProducts`) y notificaciones flotantes (`useToast`).

### Contenedorización e Infraestructura
* **Docker & Docker Compose**: Orquestación de servicios (`backend`, `frontend`) con variables de entorno para conexión a **Neon Database**. Para pruebas E2E automatizadas, se orquesta un contenedor efímero aislado de PostgreSQL.
* **Cloudinary**: Distribución optimizada de imágenes del catálogo mediante URLs públicas HTTPS.
* **Meta WhatsApp Cloud API**: Envío automático de notificaciones transaccionales (plantillas *Utility*) al WhatsApp del cliente cuando un administrador actualiza el estado de un pedido.
* **Mercado Pago Checkout Pro**: Pagos en línea con tarjeta de débito/crédito y transferencia bancaria (SPEI) mediante API REST oficial, confirmación server-side y recepción de Webhooks firmados con HMAC-SHA256.
* **Servicio de Correo SMTP**: Envío de correos transaccionales en formato HTML y texto plano (`smtplib` con STARTTLS/SSL) y plantillas Jinja2 en `backend/templates/` para la recuperación segura de contraseñas.

---

## 📁 Estructura del Proyecto

```text
Azomalli/
├── docker-compose.yml         # Orquestador maestro de contenedores (db, backend, frontend)
├── .dockerignore              # Exclusión global para compilaciones Docker
├── README.md                  # Documentación general del repositorio
│
├── backend/                   # Capa de Negocio, Datos y API REST
│   ├── app/
│   │   ├── blueprints/        # Endpoints (api y health check)
│   │   ├── models/            # Modelos SQLAlchemy (Producto, Pedido, Cuenta, etc.)
│   │   ├── cloudinary_service.py # Validación y subida de imágenes a Cloudinary
│   │   ├── email_service.py   # Envío de correos transaccionales vía SMTP (STARTTLS/SSL)
│   │   ├── mercadopago_service.py # Integración de pagos en línea con Mercado Pago (Checkout Pro)
│   │   ├── whatsapp_service.py   # Notificaciones transaccionales vía Meta WhatsApp Cloud API
│   │   ├── config.py          # Configuración y variables de entorno
│   │   ├── database.py        # Instancia de SQLAlchemy (db)
│   │   └── services.py        # Consultas a PostgreSQL y lógica de negocio
│   ├── migrations/            # Historial de migraciones con Alembic
│   ├── templates/             # Plantillas HTML para correos transaccionales (password_recovery_email.html)
│   ├── alembic.ini            # Configuración de migraciones
│   ├── requirements.txt       # Dependencias de Python
│   ├── seed.py                # Script de poblamiento inicial de productos
│   ├── run.py                 # Punto de entrada de Flask
│   ├── Dockerfile             # Imagen Docker del Backend
│   └── .dockerignore          # Exclusiones específicas del backend (.venv, pycache)
│
└── frontend/                  # Capa de Presentación e Interacción (React)
    ├── public/                # Archivo base index.html y recursos estáticos
    ├── src/
    │   ├── assets/            # Estilos globales y tokens CSS
    │   ├── config/            # Configuración centralizada de API (api.js)
    │   ├── services/          # Servicios HTTP modulares (productService, orderService, paymentService)
    │   ├── components/        # Componentes UI (Navbar, Hero, ProductCard, CartDrawer...)
    │   ├── hooks/             # Custom Hooks (useProducts, useCart, useToast)
    │   ├── pages/             # Vistas de la aplicación (HomePage)
    │   ├── App.js             # Componente raíz
    │   └── index.js           # Montaje del DOM
    ├── package.json           # Dependencias, scripts y proxy a la API de Flask
    ├── Dockerfile             # Imagen Docker del Frontend
    └── .dockerignore          # Exclusiones específicas del frontend (node_modules, build)
```

---

## 🌐 Centralización de Rutas en el Frontend

Para evitar tener que buscar y reemplazar rutas en múltiples componentes y hooks, las peticiones HTTP están centralizadas en:

1. **[`frontend/src/config/api.js`](frontend/src/config/api.js)**:
   - Define `API_BASE_URL` leyendo la variable de entorno `REACT_APP_API_BASE_URL`.
   - Expone el diccionario `API_ENDPOINTS` con todas las rutas del sistema (productos, pedidos, autenticación).
   - Provee el helper `buildApiUrl` para formatear parámetros de consulta (*query params*).

2. **Servicios Modulares ([`frontend/src/services/`](frontend/src/services/))**:
   - [`productService.js`](frontend/src/services/productService.js): Centraliza `fetchProducts()` y `fetchProductById()`.
   - [`orderService.js`](frontend/src/services/orderService.js): Centraliza `createOrder()`, `fetchUserOrders()`, `fetchOrderById()` y `updateOrderStatus()` (incluyendo el estado de notificación por WhatsApp).
   - [`paymentService.js`](frontend/src/services/paymentService.js): Centraliza `createMercadoPagoPreference()`, `confirmMercadoPagoPayment()`, redirección a Checkout Pro y utilidades de estado de pago.

> **¿Cómo cambiar el servidor o la versión de la API?**
> Solo necesitas cambiar la variable `REACT_APP_API_BASE_URL` en tu archivo `.env` o editar la constante en [`frontend/src/config/api.js`](frontend/src/config/api.js). Ningún hook o componente requerirá modificaciones manuales.

---

## 🐳 Puesta en Marcha con Docker (Recomendado)

Docker Compose levanta de forma coordinada la API en Flask (con migraciones automáticas hacia **Neon Database**) y el cliente React con recarga en caliente (*hot-reload*).

### 1. Variables de entorno
Crea tu archivo `.env` en la raíz copiando de `.env.example` y define tus cadenas de conexión a Neon:
```bash
cp .env.example .env
```
Asegúrate de colocar tu `DATABASE_URL` (conexión directa) y/o `DATABASE_URL_POOLED` de Neon en el archivo `.env`, las credenciales de Cloudinary (`CLOUDINARY_URL` o bien `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`) para habilitar la subida de fotografías de productos, opcionalmente las credenciales de **Meta WhatsApp Cloud API** (`WHATSAPP_*`) para enviar avisos automáticos al actualizar el estado de pedidos, y las credenciales de **Mercado Pago** (`MERCADOPAGO_*`) para habilitar pagos en línea con tarjeta y SPEI.

### 2. Iniciar todos los servicios
Desde la raíz del proyecto ejecuta:

```bash
docker compose up --build
```

O en segundo plano (*modo detach*):
```bash
docker compose up -d --build
```

### 3. ¿Qué ocurre internamente al iniciar?
1. **Conexión a Neon**: El backend se conecta de forma segura a Neon Database (en la nube) mediante SSL (`sslmode=require`).
2. **`azomalli_backend`**: Ejecuta automáticamente `alembic upgrade head` para sincronizar las migraciones con Neon, corre `seed.py` para poblar el catálogo y la cuenta de demo si aún no existen, e inicia el servidor Flask en `http://localhost:5000`.
3. **`azomalli_frontend`**: Inicia el servidor de desarrollo en `http://localhost:3000`.

### 4. Acceso a la aplicación
* **Frontend Web (React):** [http://localhost:3000](http://localhost:3000)
* **API Backend (Health Check):** [http://localhost:5000/](http://localhost:5000/)
* **Catálogo API (JSON):** [http://localhost:5000/api/products](http://localhost:5000/api/products)

### 5. Comandos útiles de Docker Compose
```bash
# Ver logs en tiempo real de todos los servicios
docker compose logs -f

# Ver logs únicamente del backend
docker compose logs -f backend

# Detener los contenedores (los datos persisten en la nube de Neon)
docker compose down
```

---

## 💻 Puesta en Marcha Local (Sin Docker)

Si prefieres ejecutar el proyecto de forma manual en tu máquina local:

### Prerrequisitos
* **Python 3.10+**
* **Node.js 18+** y **npm**
* Servidor **PostgreSQL** corriendo localmente

### 1. Configurar y Levantar el Backend (Flask API)
```bash
cd backend
python -m venv .venv

# Activar venv (Windows):
.\.venv\Scripts\Activate.ps1
# Activar venv (macOS/Linux):
source .venv/bin/activate

pip install -r requirements.txt
```

Configura tu archivo `backend/.env`:
```env
DATABASE_URL=postgresql+psycopg://tu_usuario:tu_contraseña@localhost:5432/Azomalli
SECRET_KEY=clave_secreta_local
FLASK_APP=run.py
FLASK_DEBUG=1

# Opcional: Meta WhatsApp Cloud API (ver sección siguiente)
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_API_VERSION=v21.0
WHATSAPP_TEMPLATE_ORDER_STATUS=pedido_estado_actualizado
WHATSAPP_TEMPLATE_ORDER_CONFIRMED=confirmacion_pedido
WHATSAPP_TEMPLATE_ORDER_CANCELLED=pedido_cancelado
WHATSAPP_TEMPLATE_LANG=es_MX
WHATSAPP_DEFAULT_COUNTRY_CODE=52
WHATSAPP_TIMEOUT_SECONDS=5

# Opcional: Mercado Pago Checkout Pro (ver sección siguiente)
MERCADOPAGO_ACCESS_TOKEN=
MERCADOPAGO_WEBHOOK_SECRET=
MERCADOPAGO_FRONTEND_URL=http://localhost:3000
MERCADOPAGO_BACKEND_PUBLIC_URL=
MERCADOPAGO_EXCLUDED_PAYMENT_TYPES=ticket
MERCADOPAGO_TIMEOUT_SECONDS=10
```

Ejecuta migraciones, poblamiento de prueba e inicia el servidor:
```bash
alembic upgrade head
python seed.py
flask --app run.py run --debug
```

### 2. Configurar y Levantar el Frontend (React)
En una segunda terminal:
```bash
cd frontend
npm install
npm start
```
La aplicación abrirá automáticamente en [http://localhost:3000](http://localhost:3000).

---

## 💬 Notificaciones Automáticas por WhatsApp (Meta Cloud API)

El backend invoca el servicio desacoplado [`backend/app/whatsapp_service.py`](backend/app/whatsapp_service.py) para enviar plantillas transaccionales (**Utility**) al teléfono registrado del cliente (`Cuenta.telefono`) en tres eventos del ciclo de vida del pedido:

1. **Confirmación de pedido (`POST /api/orders`):** Al confirmar un pedido nuevo (`WHATSAPP_TEMPLATE_ORDER_CONFIRMED`, por defecto `confirmacion_pedido`).
2. **Actualización de estado (`PATCH /api/orders/<pedido_id>/status`):** Cuando un administrador cambia el estado del pedido (`WHATSAPP_TEMPLATE_ORDER_STATUS`, por defecto `pedido_estado_actualizado`).
3. **Pedido cancelado (`PATCH /api/orders/<pedido_id>/status` → `CANCELADO`):** Cuando un administrador cancela un pedido (`WHATSAPP_TEMPLATE_ORDER_CANCELLED`, por defecto `pedido_cancelado`), aceptando un `motivo` opcional.

### Características de la integración
* **Conexión directa a Meta Graph API:** `POST https://graph.facebook.com/{WHATSAPP_API_VERSION}/{WHATSAPP_PHONE_NUMBER_ID}/messages` (sin intermediarios ni renta mensual).
* **Tolerante a fallos y silenciosa en UI:** Utiliza timeout configurable (5 s por defecto), nunca bloquea ni revierte el guardado del pedido en PostgreSQL si WhatsApp no está configurado o falla, y registra el diagnóstico en logs del servidor sin mostrar leyendas técnicas en pantalla.
* **Normalización de teléfonos:** Convierte automáticamente teléfonos locales de 10 dígitos al formato internacional E.164 sin `+` anteponiendo `WHATSAPP_DEFAULT_COUNTRY_CODE` (ej. `9211234567` → `529211234567`).

### Plantillas *Utility* soportadas
* **Confirmación de pedido** (*Encabezado:* `Confirmación de pedido`):
  > `¡Hola {{1}}! Recibimos tu pedido {{2}} en Las Glorias de Azomalli. Total: {{3}}. Fecha estimada de entrega: {{4}}. Te avisaremos cuando esté listo.`
* **Cambio de estado**:
  > `Hola {{1}}, tu pedido {{2}} de Las Glorias de Azomalli cambió de estado a: {{3}}. Fecha de entrega: {{4}}. ¡Te esperamos!`
* **Pedido Cancelado** (*Encabezado:* `Pedido Cancelado`):
  > `Hola {{1}}, te informamos que tu pedido {{2}} en Las Glorias de Azomalli ha sido cancelado. Motivo: {{3}}. Si tienes dudas, contáctanos por este medio.`

### Variables de entorno (`WHATSAPP_*`)

| Variable | Descripción | Valor por defecto |
| :--- | :--- | :--- |
| `WHATSAPP_ACCESS_TOKEN` | Token de acceso de Meta (temporal en pruebas o permanente de *System User* en producción) | *(vacío)* |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del número de teléfono configurado en Meta (prueba o producción) | *(vacío)* |
| `WHATSAPP_API_VERSION` | Versión de Meta Graph API | `v21.0` |
| `WHATSAPP_TEMPLATE_ORDER_STATUS` | Plantilla para cambio de estado | `pedido_estado_actualizado` |
| `WHATSAPP_TEMPLATE_ORDER_CONFIRMED` | Plantilla para confirmación de pedido recién creado | `confirmacion_pedido` |
| `WHATSAPP_TEMPLATE_ORDER_CANCELLED` | Plantilla para pedido cancelado | `pedido_cancelado` |
| `WHATSAPP_TEMPLATE_LANG` | Código de idioma de las plantillas aprobadas (ej. `es_MX` o `es`) | `es_MX` |
| `WHATSAPP_DEFAULT_COUNTRY_CODE` | Código de país para teléfonos locales de 10 dígitos | `52` |
| `WHATSAPP_TIMEOUT_SECONDS` | Tiempo máximo de espera (en segundos) para la petición HTTP a Meta | `5` |

### Entorno de pruebas (Sandbox) vs. Producción
El código es idéntico en ambos entornos; solo cambia la configuración en Meta y las variables en `.env`:
* **Pruebas (Sandbox de Meta, $0):** Usa el token temporal y el `WHATSAPP_PHONE_NUMBER_ID` del número de prueba. Los teléfonos destinatarios deben agregarse y verificarse en la lista de destinatarios permitidos en Meta (de lo contrario la API responderá con código `131030`). Si Meta exige el prefijo legado para un número mexicano en sandbox, puedes ajustar `WHATSAPP_DEFAULT_COUNTRY_CODE=521` sin modificar código.
* **Producción:** Reemplaza `WHATSAPP_ACCESS_TOKEN` por un token permanente de *System User* (con permiso `whatsapp_business_messaging`), actualiza `WHATSAPP_PHONE_NUMBER_ID` al número real del negocio, cambia la aplicación de Meta a modo **Live** y activa un método de pago en Meta Business Suite.

---

## 💳 Pagos en Línea con Mercado Pago (Checkout Pro)

Además del flujo tradicional de pago en **Efectivo** al recoger en panadería, los clientes pueden seleccionar **Transferencia / Tarjeta (Mercado Pago)** (`TRANSFERENCIA`) en el checkout para pagar con tarjeta de débito/crédito o SPEI mediante **Mercado Pago Checkout Pro**, sin necesitar cuenta de Mercado Pago.

### Arquitectura de la integración
* **Servicio desacoplado:** [`backend/app/mercadopago_service.py`](backend/app/mercadopago_service.py) consume la API REST oficial de Mercado Pago (`POST /checkout/preferences` y `GET /v1/payments/{id}`) usando `requests`.
* **Endpoints dedicados (`/api/payments`):**
  * `POST /api/payments/mercadopago/preference` *(JWT)*: Crea la preferencia en Checkout Pro, guarda `mp_preference_id` en el pedido y devuelve `checkout_url`. Si Mercado Pago no está configurado, responde `503` sin simular URLs.
  * `POST /api/payments/mercadopago/confirm` *(JWT)*: Al retornar desde Mercado Pago con `?payment_id=...`, consulta el pago real en `api.mercadopago.com`, verifica `external_reference` y monto, y sincroniza `estado_pago`, `mp_payment_id`, `mp_payment_status` y `fecha_pago`.
  * `POST /api/payments/mercadopago/webhook` *(público)*: Recibe notificaciones oficiales de Mercado Pago, valida la firma HMAC-SHA256 (`x-signature`) cuando `MERCADOPAGO_WEBHOOK_SECRET` está configurado, consulta el pago real y actualiza el pedido de forma idempotente.
* **Estados de pago independientes (`EstadoPago`):** `NO_APLICA` (efectivo), `PENDIENTE`, `APROBADO`, `RECHAZADO` y `REEMBOLSADO`, visibles en el detalle del pedido y en `/admin/pedidos`, con botón de reintento para el cliente cuando el pago esté pendiente o rechazado.

### Variables de entorno (`MERCADOPAGO_*`)

| Variable | Descripción | Valor por defecto |
| :--- | :--- | :--- |
| `MERCADOPAGO_ACCESS_TOKEN` | Access Token de la cuenta Vendedor de pruebas (Sandbox) o de producción (`APP_USR-...`) | *(vacío)* |
| `MERCADOPAGO_WEBHOOK_SECRET` | Clave secreta generada en el panel de Webhooks de Mercado Pago para validar `x-signature` | *(vacío)* |
| `MERCADOPAGO_FRONTEND_URL` | URL pública del frontend para `back_urls` (`auto_return` solo se envía cuando inicia con `https://`) | `http://localhost:3000` |
| `MERCADOPAGO_BACKEND_PUBLIC_URL` | URL pública HTTPS del backend (túnel `ngrok`/`cloudflared` en local o dominio en Railway) para `notification_url` | *(vacío)* |
| `MERCADOPAGO_EXCLUDED_PAYMENT_TYPES` | Tipos de pago excluidos separados por coma (ej. `ticket` para omitir OXXO/conveniencia) | `ticket` |
| `MERCADOPAGO_TIMEOUT_SECONDS` | Tiempo máximo de espera (en segundos) para peticiones a la API de Mercado Pago | `10` |

### Pruebas en Sandbox (local) vs. Producción
El código es idéntico en ambos entornos; solo cambian las variables de entorno:
* **Sin túnel (prueba rápida de Checkout Pro y retorno):** Configura `MERCADOPAGO_ACCESS_TOKEN` de tu cuenta de prueba Vendedor y `MERCADOPAGO_FRONTEND_URL=http://localhost:3000`. En ventana **incógnito**, crea un pedido con Mercado Pago, inicia sesión con la cuenta **Comprador de prueba**, paga con tarjeta de prueba (`APRO` para aprobado, `OTHE` para rechazado) y haz clic en *"Volver al sitio"*.
* **Con túnel HTTPS (`ngrok http 5000` o `cloudflared tunnel --url http://localhost:5000`):** Coloca la URL HTTPS en `MERCADOPAGO_BACKEND_PUBLIC_URL`, registra `{URL}/api/payments/mercadopago/webhook` en Mercado Pago Developers y guarda la clave generada en `MERCADOPAGO_WEBHOOK_SECRET` para validar también actualizaciones asíncronas por Webhook.
* **Producción:** Reemplaza `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` por las credenciales de producción y apunta `MERCADOPAGO_FRONTEND_URL` y `MERCADOPAGO_BACKEND_PUBLIC_URL` a tus dominios HTTPS reales.

---

## ✉️ Servicio de Correo SMTP (Recuperación de Contraseña)

El sistema integra un servicio de correo SMTP desacoplado ([`backend/app/email_service.py`](backend/app/email_service.py)) basado en `smtplib` (STARTTLS en puerto `587` o SSL en puerto `465`) para respaldar el flujo completo de recuperación de contraseña de los usuarios.

### Componentes principales
* **Plantilla HTML transaccional:** [`backend/templates/password_recovery_email.html`](backend/templates/password_recovery_email.html) renderizada con Jinja2 (junto con respaldo automático en texto plano `multipart/alternative`).
* **Endpoints de autenticación (`/api/auth`):**
  * `POST /api/auth/recover-password`: Genera un token criptográfico de un solo uso (guardado como hash SHA-256 en `TokenRecuperacion` con vigencia de 15 minutos) y envía el enlace de restablecimiento evitando la enumeración de cuentas.
  * `GET /api/auth/reset-password/validate`: Verifica la vigencia del token antes de mostrar el formulario de cambio.
  * `POST /api/auth/reset-password`: Valida reglas de seguridad, cifra la nueva contraseña con Bcrypt e invalida el token.
* **Pantallas en el frontend:** `/recuperar-contrasena` (`ForgotPasswordPage`) y `/restablecer-contrasena` (`ResetPasswordPage`), enlazadas desde `/login`.

### Variables de entorno (`SMTP_*`)

| Variable | Descripción | Valor por defecto |
| :--- | :--- | :--- |
| `SMTP_HOST` | Servidor SMTP saliente (ej. `smtp.gmail.com`) | `smtp.gmail.com` |
| `SMTP_PORT` | Puerto del servidor SMTP (`587` STARTTLS / `465` SSL) | `587` |
| `SMTP_USE_TLS` / `SMTP_USE_SSL` | Protocolo de cifrado para la conexión SMTP | `true` / `false` |
| `SMTP_USERNAME` | Correo autenticado en el servidor SMTP | *(vacío)* |
| `SMTP_PASSWORD` | Contraseña SMTP (en Gmail usar **Contraseña de aplicación** de 16 caracteres) | *(vacío)* |
| `SMTP_FROM_EMAIL` / `SMTP_FROM_NAME` | Remitente visible de los correos enviados | `SMTP_USERNAME` / `Las Glorias de Azomalli` |
| `FRONTEND_URL` | URL base del frontend para construir el enlace de restablecimiento | `http://localhost:3000` |
| `PASSWORD_RESET_TOKEN_MINUTES` | Vigencia en minutos de los enlaces de recuperación | `15` |

---

## 🧪 Suite de Pruebas Automatizadas y Docker

El proyecto cuenta con una pirámide de pruebas completa (Unitarias, Integración y End-to-End con Playwright en Docker). Para consultar la documentación completa de pruebas y comandos, revisa el archivo [**`TESTS_README.md`**](TESTS_README.md).

### Comandos Rápidos de Pruebas:
```bash
# 1. Pruebas Unitarias Backend (Pytest - ~1 segundo)
pytest backend/tests/test_models.py -v

# 2. Pruebas Unitarias Frontend (React / Jest)
cd frontend && npm test

# 3. Pruebas de Integración Backend (con PostgreSQL)
pytest backend/tests/ -v

# 4. Pruebas End-to-End completas en navegador Chromium (Playwright + Docker)
docker compose -f docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from e2e_runner
```
