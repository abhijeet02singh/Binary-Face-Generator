/**
 * Color ASCII control panel: rendering mode, image adjustments, character
 * settings, color settings and quality. Every control is wired to the engine.
 * Groups are collapsible on small screens (defaults open on desktop).
 */

import React, { useState } from 'react';
import {
  SlidersHorizontal, RotateCcw, ChevronDown, SunMedium, Palette,
  Type, Sparkles, Columns3,
} from 'lucide-react';
import type {
  ColorAsciiSettings, AsciiDensity, AsciiQuality, AsciiRenderMode, AsciiColorMode,
} from '../../types/colorAscii';

interface ColorAsciiControlsProps {
  settings: ColorAsciiSettings;
  onChange: (next: ColorAsciiSettings) => void;
  onResetAll: () => void;
  disabled: boolean;
}

/* ── primitives (shared with the binary studio look) ─────────────────── */

function SliderRow({
  label, value, min, max, step = 1, suffix = '', disabled, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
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

function Segmented<T extends string>({
  label, value, options, disabled, onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
  onChange: (v: T) => void;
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

/** Collapsible section — always open on lg+, toggleable below lg. */
function Group({
  icon, title, children, defaultOpen = true,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-[#1e2230] bg-[#0d0f15]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
          {icon}
          {title}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-500 transition-transform lg:hidden ${open ? '' : '-rotate-90'}`}
        />
      </button>
      {open && <div className="flex flex-col gap-3 border-t border-[#1a1e29] px-3 py-3">{children}</div>}
    </div>
  );
}

const FONTS = [
  { label: 'JetBrains Mono', value: "'JetBrains Mono', Consolas, monospace" },
  { label: 'Consolas', value: "'Consolas', 'Courier New', monospace" },
  { label: 'Courier New', value: "'Courier New', Courier, monospace" },
  { label: 'System Mono', value: "'Cascadia Mono', 'SF Mono', Menlo, monospace" },
];

const CHARSETS = [
  { label: 'Classic', value: ' .:-=+*#%@' },
  { label: 'Dense', value: ' .\'`^",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$' },
  { label: 'Blocks', value: ' ░▒▓█' },
  { label: 'Minimal', value: ' .-#@' },
];

const BG_PRESETS = ['#000000', '#08090b', '#ffffff'];

/* ── main component ──────────────────────────────────────────────────── */

export const ColorAsciiControls: React.FC<ColorAsciiControlsProps> = ({
  settings, onChange, onResetAll, disabled,
}) => {
  const set = <K extends keyof ColorAsciiSettings>(key: K, value: ColorAsciiSettings[K]) =>
    onChange({ ...settings, [key]: value });

  return (
    <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
      <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#00ff66]" />
          Color ASCII Controls
        </h2>
        <button
          onClick={onResetAll}
          disabled={disabled}
          className="flex items-center gap-1 rounded-md border border-[#262b3a] bg-[#161922] px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-[#00ff66]/40 hover:text-[#00ff66] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" /> Reset all
        </button>
      </header>

      <div className="flex flex-col gap-3 px-4 pb-4">
        {/* ── Rendering mode ─────────────────────────────────── */}
        <Group icon={<Columns3 className="h-3 w-3 text-[#00ff66]" />} title="Rendering mode">
          <Segmented<AsciiRenderMode>
            label="Mode"
            value={settings.mode}
            options={[
              { value: 'brightness', label: 'Brightness ASCII' },
              { value: 'uniform', label: 'Uniform' },
            ]}
            disabled={disabled}
            onChange={(v) => set('mode', v)}
          />
          {settings.mode === 'uniform' ? (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] text-zinc-400">Uniform character</span>
              <div className="flex flex-wrap gap-1.5">
                {['@', 'A', '#', '*', '0', '1', '$'].map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    disabled={disabled}
                    onClick={() => set('uniformChar', ch)}
                    className={`h-8 w-8 rounded-md border font-mono text-[13px] transition-colors ${
                      settings.uniformChar === ch
                        ? 'border-[#00ff66] bg-[#00ff66]/15 text-[#00ff66]'
                        : 'border-[#2a2f40] bg-[#14171f] text-zinc-300 hover:border-[#3d4459]'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <label className="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                <span>Brightness visibility</span>
                <input
                  type="checkbox"
                  checked={settings.uniformVisibility}
                  disabled={disabled}
                  onChange={(e) => set('uniformVisibility', e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer accent-[#00ff66]"
                />
              </label>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] text-zinc-400">Character set</span>
              <div className="grid grid-cols-2 gap-1.5">
                {CHARSETS.map((cs) => (
                  <button
                    key={cs.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => set('charset', cs.value)}
                    className={`truncate rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors ${
                      settings.charset === cs.value
                        ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66]'
                        : 'border-[#2a2f40] bg-[#14171f] text-zinc-300 hover:border-[#3d4459]'
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={settings.charset}
                maxLength={100}
                disabled={disabled}
                onChange={(e) => set('charset', e.target.value)}
                placeholder="Custom ramp, lightest → heaviest"
                className="rounded-md border border-[#1e2230] bg-[#0d0f15] px-2.5 py-1.5 font-mono text-[12px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#00ff66]/60 disabled:opacity-40"
              />
              <label className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Ordered dithering</span>
                <input
                  type="checkbox"
                  checked={settings.dither}
                  disabled={disabled}
                  onChange={(e) => set('dither', e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer accent-[#00ff66]"
                />
              </label>
            </div>
          )}
        </Group>

        {/* ── Image adjustments ──────────────────────────────── */}
        <Group icon={<SunMedium className="h-3 w-3 text-[#00ff66]" />} title="Image adjustments">
          <SliderRow label="Brightness" value={settings.brightness} min={-100} max={100} disabled={disabled} onChange={(v) => set('brightness', v)} />
          <SliderRow label="Contrast" value={settings.contrast} min={-100} max={100} disabled={disabled} onChange={(v) => set('contrast', v)} />
          <SliderRow label="Gamma" value={settings.gamma} min={0.2} max={3} step={0.05} disabled={disabled} onChange={(v) => set('gamma', v)} />
          <SliderRow label="Shadow lift" value={settings.shadowLift} min={0} max={100} disabled={disabled} onChange={(v) => set('shadowLift', v)} />
          <SliderRow label="Saturation" value={settings.saturation} min={0} max={200} suffix="%" disabled={disabled} onChange={(v) => set('saturation', v)} />
          <p className="text-[10px] leading-relaxed text-zinc-600">
            Saturation affects glyph color intensity only — character selection brightness is untouched.
          </p>
        </Group>

        {/* ── Character settings ─────────────────────────────── */}
        <Group icon={<Type className="h-3 w-3 text-[#00ff66]" />} title="Character settings">
          <Segmented<AsciiDensity>
            label="Character density"
            value={settings.density}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Med' },
              { value: 'high', label: 'High' },
              { value: 'ultra', label: 'Ultra' },
            ]}
            disabled={disabled}
            onChange={(v) => set('density', v)}
          />
          <SliderRow
            label="Character columns"
            value={settings.columnsOverride ?? 0}
            min={0}
            max={500}
            step={10}
            disabled={disabled}
            onChange={(v) => set('columnsOverride', v === 0 ? null : v)}
          />
          {settings.columnsOverride === null && (
            <p className="-mt-2 text-[10px] text-zinc-600">0 = derive from density preset</p>
          )}
          <SliderRow label="Character size" value={settings.charSize} min={4} max={28} suffix="px" disabled={disabled} onChange={(v) => set('charSize', v)} />
          <SliderRow label="Character spacing" value={settings.charSpacing} min={0} max={10} suffix="px" disabled={disabled} onChange={(v) => set('charSpacing', v)} />
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-zinc-400">Font family</span>
            <select
              value={settings.fontFamily}
              disabled={disabled}
              onChange={(e) => set('fontFamily', e.target.value)}
              className="rounded-md border border-[#1e2230] bg-[#0d0f15] px-2.5 py-1.5 text-[12px] text-zinc-200 outline-none focus:border-[#00ff66]/60 disabled:opacity-40"
            >
              {FONTS.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </Group>

        {/* ── Color settings ─────────────────────────────────── */}
        <Group icon={<Palette className="h-3 w-3 text-[#00ff66]" />} title="Color settings">
          <Segmented<AsciiColorMode>
            label="Glyph color"
            value={settings.colorMode}
            options={[
              { value: 'original', label: 'Original RGB' },
              { value: 'custom', label: 'Custom' },
            ]}
            disabled={disabled}
            onChange={(v) => set('colorMode', v)}
          />
          {settings.colorMode === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={settings.customColor}
                disabled={disabled}
                onChange={(e) => set('customColor', e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-[#2a2f40]"
                aria-label="Custom glyph color"
              />
              <span className="font-mono text-[11px] text-zinc-400">{settings.customColor}</span>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-zinc-400">Background</span>
            <div className="flex items-center gap-1.5">
              {BG_PRESETS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  title={bg}
                  disabled={disabled}
                  onClick={() => set('bgColor', bg)}
                  style={{ backgroundColor: bg }}
                  className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 disabled:opacity-40 ${
                    settings.bgColor.toLowerCase() === bg
                      ? 'border-[#00ff66] ring-1 ring-[#00ff66]/50'
                      : 'border-[#2a2f40]'
                  }`}
                />
              ))}
              <input
                type="color"
                value={settings.bgColor}
                disabled={disabled}
                onChange={(e) => set('bgColor', e.target.value)}
                className="h-5 w-9 cursor-pointer rounded border border-dashed border-[#3d4459]"
                aria-label="Custom background color"
              />
              <span className="font-mono text-[11px] text-zinc-500">{settings.bgColor}</span>
            </div>
          </div>
          <SliderRow label="Visibility floor" value={settings.threshold} min={0} max={255} disabled={disabled} onChange={(v) => set('threshold', v)} />
        </Group>

        {/* ── Quality ────────────────────────────────────────── */}
        <Group icon={<Sparkles className="h-3 w-3 text-[#00ff66]" />} title="Quality">
          <Segmented<AsciiQuality>
            label="Processing quality"
            value={settings.quality}
            options={[
              { value: 'preview', label: 'Preview' },
              { value: 'high', label: 'High' },
              { value: 'max', label: 'Maximum' },
            ]}
            disabled={disabled}
            onChange={(v) => set('quality', v)}
          />
        </Group>
      </div>
    </section>
  );
};
