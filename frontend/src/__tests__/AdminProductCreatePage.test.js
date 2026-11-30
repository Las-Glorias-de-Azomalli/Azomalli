import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminProductCreatePage } from '../pages/AdminProductCreatePage';
import * as AuthContextModule from '../context/AuthContext';
import * as ProductServiceModule from '../services/productService';

describe('Pantalla AdminProductCreatePage (Figma 15:11113)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-jwt-admin-token',
      isAuthenticated: true
    });
    jest.spyOn(ProductServiceModule, 'uploadProductImage').mockResolvedValue(
      'https://res.cloudinary.com/demo/image/upload/v1/azomalli/productos/concha_choco.png'
    );
    jest.spyOn(ProductServiceModule, 'createProduct').mockResolvedValue({
      producto_id: 10,
      nombre: 'Conchas de chocolate',
      descripcion: 'La miga suave de siempre con cubierta de cacao.',
      precio_unitario: 28.00,
      categoria: 'DULCE',
      activo: true
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza todos los campos del formulario y el botón Volver al catálogo', () => {
    const handleNavigate = jest.fn();
    render(<AdminProductCreatePage onNavigate={handleNavigate} />);

    expect(screen.getByRole('heading', { name: 'Agregar producto' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del producto \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Descripción \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Categoría \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Precio por pieza/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Disponibilidad \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Unidad de venta/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Ingredientes \*/i)).toBeInTheDocument();

    const btnBack = screen.getByRole('button', { name: /Volver al catálogo/i });
    fireEvent.click(btnBack);
    expect(handleNavigate).toHaveBeenCalledWith('/admin/productos');
  });

  test('Actualiza reactivamente la ficha de vista previa al escribir nombre y precio', () => {
    render(<AdminProductCreatePage />);

    const inputName = screen.getByLabelText(/Nombre del producto \*/i);
    const inputPrice = screen.getByLabelText(/Precio por pieza/i);

    fireEvent.change(inputName, { target: { value: 'Conchas de Fresa' } });
    fireEvent.change(inputPrice, { target: { value: '30.00' } });

    // La vista previa debe mostrar el nombre y precio actualizados
    expect(screen.getByText('Conchas de Fresa')).toBeInTheDocument();
    expect(screen.getByText('$30.00 MXN')).toBeInTheDocument();
  });

  test('Valida campos obligatorios y muestra mensaje de error si el nombre está vacío', async () => {
    render(<AdminProductCreatePage />);

    const btnSubmit = screen.getByRole('button', { name: /Publicar producto/i });
    fireEvent.click(btnSubmit);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/El nombre del producto es obligatorio/i)).toBeInTheDocument();
    });
  });

  test('Publica exitosamente el producto y redirige a /admin/productos', async () => {
    const handleNavigate = jest.fn();
    const handleToast = jest.fn();
    render(<AdminProductCreatePage onNavigate={handleNavigate} onShowToast={handleToast} />);

    fireEvent.change(screen.getByLabelText(/Nombre del producto \*/i), {
      target: { value: 'Conchas de chocolate' }
    });
    fireEvent.change(screen.getByLabelText(/Descripción \*/i), {
      target: { value: 'La miga suave de siempre con cubierta de cacao.' }
    });
    fireEvent.change(screen.getByLabelText(/Precio por pieza/i), {
      target: { value: '28.00' }
    });

    const btnSubmit = screen.getByRole('button', { name: /Publicar producto/i });
    fireEvent.click(btnSubmit);

    await waitFor(() => {
      expect(ProductServiceModule.createProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Conchas de chocolate',
          precio_unitario: 28.00,
          categoria: 'DULCE'
        })
      );
      expect(handleToast).toHaveBeenCalledWith(expect.stringContaining('creado exitosamente'));
      expect(handleNavigate).toHaveBeenCalledWith('/admin/productos');
    });
  });

  test('Permite adjuntar una fotografía (sin input de URL) y la sube a Cloudinary al publicar', async () => {
    const handleNavigate = jest.fn();
    render(<AdminProductCreatePage onNavigate={handleNavigate} />);

    // No debe existir ningún input type="url"
    expect(document.querySelector('input[type="url"]')).toBeNull();

    // El precio debe permitir ajustes libres (step="any")
    const priceInput = screen.getByLabelText(/Precio por pieza/i);
    expect(priceInput).toHaveAttribute('step', 'any');

    fireEvent.change(screen.getByLabelText(/Nombre del producto \*/i), {
      target: { value: 'Conchas de chocolate' }
    });
    fireEvent.change(screen.getByLabelText(/Descripción \*/i), {
      target: { value: 'La miga suave de siempre con cubierta de cacao.' }
    });
    fireEvent.change(priceInput, {
      target: { value: '68' }
    });

    const imageFile = new File(['fake-png-content'], 'concha.png', { type: 'image/png' });
    const fileInput = screen.getByLabelText(/Adjuntar fotografía/i);
    fireEvent.change(fileInput, { target: { files: [imageFile] } });

    expect(screen.getByTestId('selected-image-name')).toHaveTextContent('concha.png');

    fireEvent.click(screen.getByRole('button', { name: /Publicar producto/i }));

    await waitFor(() => {
      expect(ProductServiceModule.uploadProductImage).toHaveBeenCalledWith(imageFile);
      expect(ProductServiceModule.createProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Conchas de chocolate',
          precio_unitario: 68,
          imagen_url: 'https://res.cloudinary.com/demo/image/upload/v1/azomalli/productos/concha_choco.png'
        })
      );
      expect(handleNavigate).toHaveBeenCalledWith('/admin/productos');
    });
  });

  test('Rechaza archivos que no sean JPG, PNG o WEBP al adjuntar fotografía', () => {
    render(<AdminProductCreatePage />);

    const invalidFile = new File(['hola'], 'documento.pdf', { type: 'application/pdf' });
    const fileInput = screen.getByLabelText(/Adjuntar fotografía/i);
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/Formato de imagen no soportado/i);
    expect(screen.queryByTestId('selected-image-name')).toBeNull();
  });
});
