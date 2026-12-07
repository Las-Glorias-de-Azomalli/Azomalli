# Sistema de Diseño y Motion — Las Glorias de Azomalli

Guía técnica y visual oficial para la migración progresiva del frontend de **Las Glorias de Azomalli** (*Panadería 100% Casera*). Este documento define los tokens de color, tipografía, espaciado, geometría, fotografía de producto y reglas de movimiento que garantizan consistencia entre sesiones.

---

## 1. Dirección Estética y Referencias

El lenguaje visual fusiona:

1. **Minimalismo editorial de panadería artesanal** (`resources/referencias/referencia1.jpg`): fondos cálidos tipo lino/crema con abundante aire visual, tarjetas limpias con radios generosos, controles tipo *pill*, jerarquía tipográfica editorial y fotografía de producto como protagonista absoluta.
2. **Identidad de marca Azomalli** (`resources/referencias/referencia2.jfif` y `referencia3.jfif`): acento **Guinda artesanal**, calidez de **Naranja horneado / Canela**, tintas **Espresso / Marrón café** de alto contraste y texturas inspiradas en papel kraft y espiga.
3. **Fotografía realista de catálogo** (`resources/panes_realistas/*.jfif`): 20 fotografías en formato `3:2` (`1264×848`) sobre mantel de lino beige y plato artesanal blanco con borde azul cobalto. Las superficies de la interfaz están calibradas para armonizar con el lino cálido y dejar respirar cada imagen sin saturación visual.

---

## 2. Restricciones Técnicas del Stack

- **Framework:** React 18 con JavaScript puro (`.js` / `.jsx`) sobre Create React App (`react-scripts` 5.0.1). Sin TypeScript ni sintaxis exclusiva de Vite.
- **Estilos:** 100% CSS puro con variables globales (`:root`) en `frontend/src/styles/tokens.css`, utilidades de movimiento en `frontend/src/styles/animations.css` y **CSS Modules** (`*.module.css`) para componentes y vistas migradas. Prohibido instalar Tailwind, Sass, MUI, Bootstrap o Chakra.
- **Arquitectura:** Mantener intactos el enrutamiento propio en `AppRouter` (`frontend/src/App.js`), `AuthContext`, hooks personalizados (`useCart`, `useProducts`, `useToast`) y servicios REST nativos (`fetch`). No instalar `react-router-dom`.
- **Accesibilidad y Pruebas:** Preservar todos los `data-testid`, roles ARIA (`role`), textos accesibles y `aria-label` para mantener el 100% de las pruebas de Jest + React Testing Library en verde.
- **Iconos y Animaciones:** `lucide-react` para iconografía y `framer-motion` combinado con transiciones/keyframes CSS puros.

---

## 3. Paleta de Colores (Tokens `--az-*`)

Todos los tokens nuevos usan el prefijo `--az-` para coexistir sin colisiones con las variables legadas de `frontend/src/assets/styles/styles.css` durante la migración progresiva.

### 3.1 Superficies

| Token | Hex | Uso principal |
| :--- | :--- | :--- |
| `--az-bg-canvas` | `#FAF6F0` | Fondo principal de la aplicación (lino crema cálido) |
| `--az-bg-surface` | `#FFFFFF` | Tarjetas elevadas, modales, drawers, inputs |
| `--az-bg-subtle` | `#F3ECE1` | Chips inactivos, bloques informativos, fondos secundarios |
| `--az-bg-warm` | `#EAE0D0` | Estados hover suaves sobre superficies crema y separadores tonales |
| `--az-bg-inverse` | `#2C1D15` | Superficies oscuras de alto contraste (espresso) |
| `--az-bg-overlay` | `rgba(44, 29, 21, 0.46)` | Backdrop translúcido de modales y drawers |

### 3.2 Textos

| Token | Hex | Contraste / Uso |
| :--- | :--- | :--- |
| `--az-text-primary` | `#2C1D15` | Titulares, texto principal, precios (AAA sobre crema y blanco) |
| `--az-text-secondary` | `#5F4D42` | Descripciones, subtítulos, etiquetas secundarias (AA+) |
| `--az-text-muted` | `#7E6C60` | Metadatos, placeholders, textos de apoyo |
| `--az-text-inverse` | `#FAF6F0` | Texto sobre botones primarios, espresso y badges sólidos |

### 3.3 Acentos de Marca

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--az-brand-primary` | `#8C1D18` | Guinda Azomalli — CTA principal, enlaces activos, foco |
| `--az-brand-primary-hover` | `#6F1512` | Estado hover del CTA guinda |
| `--az-brand-primary-active` | `#58100E` | Estado active/pressed del CTA guinda |
| `--az-brand-primary-soft` | `#F8E7E5` | Fondo suave de etiquetas o estados seleccionados en guinda |
| `--az-brand-espresso` | `#3F291E` | CTA editorial oscuro y chips seleccionados (estilo `referencia1`) |
| `--az-brand-espresso-hover` | `#2C1D15` | Hover sobre controles espresso |
| `--az-brand-amber` | `#D97A36` | Naranja horneado — badges de destacado, acentos cálidos |
| `--az-brand-amber-soft` | `#F9EBDD` | Fondo cálido melocotón/brioche |
| `--az-brand-kraft` | `#B8926A` | Detalles decorativos inspirados en empaque kraft y trigo |
| `--az-brand-talavera` | `#2E5283` | Acento artesanal tomado del plato cerámico (estados informativos) |

### 3.4 Bordes y Estados Semánticos

| Categoría | Texto | Fondo suave | Borde |
| :--- | :--- | :--- | :--- |
| **Bordes base** | `--az-border-subtle: #EAE0D2` | `--az-border-default: #DCD0BF` | `--az-border-strong: #BFAEA0` |
| **Éxito** | `--az-success-text: #1E6B45` | `--az-success-bg: #E9F5EE` | `--az-success-border: #BFE2CE` |
| **Advertencia** | `--az-warning-text: #9A5810` | `--az-warning-bg: #FEF4E6` | `--az-warning-border: #F3D3A6` |
| **Error / Peligro** | `--az-danger-text: #B42318` | `--az-danger-bg: #FDECEB` | `--az-danger-border: #F5C2BE` |
| **Información** | `--az-info-text: #2E5283` | `--az-info-bg: #EDF3FA` | `--az-info-border: #C5D6EC` |

---

## 4. Tipografía

Cargada desde `frontend/public/index.html` sin fuentes adicionales innecesarias:

- **Display / Editorial:** `--az-font-display: 'DM Serif Display', Georgia, serif;`
- **UI / Cuerpo:** `--az-font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;`

| Token | Tamaño | Altura de línea | Uso recomendado |
| :--- | :--- | :--- | :--- |
| `--az-text-display` | `clamp(2.25rem, 4.5vw, 3.75rem)` | `1.08` | Hero principal (`DM Serif Display`) |
| `--az-text-3xl` | `clamp(1.75rem, 3vw, 2.5rem)` | `1.15` | Títulos de página y sección (`DM Serif Display`) |
| `--az-text-2xl` | `1.5rem` (24px) | `1.25` | Encabezados de panel / modal |
| `--az-text-xl` | `1.25rem` (20px) | `1.3` | Títulos de tarjeta destacada / subsecciones |
| `--az-text-lg` | `1.125rem` (18px) | `1.45` | Entradillas (*lead*) y nombres de producto |
| `--az-text-base` | `1rem` (16px) | `1.55` | Cuerpo de texto estándar |
| `--az-text-sm` | `0.875rem` (14px) | `1.5` | Etiquetas UI, botones, descripciones de tarjeta |
| `--az-text-xs` | `0.75rem` (12px) | `1.4` | Eyebrows en mayúsculas (`letter-spacing: 0.09em`), badges, metadatos |

**Regla numérica:** Todos los precios, totales, cantidades y contadores de pedidos deben aplicar `font-variant-numeric: tabular-nums` (clase utilitaria `.az-tabular-nums`).

---

## 5. Espaciado, Contenedores y Capas (`z-index`)

Escala modular en múltiplos de `4px`:

- `--az-space-1`: `4px` · `--az-space-2`: `8px` · `--az-space-3`: `12px` · `--az-space-4`: `16px`
- `--az-space-5`: `20px` · `--az-space-6`: `24px` · `--az-space-8`: `32px` · `--az-space-10`: `40px`
- `--az-space-12`: `48px` · `--az-space-16`: `64px` · `--az-space-20`: `80px` · `--az-space-24`: `96px`

Contenedores:
- `--az-container-sm`: `720px` (formularios, auth, detalle simple)
- `--az-container-md`: `1040px` (carrito, checkout, pedidos)
- `--az-container-lg`: `1240px` (catálogo, portada)
- `--az-container-xl`: `1360px` (panel administrativo)

Capas `z-index`:
- `--az-z-base: 1` · `--az-z-sticky: 20` · `--az-z-dropdown: 40` · `--az-z-drawer: 60` · `--az-z-modal: 80` · `--az-z-toast: 100`

---

## 6. Radios de Borde y Sombras

### Radios
- `--az-radius-xs`: `6px` (badges cuadrados, tags compactos)
- `--az-radius-sm`: `10px` (inputs, botones compactos, ítems de menú)
- `--az-radius-md`: `14px` (imágenes en miniaturas, paneles secundarios)
- `--az-radius-lg`: `20px` (tarjetas de producto, paneles)
- `--az-radius-xl`: `28px` (modales, banners principales)
- `--az-radius-pill`: `9999px` (botones CTA editoriales, chips de filtro, steppers)

### Sombras (tintadas en espresso `#2C1D15`)
- `--az-shadow-xs`: `0 1px 2px rgba(44, 29, 21, 0.05)`
- `--az-shadow-sm`: `0 2px 8px rgba(44, 29, 21, 0.06)`
- `--az-shadow-md`: `0 8px 24px rgba(44, 29, 21, 0.09)`
- `--az-shadow-lg`: `0 16px 40px rgba(44, 29, 21, 0.13)`
- `--az-shadow-xl`: `0 24px 56px rgba(44, 29, 21, 0.18)`
- `--az-focus-ring`: `0 0 0 3px rgba(140, 29, 24, 0.22)`

---

## 7. Fotografía de Producto e Iconografía

### Fotografía (`resources/panes_realistas/`)
- **Relación de aspecto fija:** `aspect-ratio: 3 / 2` con `object-fit: cover` y `object-position: center` para preservar íntegro el plato artesanal y su sombra proyectada hacia la derecha.
- **Sin ruido sobre la imagen:** evitar textos o gradientes oscuros sobre las fotos de catálogo; colocar nombre, precio y acción debajo o en badges pequeños y discretos en una esquina.
- **Hover fotográfico:** contenedor con `overflow: hidden` y zoom sutil en la imagen (`transform: scale(1.035)` con curva `--az-ease-out-expo`).

### Iconos (`lucide-react`)
- Grosor estándar: `strokeWidth={1.75}` (y `1.5` en iconos `>= 24px`).
- Tamaños: `16px` (inline/chips), `18px` (botones/inputs), `20px` (navbar/navegación), `24px` (estados vacíos).
- Accesibilidad: usar `aria-hidden="true"` cuando el icono acompaña texto y mantener `aria-label` en botones de solo icono.

---

## 8. Sistema de Animaciones y Motion Design

Todas las animaciones deben sentirse **orgánicas, precisas y rápidas**, nunca lentas ni distractivas.

### 8.1 Curvas, Duraciones y Física
- **Curva CSS principal:** `--az-ease-out-expo: cubic-bezier(0.22, 1, 0.36, 1);`
- **Curva CSS de salida / retorno:** `--az-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);`
- **Duraciones:**
  - `--az-duration-fast: 150ms` (hover, focus, active, micro-feedback)
  - `--az-duration-normal: 240ms` (tarjetas, chips, dropdowns, cambio de estados)
  - `--az-duration-slow: 340ms` (modales, drawers, transiciones de vista)
- **Resorte Motion (`framer-motion`):** `{ type: 'spring', stiffness: 260, damping: 24, mass: 1 }` (`MOTION_SPRING` en `frontend/src/utils/motionPresets.js`).

### 8.2 Reglas de Implementación
1. **Solo GPU:** animar exclusivamente `transform` y `opacity` (y `box-shadow`/`border-color` en micro-interacciones cortas). Evitar animar `width`, `height`, `top`, `left` o `margin`.
2. **Transiciones de vista:** usar `<PageTransition routeKey={currentPath}>` (`frontend/src/components/PageTransition.js`) con entrada suave (`opacity: 0 -> 1`, `y: 12 -> 0`) y salida rápida (`opacity: 1 -> 0`, `y: 0 -> -8`).
3. **Listas y Grids (*Stagger*):** usar `staggerContainerVariants` (`staggerChildren: 0.045`) + `staggerItemVariants` para aparición escalonada fluida de tarjetas y filas.
4. **Modales y Drawers:** envolver con `<AnimatePresence>` usando `modalOverlayVariants`, `modalContentVariants` y `drawerVariants`.
5. **Micro-interacciones CSS:** aprovechar las clases base en `frontend/src/styles/animations.css` (`.az-interactive-btn`, `.az-interactive-card`, `.az-interactive-input`, `.az-image-zoom`) o replicar sus tokens en CSS Modules.
6. **Accesibilidad (`prefers-reduced-motion`):**
   - `frontend/src/styles/tokens.css` y `animations.css` desactivan animaciones y desplazamientos bajo `@media (prefers-reduced-motion: reduce)`.
   - En React/Framer Motion usar `useReducedMotion()` y el helper `getAccessibleVariants()` de `frontend/src/utils/motionPresets.js`.

---

## 9. Arquitectura de Archivos Base y Plan de Migración

### Archivos base preparados
- `frontend/src/styles/tokens.css` — Variables `:root` (`--az-*`), utilidades accesibles y soporte global `prefers-reduced-motion`.
- `frontend/src/styles/animations.css` — Keyframes GPU-only y clases utilitarias de micro-interacción.
- `frontend/src/utils/motionPresets.js` — Constantes de física/curvas y variantes reutilizables para `framer-motion`.
- `frontend/src/components/PageTransition.js` — Wrapper reutilizable para transiciones de vista en `AppRouter`.

### Orden recomendado de migración (próximas sesiones)
1. **Fase 1 — Layout y Componentes Base:** `Navbar`, `Footer`, `Toast`, `CartDrawer`, `ProductCard`, `ProductCustomizationModal`, `AdminSidebar`, `AdminTopBar` (cada uno con su `*.module.css`).
2. **Fase 2 — Pantalla Piloto:** `CatalogPage` (valida fotos `panes_realistas`, filtros en chips, grid *stagger*, tarjetas y modal).
3. **Fase 3 — Portada y Flujo de Compra:** `HomePage` (`Hero`, `BrandBanner`, `CatalogSection`) -> `CartPage` -> `CheckoutPage`.
4. **Fase 4 — Cuenta y Pedidos Cliente:** `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage` -> `OrdersPage`, `OrderDetailPage`.
5. **Fase 5 — Panel de Administración:** `AdminDashboardPage` -> `AdminOrdersPage` -> `AdminCatalogPage` (+ Create/Edit) -> `AdminClientsPage` (+ Create/Edit).
6. **Limpieza final:** retirar gradualmente las reglas obsoletas de `frontend/src/assets/styles/styles.css` una vez migradas todas las vistas.
