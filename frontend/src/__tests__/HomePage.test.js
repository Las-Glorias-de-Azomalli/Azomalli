import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { HomePage } from '../pages/HomePage';

const mockSetActiveCategory = jest.fn();

const mockProducts = [
  {
    producto_id: 1,
    nombre: 'Concha de Vainilla',
    descripcion: 'Pan dulce tradicional con costra crujiente de vainilla.',
    precio_unitario: 25,
    categoria: 'DULCE',
    es_temporada: false,
    es_personalizable: false,
    imagen_url: '/images/conchas.png',
    is_bestseller: true
  },
  {
    producto_id: 2,
    nombre: 'Rol de Canela',
    descripcion: 'Horneado con mantequilla y glaseado casero.',
    precio_unitario: 38,
    categoria: 'DULCE',
    es_temporada: true,
    es_personalizable: true,
    imagen_url: '/images/roles_canela.png',
    is_bestseller: true
  },
  {
    producto_id: 3,
    nombre: 'Bolillo Artesanal',
    descripcion: 'Corteza dorada y miga suave recién horneada.',
    precio_unitario: 12,
    categoria: 'SALADO',
    es_temporada: false,
    es_personalizable: false,
    imagen_url: '/images/panque_casero.png',
    is_bestseller: true
  }
];

jest.mock('../hooks/useProducts', () => ({
  useProducts: () => ({
    products: mockProducts,
    bestsellers: mockProducts,
    seasonal: [mockProducts[1]],
    filteredProducts: mockProducts,
    activeCategory: 'Todos',
    setActiveCategory: mockSetActiveCategory,
    loading: false,
    error: null
  })
}));

describe('HomePage Bento Grid', () => {
  beforeEach(() => {
    mockSetActiveCategory.mockClear();
    window.scrollTo = jest.fn();
  });

  test('renderiza el mosaico Bento principal y preserva los selectores clave del catálogo', () => {
    const { container } = render(<HomePage onNavigate={jest.fn()} totalCount={2} />);

    expect(screen.getByText(/¡Que sabe a Gloria!/i)).toBeInTheDocument();
    expect(screen.getByText('Manos que amasan')).toBeInTheDocument();
    expect(screen.getByText('Tu encargo en 3 pasos.')).toBeInTheDocument();

    // Selectores clave usados por las pruebas E2E
    expect(container.querySelector('#catalogo')).toBeInTheDocument();
    expect(container.querySelector('#bestsellers-grid')).toBeInTheDocument();
    expect(container.querySelector('#seasonal-grid')).toBeInTheDocument();
    expect(container.querySelector('#all-products-grid')).toBeInTheDocument();
    expect(container.querySelectorAll('#all-products-grid .product-card-container')).toHaveLength(3);
    expect(container.querySelector('#category-filter-buttons button.active')).toHaveTextContent('Todos');
  });

  test('los accesos rápidos de categoría del Bento seleccionan Dulces y Salados', () => {
    render(<HomePage onNavigate={jest.fn()} />);

    fireEvent.click(screen.getByText('Pan Dulce'));
    expect(mockSetActiveCategory).toHaveBeenCalledWith('Dulces');

    fireEvent.click(screen.getByText('Pan Salado'));
    expect(mockSetActiveCategory).toHaveBeenCalledWith('Salados');
  });

  test('el botón Pedir del producto destacado agrega al carrito', () => {
    const mockAddToCart = jest.fn();
    const mockShowToast = jest.fn();

    render(
      <HomePage
        onNavigate={jest.fn()}
        addToCart={mockAddToCart}
        showToast={mockShowToast}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Pedir Concha de Vainilla/i }));
    expect(mockAddToCart).toHaveBeenCalledWith(mockProducts[0]);
    expect(mockShowToast).toHaveBeenCalled();
  });
});
