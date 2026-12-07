import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.wrapper}>
      <div className={styles.container}>
        <div className={styles.top}>
          <div className={styles.brand}>
            <img
              src="/images/logo.png"
              alt="Logo Las Glorias de Azomalli"
              className={styles.logo}
            />
            <div className={styles.info}>
              <span className={styles.title}>Las Glorias de Azomalli</span>
              <p className={styles.subtitle}>
                Panadería 100% casera y artesanal.
              </p>
            </div>
          </div>
        </div>

        <div className={styles.bottom}>
          <span className={styles.copy}>
            © {new Date().getFullYear()} Las Glorias de Azomalli. Todos los
            derechos reservados.
          </span>
          <div className={styles.links}>
            <a
              href="#catalogo"
              className={styles.link}
              onClick={(e) => {
                e.preventDefault();
                const el = document.getElementById('catalogo');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <span>Nuestros panes</span>
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
