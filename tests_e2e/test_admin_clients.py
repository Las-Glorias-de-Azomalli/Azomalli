import os
import re
import time
from playwright.sync_api import Page, expect

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://frontend:3000")


def _login_as_admin(page: Page):
    """Inicia sesión con la cuenta de administrador sembrada (admin@azomalli.com)."""
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill("admin@azomalli.com")
    page.locator("#login-password").fill("Admin123!")
    page.locator("#login-submit-btn").click()
    page.wait_for_url(re.compile(r"/admin"), timeout=15000)


def test_e2e_admin_clients_directory_and_profile(page: Page):
    """E2E-CLIENTS-01: Navegación a Clientes (Figma 15:11664), directorio, búsqueda y perfil lateral."""
    _login_as_admin(page)

    page.locator("#admin-nav-clientes").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/clientes", timeout=15000)

    expect(page.get_by_role("heading", level=1, name="Nuestros clientes")).to_be_visible()
    expect(page.locator("#btn-add-client")).to_be_visible()
    expect(page.locator("#admin-clients-table")).to_be_visible()

    client_rows = page.locator("#admin-clients-table tbody tr[id^='client-row-']")

    # Verificar que la cuenta cliente sembrada (ana@example.com) aparezca en el directorio
    expect(client_rows.filter(has_text="ana@example.com").first).to_be_visible(timeout=15000)

    # Buscar por correo
    page.locator("#input-search-client").fill("ana@example.com")
    expect(client_rows).to_have_count(1)
    client_rows.first.click()
    expect(page.locator("#profile-client-email")).to_have_text("ana@example.com")


def test_e2e_admin_clients_create_edit_and_delete_flow(page: Page):
    """E2E-CLIENTS-02: Flujo completo crear (228:7 / 228:571), editar (228:195 / 228:759) y eliminar (228:383 / 228:947)."""
    _login_as_admin(page)
    page.locator("#admin-nav-clientes").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/clientes", timeout=15000)

    unique_suffix = str(int(time.time()))[-6:]
    email_created = f"lucia.{unique_suffix}@example.com"
    email_updated = f"lucia.edit.{unique_suffix}@example.com"
    client_rows = page.locator("#admin-clients-table tbody tr[id^='client-row-']")

    # 1. Agregar cliente
    page.locator("#btn-add-client").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/clientes/nuevo", timeout=15000)
    expect(page.get_by_role("heading", level=1, name="Agregar cliente")).to_be_visible()

    page.locator("#input-client-nombre").fill("Lucía")
    page.locator("#input-client-primer-apellido").fill("Torres")
    page.locator("#input-client-segundo-apellido").fill("Rivera")
    page.locator("#input-client-email").fill(email_created)
    page.locator("#input-client-telefono").fill("5548201936")
    page.locator("#input-client-password").fill("Azomalli2026")
    page.locator("#btn-submit-create-client").click()

    # Verificar redirección, banner de éxito y cliente en directorio
    page.wait_for_url(f"{FRONTEND_URL}/admin/clientes", timeout=15000)
    expect(page.locator("#clients-success-banner")).to_contain_text("Cliente agregado correctamente")
    expect(page.locator("#profile-client-name")).to_have_text("Lucía Torres Rivera")
    expect(page.locator("#profile-no-orders-box")).to_contain_text("Aún no tiene pedidos")

    # 2. Editar cliente
    page.locator("#btn-edit-client").click()
    page.wait_for_url(re.compile(r"/admin/clientes/editar/\d+"), timeout=15000)
    expect(page.get_by_role("heading", level=1, name="Editar cliente")).to_be_visible()
    expect(page.locator("#input-edit-client-email")).to_have_value(email_created)

    page.locator("#input-edit-client-email").fill(email_updated)
    page.locator("#input-edit-client-telefono").fill("5599887766")
    page.locator("#btn-submit-edit-client").click()

    page.wait_for_url(f"{FRONTEND_URL}/admin/clientes", timeout=15000)
    expect(page.locator("#clients-success-banner")).to_contain_text("Cliente actualizado correctamente")
    expect(page.locator("#profile-client-email")).to_have_text(email_updated)

    # 3. Confirmar desactivación de cuenta
    page.locator("#btn-deactivate-client").click()
    expect(page.locator("#deactivate-client-modal")).to_be_visible()
    expect(page.locator("#deactivate-client-modal-title")).to_contain_text("¿Desactivar a Lucía Torres Rivera?")
    page.locator("#btn-confirm-deactivate-client").click()

    expect(page.locator("#clients-success-banner")).to_contain_text("Cliente desactivado correctamente")
    expect(page.locator("#profile-empty-selection")).to_contain_text("Selecciona un cliente")
    expect(client_rows.filter(has_text=email_updated)).to_have_count(0)

    # 4. Cambiar a pestaña Desactivados y reactivar la cuenta
    page.locator("#tab-clients-inactive").click()
    expect(client_rows.filter(has_text=email_updated)).to_be_visible(timeout=15000)
    client_rows.filter(has_text=email_updated).click()
    page.locator("#btn-activate-client").click()

    expect(page.locator("#clients-success-banner")).to_contain_text("Cliente activado correctamente")
    expect(page.locator("#profile-client-email")).to_have_text(email_updated)
