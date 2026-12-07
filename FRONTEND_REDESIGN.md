# Documentación de Rediseño UI/UX Frontend — Las Glorias de Azomalli

Este documento detalla la implementación completa del rediseño visual, arquitectónico y de *motion design* aplicado al frontend de **Las Glorias de Azomalli** (*Panadería 100% Casera*), así como los activos fotográficos, la sincronización del catálogo y el rediseño de correos transaccionales que acompañan esta versión.

---

## 1. Resumen Ejecutivo

El frontend fue migrado de una hoja de estilos monolítica global (`assets/styles/styles.css`) a una **arquitectura modular basada en Design Tokens (`:root`), CSS Modules (`*.module.css`), iconografía vectorial consistente (`lucide-react`) y animaciones orgánicas (`framer-motion`)**, preservando el 100% de la lógica de negocio, contratos de pruebas (`data-testid`, roles ARIA y textos accesibles), enrutamiento propio y compatibilidad con Create React App 5.

### Objetivos alcanzados
- **Identidad visual editorial artesanal:** lienzo lino crema cálido (`#FAF6F0`), superficies blancas limpias (`#FFFFFF`), tipografía editorial `DM Serif Display` + `Inter`, tintas espresso (`#2C1D15`), acento **Guinda Azomalli** (`#8C1D18`) y detalles ámbar/brioche (`#D97A36`).
- **Aislamiento total de estilos:** 12 componentes y 17 vistas migrados a **20 hojas CSS Modules**, desacoplando por completo `styles.css` de `frontend/src/index.js` y reduciendo el bundle CSS final en producción a **22.06 kB gzip** (`-14.88 kB` respecto a la versión anterior).
- **Motion Design sobrio y accesible:** transiciones de página, entradas escalonadas (*stagger*), micro-interacciones de botones/tarjetas y salidas fluidas de modales, drawers y notificaciones mediante `AnimatePresence`.
- **Fotografía realista de catálogo:** incorporación de **20 fotografías realistas** (`frontend/public/images/panes/*.jpg`) sincronizadas con la base de datos y el seed (`backend/seed.py`).
- **Coherencia omnicanal:** actualización del correo HTML de recuperación de contraseña (`backend/templates/password_recovery_email.html`) con la misma paleta y lenguaje editorial del frontend.

---

## 2. Stack Técnico y Restricciones Respetadas

| Capa | Tecnología / Versión | Decisión arquitectónica |
| :--- | :--- | :--- |
| **Framework UI** | React `18.3.1` + React DOM `18.3.1` | JavaScript puro (`.js`), sin TypeScript. |
| **Toolchain / Bundler** | Create React App (`react-scripts` `5.0.1`) | Sin migración a Vite; compatibilidad intacta con scripts `start`, `build` y `test`. |
| **Sistema de Estilos** | CSS puro (`:root` + CSS Modules `*.module.css`) | Sin Tailwind, Sass, MUI, Chakra ni Bootstrap. |
| **Animaciones** | `framer-motion` `^11.18.2` + `@keyframes` CSS | Animaciones aceleradas por GPU (`transform`, `opacity`) y soporte de `prefers-reduced-motion`. |
| **Iconografía** | `lucide-react` `^1.88.0` | Reemplazo de íconos SVG embebidos y emojis inconsistentes por íconos vectoriales uniformes. |
| **Enrutamiento** | `AppRouter` en `frontend/src/App.js` | Enrutamiento propio basado en History API (`pushState` / `popstate`), sin `react-router-dom`. |
| **Estado y API** | `AuthContext`, `useCart`, `useProducts`, `useToast`, `fetch` | Contratos con backend Flask conservados al 100%. |
| **Pruebas** | Jest + `@testing-library/react` `^15.0.0` + `user-event` `^14.5.2` | 24 suites / 115 pruebas unitarias y de integración en verde. |

---

## 3. Arquitectura del Sistema de Diseño

La especificación normativa vive en `DESIGN_SYSTEM.md` y se materializa en cuatro pilares técnicos dentro de `frontend/src/`:

### 3.1 Tokens Globales (`frontend/src/styles/tokens.css`)
Importado como primera hoja en `frontend/src/index.js`, define todas las variables con prefijo `--az-*`:
- **Superficies:** `--az-bg-canvas` (`#FAF6F0`), `--az-bg-surface` (`#FFFFFF`), `--az-bg-subtle` (`#F3ECE1`), `--az-bg-warm` (`#EAE0D0`), `--az-bg-inverse` (`#2C1D15`), `--az-bg-overlay` (`rgba(44, 29, 21, 0.46)`).
- **Textos:** `--az-text-primary` (`#2C1D15`), `--az-text-secondary` (`#5F4D42`), `--az-text-muted` (`#7E6C60`), `--az-text-inverse` (`#FAF6F0`).
- **Acentos de marca:** `--az-brand-primary` (`#8C1D18`, hover `#6F1512`, active `#58100E`, soft `#F8E7E5`), `--az-brand-espresso` (`#3F291E`), `--az-brand-amber` (`#D97A36`, soft `#F9EBDD`), `--az-brand-kraft` (`#B8926A`), `--az-brand-talavera` (`#2E5283`).
- **Estados semánticos:** éxito (`#1E6B45` / `#E9F5EE`), advertencia (`#9A5810` / `#FEF4E6`), error (`#B42318` / `#FDECEB`) e información (`#2E5283` / `#EDF3FA`).
- **Tipografía fluida:** `--az-font-display` (`'DM Serif Display', Georgia, serif`) y `--az-font-sans` (`'Inter', system-ui, sans-serif`), con tamaños fluidos mediante `clamp()` para titulares y `.az-tabular-nums` (`font-variant-numeric: tabular-nums`) para precios, totales y contadores.
- **Geometría, sombras y capas:** escala de espaciado base `4px` (`--az-space-1` a `--az-space-24`), radios (`6px` a `28px` + `9999px` pill), sombras cálidas tintadas en espresso y escala `z-index` ordenada (`base: 1`, `sticky: 20`, `dropdown: 40`, `drawer: 60`, `modal: 80`, `toast: 100`).

### 3.2 Utilidades de Animación CSS (`frontend/src/styles/animations.css`)
Define `@keyframes` puros para feedback instantáneo y estados de carga:
- Skeleton shimmer cálido (`.az-skeleton`).
- Animaciones de entrada (`az-fade-in`, `az-slide-up`, `az-scale-in`).
- Spinners y pulsos sutiles.
- Regla global `@media (prefers-reduced-motion: reduce)` en `tokens.css` que minimiza duraciones CSS y desactiva `scroll-behavior: smooth`.

### 3.3 Presets de Motion (`frontend/src/utils/motionPresets.js`)
Centraliza la coreografía de Framer Motion para evitar valores duplicados o erráticos:
- Curva orgánica `MOTION_EASE = [0.22, 1, 0.36, 1]`.
- Resortes calibrados `MOTION_SPRING` (`stiffness: 260, damping: 24`) y `MOTION_SPRING_SNAPPY` (`stiffness: 360, damping: 28`).
- Variantes reutilizables: `pageTransitionVariants`, `reducedMotionVariants`, `fadeInUpVariants`, `staggerContainerVariants`, `staggerItemVariants`, `cardHoverMotion`, `buttonTapMotion`, `modalOverlayVariants`, `modalContentVariants`, `drawerRightVariants`, `toastVariants` y helper `getAccessibleVariants(variants, shouldReduceMotion)`.

### 3.4 Transición de Vistas (`frontend/src/components/PageTransition.js`)
Envuelve cada cambio de ruta dentro de `AppRouter` en `frontend/src/App.js` usando `<AnimatePresence mode="wait" initial={false}>` con `key={currentPath}`, detectando automáticamente `useReducedMotion()` para alternar hacia `reducedMotionVariants` cuando el sistema operativo solicita movimiento reducido.

---

## 4. Inventario de Componentes Migrados (12)

| Componente | Módulo CSS | Mejoras principales implementadas |
| :--- | :--- | :--- |
| `Navbar.js` | `Navbar.module.css` | Barra sticky translúcida con blur cálido, enlaces con estado activo, badge animado del carrito, menú de usuario con dropdown y drawer móvil animado. |
| `Hero.js` | `Hero.module.css` | Composición editorial con titular `DM Serif Display`, subtítulo, CTA píldora guinda, narrativa artesanal e integración fotográfica con entrada progresiva. |
| `BrandBanner.js` | `BrandBanner.module.css` | Franja de identidad de marca con tono cálido, iconos `lucide-react` y separación editorial. |
| `CatalogSection.js` | `CatalogSection.module.css` | Sección de vitrina en portada con filtros de categoría estilo *pill*, grid responsivo con entrada escalonada (`stagger`) y estados vacíos/carga con skeleton. |
| `ProductCard.js` | `ProductCard.module.css` | Tarjeta limpia `3:2` para la fotografía de pan, badges discretos de temporada/personalizable, precio con `tabular-nums`, elevación sutil en hover y CTA directo o personalización. |
| `ProductCustomizationModal.js` | `ProductCustomizationModal.module.css` | Modal centrado con backdrop translúcido y `AnimatePresence`, selección clara de sabor, topping, relleno, cantidad y notas con resumen dinámico de precio. |
| `CartDrawer.js` | `CartDrawer.module.css` | Panel lateral deslizable (`drawerRightVariants`) con controles de cantidad, vista rápida de personalizaciones, subtotal tabular y transición fluida al carrito/checkout. |
| `Toast.js` | `Toast.module.css` | Notificaciones flotantes animadas (`toastVariants`) con variantes semánticas, botón de cierre e íconos `lucide-react`. |
| `Footer.js` | `Footer.module.css` | Pie editorial en superficie cálida con enlaces de navegación, información de panadería y lema de marca. |
| `AdminSidebar.js` | `AdminSidebar.module.css` | Navegación lateral oscura/editorial para el panel administrativo con estados activos claros, íconos uniformes y soporte responsivo. |
| `AdminTopBar.js` | `AdminTopBar.module.css` | Cabecera administrativa con título contextual, subtítulo, acciones rápidas, menú móvil y botón de cierre de sesión. |
| `PageTransition.js` | *(Framer Motion)* | Wrapper de transición entre páginas validado con su propia suite `PageTransition.test.js`. |

---

## 5. Inventario de Vistas / Páginas Migradas (17)

### 5.1 Tienda Pública y Compra (4 páginas)
1. **`HomePage.js`** (`HomePage.module.css`): integra `Navbar`, `Hero`, `BrandBanner`, `CatalogSection`, `Footer`, `CartDrawer` y `ProductCustomizationModal` en un flujo editorial limpio.
2. **`CatalogPage.js`** (`CatalogPage.module.css`): catálogo completo con buscador en tiempo real, filtros por categoría (*Todos*, *Dulce*, *Salado*, *Temporada*), contador de resultados y grid animado de las 21 piezas disponibles.
3. **`CartPage.js`** (`CartPage.module.css`): diseño a dos columnas con listado detallado de ítems, edición inline de personalizaciones, controles de cantidad y tarjeta resumen sticky.
4. **`CheckoutPage.js`** (`CheckoutPage.module.css`): flujo guiado de confirmación de pedido con fecha/hora de entrega, método de pago, notas, validaciones claras y resumen económico.

### 5.2 Autenticación y Recuperación (3 páginas)
5. **`LoginPage.js`** (`AuthPages.module.css`): tarjeta centrada editorial sobre lienzo crema con pestañas de inicio de sesión / registro, visibilidad de contraseña y feedback de error claro.
6. **`ForgotPasswordPage.js`** (`AuthPages.module.css`): solicitud de enlace de recuperación alineada visualmente con el flujo de acceso y con confirmación explícita.
7. **`ResetPasswordPage.js`** (`AuthPages.module.css`): captura de nueva contraseña con validación de requisitos en tiempo real y redirección al login.

### 5.3 Pedidos de Clientes (2 páginas)
8. **`OrdersPage.js`** (`OrdersPage.module.css`): historial de pedidos con conmutador entre vista de lista y calendario de entregas (`/pedidos` y `/pedidos/calendario`), filtros por estado y badges semánticos.
9. **`OrderDetailPage.js`** (`OrderDetailPage.module.css`): detalle integral de pedido (reutilizado en modo cliente y modo administrador `/admin/pedidos/:id`), desglose de productos personalizados, línea de estado, reprogramación y acciones administrativas.

### 5.4 Panel Administrativo (8 páginas — `AdminShared.module.css`)
Todas las vistas de administración comparten un sistema unificado en `frontend/src/pages/AdminShared.module.css` para máxima consistencia visual y mantenibilidad:
10. **`AdminDashboardPage.js`**: KPIs tabulares, resumen operativo del día, alertas y accesos directos.
11. **`AdminOrdersPage.js`**: tabla y gestión operativa de pedidos, filtros por estado/fecha, cambios de estatus y modal de confirmación/cancelación con `AnimatePresence`.
12. **`AdminCatalogPage.js`**: administración del catálogo con miniaturas `3:2`, filtros por categoría/disponibilidad y acciones de edición/archivado/restauración.
13. **`AdminProductCreatePage.js`**: formulario estructurado por secciones (identidad, precio/unidad, atributos, ingredientes/alérgenos y carga/previsualización de fotografía).
14. **`AdminProductEditPage.js`**: edición completa de productos existentes con hidratación de metadatos (`unidad`, `peso`, `ingredientes`, `alergenos`, `distintivos`, `opciones`) y archivado seguro.
15. **`AdminClientsPage.js`**: directorio de clientes con búsqueda, detalle lateral/contextual, banners de confirmación y acceso a edición.
16. **`AdminClientCreatePage.js`**: alta administrativa de clientes con validación de campos.
17. **`AdminClientEditPage.js`**: actualización de perfil y datos de contacto de clientes registrados.

---

## 6. Fotografía Realista, Catálogo y Correo Transaccional

- **Activos fotográficos (`frontend/public/images/panes/`):** 20 fotografías realistas en formato `.jpg` (`abanico.jpg`, `bollos.jpg`, `concha.jpg`, `corbata.jpg`, `cuernito.jpg`, `dona.jpg`, `galletas_chocolate.jpg`, `galletas_mantequilla.jpg`, `garra_de_oso.jpg`, `laurel.jpg`, `mantecadas.jpg`, `ojo_de_buey.jpg`, `oreja.jpg`, `pan_de_muerto.jpg`, `pan_integral.jpg`, `pan_mantequilla.jpg`, `pan_simple.jpg`, `pay.jpg`, `rol_de_canela.jpg`, `sandwich_clasico.jpg`).
- **Sincronización de catálogo (`backend/seed.py`):** ampliación de `INITIAL_PRODUCTS` a 20 productos con metadatos completos y función idempotente `sync_catalog_products()` (`python seed.py --sync-catalog`), logrando 21 productos activos en la base de datos sin alterar IDs ni pedidos históricos.
- **Correo HTML de recuperación (`backend/templates/password_recovery_email.html`):** rediseño completo compatible con clientes de correo (maquetación en tablas con estilos inline) empleando lienzo `#FAF6F0`, cabecera espresso `#2C1D15` con filete ámbar `#D97A36`, botón CTA píldora en Guinda `#8C1D18`, caja de vigencia temporal y pie editorial *"De nuestras manos a tu mesa."*

---

## 7. Configuración de Pruebas y Métricas de Verificación

### Ajuste de pruebas para `AnimatePresence`
En `frontend/src/setupTests.js` se agregó un mock mínimo y dirigido únicamente a `AnimatePresence` (`({ children }) => <>{children}</>`), conservando intacto el resto de `framer-motion` mediante `jest.requireActual('framer-motion')`. Esto evita falsos negativos en `jsdom` cuando los modales se desmontan inmediatamente tras un clic de cierre.

### Resultados de verificación previos al push
- **Frontend (`npm test`):** `24 passed, 24 total` suites · **`115 passed, 115 total`** pruebas (incluyendo `PageTransition.test.js`).
- **Frontend (`npm run build`):** compilación de producción limpia sin errores:
  - `build/static/js/main.*.js`: **148.8 kB** (gzip)
  - `build/static/css/main.*.css`: **22.06 kB** (gzip)
- **Backend (`pytest`):** **`86 passed`** en `backend/tests/` (incluyendo `test_email_service.py`, `test_api_products.py`, `test_security_p0.py` y `test_whatsapp_service.py`).

---

## 8. Mapa de Archivos Clave del Frontend

```text
frontend/
├── public/
│   ├── index.html                           # Fuentes DM Serif Display + Inter y metadatos
│   └── images/panes/*.jpg                   # 20 fotografías realistas de productos
└── src/
    ├── index.js                             # Entrada global (tokens.css + animations.css)
    ├── App.js                               # AppRouter + AnimatePresence + PageTransition
    ├── setupTests.js                        # Configuración Jest + mock de AnimatePresence
    ├── styles/
    │   ├── tokens.css                       # Variables :root (--az-*), reset y reduced-motion
    │   └── animations.css                   # @keyframes y utilidades CSS puras
    ├── utils/
    │   └── motionPresets.js                 # Curvas, springs y variantes Framer Motion
    ├── components/
    │   ├── PageTransition.js                # Wrapper de transición de ruta
    │   └── *.js + *.module.css              # 11 componentes con módulos aislados
    ├── pages/
    │   ├── AdminShared.module.css           # Hoja unificada para las 8 vistas admin
    │   └── *.js + *.module.css              # 17 vistas migradas
    └── __tests__/
        └── PageTransition.test.js + 23 suites existentes
```
