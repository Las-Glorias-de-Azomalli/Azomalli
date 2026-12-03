import React, { useMemo, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { HomeBentoHero } from '../components/HomeBentoHero';
import { HomeBentoCatalog } from '../components/HomeBentoCatalog';
import { CartDrawer } from '../components/CartDrawer';
import { Toast } from '../components/Toast';
import { Footer } from '../components/Footer';
import { ProductCustomizationModal } from '../components/ProductCustomizationModal';
import '../assets/styles/home-bento.css';

import { useProducts } from '../hooks/useProducts';

export function HomePage({
  onNavigate,
  cart = [],
  isCartOpen = false,
  openCart = () => {},
  closeCart = () => {},
  addToCart = () => {},
  updateQuantity = () => {},
  removeItem = () => {},
  totalCount = 0,
  totalAmount = 0,
  toasts = [],
  showToast = () => {},
  removeToast = () => {}
}) {
  const {
    products,
    bestsellers,
    seasonal,
    filteredProducts,
    activeCategory,
    setActiveCategory,
    loading
  } = useProducts();

  const { sweetCount, savoryCount } = useMemo(() => {
    let sweet = 0;
    let savory = 0;
    products.forEach((item) => {
      const cat = String(item?.categoria || '').toUpperCase();
      if (cat === 'DULCE') sweet += 1;
      if (cat === 'SALADO') savory += 1;
    });
    return { sweetCount: sweet, savoryCount: savory };
  }, [products]);

  const featuredProduct = bestsellers?.[0] || products?.[0] || null;

  const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);
  const [selectedProductForCustomization, setSelectedProductForCustomization] = useState(null);
  const [initialCustomization, setInitialCustomization] = useState(null);

  const handleOpenCustomize = (product, existingItem = null) => {
    setSelectedProductForCustomization(product);
    setInitialCustomization(existingItem);
    setIsCustomizeModalOpen(true);
  };

  const handleCloseCustomize = () => {
    setIsCustomizeModalOpen(false);
    setSelectedProductForCustomization(null);
    setInitialCustomization(null);
  };

  const handleSaveCustomization = (product, customization) => {
    addToCart(product, customization);
    showToast(
      customization?.cartItemId
        ? `Personalización actualizada: ${product.nombre}`
        : `Añadido al carrito: ${product.nombre}`
    );
  };

  const handleAddToCart = (product) => {
    if (product?.es_personalizable) {
      handleOpenCustomize(product);
    } else {
      addToCart(product);
      showToast(`Añadido al carrito: ${product.nombre}`);
    }
  };

  const handleDrawerCheckout = () => {
    closeCart();
    if (onNavigate) {
      onNavigate('/cart');
    }
  };

  return (
    <div className="azomalli-app">
      <Navbar cartCount={totalCount} onOpenCart={openCart} onNavigate={onNavigate} />

      <main className="home-bento-main">
        <HomeBentoHero
          featuredProduct={featuredProduct}
          totalProducts={products.length}
          sweetCount={sweetCount}
          savoryCount={savoryCount}
          seasonalCount={seasonal.length}
          cartCount={totalCount}
          onQuickSelectCategory={setActiveCategory}
          onViewCart={() => onNavigate && onNavigate('/cart')}
          onNavigate={onNavigate}
          onQuickAddFeatured={handleAddToCart}
        />
        <HomeBentoCatalog
          bestsellers={bestsellers}
          seasonal={seasonal}
          filteredProducts={filteredProducts}
          activeCategory={activeCategory}
          loading={loading}
          onSelectCategory={setActiveCategory}
          onAddToCart={handleAddToCart}
          onCustomize={handleOpenCustomize}
          onNavigate={onNavigate}
        />
      </main>

      <Footer />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={closeCart}
        items={cart}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        totalAmount={totalAmount}
        onCheckout={handleDrawerCheckout}
      />

      <ProductCustomizationModal
        isOpen={isCustomizeModalOpen}
        onClose={handleCloseCustomize}
        product={selectedProductForCustomization}
        initialCustomization={initialCustomization}
        onSave={handleSaveCustomization}
      />

      <Toast toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
