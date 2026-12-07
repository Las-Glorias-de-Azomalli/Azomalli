import React from 'react';
import {
  LayoutDashboard,
  Wheat,
  ClipboardList,
  Users,
  ArrowUpRight,
} from 'lucide-react';
import styles from './AdminSidebar.module.css';

export function AdminSidebar({ currentSection = 'catalogo', onNavigate }) {
  const handleNav = (path, e) => {
    if (e) e.preventDefault();
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <aside className={styles.sidebar} aria-label="Navegación de administración">
      {/* Identidad */}
      <div className={styles.identity}>
        <a
          href="/admin"
          className={styles.brandLink}
          onClick={(e) => handleNav('/admin', e)}
        >
          <img
            src="/images/logo.png"
            alt="Logo Las Glorias de Azomalli"
            className={styles.logo}
          />
          <div className={styles.brandText}>
            <span className={styles.brandTitle}>
              Las Glorias
              <br />
              de Azomalli
            </span>
            <span className={styles.badge}>ADMINISTRACIÓN</span>
          </div>
        </a>
      </div>

      <hr className={styles.divider} />

      {/* Secciones */}
      <nav className={styles.nav} aria-label="Secciones administrativas">
        <ul className={styles.navList}>
          <li>
            <a
              href="/admin"
              id="admin-nav-dashboard"
              aria-current={currentSection === 'dashboard' ? 'page' : undefined}
              className={`${styles.navItem} ${currentSection === 'dashboard' ? styles.navItemActive : ''}`}
              onClick={(e) => handleNav('/admin', e)}
            >
              <LayoutDashboard
                size={18}
                strokeWidth={1.85}
                className={styles.navIcon}
                aria-hidden="true"
              />
              <span>Dashboard</span>
            </a>
          </li>

          <li>
            <a
              href="/admin/productos"
              id="admin-nav-catalogo"
              aria-current={currentSection === 'catalogo' ? 'page' : undefined}
              className={`${styles.navItem} ${currentSection === 'catalogo' ? styles.navItemActive : ''}`}
              onClick={(e) => handleNav('/admin/productos', e)}
            >
              <Wheat
                size={18}
                strokeWidth={1.85}
                className={styles.navIcon}
                aria-hidden="true"
              />
              <span>Catálogo</span>
            </a>
          </li>

          <li>
            <a
              href="/admin/pedidos"
              id="admin-nav-pedidos"
              aria-current={currentSection === 'pedidos' ? 'page' : undefined}
              className={`${styles.navItem} ${currentSection === 'pedidos' ? styles.navItemActive : ''}`}
              onClick={(e) => handleNav('/admin/pedidos', e)}
            >
              <ClipboardList
                size={18}
                strokeWidth={1.85}
                className={styles.navIcon}
                aria-hidden="true"
              />
              <span>Pedidos e historial</span>
            </a>
          </li>

          <li>
            <a
              href="/admin/clientes"
              id="admin-nav-clientes"
              aria-current={currentSection === 'clientes' ? 'page' : undefined}
              className={`${styles.navItem} ${currentSection === 'clientes' ? styles.navItemActive : ''}`}
              onClick={(e) => handleNav('/admin/clientes', e)}
            >
              <Users
                size={18}
                strokeWidth={1.85}
                className={styles.navIcon}
                aria-hidden="true"
              />
              <span>Clientes</span>
            </a>
          </li>
        </ul>
      </nav>

      {/* Acceso a tienda pública */}
      <div className={styles.footer}>
        <hr className={styles.divider} />
        <a
          href="/"
          className={styles.storeLink}
          id="admin-link-public-store"
          onClick={(e) => handleNav('/', e)}
        >
          <ArrowUpRight size={17} strokeWidth={2} aria-hidden="true" />
          <span>Ver tienda pública</span>
        </a>
      </div>
    </aside>
  );
}
