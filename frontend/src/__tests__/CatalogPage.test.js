import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CatalogPage } from '../pages/CatalogPage';
import * as ProductServiceModule from '../services/productService';

const MOCK_CATALOG_PRODUCTS = [
  {
    producto_id: 1,
    nombre: 'Concha de mantequilla',
    descripcion: 'Concha suave tradicional con costra dulce.',
    precio_unitario: 22.0,
    categoria: 'DULCE',
    es_temporada: false,
    es_personalizable: true,
    sabor: { opciones: ['Vainilla', 'Chocolate'] },
    imagen_url: '/images/conchas.png'
  },
  {
    producto_id: 2,
    nombre: 'Roles de Canela',
    descripcion: 'Deliciosos roles de canela con glaseado artesanal.',
    precio_unitario: 35.0,
    categoria: 'DULCE',
    es_temporada: true,
    es_personalizable: false,
    imagen_url: '/images/roles_canela.png'
  },
  {
    producto_id: 3,
    nombre: 'Pan Integral',
    descripcion: 'Pan de caja de masa integral y corteza rústica.',
    precio_unitario: 60.0,
    categoria: 'SALADO',
    es_temporada: false,
    es_personalizable: false,
    imagen_url: '/images/pan_integral.png'
  }
];

describe('Pantalla CatalogPage (/catalogo - Figma 229:2, 229:203, 229:406)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza el catálogo completo con conteos reales y tarjetas de productos', () => {
    render(<CatalogPage initialProducts={MOCK_CATALOG_PRODUCTS} />);

    expect(screen.getByRole('heading', { name: 'Nuestro catálogo de panes' })).toBeInTheDocument();
    expect(screen.getByText('Mostrando 3 de 3 productos')).toBeInTheDocument();
    expect(screen.getByText('Concha de mantequilla')).toBeInTheDocument();
    expect(screen.getByText('Roles de Canela')).toBeInTheDocument();
    expect(screen.getByText('Pan Integral')).toBeInTheDocument();
  });

  test('Filtra por categoría De temporada y muestra el banner estacional (Figma 229:203)', () => {
    render(<CatalogPage initialProducts={MOCK_CATALOG_PRODUCTS} />);

    fireEvent.click(screen.getByRole('tab', { name: /De temporada/i }));

    expect(screen.getByText('Sabores de temporada disponibles hoy')).toBeInTheDocument();
    expect(screen.getByText('Roles de Canela')).toBeInTheDocument();
    expect(screen.queryByText('Concha de mantequilla')).not.toBeInTheDocument();
    expect(screen.queryByText('Pan Integral')).not.toBeInTheDocument();

    // Volver a todo el catálogo desde el banner
    fireEvent.click(screen.getByRole('button', { name: /Ver todo el catálogo/i }));
    expect(screen.getByText('Pan Integral')).toBeInTheDocument();
  });

  test('Muestra la vista Sin resultados al buscar sin coincidencias y permite limpiar filtros (Figma 229:406)', () => {
    render(<CatalogPage initialProducts={MOCK_CATALOG_PRODUCTS} />);

    const searchInput = screen.getByLabelText(/Buscar en el catálogo/i);
    fireEvent.change(searchInput, { target: { value: 'PanInexistenteXYZ' } });

    expect(screen.getByText('No encontramos panes con esos filtros')).toBeInTheDocument();
    expect(screen.getByText(/PanInexistenteXYZ/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros y ver todo/i }));

    expect(screen.getByText('Concha de mantequilla')).toBeInTheDocument();
    expect(screen.getByText('Pan Integral')).toBeInTheDocument();
  });

  test('Ordena productos por precio de mayor a menor', () => {
    render(<CatalogPage initialProducts={MOCK_CATALOG_PRODUCTS} />);

    const sortSelect = screen.getByLabelText(/Ordenar productos/i);
    fireEvent.change(sortSelect, { target: { value: 'price_desc' } });

    const titles = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(titles).toEqual(['Pan Integral', 'Roles de Canela', 'Concha de mantequilla']);
  });

  test('Agrega al carrito directamente un producto no personalizable', () => {
    const handleAddToCart = jest.fn();
    const handleToast = jest.fn();
    render(
      <CatalogPage
        initialProducts={MOCK_CATALOG_PRODUCTS}
        addToCart={handleAddToCart}
        showToast={handleToast}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Agregar Pan Integral al carrito/i }));

    expect(handleAddToCart).toHaveBeenCalledWith(MOCK_CATALOG_PRODUCTS[2]);
    expect(handleToast).toHaveBeenCalledWith(expect.stringContaining('Pan Integral'));
  });

  test('Muestra estado de error sin datos mock cuando falla la API', async () => {
    jest.spyOn(ProductServiceModule, 'fetchProducts').mockRejectedValue(new Error('Fallo de red'));

    render(<CatalogPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar el catálogo');
      expect(screen.getByText('Fallo de red')).toBeInTheDocument();
    });
  });
});
