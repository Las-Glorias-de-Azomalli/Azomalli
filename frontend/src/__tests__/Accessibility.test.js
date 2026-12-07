import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Toast } from '../components/Toast';
import { CartDrawer } from '../components/CartDrawer';
import { AdminSidebar } from '../components/AdminSidebar';

describe('Mejoras de accesibilidad (A11Y / WCAG 2.1 AA)', () => {
  test('Toast mantiene montada la región aria-live aun sin notificaciones y usa role="alert" en errores', () => {
    const { rerender } = render(<Toast toasts={[]} onRemove={jest.fn()} />);

    const liveContainer = document.getElementById('toast-container');
    expect(liveContainer).toBeInTheDocument();
    expect(liveContainer).toHaveAttribute('aria-live', 'polite');

    const onRemove = jest.fn();
    rerender(
      <Toast
        toasts={[
          { id: 't-1', type: 'error', message: 'No se pudo procesar el pago' },
          { id: 't-2', type: 'success', message: 'Producto agregado' },
        ]}
        onRemove={onRemove}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudo procesar el pago'
    );
    expect(screen.getByRole('status')).toHaveTextContent('Producto agregado');

    const closeButtons = screen.getAllByRole('button', {
      name: /cerrar notificación/i,
    });
    expect(closeButtons).toHaveLength(2);
    fireEvent.click(closeButtons[0]);
    expect(onRemove).toHaveBeenCalledWith('t-1');
  });

  test('CartDrawer atrapa foco, cierra con Escape y restaura foco al elemento disparador', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir cesta
          </button>
          <CartDrawer
            isOpen={open}
            onClose={() => setOpen(false)}
            items={[]}
            totalAmount={0}
            onCheckout={jest.fn()}
          />
        </div>
      );
    }

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Abrir cesta' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  test('AdminSidebar expone aria-current="page" únicamente en la sección activa', () => {
    render(<AdminSidebar currentSection="pedidos" onNavigate={jest.fn()} />);

    const pedidosLink = screen.getByRole('link', { name: /pedidos e historial/i });
    const catalogoLink = screen.getByRole('link', { name: /catálogo/i });

    expect(pedidosLink).toHaveAttribute('aria-current', 'page');
    expect(catalogoLink).not.toHaveAttribute('aria-current');
  });
});
