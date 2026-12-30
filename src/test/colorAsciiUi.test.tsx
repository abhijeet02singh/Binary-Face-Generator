/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ColorAsciiStudio } from '../components/ColorAsciiStudio/ColorAsciiStudio';
import { ColorAsciiControls } from '../components/ColorAsciiStudio/ColorAsciiControls';
import { ColorAsciiExport } from '../components/ColorAsciiStudio/ColorAsciiExport';
import { Header } from '../components/Header';
import { DEFAULT_COLOR_ASCII_SETTINGS } from '../types/colorAscii';

/* ── Header navigation ─────────────────────────────────────────────── */

describe('Header module navigation', () => {
  it('renders module tabs when navigation is enabled', () => {
    render(<Header activeTab="binary" onTabChange={() => {}} />);
    expect(screen.getByText('Binary Portrait')).toBeDefined();
    expect(screen.getByText('Color ASCII')).toBeDefined();
  });

  it('switches modules on tab click', () => {
    let selected = 'binary';
    render(
      <Header
        activeTab="binary"
        onTabChange={(tab) => {
          selected = tab;
        }}
      />,
    );
    fireEvent.click(screen.getByText('Color ASCII'));
    expect(selected).toBe('color-ascii');
  });

  it('marks the active tab with aria-current', () => {
    render(<Header activeTab="color-ascii" onTabChange={() => {}} />);
    const tab = screen.getByText('Color ASCII').closest('button');
    expect(tab?.getAttribute('aria-current')).toBe('page');
  });
});

/* ── Controls: mode switching + settings ───────────────────────────── */

describe('ColorAsciiControls', () => {
  const setup = (settings = DEFAULT_COLOR_ASCII_SETTINGS) => {
    let current = settings;
    const onChange = (next: typeof settings) => {
      current = next;
    };
    const utils = render(
      <ColorAsciiControls settings={settings} onChange={onChange} onResetAll={() => {}} disabled={false} />,
    );
    return { ...utils, getSettings: () => current };
  };

  it('renders all control groups', () => {
    setup();
    expect(screen.getByText('Rendering mode')).toBeDefined();
    expect(screen.getByText('Image adjustments')).toBeDefined();
    expect(screen.getByText('Character settings')).toBeDefined();
    expect(screen.getByText('Color settings')).toBeDefined();
    expect(screen.getByText('Quality')).toBeDefined();
  });

  it('switches from brightness mode to uniform mode', () => {
    const { getSettings } = setup();
    fireEvent.click(screen.getByText('Uniform'));
    expect(getSettings().mode).toBe('uniform');
  });

  it('exposes uniform character choices in uniform mode', () => {
    setup({ ...DEFAULT_COLOR_ASCII_SETTINGS, mode: 'uniform' });
    expect(screen.getByText('Uniform character')).toBeDefined();
    fireEvent.click(screen.getByText('A'));
    // no crash; the button exists and is clickable
  });

  it('updates saturation via slider', () => {
    const { getSettings, container } = setup();
    const sliders = Array.from(container.querySelectorAll('input[type="range"]'));
    const saturation = sliders[4]; // brightness, contrast, gamma, shadowLift, saturation
    expect(saturation).toBeDefined();
    fireEvent.change(saturation, { target: { value: '150' } });
    expect(getSettings().saturation).toBe(150);
  });

  it('updates shadow lift via slider', () => {
    const { getSettings, container } = setup();
    const sliders = Array.from(container.querySelectorAll('input[type="range"]'));
    const shadowLift = sliders[3]; // brightness, contrast, gamma, shadowLift, saturation
    expect(shadowLift).toBeDefined();
    fireEvent.change(shadowLift, { target: { value: '50' } });
    expect(getSettings().shadowLift).toBe(50);
  });

  it('switches glyph color mode to custom', () => {
    const { getSettings } = setup();
    fireEvent.click(screen.getByText('Custom'));
    expect(getSettings().colorMode).toBe('custom');
  });

  it('change processing quality via segmented control', () => {
    const { getSettings } = setup();
    fireEvent.click(screen.getByText('Maximum'));
    expect(getSettings().quality).toBe('max');
  });
});

/* ── Studio integration (empty state) ──────────────────────────────── */

describe('ColorAsciiStudio', () => {
  it('renders the empty state without an uploaded image', () => {
    render(<ColorAsciiStudio />);
    expect(screen.getByText('No photo loaded')).toBeDefined();
    expect(screen.getByText(/Transform every pixel/i)).toBeDefined();
  });

  it('renders export controls', () => {
    render(<ColorAsciiStudio />);
    expect(screen.getByText('PNG')).toBeDefined();
    expect(screen.getByText('High-res')).toBeDefined();
    expect(screen.getByText('Max quality')).toBeDefined();
  });

  it('renders rendering-info values as em-dashes with no result', () => {
    render(<ColorAsciiStudio />);
    expect(screen.getByText('Rendering info')).toBeDefined();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

/* ── Export bar (disabled state) ───────────────────────────────────── */

describe('ColorAsciiExport', () => {
  it('disables export buttons without a source image', () => {
    const { container } = render(
      <ColorAsciiExport
        source={null}
        settings={DEFAULT_COLOR_ASCII_SETTINGS}
        baseName="test"
        disabled
        onReset={() => {}}
        outputDimensions={null}
      />,
    );
    const buttons = Array.from(container.querySelectorAll('button'));
    const exportButtons = buttons.filter((b) => b.textContent?.match(/PNG|High-res|Max/));
    exportButtons.forEach((b) => expect(b.disabled).toBe(true));
  });

  it('shows the current output dimensions when provided', () => {
    render(
      <ColorAsciiExport
        source={null}
        settings={DEFAULT_COLOR_ASCII_SETTINGS}
        baseName="test"
        disabled
        onReset={() => {}}
        outputDimensions={{ width: 1080, height: 1620 }}
      />,
    );
    expect(screen.getByText(/1080 × 1620 px/)).toBeDefined();
  });
});
