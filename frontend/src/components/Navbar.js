import React, { useEffect, useState, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  UserRound,
  ChevronDown,
  ShoppingBag,
  LogOut,
  Store,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  MOTION_EASE,
  MOTION_DURATIONS,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './Navbar.module.css';

const dropdownVariants = {
  hidden: { opacity: 0, y: -6, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.97,
    transition: { duration: 0.12, ease: MOTION_EASE },
  },
};

export function Navbar({ cartCount = 0, onOpenCart, onNavigate }) {
  const [bump, setBump] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();

  // Hook de autenticación (si está dentro del provider)
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    auth = null;
  }

  const user = auth ? auth.user : null;
  const isAuthenticated = auth ? auth.isAuthenticated : false;
  const logout = auth ? auth.logout : () => {};

  // Efecto bump cuando cambia el contador del carrito
  useEffect(() => {
    if (cartCount === 0) return;
    setBump(true);
    const timer = setTimeout(() => setBump(false), 260);
    return () => clearTimeout(timer);
  }, [cartCount]);

  // Cerrar dropdown si se hace clic fuera o con Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navigateTo = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleProfileClick = (e) => {
    e.preventDefault();
    if (isAuthenticated) {
      setDropdownOpen((prev) => !prev);
    } else {
      navigateTo('/login');
    }
  };

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
    navigateTo('/login');
  };

  const displayName = user
    ? user.nombre || (user.email ? user.email.split('@')[0] : 'Usuario')
    : null;

  const currentPath =
    typeof window !== 'undefined' ? window.location.pathname : '/';
  const isCatalogActive = currentPath === '/catalogo';
  const isOrdersActive =
    currentPath === '/pedidos' ||
    currentPath === '/orders' ||
    currentPath.startsWith('/pedidos/') ||
    currentPath.startsWith('/orders/');
  const isAdminActive = currentPath.startsWith('/admin');

  const menuMotion = getAccessibleVariants(
    dropdownVariants,
    shouldReduceMotion
  );

  return (
    <header className={styles.wrapper}>
      <div className={styles.container}>
        {/* Identidad de la Panadería */}
        <a
          href="/"
          className={styles.brand}
          id="brand-logo-link"
          onClick={(e) => {
            e.preventDefault();
            navigateTo('/');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <img
            src="/images/logo.png"
            alt="Logo Las Glorias de Azomalli"
            className={styles.logo}
          />
          <span className={styles.brandName}>Las Glorias de Azomalli</span>
        </a>

        {/* Enlaces de Navegación */}
        <nav className={styles.nav} aria-label="Navegación principal">
          <a
            href="/catalogo"
            className={`${styles.navLink} ${isCatalogActive ? styles.navLinkActive : ''}`}
            id="nav-catalogo-link"
            aria-current={isCatalogActive ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/catalogo');
            }}
          >
            Catálogo
          </a>

          <a
            href="#pedidos"
            className={`${styles.navLink} ${isOrdersActive ? styles.navLinkActive : ''}`}
            id="nav-pedidos-link"
            aria-current={isOrdersActive ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/pedidos');
            }}
          >
            Mis pedidos
          </a>

          {user?.rol === 'ADMINISTRADOR' && (
            <a
              href="/admin"
              className={`${styles.navLink} ${isAdminActive ? styles.navLinkActive : ''}`}
              id="nav-admin-link"
              aria-current={isAdminActive ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin');
              }}
            >
              Administración
            </a>
          )}

          {/* Apartado Cuenta / Mi Perfil */}
          <div className={styles.profileContainer} ref={dropdownRef}>
            <button
              type="button"
              className={`${styles.profileBtn} ${dropdownOpen ? styles.profileBtnActive : ''}`}
              id="nav-profile-btn"
              onClick={handleProfileClick}
              aria-expanded={dropdownOpen}
              aria-haspopup="true"
              aria-label={
                isAuthenticated ? `Perfil de ${displayName}` : 'Iniciar sesión'
              }
            >
              <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />

              <span className={styles.profileTextWrap}>
                <span className={styles.profileLabel} id="nav-profile-label">
                  Mi Perfil
                </span>
                {isAuthenticated && displayName && (
                  <span className={styles.profileName} id="nav-profile-name">
                    {displayName}
                  </span>
                )}
              </span>

              <ChevronDown
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                className={`${styles.chevron} ${dropdownOpen ? styles.chevronRotated : ''}`}
              />
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  key="nav-profile-dropdown"
                  className={styles.dropdown}
                  id="nav-profile-dropdown"
                  role="menu"
                  variants={menuMotion}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                >
                  {isAuthenticated ? (
                    <>
                      <div className={styles.dropdownHeader}>
                        <span className={styles.dropdownGreeting}>Hola,</span>
                        <strong
                          className={styles.dropdownName}
                          id="dropdown-user-display"
                        >
                          {displayName}
                        </strong>
                        <span className={styles.dropdownEmail}>
                          {user?.email}
                        </span>
                        {user?.rol && (
                          <span className={styles.roleBadge}>{user.rol}</span>
                        )}
                      </div>

                      <ul className={styles.dropdownList} role="none">
                        <li role="none">
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.dropdownItem}
                            onClick={() => {
                              setDropdownOpen(false);
                              navigateTo('/catalogo');
                            }}
                          >
                            <Store size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>Catálogo de panes</span>
                          </button>
                        </li>
                        <li role="none">
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.dropdownItem}
                            id="nav-dropdown-pedidos-btn"
                            onClick={() => {
                              setDropdownOpen(false);
                              navigateTo('/pedidos');
                            }}
                          >
                            <Package size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>Mis pedidos</span>
                          </button>
                        </li>
                        {user?.rol === 'ADMINISTRADOR' && (
                          <li role="none">
                            <button
                              type="button"
                              role="menuitem"
                              className={styles.dropdownItem}
                              id="nav-dropdown-admin-btn"
                              onClick={() => {
                                setDropdownOpen(false);
                                navigateTo('/admin');
                              }}
                            >
                              <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                              <span>Panel de administración</span>
                            </button>
                          </li>
                        )}
                        <li className={styles.dropdownDivider} role="separator" aria-hidden="true" />
                        <li role="none">
                          <button
                            type="button"
                            role="menuitem"
                            className={`${styles.dropdownItem} ${styles.logoutItem}`}
                            id="btn-logout"
                            onClick={handleLogout}
                          >
                            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>Cerrar sesión</span>
                          </button>
                        </li>
                      </ul>
                    </>
                  ) : (
                    <div className={styles.guestCard}>
                      <p className={styles.guestText}>
                        Inicia sesión para guardar tu carrito y ver tus pedidos.
                      </p>
                      <button
                        type="button"
                        className={styles.guestLoginBtn}
                        id="btn-login-nav"
                        onClick={() => {
                          setDropdownOpen(false);
                          navigateTo('/login');
                        }}
                      >
                        Iniciar sesión
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Botón Carrito con Contador dinámico */}
          <button
            type="button"
            className={styles.cartBtn}
            id="open-cart-btn"
            onClick={onOpenCart}
            aria-label="Ver carrito de compras"
          >
            <ShoppingBag size={18} strokeWidth={1.75} aria-hidden="true" />
            <span
              className={`${styles.cartBadge} ${bump ? styles.cartBadgeBump : ''}`}
              id="cart-counter"
            >
              {cartCount}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
