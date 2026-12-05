import { renderHook, act } from '@testing-library/react';
import { useCart } from '../hooks/useCart';
import * as orderService from '../services/orderService';

describe('Hook useCart', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const sampleProduct = {
    producto_id: 1,
    nombre: 'Concha de Vainilla',
    precio_unitario: 18.0,
    imagen_url: '/images/concha.png',
  };

  test('Inicia con carrito vacío y cerrado', () => {
    const { result } = renderHook(() => useCart());

    expect(result.current.cart).toEqual([]);
    expect(result.current.isOpen).toBe(false);
    expect(result.current.totalCount).toBe(0);
    expect(result.current.totalAmount).toBe(0);
  });

  test('Permite abrir y cerrar el carrito', () => {
    const { result } = renderHook(() => useCart());

    act(() => {
      result.current.openCart();
    });
    expect(result.current.isOpen).toBe(true);

    act(() => {
      result.current.closeCart();
    });
    expect(result.current.isOpen).toBe(false);
  });

  test('Agrega un producto nuevo y actualiza cantidades y subtotales', () => {
    const { result } = renderHook(() => useCart());

    act(() => {
      result.current.addToCart(sampleProduct);
    });

    expect(result.current.cart.length).toBe(1);
    expect(result.current.cart[0].quantity).toBe(1);
    expect(result.current.totalCount).toBe(1);
    expect(result.current.totalAmount).toBe(18.0);

    // Si se agrega el mismo producto, incrementa quantity a 2
    act(() => {
      result.current.addToCart(sampleProduct);
    });

    expect(result.current.cart.length).toBe(1);
    expect(result.current.cart[0].quantity).toBe(2);
    expect(result.current.totalCount).toBe(2);
    expect(result.current.totalAmount).toBe(36.0);
  });

  test('Modifica cantidad y elimina si la cantidad llega a cero', () => {
    const { result } = renderHook(() => useCart());

    act(() => {
      result.current.addToCart(sampleProduct);
    });

    // Disminuir cantidad a 0 -> se elimina
    act(() => {
      result.current.updateQuantity(sampleProduct.producto_id, -1);
    });

    expect(result.current.cart).toEqual([]);
    expect(result.current.totalCount).toBe(0);
  });

  test('Sincroniza el carrito con localStorage', () => {
    const { result } = renderHook(() => useCart());

    act(() => {
      result.current.addToCart(sampleProduct);
    });

    const stored = JSON.parse(localStorage.getItem('azomalli_cart'));
    expect(stored).toHaveLength(1);
    expect(stored[0].nombre).toBe('Concha de Vainilla');
  });

  test('SEC-02: checkout no envía precio_unitario desde el cliente al crear el pedido', async () => {
    const createOrderSpy = jest
      .spyOn(orderService, 'createOrder')
      .mockResolvedValueOnce({ success: true, pedido: { pedido_id: 99, monto_total: 36.0 } });

    const { result } = renderHook(() => useCart());

    act(() => {
      result.current.addToCart(sampleProduct);
      result.current.addToCart(sampleProduct);
    });

    await act(async () => {
      await result.current.checkout({
        fecha_entrega: '2026-12-20',
        pago: 'EFECTIVO',
        token: 'jwt-demo'
      });
    });

    expect(createOrderSpy).toHaveBeenCalledTimes(1);
    const [payload] = createOrderSpy.mock.calls[0];
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0]).not.toHaveProperty('precio_unitario');
    expect(payload.items[0].producto_id).toBe(1);
    expect(payload.items[0].cantidad).toBe(2);

    createOrderSpy.mockRestore();
  });
});

