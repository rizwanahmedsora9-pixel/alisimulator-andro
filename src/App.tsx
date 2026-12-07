import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  HardDrive,
  SlidersHorizontal,
  Terminal,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  BUNDLED_FIRMWARES,
  ChipFamilyId,
  FirmwareProfile,
  IrCoding,
} from './data/simulatorData';
import { parseUploadedFirmware } from './utils/absParser';
import {
  createInitialSimState,
  effectiveIrCoding,
  makeUartLine,
  SimState,
} from './utils/mipsSimEngine';
import { TvViewport, UnicornLiveStatus } from './components/TvViewport';
import { SevenSegmentDisplay } from './components/SevenSegmentDisplay';
import { RemoteControl } from './components/RemoteControl';
import { FirmwareSheet, InspectorTab } from './components/FirmwareSheet';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type OrientationPref = 'auto' | 'portrait' | 'landscape';
type PortraitTab = 'remote' | 'firmware' | 'config' | 'uart';

function useViewportOrientation() {
  const [dims, setDims] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const update = () => setDims({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return {
    isLandscape: dims.w >= dims.h,
    isShortLandscape: dims.w >= dims.h && dims.h < 620,
    isWideDesktop: dims.w >= 1100 && dims.h >= 680,
    width: dims.w,
    height: dims.h,
  };
}

export default function App() {
  const vp = useViewportOrientation();
  const [orientationPref, setOrientationPref] = useState<OrientationPref>('auto');
  const [firmwares, setFirmwares] = useState<FirmwareProfile[]>(BUNDLED_FIRMWARES);
  const [sim, setSim] = useState<SimState>(() => createInitialSimState(BUNDLED_FIRMWARES[0]));
  const [portraitTab, setPortraitTab] = useState<PortraitTab>('remote');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('firmware');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [switchToast, setSwitchToast] = useState<string | null>(null);
  const [unicornMode, setUnicornMode] = useState(true);
  const [unicorn, setUnicorn] = useState<UnicornLiveStatus | null>(null);
  const [signalOn, setSignalOn] = useState(false);
  const [useBg, setUseBg] = useState(false);
  const headerUploadRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const uploadSeqRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const didInitRef = useRef(false);
  const uploadedFilesRef = useRef<Map<string, File>>(new Map());

  const flashSwitchToast = useCallback((label: string, sha1: string, ms: number) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const msText = ms < 1 ? '<1 ms' : `${Math.round(ms)} ms`;
    setSwitchToast(`${label} · ${sha1.slice(0, 8)} · ${msText}`);
    toastTimerRef.current = window.setTimeout(() => {
      setSwitchToast(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const effectiveOrientation: 'portrait' | 'landscape' =
    orientationPref === 'auto'
      ? vp.isLandscape
        ? 'landscape'
        : 'portrait'
      : orientationPref;

  // True when desktop user explicitly toggles Portrait preview
  const isSimulatedPortraitFrame = orientationPref === 'portrait' && vp.width >= 640;

  const startUnicornForProfile = useCallback(
    async (
      fw: FirmwareProfile,
      opts?: {
        chip?: ChipFamilyId;
        irCoding?: IrCoding;
        gateFallback?: boolean;
        signal?: boolean;
        useBg?: boolean;
      }
    ) => {
      setUnicornMode(true);
      try {
        const doStart = () =>
          fetch('/api/unicorn/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dumpId: fw.isUploaded ? '' : fw.id,
              sha1: fw.sha1,
              fileName: fw.file,
              chip: opts?.chip ?? 'Auto',
              irCoding: opts?.irCoding ?? 'auto',
              gateFallback: opts?.gateFallback ?? false,
              signal: opts?.signal ?? signalOn,
              useBg: opts?.useBg ?? useBg,
            }),
          });

        let resp = await doStart();
        if (resp.status === 404 && fw.isUploaded) {
          const cachedFile = uploadedFilesRef.current.get(fw.sha1);
          if (cachedFile) {
            const buf = await cachedFile.arrayBuffer();
            const up = await fetch('/api/extract-abs-visuals', {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: buf,
            });
            if (up.ok) {
              resp = await doStart();
            }
          }
        }
        const data = await resp.json();
        if (!resp.ok) {
          setUnicorn({
            available: false,
            state: 'error',
            message: data?.error ?? 'Failed to start Unicorn CPU',
            file: fw.file,
            chip: fw.family,
            vtime: 0,
            geOps: 0,
            otpReads: 0,
            pc: '0x00000000',
            gp: '0x00000000',
            irProfile: '0xffffffff',
            gate: '00000000',
            panelText: 'ERR ',
            panelDigits: [0, 0, 0, 0],
            panelDesc: '',
            panelKeys: [],
            signalOn: opts?.signal ?? signalOn,
            useBg: opts?.useBg ?? useBg,
            frameSeq: 0,
            queuedKeys: 0,
            uart: [],
          });
          return;
        }
        setUnicorn(data as UnicornLiveStatus);
      } catch {
        setUnicornMode(false);
      }
    },
    [signalOn, useBg]
  );

  // Auto-attach to running Unicorn session or boot the default dump on startup (matches tv_gui.py)
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    let active = true;
    (async () => {
      try {
        const resp = await fetch('/api/unicorn/status', { cache: 'no-store' });
        if (!resp.ok || !active) return;
        const data = (await resp.json()) as UnicornLiveStatus;
        if (!active) return;
        if (
          (data.state === 'booting' || data.state === 'ready' || data.state === 'running') &&
          data.file
        ) {
          setUnicorn(data);
          setSignalOn(Boolean(data.signalOn));
          setUseBg(Boolean(data.useBg));
          setUnicornMode(true);
          return;
        }
        await startUnicornForProfile(BUNDLED_FIRMWARES[0], {
          chip: 'Auto',
          irCoding: 'auto',
          gateFallback: false,
          signal: false,
          useBg: false,
        });
      } catch {
        // Ignore transient network errors
      }
    })();
    return () => {
      active = false;
    };
  }, [startUnicornForProfile]);

  const stopUnicorn = useCallback(async () => {
    setUnicornMode(false);
    try {
      await fetch('/api/unicorn/stop', { method: 'POST' });
    } catch {
      // Ignore
    }
    setUnicorn(null);
  }, []);

  const handleToggleUnicornMode = useCallback(() => {
    if (unicornMode) {
      void stopUnicorn();
    } else {
      void startUnicornForProfile(sim.profile, {
        chip: sim.familyOverride,
        irCoding: sim.irCodingOverride,
        gateFallback: sim.hw102GateFallback,
        signal: signalOn,
        useBg,
      });
    }
  }, [
    unicornMode,
    stopUnicorn,
    startUnicornForProfile,
    sim.profile,
    sim.familyOverride,
    sim.irCodingOverride,
    sim.hw102GateFallback,
    signalOn,
    useBg,
  ]);

  const handleRestartUnicorn = useCallback(() => {
    setSim((prev) => ({
      ...createInitialSimState(prev.profile),
      familyOverride: prev.familyOverride,
      irCodingOverride: prev.irCodingOverride,
      hw102GateFallback: prev.hw102GateFallback,
      otpSidecarEnabled: prev.otpSidecarEnabled,
      gmaLayer0Preserve: prev.gmaLayer0Preserve,
      usbFiles: prev.usbFiles,
    }));
    void startUnicornForProfile(sim.profile, {
      chip: sim.familyOverride,
      irCoding: sim.irCodingOverride,
      gateFallback: sim.hw102GateFallback,
      signal: signalOn,
      useBg,
    });
  }, [
    startUnicornForProfile,
    sim.profile,
    sim.familyOverride,
    sim.irCodingOverride,
    sim.hw102GateFallback,
    signalOn,
    useBg,
  ]);

  const handleToggleSignal = useCallback(() => {
    setSignalOn((prev) => {
      const next = !prev;
      void fetch('/api/unicorn/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ on: next }),
      });
      return next;
    });
  }, []);

  const handleToggleBg = useCallback(() => {
    setUseBg((prev) => {
      const next = !prev;
      void fetch('/api/unicorn/bg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          useBg: next,
          dumpId: sim.profile.isUploaded ? '' : sim.profile.id,
          sha1: sim.profile.sha1,
        }),
      });
      return next;
    });
  }, [sim.profile.id, sim.profile.isUploaded, sim.profile.sha1]);

  const handleSendUart = useCallback((text: string) => {
    void fetch('/api/unicorn/uart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  }, []);

  const handlePressPanelKey = useCallback((code: number) => {
    void fetch('/api/unicorn/panel-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  }, []);

  useEffect(() => {
    if (!unicornMode) return;
    let alive = true;
    const poll = async () => {
      try {
        const resp = await fetch('/api/unicorn/status', { cache: 'no-store' });
        if (!resp.ok || !alive) return;
        const data = (await resp.json()) as UnicornLiveStatus;
        if (!alive) return;
        setUnicorn(data);
        setSim((prev) => ({
          ...prev,
          panelText: data.panelText || prev.panelText,
          geOps: data.geOps,
          otpReads: data.otpReads,
          irProfileHex: data.irProfile || prev.irProfileHex,
          gateValueHex: data.gate || prev.gateValueHex,
          regs: {
            ...prev.regs,
            pc: data.pc || prev.regs.pc,
            gp: data.gp || prev.regs.gp,
          },
          uart:
            data.uart.length > 0
              ? data.uart.map((line, i) => ({
                  id: i + 1,
                  ts: `${data.vtime.toFixed(1)}s`,
                  text: line,
                  level: line.startsWith('[stderr]')
                    ? 'warn'
                    : line.startsWith('> ')
                      ? 'ir'
                      : 'info',
                }))
              : prev.uart,
        }));
      } catch {
        // Ignore transient poll error
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 600);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [unicornMode]);

  const handlePressKey = useCallback(
    (key: string) => {
      setSim((prev) => ({
        ...prev,
        lastKeyLabel: key,
        captureCompare: 'live',
        inspectedVisualId: null,
      }));
      if (!unicornMode) {
        void startUnicornForProfile(sim.profile, {
          chip: sim.familyOverride,
          irCoding: sim.irCodingOverride,
          gateFallback: sim.hw102GateFallback,
          signal: signalOn,
          useBg,
        });
        return;
      }
      void fetch('/api/unicorn/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
    },
    [
      unicornMode,
      startUnicornForProfile,
      sim.profile,
      sim.familyOverride,
      sim.irCodingOverride,
      sim.hw102GateFallback,
      signalOn,
      useBg,
    ]
  );

  const handleSelectFirmware = useCallback(
    (fw: FirmwareProfile) => {
      const t0 = performance.now();
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      uploadSeqRef.current += 1;
      setIsUploading(false);

      setSim(createInitialSimState(fw));
      const elapsed = performance.now() - t0;
      flashSwitchToast(fw.label, fw.sha1, elapsed);
      void startUnicornForProfile(fw, {
        chip: 'Auto',
        irCoding: 'auto',
        gateFallback: false,
        signal: signalOn,
        useBg,
      });
    },
    [flashSwitchToast, startUnicornForProfile, signalOn, useBg]
  );

  const handleStepFirmware = useCallback(
    (delta: number) => {
      if (firmwares.length <= 1) return;
      const curIdx = firmwares.findIndex((f) => f.id === sim.profile.id);
      const nextIdx = ((curIdx === -1 ? 0 : curIdx) + delta + firmwares.length) % firmwares.length;
      handleSelectFirmware(firmwares[nextIdx]);
    },
    [firmwares, sim.profile.id, handleSelectFirmware]
  );

  const firmwaresRef = useRef<FirmwareProfile[]>(firmwares);
  firmwaresRef.current = firmwares;

  const handleUploadFirmwares = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      uploadAbortRef.current?.abort();
      const ctrl = new AbortController();
      uploadAbortRef.current = ctrl;
      const mySeq = ++uploadSeqRef.current;

      setIsUploading(true);
      // Free CPU & clear stale frames immediately while uploading the new firmware
      void fetch('/api/unicorn/stop', { method: 'POST' }).catch(() => {});
      setUnicorn(null);
      const t0 = performance.now();
      try {
        const parsed: FirmwareProfile[] = [];
        for (const file of list) {
          if (ctrl.signal.aborted || mySeq !== uploadSeqRef.current) return;
          const profile = await parseUploadedFirmware(file, ctrl.signal);
          uploadedFilesRef.current.set(profile.sha1, file);
          parsed.push(profile);
        }
        if (ctrl.signal.aborted || mySeq !== uploadSeqRef.current || parsed.length === 0) return;

        const nextList = [...firmwaresRef.current];
        let activeProfile = parsed[parsed.length - 1];
        for (const p of parsed) {
          const existing = nextList.find(
            (item) => item.sha1 === p.sha1 && item.file === p.file
          );
          if (existing) {
            activeProfile = existing;
          } else {
            nextList.unshift(p);
            activeProfile = p;
          }
        }

        firmwaresRef.current = nextList;
        setFirmwares(nextList);
        setSim(createInitialSimState(activeProfile));
        setInspectorTab(activeProfile.visuals.length > 0 ? 'visuals' : 'chunks');
        flashSwitchToast(activeProfile.label, activeProfile.sha1, performance.now() - t0);
        void startUnicornForProfile(activeProfile, {
          chip: 'Auto',
          irCoding: 'auto',
          gateFallback: false,
          signal: signalOn,
          useBg,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || mySeq !== uploadSeqRef.current) return;
        setSim((prev) => ({
          ...prev,
          statusLine: `Failed to read ${list[0].name}`,
          uart: [...prev.uart.slice(-79), makeUartLine(`ERROR reading ${list[0].name}`, 'err')],
        }));
      } finally {
        if (mySeq === uploadSeqRef.current) {
          setIsUploading(false);
          uploadAbortRef.current = null;
        }
      }
    },
    [flashSwitchToast, startUnicornForProfile, signalOn, useBg]
  );

  const handleUploadFirmware = useCallback(
    (file: File) => {
      void handleUploadFirmwares([file]);
    },
    [handleUploadFirmwares]
  );

  const handleChangeFamily = useCallback(
    (familyOverride: ChipFamilyId) => {
      setSim((prev) => ({
        ...prev,
        familyOverride,
        statusLine: `Chip family set to ${familyOverride}`,
      }));
      void startUnicornForProfile(sim.profile, {
        chip: familyOverride,
        irCoding: sim.irCodingOverride,
        gateFallback: sim.hw102GateFallback,
        signal: signalOn,
        useBg,
      });
    },
    [
      startUnicornForProfile,
      sim.profile,
      sim.irCodingOverride,
      sim.hw102GateFallback,
      signalOn,
      useBg,
    ]
  );

  const handleChangeIrCoding = useCallback((irCodingOverride: IrCoding) => {
    setSim((prev) => ({
      ...prev,
      irCodingOverride,
      statusLine: `IR coding set to ${irCodingOverride}`,
    }));
    void fetch('/api/unicorn/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ irCoding: irCodingOverride }),
    });
  }, []);

  const handleToggleOtpSidecar = useCallback((otpSidecarEnabled: boolean) => {
    setSim((prev) => ({
      ...prev,
      otpSidecarEnabled,
      gateCleared: otpSidecarEnabled || prev.hw102GateFallback,
      gateValueHex: otpSidecarEnabled || prev.hw102GateFallback ? '00000000' : '00000001',
      statusLine: otpSidecarEnabled
        ? 'Bundled emulator-only OTP 0x1C0 sidecar enabled'
        : 'OTP 0x1C0 sidecar disabled (input gate active unless fallback checked)',
      uart: [
        ...prev.uart.slice(-79),
        makeUartLine(`OTP 0x1C0 sidecar ${otpSidecarEnabled ? 'enabled' : 'disabled'}`),
      ],
    }));
  }, []);

  const handleToggleGateFallback = useCallback((hw102GateFallback: boolean) => {
    setSim((prev) => ({
      ...prev,
      hw102GateFallback,
      gateCleared: prev.otpSidecarEnabled || hw102GateFallback,
      gateValueHex: prev.otpSidecarEnabled || hw102GateFallback ? '00000000' : '00000001',
      statusLine: hw102GateFallback
        ? 'Manual HW102 gate fallback enabled ($gp+0x6E68)'
        : 'Manual HW102 gate fallback disabled',
    }));
    void fetch('/api/unicorn/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gateFallback: hw102GateFallback }),
    });
  }, []);

  const handleToggleGmaPreserve = useCallback((gmaLayer0Preserve: boolean) => {
    setSim((prev) => ({
      ...prev,
      gmaLayer0Preserve,
      regs: {
        ...prev.regs,
        gmaCtrl: gmaLayer0Preserve ? '0x01000400' : '0x01000401',
      },
      statusLine: gmaLayer0Preserve
        ? 'C3503 GMA layer-0 enable bit preserved (0x01000400)'
        : 'C3503 GMA layer-0 policy disabled (OSD blanked)',
      uart: [
        ...prev.uart.slice(-79),
        makeUartLine(`GMA layer-0 bit0 preserve=${gmaLayer0Preserve ? 1 : 0}`),
      ],
    }));
  }, []);

  const handleAddUsbFiles = useCallback((files: FileList) => {
    const additions = Array.from(files).map((f) => ({
      id: `usb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: f.name,
      size: f.size,
      addedAt: 'Mounted now',
    }));
    setSim((prev) => ({
      ...prev,
      usbFiles: [...additions, ...prev.usbFiles],
      statusLine: `Mounted ${additions.length} file(s) to virtual FAT32 stick`,
      uart: [
        ...prev.uart.slice(-79),
        makeUartLine(`EHCI USB: mounted ${additions.map((a) => a.name).join(', ')}`),
      ],
    }));
  }, []);

  const handleRemoveUsbFile = useCallback((id: string) => {
    setSim((prev) => ({
      ...prev,
      usbFiles: prev.usbFiles.filter((f) => f.id !== id),
    }));
  }, []);

  const handleClearUart = useCallback(() => {
    setSim((prev) => ({ ...prev, uart: [] }));
  }, []);

  const handleSetCaptureCompare = useCallback((captureCompare: 'live' | 'before' | 'after') => {
    setSim((prev) => ({ ...prev, captureCompare, inspectedVisualId: null }));
  }, []);

  const handleToggleVideoPlane = useCallback(() => {
    setSim((prev) => ({
      ...prev,
      captureCompare: 'live',
      inspectedVisualId: null,
      showVideoPlane: !prev.showVideoPlane,
      statusLine: !prev.showVideoPlane
        ? 'MPEG-2 video plane (MenuBackground) enabled'
        : 'OSD-only mode (black framebuffer)',
    }));
  }, []);

  const handleInspectVisual = useCallback((inspectedVisualId: string | null) => {
    setSim((prev) => ({
      ...prev,
      captureCompare: 'live',
      inspectedVisualId,
    }));
  }, []);

  // Keyboard shortcuts matching tv_gui.py KEYMAP
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const map: Record<string, string> = {
        ArrowUp: 'UP',
        ArrowDown: 'DOWN',
        ArrowLeft: 'LEFT',
        ArrowRight: 'RIGHT',
        Enter: 'OK',
        Escape: 'EXIT',
        Backspace: 'EXIT',
        PageUp: 'CH+',
        PageDown: 'CH-',
        '+': 'VOL+',
        '=': 'VOL+',
        '-': 'VOL-',
        F1: 'RED',
        F2: 'GREEN',
        F3: 'YELLOW',
        F4: 'BLUE',
        m: 'MENU',
        M: 'MENU',
        p: 'POWER',
        P: 'POWER',
        i: 'INFO',
        I: 'INFO',
        e: 'EPG',
        E: 'EPG',
        f: 'FAV',
        F: 'FAV',
        u: 'MUTE',
        U: 'MUTE',
        a: 'AUDIO',
        A: 'AUDIO',
        s: 'SUBTITLE',
        S: 'SUBTITLE',
        t: 'TEXT',
        T: 'TEXT',
        r: 'RECALL',
        R: 'RECALL',
        v: 'TVRADIO',
        V: 'TVRADIO',
        l: 'LIST',
        L: 'LIST',
      };
      const mapped = map[e.key] ?? (/^[0-9]$/.test(e.key) ? e.key : null);
      if (mapped) {
        e.preventDefault();
        handlePressKey(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePressKey]);

  const openInspectorAt = (tab: InspectorTab) => {
    setInspectorTab(tab);
    if (effectiveOrientation === 'portrait') {
      if (tab === 'firmware' || tab === 'chunks' || tab === 'visuals') setPortraitTab('firmware');
      else if (tab === 'config' || tab === 'usb') setPortraitTab('config');
      else setPortraitTab('uart');
    } else if (!vp.isWideDesktop) {
      setDrawerOpen(true);
    }
  };

  const coding = effectiveIrCoding(sim);

  const cycleOrientation = () => {
    setOrientationPref((prev) =>
      prev === 'auto' ? 'portrait' : prev === 'portrait' ? 'landscape' : 'auto'
    );
  };

  const sheetProps = {
    tab: inspectorTab,
    onChangeTab: setInspectorTab,
    state: sim,
    firmwares,
    onSelectFirmware: (fw: FirmwareProfile) => {
      handleSelectFirmware(fw);
      if (effectiveOrientation === 'portrait') setPortraitTab('remote');
      setDrawerOpen(false);
    },
    onUploadFirmware: handleUploadFirmware,
    onResetSim: handleRestartUnicorn,
    onChangeFamily: handleChangeFamily,
    onChangeIrCoding: handleChangeIrCoding,
    onToggleOtpSidecar: handleToggleOtpSidecar,
    onToggleGateFallback: handleToggleGateFallback,
    onToggleGmaPreserve: handleToggleGmaPreserve,
    onAddUsbFiles: handleAddUsbFiles,
    onRemoveUsbFile: handleRemoveUsbFile,
    onClearUart: handleClearUart,
    onSendUart: handleSendUart,
    onInspectVisual: handleInspectVisual,
    isUploading,
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0b0c0f] text-zinc-100 overflow-hidden safe-top safe-x">
      <input
        ref={headerUploadRef}
        type="file"
        multiple
        accept=".abs,.bin,.img,.rom"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleUploadFirmwares(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Clean 3-zone single-row top bar */}
      <header
        className={`flex items-center justify-between gap-4 sm:gap-8 px-4 border-b border-white/[0.07] bg-[#0b0c0f] shrink-0 ${
          vp.isShortLandscape ? 'h-11' : 'h-12 sm:h-13'
        }`}
      >
        <span className="font-display text-base sm:text-[17px] font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
          AliSim MIPS32
        </span>

        <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => openInspectorAt('firmware')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Dumps
          </button>
          <button
            type="button"
            onClick={() => openInspectorAt('visuals')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Visuals
          </button>
          <button
            type="button"
            onClick={() => openInspectorAt('chunks')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Chunks
          </button>
          <button
            type="button"
            onClick={() => openInspectorAt('config')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Hardware
          </button>
          <button
            type="button"
            onClick={() => openInspectorAt('usb')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            USB
          </button>
          <button
            type="button"
            onClick={() => openInspectorAt('uart')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            UART
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => headerUploadRef.current?.click()}
            className="hw-key-accent px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Load ABS</span>
          </button>
        </div>
      </header>

      {/* Quiet workspace bar: active dump selector + orientation switch */}
      {!vp.isShortLandscape && (
        <div className="flex items-center justify-between gap-3 px-4 py-1.5 border-b border-white/[0.05] bg-[#0e1014] text-xs shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleStepFirmware(-1)}
                aria-label="Previous firmware"
                className="w-6 h-6 rounded flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleStepFirmware(1)}
                aria-label="Next firmware"
                className="w-6 h-6 rounded flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <select
              aria-label="Select firmware dump"
              value={sim.profile.id}
              onChange={(e) => {
                const found = firmwares.find((f) => f.id === e.target.value);
                if (found) handleSelectFirmware(found);
              }}
              className="bg-transparent text-zinc-200 font-mono text-[11px] sm:text-xs truncate max-w-[160px] sm:max-w-[290px] focus:outline-none cursor-pointer"
            >
              {firmwares.map((fw, idx) => (
                <option key={fw.id} value={fw.id} className="bg-[#12141a] text-zinc-100">
                  {idx + 1}/{firmwares.length} · {fw.label}
                </option>
              ))}
            </select>
            <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-[11px] text-zinc-500 font-mono tabular-nums truncate">
              {unicornMode && unicorn?.chip ? unicorn.chip : sim.profile.soc} · {sim.profile.sha1.slice(0, 8)} · {coding}
            </span>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0b0c0f] rounded-lg border border-white/[0.06] shrink-0">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'portrait', label: 'Portrait' },
                { id: 'landscape', label: 'Landscape' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrientationPref(opt.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                  orientationPref === opt.id
                    ? 'bg-[#21252e] text-white'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAIN CONTENT — adapts natively to Portrait vs Landscape */}
      {effectiveOrientation === 'portrait' ? (
        <div
          className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
            isSimulatedPortraitFrame
              ? 'max-w-[420px] w-full mx-auto my-2.5 rounded-2xl border border-white/[0.1] bg-[#0b0c0f]'
              : 'w-full'
          }`}
        >
          {/* Pinned TV Screen + Front Panel on top in Portrait */}
          <div className="p-2.5 sm:p-3 space-y-2 shrink-0">
            <TvViewport
              state={sim}
              unicornMode={unicornMode}
              unicorn={unicorn}
              signalOn={signalOn}
              useBg={useBg}
              onToggleUnicornMode={handleToggleUnicornMode}
              onRestartUnicorn={handleRestartUnicorn}
              onToggleSignal={handleToggleSignal}
              onToggleBg={handleToggleBg}
              onSetCaptureCompare={handleSetCaptureCompare}
              onClearInspectedVisual={() => handleInspectVisual(null)}
              switchToast={switchToast}
              isUploading={isUploading}
            />
            <SevenSegmentDisplay
              text={sim.panelText}
              digits={unicornMode && unicorn ? unicorn.panelDigits : null}
              panelDesc={unicorn?.panelDesc}
              panelKeys={unicorn?.panelKeys}
              chip={sim.profile.panel}
              pins={sim.profile.panelPins}
              compact
              onPressKey={handlePressKey}
              onPressPanelKey={handlePressPanelKey}
            />
          </div>

          {/* Scrollable lower thumb zone */}
          <main className="flex-1 min-h-0 overflow-y-auto thin-scroll px-2.5 sm:px-3 pb-3">
            {portraitTab === 'remote' ? (
              <RemoteControl
                layout="portrait"
                omittedKeys={sim.profile.omittedKeys}
                irCoding={coding}
                irProfileHex={sim.irProfileHex}
                lastKeyLabel={sim.lastKeyLabel}
                lastIrFrame={sim.lastIrFrame}
                onPressKey={handlePressKey}
              />
            ) : (
              <div className="h-full min-h-[300px]">
                <FirmwareSheet {...sheetProps} />
              </div>
            )}
          </main>

          {/* Compact Android Bottom Tab Bar */}
          <nav
            aria-label="Portrait navigation"
            className="grid grid-cols-4 border-t border-white/[0.07] bg-[#0e1014] shrink-0 safe-bottom"
          >
            {(
              [
                { id: 'remote', label: 'Remote', icon: Gamepad2, sheet: null },
                { id: 'firmware', label: 'Dumps', icon: HardDrive, sheet: 'firmware' as InspectorTab },
                { id: 'config', label: 'Hardware', icon: SlidersHorizontal, sheet: 'config' as InspectorTab },
                { id: 'uart', label: 'UART', icon: Terminal, sheet: 'uart' as InspectorTab },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = portraitTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPortraitTab(item.id);
                    if (item.sheet) setInspectorTab(item.sheet);
                  }}
                  className={`min-h-[50px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active ? 'text-blue-400' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        /* LANDSCAPE LAYOUT — full-viewport Android landscape & desktop split */
        <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto p-2 sm:p-3 lg:p-4 grid grid-cols-[1fr_252px] sm:grid-cols-[1fr_276px] lg:grid-cols-[1fr_300px] gap-2.5 sm:gap-3 lg:gap-4 overflow-hidden safe-bottom">
          {/* Left Stage: TV + Front Panel + (on tall desktop, docked Inspector) */}
          <div className="flex flex-col gap-2.5 min-w-0 min-h-0 overflow-hidden">
            <div className="flex flex-col gap-2 shrink-0 min-h-0">
              <div
                className={`w-full mx-auto ${
                  vp.isWideDesktop ? 'max-w-[780px]' : vp.isShortLandscape ? 'max-w-[540px]' : 'max-w-[820px]'
                }`}
              >
                <TvViewport
                  state={sim}
                  unicornMode={unicornMode}
                  unicorn={unicorn}
                  signalOn={signalOn}
                  useBg={useBg}
                  onToggleUnicornMode={handleToggleUnicornMode}
                  onRestartUnicorn={handleRestartUnicorn}
                  onToggleSignal={handleToggleSignal}
                  onToggleBg={handleToggleBg}
                  onSetCaptureCompare={handleSetCaptureCompare}
                  onClearInspectedVisual={() => handleInspectVisual(null)}
                  switchToast={switchToast}
                  isUploading={isUploading}
                  compact={vp.isShortLandscape}
                />
              </div>

              <div
                className={`w-full mx-auto flex items-center gap-2 ${
                  vp.isWideDesktop ? 'max-w-[780px]' : vp.isShortLandscape ? 'max-w-[540px]' : 'max-w-[820px]'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <SevenSegmentDisplay
                    text={sim.panelText}
                    digits={unicornMode && unicorn ? unicorn.panelDigits : null}
                    panelDesc={unicorn?.panelDesc}
                    panelKeys={unicorn?.panelKeys}
                    chip={sim.profile.panel}
                    pins={sim.profile.panelPins}
                    compact={vp.isShortLandscape}
                    onPressKey={handlePressKey}
                    onPressPanelKey={handlePressPanelKey}
                  />
                </div>
                {!vp.isWideDesktop && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorTab('firmware');
                        setDrawerOpen(true);
                      }}
                      className="hw-key min-h-[38px] px-3 rounded-lg text-xs font-medium text-zinc-200 whitespace-nowrap"
                    >
                      Tools
                    </button>
                    {vp.isShortLandscape && (
                      <button
                        type="button"
                        onClick={cycleOrientation}
                        aria-label="Switch orientation"
                        className="hw-key min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-200"
                      >
                        <Smartphone className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Docked firmware / chunks / hardware / USB / UART panel on desktop */}
            {vp.isWideDesktop && (
              <div className="flex-1 min-h-0">
                <FirmwareSheet {...sheetProps} />
              </div>
            )}
          </div>

          {/* Right Stage: Ergonomic landscape touch remote */}
          <aside className="h-full min-h-0">
            <RemoteControl
              layout="landscape"
              omittedKeys={sim.profile.omittedKeys}
              irCoding={coding}
              irProfileHex={sim.irProfileHex}
              lastKeyLabel={sim.lastKeyLabel}
              lastIrFrame={sim.lastIrFrame}
              onPressKey={handlePressKey}
            />
          </aside>
        </main>
      )}

      {/* Slide-over drawer for compact landscape mobile phones */}
      {drawerOpen && effectiveOrientation === 'landscape' && !vp.isWideDesktop && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
          <div className="w-full max-w-md h-full p-2.5 safe-bottom safe-top">
            <FirmwareSheet {...sheetProps} onClose={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
