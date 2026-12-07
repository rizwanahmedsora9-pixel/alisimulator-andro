import React from 'react';
import {
  AlertTriangle,
  Download,
  ImageOff,
  Play,
  Radio,
  RotateCcw,
  Square,
} from 'lucide-react';
import { REFERENCE_CAPTURE_METRICS } from '../data/simulatorData';
import { SimState } from '../utils/mipsSimEngine';

export interface UnicornPanelKey {
  label: string;
  code: number;
}

export interface UnicornLiveStatus {
  available: boolean;
  state: 'stopped' | 'booting' | 'ready' | 'running' | 'halted' | 'error';
  message: string;
  file: string;
  chip: string;
  vtime: number;
  geOps: number;
  otpReads: number;
  pc: string;
  gp: string;
  irProfile: string;
  gate: string;
  panelText: string;
  panelDigits: [number, number, number, number];
  panelDesc: string;
  panelKeys: UnicornPanelKey[];
  signalOn: boolean;
  useBg: boolean;
  frameSeq: number;
  queuedKeys: number;
  uart: string[];
}

interface TvViewportProps {
  state: SimState;
  unicornMode: boolean;
  unicorn: UnicornLiveStatus | null;
  signalOn: boolean;
  useBg: boolean;
  onToggleUnicornMode: () => void;
  onRestartUnicorn: () => void;
  onToggleSignal: () => void;
  onToggleBg: () => void;
  onSetCaptureCompare: (mode: 'live' | 'before' | 'after') => void;
  onClearInspectedVisual: () => void;
  switchToast?: string | null;
  isUploading?: boolean;
  compact?: boolean;
}

export const TvViewport: React.FC<TvViewportProps> = ({
  state,
  unicornMode,
  unicorn,
  signalOn,
  useBg,
  onToggleUnicornMode,
  onRestartUnicorn,
  onToggleSignal,
  onToggleBg,
  onSetCaptureCompare,
  onClearInspectedVisual,
  switchToast,
  isUploading = false,
  compact = false,
}) => {
  const inspectedVisual = state.inspectedVisualId
    ? state.profile.visuals.find((v) => v.id === state.inspectedVisualId) ?? null
    : null;

  const hasEmbeddedBg = state.profile.visuals.some(
    (v) => v.format === 'MPEG-2 I-frame' || v.format === 'JPEG'
  );
  const hasLiveFrame = Boolean(unicorn && unicorn.frameSeq > 0);
  const isCpuActive = Boolean(
    unicornMode && unicorn?.state !== 'halted' && unicorn?.state !== 'error' && unicorn?.state !== 'stopped'
  );
  const bootTargetVt = state.profile.isHw102Maincode ? 89 : 20;
  const bootPct = unicorn
    ? Math.max(2, Math.min(99, Math.round((unicorn.vtime / bootTargetVt) * 100)))
    : 0;

  return (
    <div className="flex flex-col gap-1.5 w-full min-w-0">
      {/* Sleek flat 16:9 1280x720 framebuffer display — zero fake HTML OSD menus */}
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/[0.11] select-none">
        {isUploading ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-black text-center gap-2.5">
            <div className="font-mono text-[11px] text-blue-300 uppercase tracking-wider">
              Transferring Firmware
            </div>
            <div className="font-display text-sm sm:text-base font-semibold text-white">
              Uploading .abs file to emulator...
            </div>
            <div className="w-48 h-1.5 bg-white/12 rounded-full overflow-hidden">
              <div className="h-full w-2/3 bg-blue-400 animate-pulse rounded-full" />
            </div>
          </div>
        ) : inspectedVisual ? (
          /* 1. Raw extracted MPEG-2 / JPEG chunk from the Visuals tab */
          <div
            key={`${state.profile.id}_${inspectedVisual.id}`}
            className="relative w-full h-full bg-black"
          >
            <img
              src={inspectedVisual.dataUrl}
              alt={`${inspectedVisual.name} decoded from ${state.profile.file}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain bg-black"
            />
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 bg-[#0a0c10]/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-zinc-200 font-mono tabular-nums">
              <span className="truncate">
                {state.profile.file} · {inspectedVisual.name} · {inspectedVisual.offsetHex}
                {inspectedVisual.width > 0
                  ? ` · ${inspectedVisual.width}×${inspectedVisual.height}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={onClearInspectedVisual}
                className="text-blue-400 hover:text-blue-300 font-sans font-medium whitespace-nowrap shrink-0"
              >
                Live TV
              </button>
            </div>
          </div>
        ) : state.captureCompare !== 'live' ? (
          /* 2. Unedited reference Unicorn GMA captures from repo notes */
          <div className="relative w-full h-full bg-black">
            <img
              src={
                state.captureCompare === 'before'
                  ? '/src/assets/images/hw102_before.png'
                  : '/src/assets/images/hw102_after_right.png'
              }
              alt={
                state.captureCompare === 'before'
                  ? 'HW102 Unicorn GMA capture before RIGHT key (Instalasi)'
                  : 'HW102 Unicorn GMA capture after two RIGHT keys (Ubah Siaran)'
              }
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain bg-black"
            />
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 bg-[#0a0c10]/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-zinc-200 font-mono tabular-nums">
              <span className="truncate">
                {state.captureCompare === 'before'
                  ? `Repo capture 1 · t=${REFERENCE_CAPTURE_METRICS.tBefore}s · profile=${REFERENCE_CAPTURE_METRICS.profileBefore} · GE=${REFERENCE_CAPTURE_METRICS.geBefore}`
                  : `Repo capture 2 · t=${REFERENCE_CAPTURE_METRICS.right2.t}s · profile=${REFERENCE_CAPTURE_METRICS.right2.profile} · diff=${REFERENCE_CAPTURE_METRICS.right2.diff.toLocaleString()} px`}
              </span>
              <button
                type="button"
                onClick={() => onSetCaptureCompare('live')}
                className="text-blue-400 hover:text-blue-300 font-sans font-medium whitespace-nowrap shrink-0"
              >
                Live TV
              </button>
            </div>
          </div>
        ) : hasLiveFrame ? (
          /* 3. REAL 1280x720 opaque Unicorn MIPS32-LE GMA framebuffer (identical to tv_gui.py) */
          <div className="relative w-full h-full bg-black">
            <img
              src={`/api/unicorn/frame?seq=${unicorn!.frameSeq}`}
              alt={`Live Unicorn MIPS32-LE 1280×720 framebuffer for ${state.profile.file}`}
              className="w-full h-full object-contain bg-black"
            />
            {unicorn && unicorn.queuedKeys > 0 && (
              <div className="absolute top-2.5 right-2.5 bg-black/80 border border-white/15 rounded-md px-2 py-0.5 font-mono text-[10px] text-zinc-200 tabular-nums">
                +{unicorn.queuedKeys} IR queued
              </div>
            )}
            {unicorn && unicorn.state === 'halted' && (
              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 bg-red-950/90 border border-red-500/35 rounded-md px-2.5 py-1.5 font-mono text-[10px] text-red-200">
                <span className="truncate">{unicorn.message}</span>
                <button
                  type="button"
                  onClick={onRestartUnicorn}
                  className="font-sans font-medium text-white bg-red-500/30 hover:bg-red-500/45 px-2 py-0.5 rounded shrink-0"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        ) : unicornMode && unicorn?.state === 'error' ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-[#090608] text-center gap-2.5">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
            <div className="font-display text-sm font-semibold text-zinc-100">
              {state.profile.file}
            </div>
            <p className="font-mono text-[11px] text-red-300/90 max-w-md break-words">
              {unicorn.message}
            </p>
            <button
              type="button"
              onClick={onRestartUnicorn}
              className="hw-key px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-100 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Boot</span>
            </button>
          </div>
        ) : unicornMode && unicorn?.state === 'halted' ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-[#090608] text-center gap-2.5">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
            <div className="font-display text-sm font-semibold text-zinc-100">
              Emulation Stopped
            </div>
            <p className="font-mono text-[11px] text-amber-200/90 max-w-md break-words">
              {unicorn.message}
            </p>
            <button
              type="button"
              onClick={onRestartUnicorn}
              className="hw-key px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-100 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Boot</span>
            </button>
            {hasEmbeddedBg && (
              <p className="text-[11px] text-zinc-400 max-w-sm">
                Intact embedded MPEG-2 visuals can still be inspected in the Visuals tab.
              </p>
            )}
          </div>
        ) : unicornMode ? (
          /* 4. Real Unicorn CPU booting (first screen not drawn yet — authentic black TV with progress) */
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-black text-center gap-3">
            <div className="font-mono text-[11px] text-zinc-400 uppercase tracking-wider">
              {unicorn?.chip || state.profile.soc} · Real Unicorn MIPS32-LE
            </div>
            <div className="font-display text-sm sm:text-base font-semibold text-white truncate max-w-full px-4">
              Booting {state.profile.file}
            </div>
            <div className="w-56 sm:w-64 h-1.5 bg-white/12 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-400 transition-all duration-300"
                style={{ width: `${bootPct}%` }}
              />
            </div>
            <div className="font-mono text-[11px] text-zinc-300 tabular-nums">
              vtime {(unicorn?.vtime ?? 0).toFixed(1)}s / {bootTargetVt}s · GE {unicorn?.geOps ?? 0} · OTP {unicorn?.otpReads ?? 0}
            </div>
            <div className="text-[11px] text-zinc-500 max-w-sm">
              Waiting for the firmware to draw its first 1280×720 GMA frame (no mock menus).
            </div>
          </div>
        ) : (
          /* 5. CPU stopped state */
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-[#050608] text-center gap-3">
            <ImageOff className="w-5 h-5 text-zinc-600" />
            <div className="font-mono text-xs text-zinc-400">
              CPU STOPPED · {state.profile.file}
            </div>
            <button
              type="button"
              onClick={onToggleUnicornMode}
              className="hw-key-accent px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Boot Firmware</span>
            </button>
          </div>
        )}

        {/* Brief firmware switch confirmation toast */}
        {switchToast && (
          <div className="absolute bottom-2.5 left-2.5 bg-[#0a0c10]/90 border border-white/15 rounded-md px-2.5 py-1 font-mono text-[10px] sm:text-[11px] text-zinc-100 tabular-nums max-w-[90%] truncate pointer-events-none">
            {switchToast}
          </div>
        )}
      </div>

      {/* Live status + tv_gui.py controls (always accessible in both portrait & compact landscape) */}
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-zinc-400 min-w-0">
        <p className={`font-mono text-[10px] truncate min-w-0 tabular-nums ${compact ? 'hidden sm:block' : ''}`}>
          {unicornMode && unicorn ? unicorn.message : state.statusLine}
        </p>

        <div className="flex items-center gap-0.5 bg-[#12141a] rounded-md p-0.5 border border-white/[0.07] shrink-0 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={isCpuActive ? onToggleUnicornMode : onRestartUnicorn}
            title={isCpuActive ? 'Stop MIPS32-LE emulator' : 'Boot MIPS32-LE emulator'}
            className={`px-2 py-0.5 text-[10px] font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
              isCpuActive
                ? 'bg-emerald-600/80 text-white'
                : 'text-zinc-200 hover:bg-white/[0.08]'
            }`}
          >
            {isCpuActive ? <Square className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
            <span>{isCpuActive ? 'Stop' : 'Boot'}</span>
          </button>

          <button
            type="button"
            onClick={onRestartUnicorn}
            title="Restart emulator"
            className="px-2 py-0.5 text-[10px] font-medium rounded whitespace-nowrap text-zinc-300 hover:text-white hover:bg-white/[0.08] flex items-center gap-1"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={onToggleSignal}
            title="Toggle DVB signal + TS mux (matches tv_gui.py Signal + TS)"
            className={`px-2 py-0.5 text-[10px] font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
              signalOn
                ? 'bg-blue-500/25 text-blue-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Radio className="w-2.5 h-2.5" />
            <span>TS</span>
          </button>

          {hasEmbeddedBg && (
            <button
              type="button"
              onClick={onToggleBg}
              title="Composite firmware's real MPEG-2 MenuBackground behind pure-black GMA pixels"
              className={`px-2 py-0.5 text-[10px] font-medium rounded whitespace-nowrap transition-colors ${
                useBg
                  ? 'bg-blue-500/25 text-blue-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              BG
            </button>
          )}

          {hasLiveFrame && (
            <a
              href={`/api/unicorn/frame?seq=${unicorn!.frameSeq}&download=1`}
              download
              title="Save raw 1280×720 PNG screenshot"
              className="px-2 py-0.5 text-[10px] font-medium rounded whitespace-nowrap text-zinc-300 hover:text-white hover:bg-white/[0.08] flex items-center gap-1"
            >
              <Download className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">PNG</span>
            </a>
          )}

          {state.profile.isHw102Maincode && (
            <>
              {(
                [
                  { id: 'before', label: 'Ref 1' },
                  { id: 'after', label: 'Ref 2' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onSetCaptureCompare(state.captureCompare === m.id ? 'live' : m.id)
                  }
                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded whitespace-nowrap transition-colors ${
                    state.captureCompare === m.id && !state.inspectedVisualId
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
