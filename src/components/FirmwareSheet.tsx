import React, { useRef, useState } from 'react';
import { Upload, RotateCcw, Trash2, Plus, X, AlertTriangle, Check, Send } from 'lucide-react';
import {
  CHIP_FAMILIES,
  ChipFamilyId,
  FirmwareProfile,
  HW102_GATE_GP_OFFSET,
  IrCoding,
} from '../data/simulatorData';
import { SimState, effectiveFamily, effectiveIrCoding } from '../utils/mipsSimEngine';

export type InspectorTab = 'firmware' | 'visuals' | 'chunks' | 'config' | 'usb' | 'uart';

interface FirmwareSheetProps {
  tab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  state: SimState;
  firmwares: FirmwareProfile[];
  onSelectFirmware: (fw: FirmwareProfile) => void;
  onUploadFirmware: (file: File) => void;
  onResetSim: () => void;
  onChangeFamily: (family: ChipFamilyId) => void;
  onChangeIrCoding: (coding: IrCoding) => void;
  onToggleOtpSidecar: (val: boolean) => void;
  onToggleGateFallback: (val: boolean) => void;
  onToggleGmaPreserve: (val: boolean) => void;
  onAddUsbFiles: (files: FileList) => void;
  onRemoveUsbFile: (id: string) => void;
  onClearUart: () => void;
  onSendUart?: (text: string) => void;
  onInspectVisual: (visualId: string | null) => void;
  isUploading: boolean;
  onClose?: () => void;
}

export const FirmwareSheet: React.FC<FirmwareSheetProps> = ({
  tab,
  onChangeTab,
  state,
  firmwares,
  onSelectFirmware,
  onUploadFirmware,
  onResetSim,
  onChangeFamily,
  onChangeIrCoding,
  onToggleOtpSidecar,
  onToggleGateFallback,
  onToggleGmaPreserve,
  onAddUsbFiles,
  onRemoveUsbFile,
  onClearUart,
  onSendUart,
  onInspectVisual,
  isUploading,
  onClose,
}) => {
  const fwInputRef = useRef<HTMLInputElement>(null);
  const usbInputRef = useRef<HTMLInputElement>(null);
  const [uartInput, setUartInput] = useState('');

  const curFamily = effectiveFamily(state);
  const curCoding = effectiveIrCoding(state);

  const tabs: { id: InspectorTab; label: string }[] = [
    { id: 'firmware', label: 'Dumps' },
    { id: 'visuals', label: `Visuals (${state.profile.visuals.length})` },
    { id: 'chunks', label: `Chunks (${state.profile.chunks.length})` },
    { id: 'config', label: 'Hardware' },
    { id: 'usb', label: `USB (${state.usbFiles.length})` },
    { id: 'uart', label: 'UART' },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#12141a] text-zinc-100 rounded-xl border border-white/[0.07] overflow-hidden">
      {/* Minimal underline tab bar */}
      <div className="flex items-center justify-between gap-2 px-3 border-b border-white/[0.07] bg-[#0f1116] shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`min-h-[42px] px-3 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-blue-400 text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto thin-scroll p-3.5 space-y-4">
        {tab === 'firmware' && (
          <>
            <div className="flex items-center gap-2">
              <input
                ref={fwInputRef}
                type="file"
                accept=".abs,.bin,.img,.rom"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFirmware(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fwInputRef.current?.click()}
                className="hw-key-accent flex-1 min-h-[40px] px-4 rounded-lg disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploading ? 'Hashing & parsing...' : 'Load local .abs / .bin'}</span>
              </button>
              <button
                type="button"
                onClick={onResetSim}
                className="hw-key min-h-[40px] px-3.5 rounded-lg text-zinc-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
              {firmwares.map((fw) => {
                const selected = fw.id === state.profile.id;
                return (
                  <button
                    key={fw.id}
                    type="button"
                    onClick={() => onSelectFirmware(fw)}
                    className={`w-full text-left py-2.5 px-2.5 flex items-start justify-between gap-3 transition-colors min-h-[54px] ${
                      selected ? 'bg-blue-500/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs sm:text-[13px] font-medium text-zinc-100 truncate">
                        {fw.label}
                      </div>
                      <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-x-1.5">
                        <span>{fw.soc}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span>{fw.irCoding}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="font-mono tabular-nums">
                          {(fw.size / (1024 * 1024)).toFixed(1)} MiB
                        </span>
                        {fw.isCorruptMaincode && (
                          <>
                            <span aria-hidden="true" className="text-zinc-600">·</span>
                            <span className="text-amber-400">Corrupt chunk 4</span>
                          </>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500 truncate">
                        SHA-1 {fw.sha1}
                      </div>
                    </div>
                    <div className="shrink-0 mt-1">
                      {selected ? (
                        <Check className="w-4 h-4 text-blue-400" />
                      ) : fw.isCorruptMaincode ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400/80" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 text-xs text-zinc-300">
              <div className="font-medium text-zinc-100">Active profile notes</div>
              <p className="text-zinc-400 leading-relaxed">{state.profile.note}</p>
              <div className="grid grid-cols-[88px_1fr] gap-y-1 pt-2 text-[11px] font-mono">
                <span className="text-zinc-500">Layout</span>
                <span className="text-zinc-300 break-words">{state.profile.layout}</span>
                <span className="text-zinc-500">Demod</span>
                <span className="text-zinc-300">{state.profile.demod}</span>
                <span className="text-zinc-500">Tuner</span>
                <span className="text-zinc-300">{state.profile.tuner}</span>
                {state.profile.otp1c0 && (
                  <>
                    <span className="text-zinc-500">OTP 0x1C0</span>
                    <span className="text-blue-300 break-all">{state.profile.otp1c0}</span>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'visuals' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                Decoded from <span className="font-mono text-zinc-200">{state.profile.file}</span>
              </span>
              {state.inspectedVisualId && (
                <button
                  type="button"
                  onClick={() => onInspectVisual(null)}
                  className="text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
                >
                  Show OSD
                </button>
              )}
            </div>

            {state.profile.visuals.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No embedded MPEG-2 I-frames or JPEG images found in this firmware profile.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {state.profile.visuals.map((v) => {
                  const active = state.inspectedVisualId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onInspectVisual(active ? null : v.id)}
                      className={`text-left rounded-lg overflow-hidden border transition-colors bg-[#0b0c0f] ${
                        active ? 'border-blue-400' : 'border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <div className="aspect-video w-full bg-black overflow-hidden">
                        <img
                          src={v.dataUrl}
                          alt={v.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="px-2.5 py-2 space-y-0.5">
                        <div className="text-xs font-medium text-zinc-100 truncate">{v.name}</div>
                        <div className="font-mono text-[10px] text-zinc-500 tabular-nums truncate">
                          {v.format} · {v.offsetHex}
                          {v.width > 0 ? ` · ${v.width}×${v.height}` : ''} ·{' '}
                          {(v.byteLength / 1024).toFixed(0)} KB
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'chunks' && (
          <div className="space-y-2.5">
            <div className="text-xs text-zinc-400">
              NCRC container table · <span className="font-mono text-zinc-200">{state.profile.file}</span>
            </div>
            {state.profile.chunks.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No ALi NCRC chunk headers found at offset 0x0.
              </div>
            ) : (
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left font-mono text-[11px] tabular-nums border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-zinc-500">
                      <th className="py-1.5 pr-2 font-medium">#</th>
                      <th className="py-1.5 pr-2 font-medium">Name</th>
                      <th className="py-1.5 pr-2 font-medium">Offset</th>
                      <th className="py-1.5 pr-2 font-medium">ID</th>
                      <th className="py-1.5 pr-2 font-medium text-right">Size</th>
                      <th className="py-1.5 font-medium">Version</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {state.profile.chunks.map((c) => (
                      <tr
                        key={c.index}
                        className={c.corrupt ? 'bg-red-950/30 text-red-200' : 'text-zinc-300'}
                      >
                        <td className="py-2 pr-2 text-zinc-500">{c.index}</td>
                        <td className="py-2 pr-2 font-sans font-medium whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="py-2 pr-2 text-zinc-400">
                          0x{c.offset.toString(16).toUpperCase().padStart(6, '0')}
                        </td>
                        <td className="py-2 pr-2">{c.idHex}</td>
                        <td className="py-2 pr-2 text-right">
                          {c.corrupt ? 'OOB' : c.length.toLocaleString()}
                        </td>
                        <td className="py-2 text-zinc-500 whitespace-nowrap">{c.version}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'config' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-zinc-400 font-medium">Chip family</span>
                <select
                  value={state.familyOverride}
                  onChange={(e) => onChangeFamily(e.target.value as ChipFamilyId)}
                  className="min-h-[42px] rounded-lg bg-[#0b0c0f] border border-white/[0.1] px-3 text-zinc-100 focus:outline-none focus:border-blue-400"
                >
                  <option value="Auto">Auto ({state.profile.family})</option>
                  {CHIP_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.id} ({f.chipId})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-zinc-400 font-medium">IR coding</span>
                <select
                  value={state.irCodingOverride}
                  onChange={(e) => onChangeIrCoding(e.target.value as IrCoding)}
                  className="min-h-[42px] rounded-lg bg-[#0b0c0f] border border-white/[0.1] px-3 text-zinc-100 focus:outline-none focus:border-blue-400"
                >
                  <option value="auto">Auto ({state.profile.irCoding})</option>
                  <option value="ext00">ext00 (Extended NEC 0x40xx)</option>
                  <option value="nec">nec (Standard NEC 0x00 / ~0xFF)</option>
                </select>
              </label>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
              <label className="flex items-center justify-between gap-3 py-3 cursor-pointer min-h-[50px]">
                <div>
                  <div className="font-medium text-zinc-100">C3503 GMA layer-0 enable bit</div>
                  <div className="text-[11px] text-zinc-500">
                    Preserve bit 0 (0x01000400) for chip ID 0x3503 only
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.gmaLayer0Preserve}
                  onChange={(e) => onToggleGmaPreserve(e.target.checked)}
                  className="w-4 h-4 accent-blue-500 rounded"
                />
              </label>

              {state.profile.isHw102Maincode && (
                <>
                  <label className="flex items-center justify-between gap-3 py-3 cursor-pointer min-h-[50px]">
                    <div>
                      <div className="font-medium text-zinc-100">
                        Bundled emulator-only OTP 0x1C0 sidecar
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Lets HW102 firmware clear its own input gate natively
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={state.otpSidecarEnabled}
                      onChange={(e) => onToggleOtpSidecar(e.target.checked)}
                      className="w-4 h-4 accent-blue-500 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 py-3 cursor-pointer min-h-[50px]">
                    <div>
                      <div className="font-medium text-zinc-100">
                        HW102 gate fallback (manual)
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Legacy guest-RAM bypass at $gp + {HW102_GATE_GP_OFFSET} (off by default)
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={state.hw102GateFallback}
                      onChange={(e) => onToggleGateFallback(e.target.checked)}
                      className="w-4 h-4 accent-blue-500 rounded"
                    />
                  </label>
                </>
              )}
            </div>

            {(() => {
              const spec = CHIP_FAMILIES.find((f) => f.id === curFamily);
              if (!spec) return null;
              return (
                <div className="space-y-1 text-[11px] text-zinc-400">
                  <div className="text-zinc-200 font-medium">
                    Active SoC: {spec.id} ({spec.chipId}) · IR {curCoding}
                  </div>
                  <p>{spec.summary}</p>
                  <div className="font-mono text-zinc-500 pt-1">
                    Boot {spec.bootVector} · RAM {spec.ramBase} · MMIO {spec.mmioBase} · UART {spec.uartBase}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {tab === 'usb' && (
          <div className="space-y-3">
            <input
              ref={usbInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onAddUsbFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-400">EHCI virtual FAT32 root volume</span>
              <button
                type="button"
                onClick={() => usbInputRef.current?.click()}
                className="hw-key min-h-[38px] px-3 rounded-lg text-xs font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Mount file</span>
              </button>
            </div>

            {state.usbFiles.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Virtual USB stick is empty.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                {state.usbFiles.map((f) => (
                  <div key={f.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-zinc-200 truncate">{f.name}</div>
                      <div className="font-mono text-[10px] text-zinc-500 tabular-nums">
                        {f.size.toLocaleString()} bytes · {f.addedAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveUsbFile(f.id)}
                      aria-label={`Remove ${f.name}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-red-300 hover:bg-red-950/30 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'uart' && (
          <div className="space-y-3">
            {/* Clean unboxed MIPS32 register grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 font-mono text-[11px] tabular-nums border-b border-white/[0.07] pb-3">
              {(
                [
                  ['PC', state.regs.pc],
                  ['SP', state.regs.sp],
                  ['GP', state.regs.gp],
                  ['GMA', state.regs.gmaCtrl],
                  ['V0', state.regs.v0],
                  ['A0', state.regs.a0],
                  ['OTP RD', String(state.otpReads)],
                  ['GE OPS', String(state.geOps)],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-2">
                  <span className="text-[10px] text-zinc-500">{k}</span>
                  <span className="text-zinc-200 truncate">{v}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-500 font-mono">UART0 115200 8N1 (0xB8018300)</span>
              <button
                type="button"
                onClick={onClearUart}
                className="text-xs text-zinc-400 hover:text-zinc-100 px-2 py-0.5"
              >
                Clear
              </button>
            </div>

            <div className="rounded-lg bg-[#090a0d] border border-white/[0.06] p-2.5 font-mono text-[11px] leading-relaxed max-h-64 overflow-y-auto thin-scroll space-y-1">
              {state.uart.length === 0 ? (
                <div className="text-zinc-600">Console cleared.</div>
              ) : (
                state.uart.map((line) => (
                  <div
                    key={line.id}
                    className={`break-words ${
                      line.level === 'err'
                        ? 'text-red-300'
                        : line.level === 'warn'
                          ? 'text-amber-300'
                          : line.level === 'ir'
                            ? 'text-blue-300'
                            : 'text-zinc-300'
                    }`}
                  >
                    <span className="text-zinc-600 mr-2 tabular-nums">{line.ts}</span>
                    {line.text}
                  </div>
                ))
              )}
            </div>
            {onSendUart && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = uartInput.trim();
                  if (!trimmed) return;
                  onSendUart(trimmed);
                  setUartInput('');
                }}
                className="flex items-center gap-1.5"
              >
                <span className="font-mono text-[11px] text-zinc-500 shrink-0">UART &gt;</span>
                <input
                  type="text"
                  value={uartInput}
                  onChange={(e) => setUartInput(e.target.value)}
                  placeholder="Send command (e.g. startconsole)"
                  className="flex-1 min-w-0 bg-[#090a0d] border border-white/[0.08] rounded-lg px-2.5 py-1.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-blue-400/60"
                />
                <button
                  type="submit"
                  className="hw-key px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-200 flex items-center gap-1 shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Send</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
