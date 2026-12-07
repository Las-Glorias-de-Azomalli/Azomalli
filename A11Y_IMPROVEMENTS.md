# Documentación de Mejoras de Accesibilidad (A11Y / WCAG 2.1 AA) — Las Glorias de Azomalli

Este documento resume la auditoría previa, la remediación técnica implementada y la verificación posterior de accesibilidad web (**A11Y**) sobre el frontend rediseñado de **Las Glorias de Azomalli** (*Panadería 100% Casera*), tomando como referencia el estándar **W3C WCAG 2.1 Niveles A y AA** y los patrones **WAI-ARIA 1.2 (APG)**.

Los reportes formales completos de evaluación antes y después se encuentran en el repositorio raíz:
- Reporte de línea base: `Análsisprevio.docx`
- Reporte comparativo posterior: `Análsispost.docx`

---

## 1. Resumen Ejecutivo de Resultados

La auditoría evaluó **22 criterios clave** repartidos en los cuatro principios de WCAG 2.1 (*Perceptible, Operable, Comprensible y Robusto*) sobre `frontend/public/index.html`, 30 módulos JavaScript (`App.js`, 12 componentes y 17 vistas) y 21 hojas de estilo CSS / CSS Modules.

| Métrica | Análisis Previo (`Análsisprevio.docx`) | Análisis Posterior (`Análsispost.docx`) | Variación |
| :--- | :---: | :---: | :---: |
| **Criterios evaluados** | 22 | 22 | — |
| **Aprobados (PASS)** | 7 (31.8%) | **22 (100.0%)** | **+15** |
| **Parciales (PARCIAL)** | 6 (27.3%) | **0 (0.0%)** | **-6** |
| **No aprobados (FAIL)** | 9 (40.9%) | **0 (0.0%)** | **-9** |
| **Íconos Lucide sin `aria-hidden`** | 12 | **0** | **-12** |
| **Reglas CSS `outline: none`** | 7 | **0** | **-7** |
| **Pruebas automatizadas (`npm test`)** | 24 suites · 115 pruebas | **25 suites · 118 pruebas** | **+1 suite (+3 pruebas A11Y)** |

---

## 2. Calibración de Contraste de Color (WCAG 1.4.3 y 1.4.11)

Todos los ajustes cromáticos se realizaron preservando la estética editorial lino crema / espresso / guinda artesanal de `DESIGN_SYSTEM.md`:

| Elemento / Token | Antes | Después | Contraste Antes → Después | Criterio |
| :--- | :--- | :--- | :--- | :--- |
| `--az-text-muted` sobre `--az-bg-subtle` (`#F3ECE1`) | `#7E6C60` | `#6D5B4F` | `4.26:1` (FAIL) → **`5.49:1` (AA)** | WCAG 1.4.3 |
| `--az-text-muted` sobre `--az-bg-canvas` (`#FAF6F0`) | `#7E6C60` | `#6D5B4F` | `4.64:1` (Límite) → **`5.98:1` (AA)** | WCAG 1.4.3 |
| `--az-text-muted` sobre `--az-bg-surface` (`#FFFFFF`) | `#7E6C60` | `#6D5B4F` | `5.00:1` (AA) → **`6.44:1` (AA)** | WCAG 1.4.3 |
| `.blockEyebrow` en `CatalogSection.module.css` sobre `#FAF6F0` | `var(--az-brand-amber)` (`#D97A36`) | `var(--az-warning-text)` (`#9A5810`) | `2.87:1` (FAIL) → **`5.45:1` (AA)** | WCAG 1.4.3 |
| Borde de controles (`input`, `select`, `textarea`) sobre `#FFFFFF` | `--az-border-default` (`#DCD0BF`) | `--az-border-input` (`#948477`) | `1.52:1` (FAIL) → **`3.60:1` (AA)** | WCAG 1.4.11 |
| Borde de controles (`input`, `select`, `textarea`) sobre `#FAF6F0` | `--az-border-default` (`#DCD0BF`) | `--az-border-input` (`#948477`) | `1.41:1` (FAIL) → **`3.35:1` (AA)** | WCAG 1.4.11 |

> **Preservación visual:** los bordes finos de tarjetas y separadores editoriales conservaron `--az-border-subtle` (`#EAE0D2`); `--az-border-input` se aplicó exclusivamente a campos de entrada interactivos (`AuthPages.module.css`, `AdminShared.module.css`, `CatalogPage.module.css` y `ProductCustomizationModal.module.css`).

---

## 3. Cambios Técnicos Implementados por Área

### 3.1 Infraestructura Global de Navegación, Movimiento y Foco
- **Enlace de salto (`WCAG 2.4.1`):** se agregó `<a href="#main-content" className="az-skip-link">Saltar al contenido principal</a>` en `frontend/src/App.js` con estilos `.az-skip-link` en `frontend/src/styles/tokens.css` (oculto visualmente hasta recibir foco de teclado) y destino `<main id="main-content" tabIndex={-1}>` en las **17 páginas**.
- **Títulos dinámicos por ruta (`WCAG 2.4.2`):** `AppRouter` en `frontend/src/App.js` actualiza `document.title` automáticamente en cada transición de ruta (*Catálogo de panes*, *Tu carrito*, *Finalizar pedido*, *Mis pedidos*, *Panel de administración*, etc.).
- **Movimiento reducido global (`WCAG 2.3.3`):** se envolvió la aplicación completa en `<MotionConfig reducedMotion="user">` de `framer-motion` dentro de `frontend/src/App.js`, complementando `@media (prefers-reduced-motion: reduce)` en `tokens.css`.
- **Foco en modo de alto contraste (`WCAG 2.4.7`):** se sustituyeron las **7 ocurrencias** de `outline: none` por `outline: 2px solid transparent` (manteniendo `box-shadow: var(--az-focus-ring)`) en `AuthPages.module.css`, `AdminShared.module.css`, `CatalogPage.module.css` y `ProductCustomizationModal.module.css`.
- **Metadato de tema:** se actualizó `<meta name="theme-color" content="#8C1D18" />` en `frontend/public/index.html`.

### 3.2 Gestión Accesible de Diálogos y Drawers (`WCAG 2.1.2` / `2.4.3`)
- Se creó el hook reutilizable **`frontend/src/hooks/useAccessibleDialog.js`** que implementa el patrón completo WAI-ARIA APG para diálogos:
  1. Guarda `document.activeElement` antes de abrir el diálogo.
  2. Mueve el foco al primer elemento interactivo dentro del contenedor (o al contenedor con `tabIndex={-1}`).
  3. Atrapa el ciclo de teclado `Tab` / `Shift+Tab` dentro del diálogo (*focus trap*).
  4. Cierra con la tecla `Escape`.
  5. Restaura el foco al elemento disparador al cerrarse.
- Integrado en los **5 diálogos/drawers** de la aplicación:
  - `frontend/src/components/CartDrawer.js`
  - `frontend/src/components/ProductCustomizationModal.js`
  - `frontend/src/pages/AdminClientsPage.js` (modal de desactivación)
  - `frontend/src/pages/AdminOrdersPage.js` (modal de confirmación de estado terminal)
  - `frontend/src/pages/OrderDetailPage.js` (modal de confirmación de estado terminal)

### 3.3 Operabilidad por Teclado y Regiones Vivas (`WCAG 2.1.1` / `4.1.3`)
- **`frontend/src/components/Toast.js` y `Toast.module.css`:**
  - El contenedor `<div id="toast-container" aria-live="polite" aria-atomic="false">` permanece montado permanentemente en el DOM (incluso sin notificaciones activas) para garantizar anuncios confiables en lectores de pantalla.
  - Los toasts de tipo `error` utilizan `role="alert"` y los demás `role="status"`.
  - Se incorporó un `<button type="button" aria-label="Cerrar notificación">` enfocable por teclado.
- **`frontend/src/pages/CheckoutPage.js` y `CheckoutPage.module.css`:**
  - El breadcrumb interactivo pasó de `<div ...><span onClick>Carrito</span>` a `<nav aria-label="Ruta de navegación">` con `<button type="button">` y `<span aria-current="page">`.
- **`frontend/src/pages/AdminClientsPage.js`:**
  - Las filas seleccionables (`<tr onClick>`) ahora incluyen `tabIndex={0}`, `aria-selected={isSelected}` y soporte de teclado para `Enter` y `Espacio`.
- **`frontend/src/pages/CatalogPage.js`:**
  - El contador `#catalog-results-summary` incluye `role="status"` y `aria-live="polite"` para anunciar cambios al filtrar o buscar.

### 3.4 Semántica ARIA, Encabezados, Tablas, Íconos y Formularios (`WCAG 1.1.1` / `1.3.1` / `1.3.5` / `2.4.4` / `3.3.1` / `3.3.2`)
- **Navegación activa y menús:** `aria-current="page"` agregado en `frontend/src/components/Navbar.js` y `frontend/src/components/AdminSidebar.js`; menú desplegable de perfil actualizado con `role="none"` en `<ul>`/`<li>`, `role="separator"` en el divisor y `role="menuitem"` en cada acción.
- **Jerarquía de encabezados sin saltos ni inversión:**
  - `LoginPage.js`, `ForgotPasswordPage.js` y `ResetPasswordPage.js`: titular decorativo del panel izquierdo migrado de `<h2>` (anterior al `<h1>`) a `<p>` manteniendo la misma clase visual `.welcomeHeadline`.
  - `AdminCatalogPage.js`, `AdminClientsPage.js` y `CartPage.js`: corrección de saltos `h1 → h3` a `h2`.
  - `CheckoutPage.js` y `OrderDetailPage.js`: corrección de saltos `h2 → h4` a `h3` y estado "Pedido no encontrado" promovido a `<h1>`.
- **Tablas administrativas:** `aria-label` descriptivo agregado en las 4 tablas (`AdminDashboardPage.js`, `AdminOrdersPage.js`, `AdminCatalogPage.js`, `AdminClientsPage.js`), manteniendo `<th scope="col">`.
- **Íconos decorativos:** `aria-hidden="true"` completado en las 12 instancias faltantes de `lucide-react` (`AdminCatalogPage`, `AdminClientsPage`, `CatalogPage`, `CheckoutPage`, `ForgotPasswordPage`, `OrderDetailPage`, `OrdersPage`, `ResetPasswordPage`).
- **Formularios y validación:**
  - `<label className="az-sr-only">` agregado a buscadores y selectores sin etiqueta visible (`CatalogPage`, `AdminCatalogPage`, `AdminClientsPage`) y `aria-label="Limpiar búsqueda"` en botones de limpieza.
  - `aria-invalid` y `aria-describedby` enlazados a banners de error e instrucciones en `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `AdminClientCreatePage`, `AdminClientEditPage`, `AdminProductCreatePage` y `AdminProductEditPage`.
  - Atributos `autoComplete` (`given-name`, `family-name`, `email`, `tel`, `new-password`) añadidos en `AdminClientCreatePage` y `AdminClientEditPage`.

---

## 4. Verificación Automatizada

- **Nueva suite de pruebas A11Y:** `frontend/src/__tests__/Accessibility.test.js` valida:
  1. Persistencia del contenedor `aria-live="polite"` en `Toast`, uso de `role="alert"` en errores y botón accesible de cierre.
  2. Cierre con `Escape` y restauración de foco al disparador en `CartDrawer` mediante `useAccessibleDialog`.
  3. Exposición correcta de `aria-current="page"` únicamente en la sección activa de `AdminSidebar`.
- **Ejecución completa de pruebas (`npm test`):** `25 passed, 25 total` suites · **`118 passed, 118 total`** pruebas.
- **Compilación de producción (`npm run build`):** `Compiled successfully.` (`150.88 kB` JS gzip · `22.32 kB` CSS gzip).
