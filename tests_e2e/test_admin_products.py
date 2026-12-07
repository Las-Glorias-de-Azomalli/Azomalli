import os
import re
import pytest
from playwright.sync_api import Page, expect

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://frontend:3000")


def _login_as_admin(page: Page):
    """Inicia sesión con la cuenta de administrador sembrada (admin@azomalli.com) y navega al catálogo."""
    page.goto(f"{FRONTEND_URL}/login")
    page.locator("#login-email").fill("admin@azomalli.com")
    page.locator("#login-password").fill("Admin123!")
    page.locator("#login-submit-btn").click()
    page.wait_for_url(re.compile(r"/admin"), timeout=15000)
    page.locator("#admin-nav-catalogo").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/productos", timeout=15000)


def test_e2e_admin_catalog_view_and_metrics(page: Page):
    """E2E-ADMIN-01: Inicio de sesión como administrador y visualización del catálogo (Figma 15:10955), métricas y tabla."""
    _login_as_admin(page)

    # Validar barra superior y encabezado
    expect(page.get_by_role("heading", level=1, name="Catálogo de panes")).to_be_visible()
    expect(page.get_by_text("Cuida lo que se ve en la tienda")).to_be_visible()
    expect(page.locator("#btn-add-product")).to_be_visible()

    # Validar métricas de catálogo
    expect(page.locator("#metric-active-products")).to_be_visible()
    expect(page.locator("#metric-archived-products")).to_be_visible()
    expect(page.locator("#metric-categories")).to_be_visible()

    # Validar pestañas de estado
    expect(page.locator("#tab-filter-active")).to_be_visible()
    expect(page.locator("#tab-filter-archived")).to_be_visible()

    # Validar tabla de productos
    products_table = page.locator("#admin-products-table")
    expect(products_table).to_be_visible()
    thead = products_table.locator("thead")
    expect(thead).to_contain_text("PRODUCTO")
    expect(thead).to_contain_text("CATEGORÍA")
    expect(thead).to_contain_text("PRECIO")
    expect(thead).to_contain_text("ESTADO")
    expect(thead).to_contain_text("ACCIONES")

    # Validar tarjeta guía
    expect(page.get_by_role("heading", name="El oficio está en los detalles.")).to_be_visible()


def test_e2e_admin_catalog_filtering_and_search(page: Page):
    """E2E-ADMIN-02: Filtros reactivos por búsqueda y conmutación entre activos y archivados."""
    _login_as_admin(page)

    # Esperar carga de la tabla
    product_rows = page.locator("#admin-products-table tbody tr[id^='product-row-']")
    expect(product_rows.first).to_be_visible(timeout=15000)

    # Probar buscador
    search_input = page.locator("#input-search-product")
    search_input.fill("Concha")
    expect(product_rows.first).to_contain_text("Concha")

    # Conmutar a la pestaña Archivados
    tab_archived = page.locator("#tab-filter-archived")
    tab_archived.click()
    expect(tab_archived).to_have_attribute("aria-selected", "true")


def test_e2e_admin_create_product_flow(page: Page):
    """E2E-ADMIN-03: Agregar nuevo producto (Figma 15:11113), vista previa reactiva y publicación."""
    _login_as_admin(page)
    page.locator("#btn-add-product").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/productos/nuevo", timeout=15000)

    # Validar título y botón de regreso
    expect(page.get_by_role("heading", level=1, name="Agregar producto")).to_be_visible()
    expect(page.locator("#btn-back-to-catalog")).to_be_visible()

    # Llenar datos en el formulario
    page.locator("#input-product-name").fill("Panqué de Nuez Artesanal")
    page.locator("#input-product-desc").fill("Panqué esponjoso elaborado con mantequilla y trozos de nuez.")
    page.locator("#input-product-price").fill("45.00")

    # Verificar que la vista previa se actualice reactivamente
    expect(page.get_by_role("heading", level=3, name="Panqué de Nuez Artesanal")).to_be_visible()
    expect(page.get_by_text("$45.00 MXN")).to_be_visible()

    # Publicar producto
    btn_submit = page.locator("#btn-submit-product")
    expect(btn_submit).to_be_visible()
    btn_submit.click()

    # Verificar redirección al catálogo de administración y presencia en la tabla
    page.wait_for_url(f"{FRONTEND_URL}/admin/productos", timeout=15000)
    expect(page.get_by_role("heading", level=1, name="Catálogo de panes")).to_be_visible()
    created_row = page.locator("#admin-products-table tbody tr[id^='product-row-']", has_text="Panqué de Nuez Artesanal").first
    expect(created_row).to_be_visible(timeout=15000)

    # Editar el producto recién creado (con imagen_url relativa /images/placeholder.svg) y guardar nuevo precio libre
    created_row.locator("button[id^='btn-edit-']").click()
    page.wait_for_url(re.compile(r"/admin/productos/editar/\d+"), timeout=15000)

    # Verificar que no existe input type="url" y que el campo de imagen es adjuntar archivo
    expect(page.locator('input[type="url"]')).to_have_count(0)
    expect(page.locator('#input-edit-product-image[type="file"]')).to_have_count(1)

    # Cambiar precio a un valor entero libre y guardar cambios
    page.locator("#input-edit-product-price").fill("52")
    page.locator("#btn-save-product").click()

    page.wait_for_url(f"{FRONTEND_URL}/admin/productos", timeout=15000)
    expect(
        page.locator("#admin-products-table tbody tr[id^='product-row-']", has_text="Panqué de Nuez Artesanal").first
    ).to_contain_text("$52.00")


def test_e2e_admin_edit_and_archive_product_flow(page: Page):
    """E2E-ADMIN-04: Editar y archivar producto (Figma 15:11272) con confirmación visible."""
    _login_as_admin(page)

    # Esperar a que cargue la lista y dar clic en Editar del primer producto
    btn_edit = page.locator("#admin-products-table button[id^='btn-edit-']").first
    expect(btn_edit).to_be_visible(timeout=15000)
    btn_edit.click()

    page.wait_for_url(re.compile(r"/admin/productos/editar/\d+"), timeout=15000)

    # Validar título y presencia de datos pre-cargados
    expect(page.get_by_role("heading", level=1, name="Editar producto")).to_be_visible()
    expect(page.locator("#input-edit-product-name")).not_to_have_value("")

    # Validar panel visible de confirmación de archivo
    expect(page.locator("#archive-confirm-box")).to_be_visible()
    expect(page.locator("#archive-confirm-box h3")).to_contain_text("¿Archivar")
    expect(page.locator("#btn-confirm-archive")).to_be_visible()
    expect(page.locator("#btn-cancel-archive")).to_be_visible()

    # Probar botón de volver al catálogo
    page.locator("#btn-back-to-catalog").click()
    page.wait_for_url(f"{FRONTEND_URL}/admin/productos", timeout=15000)
    expect(page.get_by_role("heading", level=1, name="Catálogo de panes")).to_be_visible()
