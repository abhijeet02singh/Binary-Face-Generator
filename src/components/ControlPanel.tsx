/**
 * Adjustment panel: density, quality, size, spacing, tone controls, colors,
 * invert mode and optional custom character pool. Every control maps directly
 * to a PortraitOptions field that affects the rendered output.
 */

import React from 'react';
import { SlidersHorizontal, RotateCcw, Grid3x3, SunMedium, Palette, Type } from 'lucide-react';
import type { DensityPreset, PortraitOptions, QualityPreset } from '../types';

interface ControlPanelProps {
  options: PortraitOptions;
  onChange: (next: PortraitOptions) => void;
  onReset: () => void;
  disabled: boolean;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function SliderRow({
  label, value, min, max, step = 1, suffix = '', disabled, onChange,
}: SliderRowProps) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between text-[11px] text-zinc-400">
        <span>{label}</span>
        <span className="font-mono text-[#00ff66]">
          {value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-[#232838] accent-[#00ff66] disabled:cursor-not-allowed disabled:opacity-40"
      />
    </label>
  );
}

function SegmentedRow<T extends string>({
  label, value, options, disabled, onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <div
        className="grid gap-1 rounded-lg border border-[#1e2230] bg-[#0d0f15] p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`rounded-md py-1.5 text-[11px] font-medium capitalize transition-colors ${
              value === opt.value
                ? 'bg-[#00ff66] font-bold text-black'
                : 'text-zinc-400 hover:bg-[#1a1e29] hover:text-zinc-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const CHAR_COLORS = ['#00ff66', '#ffffff', '#00e5ff', '#ffb340', '#ff4d5e', '#b388ff'];
const BG_COLORS = ['#090a0f', '#16181d', '#0a1020', '#1e222a', '#101418'];

function ColorSwatchRow({
  label, value, presets, disabled, onChange,
}: {
  label: string;
  value: string;
  presets: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            title={preset}
            disabled={disabled}
            onClick={() => onChange(preset)}
            style={{ backgroundColor: preset }}
            className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 disabled:opacity-40 ${
              value.toLowerCase() === preset
                ? 'border-white ring-1 ring-white/60'
                : 'border-[#2a2f40]'
            }`}
          />
        ))}
        <label
          className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-full border border-dashed border-[#3d4459]"
          title="Custom color"
        >
          <span
            className="absolute inset-0"
            style={{
              background: 'conic-gradient(#f43f5e,#f59e0b,#22c55e,#06b6d4,#8b5cf6,#f43f5e)',
            }}
          />
          <input
            type="color"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`Custom ${label.toLowerCase()}`}
          />
        </label>
      </div>
    </div>
  );
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  options, onChange, onReset, disabled,
}) => {
  const set = <K extends keyof PortraitOptions>(key: K, value: PortraitOptions[K]) =>
    onChange({ ...options, [key]: value });

  return (
    <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
      <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#00ff66]" />
          Adjustments
        </h2>
        <button
          onClick={onReset}
          disabled={disabled}
          className="flex items-center gap-1 rounded-md border border-[#262b3a] bg-[#161922] px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-[#00ff66]/40 hover:text-[#00ff66] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </header>

      <div className="flex flex-col gap-4 px-4 pb-4">
        {/* ── Binary grid ───────────────────────────────── */}
        <fieldset disabled={disabled} className="flex flex-col gap-3.5 disabled:opacity-40">
          <legend className="flex items-center gap-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            <Grid3x3 className="h-3 w-3" /> Binary grid
          </legend>

          <SegmentedRow<DensityPreset>
            label="Character density"
            value={options.density}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Med' },
              { value: 'high', label: 'High' },
              { value: 'ultra', label: 'Ultra' },
            ]}
            onChange={(v) => set('density', v)}
          />

          <SegmentedRow<QualityPreset>
            label="Processing quality"
            value={options.quality}
            options={[
              { value: 'preview', label: 'Preview' },
              { value: 'high', label: 'High' },
              { value: 'ultra', label: 'Max' },
            ]}
            onChange={(v) => set('quality', v)}
          />

          <SliderRow
            label="Character size"
            value={options.charSize}
            min={4}
            max={24}
            suffix="px"
            onChange={(v) => set('charSize', v)}
          />
          <SliderRow
            label="Character spacing"
            value={options.charSpacing}
            min={-1}
            max={8}
            suffix="px"
            onChange={(v) => set('charSpacing', v)}
          />
        </fieldset>

        {/* ── Tone ──────────────────────────────────────── */}
        <fieldset
          disabled={disabled}
          className="flex flex-col gap-3.5 border-t border-[#1a1e29] pt-3.5 disabled:opacity-40"
        >
          <legend className="flex items-center gap-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            <SunMedium className="h-3 w-3" /> Tone
          </legend>

          <SliderRow
            label="Brightness"
            value={options.brightness}
            min={-100}
            max={100}
            onChange={(v) => set('brightness', v)}
          />
          <SliderRow
            label="Contrast"
            value={options.contrast}
            min={-100}
            max={100}
            onChange={(v) => set('contrast', v)}
          />
          <SliderRow
            label="Threshold"
            value={options.threshold}
            min={0}
            max={200}
            onChange={(v) => set('threshold', v)}
          />
          <SliderRow
            label="Character opacity"
            value={Math.round(options.opacity * 100)}
            min={10}
            max={100}
            suffix="%"
            onChange={(v) => set('opacity', v / 100)}
          />

          <SegmentedRow
            label="Binary mode"
            value={options.isInverted ? 'inverted' : 'standard'}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'inverted', label: 'Inverted' },
            ]}
            onChange={(v) => set('isInverted', v === 'inverted')}
          />
        </fieldset>

        {/* ── Style ─────────────────────────────────────── */}
        <fieldset
          disabled={disabled}
          className="flex flex-col gap-3.5 border-t border-[#1a1e29] pt-3.5 disabled:opacity-40"
        >
          <legend className="flex items-center gap-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            <Palette className="h-3 w-3" /> Style
          </legend>

          <ColorSwatchRow
            label="Character color"
            value={options.charColor}
            presets={CHAR_COLORS}
            onChange={(v) => set('charColor', v)}
          />
          <ColorSwatchRow
            label="Background color"
            value={options.bgColor}
            presets={BG_COLORS}
            onChange={(v) => set('bgColor', v)}
          />
        </fieldset>

        {/* ── Advanced ──────────────────────────────────── */}
        <fieldset
          disabled={disabled}
          className="flex flex-col gap-2.5 border-t border-[#1a1e29] pt-3.5 disabled:opacity-40"
        >
          <legend className="flex items-center gap-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            <Type className="h-3 w-3" /> Character pool
          </legend>

          <label className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Custom characters</span>
            <input
              type="checkbox"
              checked={options.useCustomChars}
              disabled={disabled}
              onChange={(e) => set('useCustomChars', e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[#00ff66]"
            />
          </label>

          {options.useCustomChars && (
            <div className="flex flex-col gap-1">
              <input
                type="text"
                value={options.customChars}
                maxLength={32}
                disabled={disabled}
                onChange={(e) => set('customChars', e.target.value)}
                placeholder="e.g. 01  ·  .:-=+*#%@"
                className="rounded-md border border-[#1e2230] bg-[#0d0f15] px-2.5 py-1.5 font-mono text-[12px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#00ff66]/60 disabled:opacity-40"
              />
              <p className="text-[10px] leading-relaxed text-zinc-600">
                Ordered lightest → heaviest ink (dark photo areas pick glyphs
                from the end). Keep <span className="font-mono">01</span> for
                pure binary; longer pools add tonal depth.
              </p>
            </div>
          )}
        </fieldset>
      </div>
    </section>
  );
};
