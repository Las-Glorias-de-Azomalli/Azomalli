import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export function AdminTopBar({ breadcrumb = 'Panel de gestión / Catálogo', onNavigate }) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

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
  const roleLabel = user?.rol === 'ADMINISTRADOR' ? 'Administradora' : (user?.rol || 'Administradora');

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

  return (
    <header className="admin-topbar">
      <div className="admin-breadcrumb">
        <span>{breadcrumb}</span>
      </div>

      <div className="admin-session" ref={dropdownRef}>
        <button
          type="button"
          className={`admin-session-trigger ${dropdownOpen ? 'is-active' : ''}`}
          id="admin-profile-btn"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          aria-haspopup="true"
          aria-label={`Menú de ${displayName}`}
        >
          <span className="admin-user-title">{roleLabel}</span>
          <div className="admin-avatar" title={displayName}>
            <span>{initial}</span>
          </div>
          <svg
            className={`icon-chevron ${dropdownOpen ? 'rotated' : ''}`}
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {dropdownOpen && (
          <div
            className="admin-profile-dropdown"
            id="admin-profile-dropdown"
            role="menu"
          >
            <div className="dropdown-user-header">
              <span className="dropdown-greeting">Hola,</span>
              <strong className="dropdown-name" id="admin-dropdown-user-display">
                {displayName}
              </strong>
              {user?.email && (
                <span className="dropdown-email">{user.email}</span>
              )}
              {user?.rol && (
                <span className="dropdown-role-badge">{user.rol}</span>
              )}
            </div>

            <ul className="dropdown-options">
              <li>
                <button
                  type="button"
                  className="dropdown-item-btn"
                  id="admin-dropdown-store-btn"
                  onClick={() => {
                    setDropdownOpen(false);
                    navigateTo('/');
                  }}
                >
                  Ver tienda pública
                </button>
              </li>
              <li className="dropdown-divider"></li>
              <li>
                <button
                  type="button"
                  className="dropdown-item-btn dropdown-logout-btn"
                  id="admin-btn-logout"
                  onClick={handleLogout}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  Cerrar sesión
                </button>
              </li>
            </ul>
          </div>
        )}
      </div>
    </header>
  );
}
