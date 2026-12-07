import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Store, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  MOTION_EASE,
  MOTION_DURATIONS,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AdminTopBar.module.css';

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

export function AdminTopBar({
  breadcrumb = 'Panel de gestión / Catálogo',
  onNavigate,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();

  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    auth = null;
  }

  const user = auth?.user;
  const logout = auth?.logout || (() => {});
  const displayName = user
    ? user.nombre || (user.email ? user.email.split('@')[0] : 'Administradora')
    : 'Administradora';
  const initial = displayName.charAt(0).toUpperCase() || 'A';
  const roleLabel =
    user?.rol === 'ADMINISTRADOR'
      ? 'Administradora'
      : user?.rol || 'Administradora';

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

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
    navigateTo('/login');
  };

  const menuMotion = getAccessibleVariants(
    dropdownVariants,
    shouldReduceMotion
  );

  return (
    <header className={styles.topbar}>
      <div className={styles.breadcrumb}>
        <span>{breadcrumb}</span>
      </div>

      <div className={styles.session} ref={dropdownRef}>
        <button
          type="button"
          className={`${styles.trigger} ${dropdownOpen ? styles.triggerActive : ''}`}
          id="admin-profile-btn"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          aria-haspopup="true"
          aria-label={`Menú de ${displayName}`}
        >
          <span className={styles.userTitle}>{roleLabel}</span>
          <div className={styles.avatar} title={displayName}>
            <span>{initial}</span>
          </div>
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
              key="admin-profile-dropdown"
              className={styles.dropdown}
              id="admin-profile-dropdown"
              role="menu"
              variants={menuMotion}
              initial="hidden"
              animate="visible"
              exit="exit"
            >
              <div className={styles.dropdownHeader}>
                <span className={styles.greeting}>Hola,</span>
                <strong
                  className={styles.displayName}
                  id="admin-dropdown-user-display"
                >
                  {displayName}
                </strong>
                {user?.email && (
                  <span className={styles.email}>{user.email}</span>
                )}
                {user?.rol && (
                  <span className={styles.roleBadge}>{user.rol}</span>
                )}
              </div>

              <ul className={styles.options}>
                <li>
                  <button
                    type="button"
                    className={styles.itemBtn}
                    id="admin-dropdown-store-btn"
                    onClick={() => {
                      setDropdownOpen(false);
                      navigateTo('/');
                    }}
                  >
                    <Store size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Ver tienda pública</span>
                  </button>
                </li>
                <li className={styles.divider} aria-hidden="true" />
                <li>
                  <button
                    type="button"
                    className={`${styles.itemBtn} ${styles.logoutBtn}`}
                    id="admin-btn-logout"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Cerrar sesión</span>
                  </button>
                </li>
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
