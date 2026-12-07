import React from 'react';
import { PanelChipType } from '../data/simulatorData';

const CHAR_SEGMENTS: Record<string, number> = {
  '0': 0x3f,
  '1': 0x06,
  '2': 0x5b,
  '3': 0x4f,
  '4': 0x66,
  '5': 0x6d,
  '6': 0x7d,
  '7': 0x07,
  '8': 0x7f,
  '9': 0x6f,
  A: 0x77,
  B: 0x7c,
  C: 0x39,
  D: 0x5e,
  E: 0x79,
  F: 0x71,
  G: 0x3d,
  H: 0x76,
  I: 0x06,
  L: 0x38,
  M: 0x37,
  N: 0x54,
  O: 0x3f,
  o: 0x5c,
  P: 0x73,
  r: 0x50,
  R: 0x50,
  S: 0x6d,
  t: 0x78,
  U: 0x3e,
  u: 0x1c,
  n: 0x54,
  c: 0x58,
  h: 0x74,
  '-': 0x40,
  ' ': 0x00,
};

function SevenSegDigit({ mask }: { mask: number }) {
  const on = '#ff453a';
  const off = '#201110';

  return (
    <svg viewBox="0 0 28 44" className="h-6 w-3.5 sm:h-7 sm:w-4" aria-hidden="true">
      <polygon points="5,2 21,2 18.5,5.5 7.5,5.5" fill={mask & 0x01 ? on : off} />
      <polygon points="22,3 24,5.5 22,20 19.5,18 20.5,6.5" fill={mask & 0x02 ? on : off} />
      <polygon points="22,23 20.5,38 18.5,40.5 17,37 18.5,25" fill={mask & 0x04 ? on : off} />
      <polygon points="4.5,41.5 18,41.5 16,38 7,38" fill={mask & 0x08 ? on : off} />
      <polygon points="3.5,39.5 2,37 3.5,23 6,25 5,37" fill={mask & 0x10 ? on : off} />
      <polygon points="4,20 5.5,5 7.5,6.5 6.5,18" fill={mask & 0x20 ? on : off} />
      <polygon
        points="5.5,21.5 7.5,19.5 18.5,19.5 20.5,21.5 18.5,23.5 7.5,23.5"
        fill={mask & 0x40 ? on : off}
      />
      <circle cx="25.5" cy="39.5" r="2" fill={mask & 0x80 ? on : off} />
    </svg>
  );
}

interface PanelKeyDef {
  label: string;
  code: number;
}

interface SevenSegmentDisplayProps {
  text: string;
  digits?: [number, number, number, number] | null;
  panelDesc?: string;
  panelKeys?: PanelKeyDef[];
  chip: PanelChipType;
  pins: string;
  compact?: boolean;
  onPressKey: (key: string) => void;
  onPressPanelKey?: (code: number) => void;
}

export const SevenSegmentDisplay: React.FC<SevenSegmentDisplayProps> = ({
  text,
  digits,
  panelDesc,
  panelKeys,
  chip,
  pins,
  compact = false,
  onPressKey,
  onPressPanelKey,
}) => {
  const padded = text.padEnd(4, ' ').slice(0, 4).split('');
  const hasRealBitmasks = Boolean(digits && digits.length === 4);
  const masks: number[] = hasRealBitmasks
    ? digits!
    : padded.map((ch) => CHAR_SEGMENTS[ch] ?? CHAR_SEGMENTS[ch.toUpperCase()] ?? 0x00);

  const showMatrixKeys = Boolean(panelKeys && panelKeys.length > 0 && onPressPanelKey);

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl bg-[#12141a] border border-white/[0.07] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="flex items-center gap-1 rounded-md bg-[#080606] px-2.5 py-1 border border-white/[0.06] shrink-0"
          aria-label={`Front panel display: ${text.trim() || 'blank'}`}
        >
          {masks.map((mask, idx) => (
            <SevenSegDigit key={idx} mask={mask} />
          ))}
        </div>
        {!compact && (
          <div className="hidden sm:flex items-center gap-1.5 min-w-0 text-[11px] text-zinc-400">
            {panelDesc ? (
              <span className="font-mono text-zinc-400 truncate">{panelDesc}</span>
            ) : (
              <>
                <span className="font-medium text-zinc-300 shrink-0">{chip}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono text-zinc-500 truncate">{pins}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto">
        {showMatrixKeys
          ? panelKeys!.slice(0, 6).map((pk) => (
              <button
                key={`${pk.label}_${pk.code}`}
                type="button"
                onClick={() => onPressPanelKey!(pk.code)}
                className="hw-key min-h-[34px] sm:min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-zinc-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-400"
              >
                {pk.label}
              </button>
            ))
          : [
              { label: 'PWR', key: 'POWER' },
              { label: 'CH-', key: 'CH-' },
              { label: 'CH+', key: 'CH+' },
              { label: 'MENU', key: 'MENU' },
            ].map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => onPressKey(btn.key)}
                className={`min-h-[34px] sm:min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-400 ${
                  btn.key === 'POWER'
                    ? 'bg-[#2a1517] text-red-200 border border-red-500/25 hover:bg-[#351a1d] active:scale-95 transition-transform'
                    : 'hw-key text-zinc-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
      </div>
    </div>
  );
};
