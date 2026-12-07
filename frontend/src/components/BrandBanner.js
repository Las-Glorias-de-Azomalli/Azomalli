import React from 'react';
import { Sparkles } from 'lucide-react';
import styles from './BrandBanner.module.css';

export function BrandBanner() {
  const items = [
    'Manos que amasan',
    'Tiempo que transforma',
    'Pan que reúne',
  ];

  return (
    <section className={styles.banner}>
      <div className={styles.container}>
        {items.map((title) => (
          <div key={title} className={styles.item}>
            <Sparkles
              size={18}
              strokeWidth={1.85}
              className={styles.icon}
              aria-hidden="true"
            />
            <span className={styles.title}>{title}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
