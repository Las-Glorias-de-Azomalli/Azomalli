import os
import re
import pytest
from playwright.sync_api import Page, expect

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://frontend:3000")


def test_e2e_catalog_loads(page: Page):
    """E2E-01: Carga del catálogo desde la API y verificación del encabezado."""
    page.goto(FRONTEND_URL)

    # 1. Esperar a que la aplicación React cargue y el Navbar esté disponible
    brand = page.locator("#brand-logo-link")
    expect(brand).to_contain_text("Las Glorias de Azomalli")

    # 2. Esperar a que las tarjetas de productos se rendericen desde la API
    cards = page.locator("#all-products-grid article[data-id]")
    expect(cards.first).to_be_visible(timeout=25000)
    assert cards.count() > 0, "No se encontraron tarjetas de productos cargadas en el catálogo"


def test_e2e_category_filter(page: Page):
    """E2E-02: Filtro reactivo por categorías de productos."""
    page.goto(FRONTEND_URL)

    # Esperar a que carguen los botones de filtro y hacer clic en Dulces
    btn_dulces = page.locator("#category-filter-buttons button", has_text="Dulces")
    expect(btn_dulces).to_be_visible(timeout=15000)
    btn_dulces.click()

    # Comprobar que el botón quede seleccionado (aria-selected="true") tras actualizar el estado
    expect(btn_dulces).to_have_attribute("aria-selected", "true")


def test_e2e_add_to_cart_and_persistence(page: Page):
    """E2E-03: Añadir pan al carrito, abrir drawer, incrementar cantidad y persistencia tras recarga."""
    page.goto(FRONTEND_URL)

    # 1. Comprobar que el contador inicial es 0
    counter = page.locator("#cart-counter")
    expect(counter).to_have_text("0", timeout=15000)

    # 2. Agregar primer producto disponible (si abre el modal de personalización, confirmarlo)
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

    # 3. Verificar que el contador cambie a 1
    expect(counter).to_have_text("1")

    # 4. Abrir Drawer de compras
    btn_open_cart = page.locator("#open-cart-btn")
    btn_open_cart.click()

    # 5. Esperar apertura del Drawer
    drawer = page.get_by_role("dialog", name="Carrito de compras")
    expect(drawer).to_be_visible()

    # 6. Incrementar cantidad (+)
    btn_increase = drawer.get_by_role("button", name="Aumentar cantidad").first
    btn_increase.click()

    # 7. Verificar que la cantidad en el span sea 2
    qty_span = btn_increase.locator("xpath=preceding-sibling::span[1]")
    expect(qty_span).to_have_text("2")

    # 8. Recargar la página y verificar persistencia en localStorage
    page.reload()
    counter_after_refresh = page.locator("#cart-counter")
    expect(counter_after_refresh).to_have_text("2", timeout=15000)


def test_e2e_dedicated_catalog_page_filters_seasonal_and_empty_state(page: Page):
    """E2E-04: Navegación desde Navbar a /catalogo, filtro De temporada y estado Sin resultados."""
    page.goto(FRONTEND_URL)

    # 1. Clic en Catálogo del navbar navega a /catalogo
    page.locator("#nav-catalogo-link").click()
    page.wait_for_url(f"{FRONTEND_URL}/catalogo", timeout=15000)

    expect(page.get_by_role("heading", level=1, name="Nuestro catálogo de panes")).to_be_visible()
    expect(page.locator("#catalog-page-grid article[data-id]").first).to_be_visible(timeout=20000)

    # 2. Filtrar por De temporada
    page.locator("#catalog-filter-temporada").click()
    expect(page.locator("#catalog-seasonal-banner")).to_be_visible()

    # 3. Buscar un término inexistente para validar el estado Sin resultados
    page.locator("#catalog-page-search").fill("ProductoInexistenteAzomalli999")
    expect(page.locator("#catalog-empty-state")).to_be_visible()

    # 4. Limpiar filtros y verificar que regresen los productos
    page.locator("#btn-reset-catalog-filters").click()
    expect(page.locator("#catalog-page-grid article[data-id]").first).to_be_visible()
