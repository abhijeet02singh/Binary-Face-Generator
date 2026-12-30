/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Header } from '../components/Header';

describe('Header component', () => {
  it('renders the brand, module tabs and tagline', () => {
    render(<Header activeTab="binary" onTabChange={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('BinaryFace Studio');
    expect(screen.getByText('Turn your face into code.')).toBeDefined();
    expect(screen.getByText('Binary Portrait')).toBeDefined();
    expect(screen.getByText('Color ASCII')).toBeDefined();
  });

  it('shows the local-processing privacy badge', () => {
    render(<Header />);
    expect(screen.getByText(/photos never leave your device/i)).toBeDefined();
  });

  it('calls onResetAll when the reset button is clicked', async () => {
    let clicked = false;
    render(<Header onResetAll={() => (clicked = true)} />);
    const button = screen.getByTitle('Clear photo and restore defaults');
    button.click();
    expect(clicked).toBe(true);
  });
});
