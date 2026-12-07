import os
import re
from playwright.sync_api import Page, expect

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://frontend:3000")


def _login(page: Page, email: str, password: str, expected_url_pattern):
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill(email)
    page.locator("#login-password").fill(password)
    page.locator("#login-submit-btn").click()
    page.wait_for_url(expected_url_pattern, timeout=15000)


def _create_client_order(page: Page) -> str:
    """Crea un pedido nuevo como cliente autenticado y retorna su código AG-XXXX."""
    page.goto(FRONTEND_URL)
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

    page.goto(f"{FRONTEND_URL}/checkout")
    confirm_btn = page.locator("#btn-confirm-order")
    expect(confirm_btn).to_be_enabled(timeout=10000)
    confirm_btn.click()
    expect(page.get_by_role("heading", level=1)).to_contain_text("¡Gracias por tu compra!", timeout=15000)

    page.goto(f"{FRONTEND_URL}/pedidos")
    expect(page.locator("#orders-table-wrapper")).to_be_visible(timeout=15000)
    expect(page.get_by_text("Cargando pedidos...")).to_have_count(0, timeout=15000)
    first_code_loc = page.locator("#orders-table-wrapper [data-order-id]").first.get_by_text(re.compile(r"^AG-\d+$"))
    expect(first_code_loc).to_be_visible(timeout=15000)
    first_code = first_code_loc.inner_text().strip()
    assert first_code.startswith("AG-")
    return first_code


def test_e2e_admin_updates_order_status_and_reflects_in_client_profile(page: Page):
    """
    E2E-ADMIN-ORDERS-01:
    1. El cliente (ana@example.com) crea un pedido en estado PENDIENTE ('En preparación').
    2. El administrador (admin@azomalli.com) entra a /admin/pedidos, actualiza el estado a
       'Listo para recoger' desde la tabla y luego a 'Entregado' desde el detalle con confirmación.
    3. El cliente vuelve a iniciar sesión y comprueba en /pedidos y /pedidos/<id> que el estado
       'Entregado' se refleja correctamente.
    """
    # 1. Cliente inicia sesión y realiza un pedido
    _login(page, "ana@example.com", "Panaderia123!", f"{FRONTEND_URL}/")
    order_code = _create_client_order(page)
    order_numeric_id = str(int(order_code.replace("AG-", "")))

    # Cerrar sesión como cliente
    page.locator("#nav-profile-btn").click()
    page.locator("#btn-logout").click()
    page.wait_for_url(f"{FRONTEND_URL}/login", timeout=10000)

    # 2. Administrador inicia sesión y entra a Pedidos e historial (/admin/pedidos)
    _login(page, "admin@azomalli.com", "Admin123!", re.compile(r"/admin"))
    page.locator("#admin-nav-pedidos").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/pedidos", timeout=15000)
    expect(page.get_by_role("heading", level=1, name="Pedidos e historial")).to_be_visible()

    # Buscar el pedido recién creado
    page.locator("#input-search-order").fill(order_code)
    order_row = page.locator(f"#admin-order-row-{order_numeric_id}")
    expect(order_row).to_be_visible(timeout=15000)
    expect(order_row).to_contain_text("En preparación")

    # Cambiar estado en tabla: PENDIENTE -> LISTO_PARA_RECOGER
    status_select = page.locator(f"#order-status-select-{order_numeric_id}")
    status_select.select_option("LISTO_PARA_RECOGER")
    expect(page.locator("#orders-success-banner")).to_contain_text(order_code, timeout=15000)
    expect(order_row).to_contain_text("Listo para recoger")

    # Abrir detalle del pedido desde el panel admin y cambiar a ENTREGADO (estado terminal)
    page.locator(f"#btn-admin-order-detail-{order_numeric_id}").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/pedidos/{order_numeric_id}", timeout=15000)
    expect(page.locator("#admin-order-status-control")).to_be_visible()

    page.locator("#detail-order-status-select").select_option("ENTREGADO")
    page.locator("#btn-update-order-status").click()
    expect(page.locator("#detail-confirm-status-modal")).to_be_visible()
    page.locator("#btn-detail-confirm-status").click()

    expect(page.locator("#detail-order-terminal-msg")).to_be_visible(timeout=15000)
    expect(page.get_by_role("heading", level=2, name="Entregado", exact=True)).to_be_visible()

    # Cerrar sesión como administrador
    page.locator("#admin-profile-btn").click()
    page.locator("#admin-btn-logout").click()
    page.wait_for_url(f"{FRONTEND_URL}/login", timeout=10000)

    # 3. Cliente vuelve a iniciar sesión y verifica el estado reflejado en Mis pedidos y Detalle
    _login(page, "ana@example.com", "Panaderia123!", f"{FRONTEND_URL}/")
    page.goto(f"{FRONTEND_URL}/pedidos")
    expect(page.locator("#orders-table-wrapper")).to_be_visible(timeout=15000)
    client_row = page.locator(f"#orders-table-wrapper [data-order-id='{order_numeric_id}']")
    expect(client_row).to_be_visible(timeout=15000)
    expect(client_row).to_contain_text("Entregado")

    client_row.get_by_role("button", name="Ver detalle").click()
    page.wait_for_url(f"{FRONTEND_URL}/pedidos/{order_numeric_id}", timeout=15000)
    expect(page.get_by_role("heading", level=2, name="Entregado", exact=True)).to_be_visible()
    expect(page.locator("#admin-order-status-control")).to_have_count(0)
