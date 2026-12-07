import os
import re
import pytest
from playwright.sync_api import Page, expect

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://frontend:3000")


def _add_first_product_to_cart(page: Page):
    """Agrega el primer producto del catálogo al carrito, confirmando el modal si es personalizable."""
    btn_add = page.locator("#all-products-grid button", has_text="Agregar al carrito").first
    expect(btn_add).to_be_visible(timeout=15000)
    btn_add.click()

    modal = page.locator("#customization-modal-panel")
    try:
        modal.wait_for(state="visible", timeout=2000)
        page.locator("#submit-customization-btn").click()
        expect(modal).not_to_be_visible()
    except Exception:
        pass

    expect(page.locator("#cart-counter")).not_to_have_text("0", timeout=10000)


def _ensure_order_exists(page: Page):
    """Garantiza que el usuario autenticado tenga al menos un pedido en /pedidos."""
    page.goto(f"{FRONTEND_URL}/pedidos")
    expect(page.locator("#orders-table-wrapper")).to_be_visible(timeout=15000)
    expect(page.get_by_text("Cargando pedidos...")).to_have_count(0, timeout=15000)
    if page.locator("#orders-table-wrapper [data-order-id]").count() > 0:
        return

    page.goto(FRONTEND_URL)
    _add_first_product_to_cart(page)
    page.goto(f"{FRONTEND_URL}/checkout")
    confirm_btn = page.locator("#btn-confirm-order")
    expect(confirm_btn).to_be_enabled(timeout=10000)
    confirm_btn.click()
    expect(page.get_by_role("heading", level=1)).to_contain_text("¡Gracias por tu compra!", timeout=15000)
    page.goto(f"{FRONTEND_URL}/pedidos")
    expect(page.get_by_text("Cargando pedidos...")).to_have_count(0, timeout=15000)


def test_e2e_product_customization_modal_opens_and_adds_to_cart(page: Page):
    """E2E-ORDER-01: Al dar clic en 'Agregar al carrito' en producto personalizable abre el modal (Figma 25:154), y el botón Personalizar ya no existe."""
    page.goto(FRONTEND_URL)

    # Esperar a que el catálogo cargue
    expect(page.locator("#brand-logo-link")).to_contain_text("Las Glorias de Azomalli")

    # Verificar que el botón Personalizar independiente ya no existe en la pantalla
    expect(page.get_by_role("button", name="Personalizar", exact=True)).to_have_count(0)

    # Clic en 'Agregar al carrito' de un producto personalizable (Pay id=1 o Concha id=2)
    btn_add = page.locator(
        "article[data-id='1'] button:has-text('Agregar al carrito'), "
        "article[data-id='2'] button:has-text('Agregar al carrito'), "
        "#all-products-grid button:has-text('Agregar al carrito')"
    ).first
    expect(btn_add).to_be_visible(timeout=15000)
    btn_add.click()

    # Verificar apertura del modal de personalización
    modal = page.locator("#customization-modal-panel")
    expect(modal).to_be_visible()
    expect(modal.get_by_text("PERSONALIZA TU ANTOJO", exact=True)).to_be_visible()
    expect(page.locator("#custom-modal-title")).to_contain_text("Haz tus")

    # Seleccionar sabor
    sabor_btn = modal.locator("[data-group='sabor'] button").first
    if sabor_btn.is_visible():
        sabor_btn.click()

    # Escribir notas adicionales
    notes_input = page.locator("#custom-notes-input")
    notes_input.fill("Sin azúcar extra por favor")

    # Guardar en carrito
    submit_btn = page.locator("#submit-customization-btn")
    expect(submit_btn).to_be_visible()
    submit_btn.click()

    # Verificar que el modal se cierre y el contador de carrito aumente
    expect(modal).not_to_be_visible()
    counter = page.locator("#cart-counter")
    expect(counter).not_to_have_text("0", timeout=10000)


def test_e2e_cart_page_renders_design_and_customization(page: Page):
    """E2E-ORDER-02: Visualización de la página Tu Carrito (15:10487) y caja de personalización."""
    page.goto(f"{FRONTEND_URL}/cart")

    # Encabezado
    expect(page.get_by_text("PARA COMPARTIR. PARA DISFRUTAR.", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", level=1, name="Tu carrito")).to_be_visible()
    expect(page.locator("#continue-shopping-btn")).to_be_visible()

    # Resumen lateral
    expect(page.get_by_role("heading", level=2, name="Resumen del pedido")).to_be_visible()
    expect(page.locator("aside").get_by_text("Recogida en panadería")).to_be_visible()
    expect(page.locator("#continue-order-btn")).to_be_visible()


def test_e2e_checkout_schedule_calendar_and_cash_payment(page: Page):
    """E2E-ORDER-03: Calendario para agendar pedido (81:1413), pago en efectivo y confirmación."""
    # 1. Iniciar sesión con credenciales válidas
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill("ana@example.com")
    page.locator("#login-password").fill("Panaderia123!")
    page.locator("#login-submit-btn").click()
    page.wait_for_url(f"{FRONTEND_URL}/", timeout=15000)

    # 2. Agregar un producto al carrito
    _add_first_product_to_cart(page)

    # 3. Ir a /checkout
    page.goto(f"{FRONTEND_URL}/checkout")

    # 4. Validar diseño del calendario y datos de entrega
    expect(page.get_by_text("FINALIZAR PEDIDO", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", level=1, name="Un día para disfrutarlo.")).to_be_visible()
    expect(page.locator("#availability-calendar-card")).to_be_visible()
    expect(page.locator("#selected-date-card").get_by_text("FECHA DE ENTREGA ELEGIDA", exact=True)).to_be_visible()
    expect(page.locator("#selected-date-display")).to_be_visible()

    # 5. Validar método de pago en efectivo
    expect(page.locator("#payment-method-cash")).to_contain_text("Efectivo")

    # 6. Validar botón de confirmar pedido
    confirm_btn = page.locator("#btn-confirm-order")
    expect(confirm_btn).to_be_visible()
    expect(confirm_btn).to_contain_text("Confirmar pedido")

    # 7. Clic en confirmar pedido y verificar vista de confirmación
    confirm_btn.click()
    expect(page.get_by_role("heading", level=1)).to_contain_text("¡Gracias por tu compra!", timeout=15000)
    expect(page.locator("#main-content")).to_contain_text("GLO-")


def test_e2e_unauthenticated_orders_redirects_to_login(page: Page):
    """Verifica que un usuario no autenticado no acceda a /pedidos y sea redirigido a /login."""
    page.goto(f"{FRONTEND_URL}/pedidos")
    page.wait_for_url(f"{FRONTEND_URL}/login", timeout=10000)
    expect(page.get_by_role("heading", level=1, name="Iniciar sesión")).to_be_visible()


def test_e2e_orders_page_table_and_calendar_views(page: Page):
    """E2E-ORDER-04: Mis pedidos (Figma 15:10586) y vista Calendario (Figma 81:1619)."""
    # 1. Iniciar sesión para acceder a Mis pedidos
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill("ana@example.com")
    page.locator("#login-password").fill("Panaderia123!")
    page.locator("#login-submit-btn").click()
    page.wait_for_url(f"{FRONTEND_URL}/", timeout=15000)

    # 2. Navegar a Mis pedidos asegurando que exista al menos un pedido
    _ensure_order_exists(page)

    # 3. Validar encabezado de la página (Figma 15:10586)
    expect(page.get_by_text("DE NUESTRAS MANOS A TU MESA", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", level=1, name="Mis pedidos")).to_be_visible()
    expect(page.locator("#btn-explore-catalog")).to_be_visible()

    # 4. Validar filtros y controles de vista
    expect(page.locator("#filter-all-orders-btn")).to_be_visible()
    expect(page.locator("#filter-active-orders-btn")).to_be_visible()
    expect(page.locator("#view-table-btn")).to_be_visible()
    expect(page.locator("#view-calendar-btn")).to_be_visible()

    # 5. Validar vista Tabla activa por defecto
    orders_table = page.locator("#orders-table-wrapper")
    expect(orders_table).to_be_visible()
    expect(orders_table).to_contain_text("Pedido")
    expect(orders_table).to_contain_text("Total")
    expect(orders_table.locator("[data-order-id]").first.get_by_text(re.compile(r"^AG-\d+$"))).to_be_visible()
    expect(orders_table.get_by_role("button", name="Ver detalle").first).to_be_visible()

    # 6. Cambiar a vista Calendario (Figma 81:1619)
    page.locator("#view-calendar-btn").click()
    calendar_wrapper = page.locator("#orders-calendar-wrapper")
    expect(calendar_wrapper).to_be_visible()
    expect(calendar_wrapper.get_by_text("Por fecha de entrega", exact=True)).to_be_visible()
    expect(calendar_wrapper).to_contain_text("Lun")
    expect(calendar_wrapper).to_contain_text("Dom")
    expect(page.get_by_text("Vista Calendario activa")).to_be_visible()


def test_e2e_order_detail_view(page: Page):
    """E2E-ORDER-05: Detalle del pedido (Figma 81:1829), información general y personalizaciones."""
    # 1. Iniciar sesión para acceder al detalle de pedidos
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill("ana@example.com")
    page.locator("#login-password").fill("Panaderia123!")
    page.locator("#login-submit-btn").click()
    page.wait_for_url(f"{FRONTEND_URL}/", timeout=15000)

    _ensure_order_exists(page)

    # 2. Clic en Ver detalle del primer pedido de la lista
    btn_detail = page.locator("#orders-table-wrapper").get_by_role("button", name="Ver detalle").first
    expect(btn_detail).to_be_visible(timeout=10000)
    btn_detail.click()
    page.wait_for_url(re.compile(r"/pedidos/\d+"), timeout=10000)

    # 3. Validar botón de retorno y encabezado
    expect(page.locator("#back-to-orders-btn")).to_be_visible()
    expect(page.get_by_text("CADA DETALLE, HECHO CON CARIÑO", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", level=1)).to_contain_text("Pedido")

    # 4. Validar banner de estado
    expect(page.get_by_text("ENTREGA REGISTRADA", exact=True)).to_be_visible()

    # 5. Validar tarjeta de información general
    expect(page.get_by_role("heading", name="Información del pedido")).to_be_visible()
    expect(page.get_by_text("Cuenta del comprador", exact=True)).to_be_visible()
    expect(page.get_by_text("Lugar de entrega", exact=True)).to_be_visible()

    # 6. Validar sección de productos "Lo que elegiste"
    expect(page.get_by_role("heading", name="Lo que elegiste")).to_be_visible()

    # 7. Validar tarjeta de cierre y total general
    expect(page.get_by_role("heading", name="Un pequeño gusto. Un gran momento.")).to_be_visible()
    expect(page.locator("aside")).to_contain_text("Total general")

    # 8. Probar botón de volver a Mis pedidos
    page.locator("#back-to-orders-btn").click()
    page.wait_for_url(f"{FRONTEND_URL}/pedidos", timeout=10000)
    expect(page.get_by_role("heading", level=1, name="Mis pedidos")).to_be_visible()
