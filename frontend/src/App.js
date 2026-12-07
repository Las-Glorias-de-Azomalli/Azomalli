import React, { useState, useEffect } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PageTransition } from './components/PageTransition';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminOrdersPage } from './pages/AdminOrdersPage';
import { AdminCatalogPage } from './pages/AdminCatalogPage';
import { AdminProductCreatePage } from './pages/AdminProductCreatePage';
import { AdminProductEditPage } from './pages/AdminProductEditPage';
import { AdminClientsPage } from './pages/AdminClientsPage';
import { AdminClientCreatePage } from './pages/AdminClientCreatePage';
import { AdminClientEditPage } from './pages/AdminClientEditPage';
import { ProductCustomizationModal } from './components/ProductCustomizationModal';
import { useCart } from './hooks/useCart';
import { useToast } from './hooks/useToast';
import { CartDrawer } from './components/CartDrawer';
import { Toast } from './components/Toast';

const BASE_TITLE = 'Las Glorias de Azomalli';

function getPageTitleForPath(path) {
  const clean = String(path || '/');
  if (clean === '/catalogo') return `Catálogo de panes · ${BASE_TITLE}`;
  if (clean === '/login') return `Iniciar sesión · ${BASE_TITLE}`;
  if (clean === '/recuperar-contrasena' || clean === '/forgot-password') {
    return `Recuperar contraseña · ${BASE_TITLE}`;
  }
  if (clean === '/restablecer-contrasena' || clean === '/reset-password') {
    return `Restablecer contraseña · ${BASE_TITLE}`;
  }
  if (clean === '/cart') return `Tu carrito · ${BASE_TITLE}`;
  if (clean === '/checkout') return `Finalizar pedido · ${BASE_TITLE}`;
  if (clean === '/pedidos/calendario') return `Calendario de pedidos · ${BASE_TITLE}`;
  if (clean === '/pedidos' || clean === '/orders') return `Mis pedidos · ${BASE_TITLE}`;
  if (clean.startsWith('/pedidos/') || clean.startsWith('/orders/')) {
    return `Detalle de pedido · ${BASE_TITLE}`;
  }
  if (clean === '/admin') return `Panel de administración · ${BASE_TITLE}`;
  if (clean === '/admin/pedidos') return `Gestión de pedidos · ${BASE_TITLE}`;
  if (clean.startsWith('/admin/pedidos/')) return `Detalle de pedido (Admin) · ${BASE_TITLE}`;
  if (clean === '/admin/productos' || clean === '/admin/catalogo') {
    return `Gestión de catálogo · ${BASE_TITLE}`;
  }
  if (clean === '/admin/productos/nuevo' || clean === '/admin/catalogo/nuevo') {
    return `Nuevo producto · ${BASE_TITLE}`;
  }
  if (clean.startsWith('/admin/productos/editar/') || clean.startsWith('/admin/catalogo/editar/')) {
    return `Editar producto · ${BASE_TITLE}`;
  }
  if (clean === '/admin/clientes') return `Directorio de clientes · ${BASE_TITLE}`;
  if (clean === '/admin/clientes/nuevo') return `Nuevo cliente · ${BASE_TITLE}`;
  if (clean.startsWith('/admin/clientes/editar/')) return `Editar cliente · ${BASE_TITLE}`;
  return `${BASE_TITLE} · Panadería 100% Casera`;
}

function AppRouter() {
  const [currentPath, setCurrentPath] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname;
    }
    return '/';
  });

  const {
    cart,
    isOpen: isCartOpen,
    openCart,
    closeCart,
    addToCart,
    updateQuantity,
    removeItem,
    totalCount,
    totalAmount,
    checkout
  } = useCart();

  const { toasts, showToast, removeToast } = useToast();
  const { isAuthenticated } = useAuth();

  const [editingItem, setEditingItem] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [clientBanner, setClientBanner] = useState(null);
  const [selectedClientId, setSelectedClientId] = useState(null);

  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  // Actualizar título del documento según la ruta activa (WCAG 2.4.2)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = getPageTitleForPath(currentPath);
    }
  }, [currentPath]);

  useEffect(() => {
    const isProtectedOrdersRoute =
      currentPath === '/pedidos' ||
      currentPath === '/orders' ||
      currentPath === '/pedidos/calendario' ||
      currentPath.startsWith('/pedidos/') ||
      currentPath.startsWith('/orders/');

    if (!isAuthenticated && isProtectedOrdersRoute) {
      if (window.location.pathname !== '/login') {
        window.history.pushState({}, '', '/login');
      }
      setCurrentPath('/login');
    }
  }, [isAuthenticated, currentPath]);

  const navigateTo = (path) => {
    const [nextPathname] = String(path || '/').split('?');
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== path) {
      window.history.pushState({}, '', path);
      setCurrentPath(nextPathname || '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDrawerCheckout = () => {
    closeCart();
    navigateTo('/cart');
  };

  const handleEditCustomization = (item) => {
    setEditingItem(item);
    setIsEditModalOpen(true);
  };

  const handleSaveEditedCustomization = (product, customization) => {
    addToCart(product, customization);
    showToast(`Personalización actualizada: ${product.nombre}`);
    setIsEditModalOpen(false);
    setEditingItem(null);
  };

  const handleCompleteOrder = async (orderMetadata) => {
    const result = await checkout(orderMetadata);
    return result;
  };

  const renderCurrentPage = () => {
    switch (currentPath) {
      case '/catalogo':
        return (
          <CatalogPage
            onNavigate={navigateTo}
            cart={cart}
            isCartOpen={isCartOpen}
            openCart={openCart}
            closeCart={closeCart}
            addToCart={addToCart}
            updateQuantity={updateQuantity}
            removeItem={removeItem}
            totalCount={totalCount}
            totalAmount={totalAmount}
            showToast={showToast}
          />
        );

      case '/login':
        return (
          <>
            <LoginPage
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
            <CartDrawer
              isOpen={isCartOpen}
              onClose={closeCart}
              items={cart}
              onUpdateQuantity={updateQuantity}
              onRemoveItem={removeItem}
              totalAmount={totalAmount}
              onCheckout={handleDrawerCheckout}
            />
          </>
        );

      case '/recuperar-contrasena':
      case '/forgot-password':
        return (
          <>
            <ForgotPasswordPage
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
            <CartDrawer
              isOpen={isCartOpen}
              onClose={closeCart}
              items={cart}
              onUpdateQuantity={updateQuantity}
              onRemoveItem={removeItem}
              totalAmount={totalAmount}
              onCheckout={handleDrawerCheckout}
            />
          </>
        );

      case '/restablecer-contrasena':
      case '/reset-password':
        return (
          <>
            <ResetPasswordPage
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
            <CartDrawer
              isOpen={isCartOpen}
              onClose={closeCart}
              items={cart}
              onUpdateQuantity={updateQuantity}
              onRemoveItem={removeItem}
              totalAmount={totalAmount}
              onCheckout={handleDrawerCheckout}
            />
          </>
        );

      case '/cart':
        return (
          <CartPage
            cart={cart}
            totalCount={totalCount}
            totalAmount={totalAmount}
            onUpdateQuantity={updateQuantity}
            onRemoveItem={removeItem}
            onEditCustomization={handleEditCustomization}
            onOpenCart={openCart}
            onNavigate={navigateTo}
          />
        );

      case '/checkout':
        return (
          <CheckoutPage
            cart={cart}
            totalCount={totalCount}
            totalAmount={totalAmount}
            onOpenCart={openCart}
            onNavigate={navigateTo}
            onCompleteOrder={handleCompleteOrder}
            onShowToast={showToast}
          />
        );

      case '/pedidos':
      case '/orders':
        if (!isAuthenticated) {
          return (
            <LoginPage
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
          );
        }
        return (
          <OrdersPage
            cartCount={totalCount}
            onOpenCart={openCart}
            onNavigate={navigateTo}
          />
        );

      case '/pedidos/calendario':
        if (!isAuthenticated) {
          return (
            <LoginPage
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
          );
        }
        return (
          <OrdersPage
            cartCount={totalCount}
            onOpenCart={openCart}
            onNavigate={navigateTo}
            initialView="calendar"
          />
        );

      case '/admin':
        return (
          <AdminDashboardPage
            onNavigate={navigateTo}
          />
        );

      case '/admin/pedidos':
        return (
          <AdminOrdersPage
            onNavigate={navigateTo}
            onShowToast={showToast}
          />
        );

      case '/admin/productos':
      case '/admin/catalogo':
        return (
          <AdminCatalogPage
            onNavigate={navigateTo}
            onShowToast={showToast}
          />
        );

      case '/admin/productos/nuevo':
      case '/admin/catalogo/nuevo':
        return (
          <AdminProductCreatePage
            onNavigate={navigateTo}
            onShowToast={showToast}
          />
        );

      case '/admin/clientes':
        return (
          <AdminClientsPage
            initialBanner={clientBanner}
            initialSelectedClientId={selectedClientId}
            onClearBanner={() => setClientBanner(null)}
            onNavigate={navigateTo}
            onShowToast={showToast}
          />
        );

      case '/admin/clientes/nuevo':
        return (
          <AdminClientCreatePage
            onNavigate={navigateTo}
            onShowToast={showToast}
            onCreateSuccess={(created) => {
              setSelectedClientId(created?.cuenta_id ?? null);
              setClientBanner({
                type: 'created',
                title: 'Cliente agregado correctamente',
                detail: `${created?.nombre_completo || created?.email || 'El cliente'} ya aparece en el directorio.`
              });
            }}
          />
        );

      default:
        if (currentPath.startsWith('/admin/clientes/editar/')) {
          const parts = currentPath.split('/');
          const editClientId = parts[parts.length - 1];
          return (
            <AdminClientEditPage
              clientId={editClientId}
              onNavigate={navigateTo}
              onShowToast={showToast}
              onUpdateSuccess={(updated) => {
                setSelectedClientId(updated?.cuenta_id ?? null);
                setClientBanner({
                  type: 'updated',
                  title: 'Cliente actualizado correctamente',
                  detail: `Los datos de ${updated?.nombre_completo || updated?.email || 'el cliente'} se guardaron correctamente.`
                });
              }}
            />
          );
        }

        if (currentPath.startsWith('/admin/productos/editar/') || currentPath.startsWith('/admin/catalogo/editar/')) {
          const parts = currentPath.split('/');
          const editId = parts[parts.length - 1];
          return (
            <AdminProductEditPage
              productId={editId}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
          );
        }

        if (currentPath.startsWith('/admin/pedidos/')) {
          const parts = currentPath.split('/');
          const adminOrderId = parts[parts.length - 1];
          return (
            <OrderDetailPage
              orderId={adminOrderId}
              isAdminView={true}
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
          );
        }

        if (currentPath.startsWith('/pedidos/') || currentPath.startsWith('/orders/')) {
          if (!isAuthenticated) {
            return (
              <LoginPage
                cartCount={totalCount}
                onOpenCart={openCart}
                onNavigate={navigateTo}
                onShowToast={showToast}
              />
            );
          }
          const parts = currentPath.split('/');
          const orderId = parts[2] || parts[1];
          return (
            <OrderDetailPage
              orderId={orderId}
              cartCount={totalCount}
              onOpenCart={openCart}
              onNavigate={navigateTo}
              onShowToast={showToast}
            />
          );
        }

        return (
          <HomePage
            onNavigate={navigateTo}
            cart={cart}
            isCartOpen={isCartOpen}
            openCart={openCart}
            closeCart={closeCart}
            addToCart={addToCart}
            updateQuantity={updateQuantity}
            removeItem={removeItem}
            totalCount={totalCount}
            totalAmount={totalAmount}
            toasts={toasts}
            showToast={showToast}
            removeToast={removeToast}
          />
        );
    }
  };

  return (
    <>
      <a
        href="#main-content"
        className="az-skip-link"
        onClick={(e) => {
          const target = document.getElementById('main-content');
          if (target) {
            e.preventDefault();
            target.focus();
            if (typeof target.scrollIntoView === 'function') {
              target.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }
        }}
      >
        Saltar al contenido principal
      </a>

      <AnimatePresence mode="wait" initial={false}>
        <PageTransition key={currentPath}>
          {renderCurrentPage()}
        </PageTransition>
      </AnimatePresence>

      {/* Modal para editar personalizaciones desde la vista de carrito */}
      {editingItem && (
        <ProductCustomizationModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingItem(null);
          }}
          product={{
            producto_id: editingItem.producto_id,
            nombre: editingItem.nombre,
            descripcion: editingItem.descripcion || 'Producto artesanal Las Glorias de Azomalli',
            precio_unitario: editingItem.precio_unitario,
            imagen_url: editingItem.imagen_url,
            categoria: editingItem.categoria,
            es_personalizable: true
          }}
          initialCustomization={editingItem}
          onSave={handleSaveEditedCustomization}
        />
      )}

      <Toast toasts={toasts} onRemove={removeToast} />
    </>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
