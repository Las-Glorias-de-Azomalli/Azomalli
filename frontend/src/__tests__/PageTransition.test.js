import React from 'react';
import { render, screen } from '@testing-library/react';
import { Sparkles } from 'lucide-react';
import { PageTransition } from '../components/PageTransition';
import {
  MOTION_EASE,
  MOTION_SPRING,
  pageTransitionVariants,
  reducedMotionVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';

describe('Sistema base de Motion y PageTransition', () => {
  test('renderiza el contenido, conserva props accesibles y permite iconos de lucide-react', () => {
    render(
      <PageTransition data-testid="page-wrapper" role="region" aria-label="Vista principal">
        <h1>Catálogo Azomalli</h1>
        <Sparkles aria-hidden="true" data-testid="lucide-icon" />
      </PageTransition>
    );

    const wrapper = screen.getByTestId('page-wrapper');
    expect(wrapper).toHaveAttribute('role', 'region');
    expect(wrapper).toHaveAttribute('aria-label', 'Vista principal');
    expect(screen.getByText('Catálogo Azomalli')).toBeInTheDocument();
    expect(screen.getByTestId('lucide-icon')).toBeInTheDocument();
  });

  test('expone presets esperados y aplica reducedMotionVariants cuando corresponde', () => {
    expect(MOTION_EASE).toEqual([0.22, 1, 0.36, 1]);
    expect(MOTION_SPRING).toMatchObject({ stiffness: 260, damping: 24 });
    expect(getAccessibleVariants(pageTransitionVariants, false)).toBe(pageTransitionVariants);
    expect(getAccessibleVariants(pageTransitionVariants, true)).toBe(reducedMotionVariants);
  });
});
