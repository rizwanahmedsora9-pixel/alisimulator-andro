import React, { useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Power,
  VolumeX,
} from 'lucide-react';
import { COLOR_KEYS, REMOTE_KEYS } from '../data/simulatorData';

interface RemoteControlProps {
  layout: 'portrait' | 'landscape';
  omittedKeys?: string[];
  irCoding: 'ext00' | 'nec';
  irProfileHex: string;
  lastKeyLabel: string;
  lastIrFrame: string;
  onPressKey: (key: string) => void;
}

const MUTED_COLOR_MAP: Record<string, string> = {
  RED: '#b53f36',
  GREEN: '#2d8553',
  YELLOW: '#b89123',
  BLUE: '#2a699e',
};

export const RemoteControl: React.FC<RemoteControlProps> = ({
  layout,
  omittedKeys = [],
  irCoding,
  irProfileHex,
  lastKeyLabel,
  lastIrFrame,
  onPressKey,
}) => {
  const [padView, setPadView] = useState<'thumb' | 'full'>('thumb');

  const trigger = (key: string) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore on unsupported browsers
      }
    }
    onPressKey(key);
  };

  const isOmitted = (key: string) => omittedKeys.includes(key);

  if (layout === 'landscape') {
    return (
      <div className="h-full flex flex-col justify-between gap-2.5 rounded-xl bg-[#12141a] border border-white/[0.07] p-3 overflow-y-auto thin-scroll">
        {/* Top segmented mode switcher + power key */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#0b0c0f] rounded-lg border border-white/[0.06] flex-1">
            <button
              type="button"
              onClick={() => setPadView('thumb')}
              className={`min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                padView === 'thumb'
                  ? 'bg-[#21252e] text-white'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              D-Pad
            </button>
            <button
              type="button"
              onClick={() => setPadView('full')}
              className={`min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                padView === 'full'
                  ? 'bg-[#21252e] text-white'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              All 37 Keys
            </button>
          </div>
          <button
            type="button"
            onClick={() => trigger('POWER')}
            aria-label="Power"
            className="min-h-[38px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#2a1517] border border-red-500/25 text-red-200 hover:bg-[#361b1e] active:scale-95 transition-transform"
          >
            <Power className="w-4 h-4" />
          </button>
        </div>

        {padView === 'thumb' ? (
          <div className="flex-1 flex flex-col justify-center gap-3">
            {/* Utility row */}
            <div className="grid grid-cols-3 gap-1.5">
              {['MENU', 'INFO', 'EXIT'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => trigger(k)}
                  className="hw-key min-h-[40px] rounded-lg text-[11px] font-semibold tracking-[0.02em] text-zinc-100 whitespace-nowrap"
                >
                  {k}
                </button>
              ))}
            </div>

            {/* Precision recessed D-pad housing */}
            <div className="rounded-2xl bg-[#0c0e12] border border-white/[0.06] p-2 max-w-[232px] w-full mx-auto">
              <div className="grid grid-cols-3 gap-1.5">
                <div />
                <button
                  type="button"
                  onClick={() => trigger('UP')}
                  aria-label="Up"
                  className="hw-key min-h-[48px] rounded-xl flex items-center justify-center text-zinc-100"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <div />

                <button
                  type="button"
                  onClick={() => trigger('LEFT')}
                  aria-label="Left"
                  className="hw-key min-h-[48px] rounded-xl flex items-center justify-center text-zinc-100"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => trigger('OK')}
                  className="hw-key-accent min-h-[48px] rounded-full text-white text-xs font-bold tracking-[0.03em]"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => trigger('RIGHT')}
                  aria-label="Right"
                  className="hw-key min-h-[48px] rounded-xl flex items-center justify-center text-zinc-100"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <div />
                <button
                  type="button"
                  onClick={() => trigger('DOWN')}
                  aria-label="Down"
                  className="hw-key min-h-[48px] rounded-xl flex items-center justify-center text-zinc-100"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
                <div />
              </div>
            </div>

            {/* Paired CH / Center / VOL rockers */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => trigger('CH+')}
                className="hw-key min-h-[40px] rounded-t-xl rounded-b-md text-[11px] font-medium text-zinc-200"
              >
                CH+
              </button>
              <button
                type="button"
                onClick={() => trigger('EPG')}
                className="hw-key min-h-[40px] rounded-lg text-[11px] font-medium text-zinc-300"
              >
                EPG
              </button>
              <button
                type="button"
                onClick={() => trigger('VOL+')}
                className="hw-key min-h-[40px] rounded-t-xl rounded-b-md text-[11px] font-medium text-zinc-200"
              >
                VOL+
              </button>

              <button
                type="button"
                onClick={() => trigger('CH-')}
                className="hw-key min-h-[40px] rounded-b-xl rounded-t-md text-[11px] font-medium text-zinc-200"
              >
                CH-
              </button>
              <button
                type="button"
                onClick={() => trigger('MUTE')}
                aria-label="Mute"
                className="hw-key min-h-[40px] rounded-lg flex items-center justify-center text-zinc-300"
              >
                <VolumeX className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => trigger('VOL-')}
                className="hw-key min-h-[40px] rounded-b-xl rounded-t-md text-[11px] font-medium text-zinc-200"
              >
                VOL-
              </button>
            </div>

            {/* Sleek matte color key bars */}
            <div className="grid grid-cols-4 gap-1.5">
              {COLOR_KEYS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => trigger(c.key)}
                  aria-label={c.label}
                  className="hw-key min-h-[28px] rounded-md flex items-center justify-center gap-1.5 px-1"
                >
                  <span
                    className="w-3.5 h-1.5 rounded-full"
                    style={{ backgroundColor: MUTED_COLOR_MAP[c.key] ?? c.hex }}
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto thin-scroll space-y-1.5 pr-0.5">
            <div className="grid grid-cols-3 gap-1">
              {REMOTE_KEYS.map((rk) => {
                const disabled = isOmitted(rk.key);
                return (
                  <button
                    key={rk.key}
                    type="button"
                    onClick={() => trigger(rk.key)}
                    className={`min-h-[38px] rounded-lg text-[11px] font-medium whitespace-nowrap ${
                      disabled
                        ? 'bg-[#0e1015] border border-white/[0.04] text-zinc-600 line-through'
                        : rk.tone === 'power'
                          ? 'bg-[#2a1517] border border-red-500/25 text-red-200 active:scale-95 transition-transform'
                          : rk.tone === 'primary'
                            ? 'hw-key-accent text-white font-bold'
                            : 'hw-key text-zinc-200'
                    }`}
                  >
                    {rk.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {COLOR_KEYS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => trigger(c.key)}
                  aria-label={c.label}
                  className="hw-key min-h-[30px] rounded-md flex items-center justify-center"
                >
                  <span
                    className="w-4 h-1.5 rounded-full"
                    style={{ backgroundColor: MUTED_COLOR_MAP[c.key] ?? c.hex }}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quiet inline IR frame readout */}
        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-zinc-500 tabular-nums">
          <span>
            {irCoding} · {irProfileHex}
          </span>
          <span className="truncate ml-2 text-zinc-300">
            {lastKeyLabel} {lastIrFrame !== '—' ? lastIrFrame : ''}
          </span>
        </div>
      </div>
    );
  }

  /* Portrait layout — balanced one-handed Android thumb zone */
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-[#12141a] border border-white/[0.07] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#0b0c0f] rounded-lg border border-white/[0.06] w-44">
          <button
            type="button"
            onClick={() => setPadView('thumb')}
            className={`min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              padView === 'thumb'
                ? 'bg-[#21252e] text-white'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            Thumb Pad
          </button>
          <button
            type="button"
            onClick={() => setPadView('full')}
            className={`min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              padView === 'full'
                ? 'bg-[#21252e] text-white'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            Full 37
          </button>
        </div>
        <span className="font-mono text-[10px] text-zinc-400 tabular-nums truncate">
          {irCoding} · {lastKeyLabel !== '—' ? `${lastKeyLabel} ${lastIrFrame}` : irProfileHex}
        </span>
      </div>

      {padView === 'thumb' ? (
        <div className="space-y-3">
          {/* Top action row */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => trigger('POWER')}
              className="min-h-[44px] rounded-xl bg-[#2a1517] border border-red-500/25 text-red-200 text-xs font-semibold flex items-center justify-center gap-1 active:scale-95 transition-transform"
            >
              <Power className="w-3.5 h-3.5" />
              <span>PWR</span>
            </button>
            <button
              type="button"
              onClick={() => trigger('MENU')}
              className="hw-key min-h-[44px] rounded-xl text-zinc-100 text-xs font-semibold"
            >
              MENU
            </button>
            <button
              type="button"
              onClick={() => trigger('EPG')}
              className="hw-key min-h-[44px] rounded-xl text-zinc-100 text-xs font-semibold"
            >
              EPG
            </button>
            <button
              type="button"
              onClick={() => trigger('EXIT')}
              className="hw-key min-h-[44px] rounded-xl text-zinc-100 text-xs font-semibold"
            >
              EXIT
            </button>
          </div>

          {/* Center split: CH rocker | Recessed D-Pad | VOL rocker */}
          <div className="grid grid-cols-[60px_1fr_60px] gap-2 items-center">
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => trigger('CH+')}
                className="hw-key min-h-[56px] rounded-t-2xl rounded-b-lg text-xs font-semibold text-zinc-100"
              >
                CH+
              </button>
              <button
                type="button"
                onClick={() => trigger('INFO')}
                className="hw-key min-h-[42px] rounded-lg text-[10px] font-medium text-zinc-300"
              >
                INFO
              </button>
              <button
                type="button"
                onClick={() => trigger('CH-')}
                className="hw-key min-h-[56px] rounded-b-2xl rounded-t-lg text-xs font-semibold text-zinc-100"
              >
                CH-
              </button>
            </div>

            <div className="rounded-2xl bg-[#0c0e12] border border-white/[0.06] p-2 max-w-[224px] w-full mx-auto">
              <div className="grid grid-cols-3 gap-1.5">
                <div />
                <button
                  type="button"
                  onClick={() => trigger('UP')}
                  aria-label="Up"
                  className="hw-key min-h-[52px] rounded-xl flex items-center justify-center text-white"
                >
                  <ChevronUp className="w-6 h-6" />
                </button>
                <div />
                <button
                  type="button"
                  onClick={() => trigger('LEFT')}
                  aria-label="Left"
                  className="hw-key min-h-[52px] rounded-xl flex items-center justify-center text-white"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => trigger('OK')}
                  className="hw-key-accent min-h-[52px] rounded-full text-white text-sm font-bold"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => trigger('RIGHT')}
                  aria-label="Right"
                  className="hw-key min-h-[52px] rounded-xl flex items-center justify-center text-white"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
                <div />
                <button
                  type="button"
                  onClick={() => trigger('DOWN')}
                  aria-label="Down"
                  className="hw-key min-h-[52px] rounded-xl flex items-center justify-center text-white"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
                <div />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => trigger('VOL+')}
                className="hw-key min-h-[56px] rounded-t-2xl rounded-b-lg text-xs font-semibold text-zinc-100"
              >
                VOL+
              </button>
              <button
                type="button"
                onClick={() => trigger('MUTE')}
                aria-label="Mute"
                className="hw-key min-h-[42px] rounded-lg flex items-center justify-center text-zinc-300"
              >
                <VolumeX className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => trigger('VOL-')}
                className="hw-key min-h-[56px] rounded-b-2xl rounded-t-lg text-xs font-semibold text-zinc-100"
              >
                VOL-
              </button>
            </div>
          </div>

          {/* Sleek matte hardware color bars */}
          <div className="grid grid-cols-4 gap-2">
            {COLOR_KEYS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => trigger(c.key)}
                aria-label={c.label}
                className="hw-key min-h-[34px] rounded-lg flex items-center justify-center gap-1.5"
              >
                <span
                  className="w-4 h-1.5 rounded-full"
                  style={{ backgroundColor: MUTED_COLOR_MAP[c.key] ?? c.hex }}
                />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {REMOTE_KEYS.map((rk) => {
              const disabled = isOmitted(rk.key);
              return (
                <button
                  key={rk.key}
                  type="button"
                  onClick={() => trigger(rk.key)}
                  className={`min-h-[44px] rounded-xl text-xs font-medium whitespace-nowrap ${
                    disabled
                      ? 'bg-[#0e1015] border border-white/[0.04] text-zinc-600 line-through'
                      : rk.tone === 'power'
                        ? 'bg-[#2a1517] border border-red-500/25 text-red-200 active:scale-95 transition-transform'
                        : rk.tone === 'primary'
                          ? 'hw-key-accent text-white font-bold'
                          : 'hw-key text-zinc-200'
                  }`}
                >
                  {rk.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {COLOR_KEYS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => trigger(c.key)}
                aria-label={c.label}
                className="hw-key min-h-[36px] rounded-lg flex items-center justify-center"
              >
                <span
                  className="w-5 h-1.5 rounded-full"
                  style={{ backgroundColor: MUTED_COLOR_MAP[c.key] ?? c.hex }}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
