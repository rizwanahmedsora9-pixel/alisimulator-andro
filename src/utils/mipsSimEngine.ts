import {
  COLOR_KEYS,
  ChipFamilyId,
  FirmwareProfile,
  HW102_DOCK_CATEGORIES,
  IrCoding,
  REMOTE_KEYS,
  SAMPLE_CHANNELS,
} from '../data/simulatorData';
import { buildIrFrameHex } from './absParser';

export type ScreenView =
  | 'booting'
  | 'standby'
  | 'corrupt'
  | 'dock'
  | 'submenu'
  | 'live_tv'
  | 'epg'
  | 'info'
  | 'custom_nec';

export interface VirtualUsbFile {
  id: string;
  name: string;
  size: number;
  addedAt: string;
}

export interface UartLine {
  id: number;
  ts: string;
  text: string;
  level: 'info' | 'ir' | 'warn' | 'err';
}

export interface MipsRegs {
  pc: string;
  sp: string;
  gp: string;
  ra: string;
  v0: string;
  a0: string;
  status: string;
  gmaCtrl: string;
}

export interface SimState {
  profile: FirmwareProfile;
  familyOverride: ChipFamilyId;
  irCodingOverride: IrCoding;
  otpSidecarEnabled: boolean;
  hw102GateFallback: boolean;
  gmaLayer0Preserve: boolean;
  screen: ScreenView;
  dockIndex: number;
  subIndex: number;
  channelIndex: number;
  volume: number;
  muted: boolean;
  showVolumeOsd: boolean;
  irProfileHex: string;
  gateCleared: boolean;
  gateValueHex: string;
  geOps: number;
  otpReads: number;
  irSentCount: number;
  queuedKeys: number;
  panelText: string;
  statusLine: string;
  lastKeyLabel: string;
  lastIrFrame: string;
  uart: UartLine[];
  usbFiles: VirtualUsbFile[];
  regs: MipsRegs;
  bootProgress: number;
  customNecMenuOpen: boolean;
  customNecCursor: number;
  digitBuffer: string;
  captureCompare: 'live' | 'before' | 'after';
  showVideoPlane: boolean;
  inspectedVisualId: string | null;
  colorBanner: string | null;
}

let uartSeq = 1;

export function makeUartLine(text: string, level: UartLine['level'] = 'info'): UartLine {
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  return { id: uartSeq++, ts, text, level };
}

export function effectiveFamily(state: Pick<SimState, 'profile' | 'familyOverride'>) {
  return state.familyOverride === 'Auto' ? state.profile.family : state.familyOverride;
}

export function effectiveIrCoding(
  state: Pick<SimState, 'profile' | 'irCodingOverride'>
): Exclude<IrCoding, 'auto'> {
  return state.irCodingOverride === 'auto' ? state.profile.irCoding : state.irCodingOverride;
}

export function createInitialSimState(profile: FirmwareProfile): SimState {
  const bootLogs: UartLine[] = [
    makeUartLine(`AliSim MIPS32-LE :: loading ${profile.file} (${profile.size.toLocaleString()} B)`),
    makeUartLine(`SHA-1: ${profile.sha1}`),
    makeUartLine(`Family: ${profile.family} (chip_id=${profile.chipId}, boot=${profile.family === 'C3503' ? '0x9FE00800' : '0xBFC00000'})`),
    makeUartLine(`NCRC bootloader 1.0.0 starting...`),
  ];

  const gateCleared = profile.isHw102Maincode ? true : true;

  if (profile.isCorruptMaincode) {
    bootLogs.push(makeUartLine(`chunk 0..3 verified (bootloader, HDCPKey, commondata)`));
    bootLogs.push(makeUartLine(`ERROR: chunk 4 at 0x022000 invalid ID 0xC651917D (next=0xC0D264B3)`, 'err'));
    bootLogs.push(makeUartLine(`Bootloader halted :: waiting for RS232 EROM upgrade`, 'err'));
  } else if (profile.isHw102Maincode) {
    bootLogs.push(makeUartLine(`LZMA unpack maincode 0x022000 -> 0x80000200 (9,773,336 B)`));
    bootLogs.push(makeUartLine(`OTP 0x1C0 sidecar loaded (${profile.otp1c0?.slice(0, 16)}...) · 36 reads`));
    bootLogs.push(makeUartLine(`Self-check gate ($gp+0x6E68) cleared natively by firmware`));
    bootLogs.push(makeUartLine(`GMA layer-0 enable bit 0 preserved -> 0x01000400 (7 GE ops)`));
    bootLogs.push(makeUartLine(`IR table 0x4040 awaiting first frame (ext00 coding)`));
  } else if (profile.isCustomNec) {
    bootLogs.push(makeUartLine(`LZMA unpack maincode 0x022000 -> 0x80000200 (AMS C99 v${profile.version})`));
    bootLogs.push(makeUartLine(`driver_ir.c: standard NEC addr=0x00 (~0xFF), 5 verified spec keys`));
    bootLogs.push(makeUartLine(`CH455 panel mailbox mapped at 0xB8070004`));
  } else {
    bootLogs.push(makeUartLine(`Unpacked ${profile.chunks.length} NCRC chunks -> jumping to 0x80000200`));
    bootLogs.push(makeUartLine(`Generic IR scanner active (${profile.irCoding})`));
  }

  return {
    profile,
    familyOverride: 'Auto',
    irCodingOverride: 'auto',
    otpSidecarEnabled: true,
    hw102GateFallback: false,
    gmaLayer0Preserve: true,
    screen: profile.isCorruptMaincode
      ? 'corrupt'
      : profile.isCustomNec
        ? 'custom_nec'
        : 'dock',
    dockIndex: 0,
    subIndex: 0,
    channelIndex: 0,
    volume: 65,
    muted: false,
    showVolumeOsd: false,
    irProfileHex: profile.isHw102Maincode ? '0xffffffff' : '0x00ff',
    gateCleared,
    gateValueHex: '00000000',
    geOps: profile.isCorruptMaincode ? 0 : 7,
    otpReads: profile.isHw102Maincode ? 36 : 4,
    irSentCount: 0,
    queuedKeys: 0,
    panelText: profile.isCorruptMaincode ? 'Err4' : profile.isCustomNec ? ' ON ' : 'MENU',
    statusLine: profile.isCorruptMaincode
      ? 'Boot halted: corrupt chunk 4 header at 0x022000'
      : profile.isHw102Maincode
        ? 'Bundled emulator-only OTP sidecar · send RIGHT to activate 0x4040'
        : profile.isCustomNec
          ? 'AMS C99 NEC firmware ready · 5 verified spec keys'
          : `Ready · ${profile.family} best-effort OSD`,
    lastKeyLabel: '—',
    lastIrFrame: '—',
    uart: bootLogs,
    usbFiles: [
      { id: 'usb1', name: 'HW102_backup_4M.abs', size: 4194304, addedAt: 'FAT32 root' },
      { id: 'usb2', name: 'softcam.key', size: 14208, addedAt: 'FAT32 root' },
      { id: 'usb3', name: 'telkom4_tp_list.udf', size: 65536, addedAt: 'FAT32 root' },
    ],
    regs: {
      pc: profile.isCorruptMaincode ? '0x9FE014A8' : '0x80214C80',
      sp: '0x83FFFC40',
      gp: '0x80908000',
      ra: '0x80214C54',
      v0: profile.isCorruptMaincode ? '0xFFFFFFFF' : '0x00000000',
      a0: profile.isHw102Maincode ? '0x8090D154' : '0xB8070004',
      status: '0x1000FC01',
      gmaCtrl: profile.isCorruptMaincode ? '0x00000000' : '0x01000400',
    },
    bootProgress: 100,
    customNecMenuOpen: true,
    customNecCursor: 0,
    digitBuffer: '',
    captureCompare: 'live',
    showVideoPlane: true,
    inspectedVisualId:
      profile.isUploaded && !profile.isHw102Maincode && profile.visuals.length > 0
        ? profile.visuals[0].id
        : null,
    colorBanner: null,
  };
}

export function stepSimKey(state: SimState, keyName: string): SimState {
  const coding = effectiveIrCoding(state);
  const keyDef = REMOTE_KEYS.find((k) => k.key === keyName);
  const colorDef = COLOR_KEYS.find((k) => k.key === keyName);
  const ext00Code = keyDef?.ext00Code ?? colorDef?.ext00Code ?? 0x4000;
  const necCmd = keyDef?.necCmd ?? colorDef?.necCmd ?? 0x00;
  const frameHex = buildIrFrameHex(coding, ext00Code, necCmd);

  const appendLog = (text: string, level: UartLine['level'] = 'info') =>
    [...state.uart.slice(-79), makeUartLine(text, level)];

  // Exit capture comparison automatically when pressing a key
  const base: SimState = {
    ...state,
    captureCompare: 'live',
    inspectedVisualId: null,
    colorBanner: null,
    showVolumeOsd: false,
    lastKeyLabel: keyName,
    lastIrFrame: frameHex,
    irSentCount: state.irSentCount + 1,
  };

  if (state.screen === 'corrupt') {
    return {
      ...base,
      statusLine: `Ignored ${keyName}: bootloader halted on corrupt chunk 4`,
      uart: appendLog(`IR RX ${keyName} (${frameHex}) ignored — CPU halted in EROM wait`, 'warn'),
    };
  }

  // Omitted keys on custom AMS C99 NEC firmware
  if (state.profile.omittedKeys?.includes(keyName)) {
    return {
      ...base,
      statusLine: `${keyName} is not mapped in firmware key table`,
      uart: appendLog(`IR RX ${keyName} -> unmapped in driver_ir.c (omitted)`, 'warn'),
    };
  }

  // POWER toggles standby
  if (keyName === 'POWER') {
    if (state.screen === 'standby') {
      return {
        ...base,
        screen: state.profile.isCustomNec ? 'custom_nec' : 'dock',
        panelText: state.profile.isCustomNec ? ' ON ' : 'MENU',
        statusLine: 'Woke receiver from standby',
        regs: { ...state.regs, pc: '0x80214C80', gmaCtrl: state.gmaLayer0Preserve ? '0x01000400' : '0x01000401' },
        uart: appendLog(`IR RX POWER (${frameHex}) -> resume from standby`, 'ir'),
      };
    }
    return {
      ...base,
      screen: 'standby',
      panelText: 'oFF ',
      statusLine: 'Standby mode (press POWER to wake)',
      regs: { ...state.regs, pc: '0x8001A010', gmaCtrl: '0x00000000' },
      uart: appendLog(`IR RX POWER (${frameHex}) -> entering standby (oFF)`, 'ir'),
    };
  }

  if (state.screen === 'standby') {
    return {
      ...base,
      statusLine: 'Receiver in standby — press POWER to wake',
      uart: appendLog(`IR RX ${keyName} (${frameHex}) ignored in standby`, 'warn'),
    };
  }

  // HW102 OTP Input Gate check (if user disabled sidecar AND fallback is off)
  if (state.profile.isHw102Maincode && !state.otpSidecarEnabled && !state.hw102GateFallback) {
    return {
      ...base,
      gateCleared: false,
      gateValueHex: '00000001',
      statusLine: `Blocked by HW102 OTP input gate ($gp+0x6E68 = 1)`,
      uart: appendLog(
        `IR RX ${keyName} (${frameHex}) dropped — OTP 0x1C0 mismatch blocks input gate`,
        'warn'
      ),
    };
  }

  // Wrong IR coding check on custom NEC firmware
  if (state.profile.isCustomNec && coding === 'ext00') {
    return {
      ...base,
      statusLine: `Rejected ${keyName}: ext00 coding fails driver_ir.c complement check (use NEC)`,
      uart: appendLog(`IR RX ${frameHex} rejected: ~addr complement check failed`, 'warn'),
    };
  }

  // Authentic HW102 two-step RIGHT activation (first key binds profile 0x4040 from 0xffffffff)
  if (state.profile.isHw102Maincode && state.irProfileHex === '0xffffffff') {
    if (keyName === 'RIGHT') {
      return {
        ...base,
        irProfileHex: '0x4040',
        statusLine: 'Active remote profile bound to 0x4040 (send RIGHT again to move menu)',
        regs: { ...state.regs, pc: '0x8024F110', v0: '0x00004040' },
        uart: appendLog(
          `IR RX RIGHT (${frameHex}) -> bound HW102 remote profile 0x4040 (diff=0, ge=${state.geOps})`,
          'ir'
        ),
      };
    }
    return {
      ...base,
      irProfileHex: '0x4040',
      statusLine: `Remote profile bound to 0x4040 via ${keyName} · press again to navigate`,
      regs: { ...state.regs, pc: '0x8024F110', v0: '0x00004040' },
      uart: appendLog(
        `IR RX ${keyName} (${frameHex}) -> initialized remote profile 0x4040`,
        'ir'
      ),
    };
  }

  // Custom AMS C99 NEC firmware mode
  if (state.profile.isCustomNec) {
    const itemsCount = 5;
    let cursor = state.customNecCursor;
    let open = state.customNecMenuOpen;
    let status = `NEC ${keyName} (${frameHex})`;
    if (keyName === 'MENU') {
      open = !open;
      status = open ? 'Opened AMS C99 main menu' : 'Closed menu to live banner';
    } else if (keyName === 'EXIT') {
      open = false;
      status = 'Exited menu';
    } else if (keyName === 'UP') {
      cursor = (cursor - 1 + itemsCount) % itemsCount;
      status = `Cursor -> item ${cursor + 1}`;
    } else if (keyName === 'DOWN') {
      cursor = (cursor + 1) % itemsCount;
      status = `Cursor -> item ${cursor + 1}`;
    } else if (keyName === 'OK') {
      status = `Confirmed menu item #${cursor + 1}`;
    }
    return {
      ...base,
      customNecMenuOpen: open,
      customNecCursor: cursor,
      geOps: state.geOps + 1,
      panelText: open ? `M-0${cursor + 1}` : `000${state.channelIndex + 1}`,
      statusLine: status,
      uart: appendLog(`NEC IR ${keyName} cmd=0x${necCmd.toString(16).padStart(2, '0')} frame=${frameHex}`, 'ir'),
    };
  }

  // Volume / Mute work globally
  if (keyName === 'VOL+' || keyName === 'VOL-') {
    const delta = keyName === 'VOL+' ? 5 : -5;
    const volume = Math.max(0, Math.min(100, state.volume + delta));
    return {
      ...base,
      volume,
      muted: false,
      showVolumeOsd: true,
      geOps: state.geOps + 1,
      statusLine: `Volume ${volume}%`,
      uart: appendLog(`IR RX ${keyName} (${frameHex}) -> audio DAC gain=${volume}%`, 'ir'),
    };
  }

  if (keyName === 'MUTE') {
    const muted = !state.muted;
    return {
      ...base,
      muted,
      showVolumeOsd: true,
      geOps: state.geOps + 1,
      statusLine: muted ? 'Audio muted' : `Audio unmuted (${state.volume}%)`,
      uart: appendLog(`IR RX MUTE (${frameHex}) -> mute=${muted ? 1 : 0}`, 'ir'),
    };
  }

  // Color keys feedback
  if (colorDef) {
    const actionMap: Record<string, string> = {
      RED: 'Audio / Sort mode toggled',
      GREEN: 'TP Scan / Quick Edit action',
      YELLOW: 'Move / Subtitle track shortcut',
      BLUE: 'Find / Fast filter shortcut',
    };
    return {
      ...base,
      colorBanner: `${colorDef.label}: ${actionMap[colorDef.key]}`,
      geOps: state.geOps + 1,
      statusLine: `${colorDef.label} key sent (${frameHex})`,
      uart: appendLog(`IR RX ${colorDef.label} (${frameHex}) -> ${actionMap[colorDef.key]}`, 'ir'),
    };
  }

  // Digit keys switch channel directly
  if (/^[0-9]$/.test(keyName)) {
    const n = parseInt(keyName, 10);
    if (n >= 1 && n <= SAMPLE_CHANNELS.length) {
      const ch = SAMPLE_CHANNELS[n - 1];
      return {
        ...base,
        screen: 'live_tv',
        channelIndex: n - 1,
        geOps: state.geOps + 2,
        panelText: String(ch.num).padStart(4, '0'),
        statusLine: `Tuned CH ${ch.num} · ${ch.name}`,
        uart: appendLog(`IR RX DIGIT_${n} (${frameHex}) -> tune ${ch.freq} (${ch.name})`, 'ir'),
      };
    }
    return {
      ...base,
      statusLine: `Channel ${n} empty (1–${SAMPLE_CHANNELS.length} available)`,
      uart: appendLog(`IR RX DIGIT_${n} (${frameHex}) -> no service`, 'ir'),
    };
  }

  // CH+ / CH- tune live TV
  if (keyName === 'CH+' || keyName === 'CH-' || keyName === 'PAGE+' || keyName === 'PAGE-') {
    const step = keyName === 'CH+' || keyName === 'PAGE+' ? 1 : -1;
    const channelIndex = (state.channelIndex + step + SAMPLE_CHANNELS.length) % SAMPLE_CHANNELS.length;
    const ch = SAMPLE_CHANNELS[channelIndex];
    return {
      ...base,
      screen: 'live_tv',
      channelIndex,
      geOps: state.geOps + 2,
      panelText: String(ch.num).padStart(4, '0'),
      statusLine: `CH ${ch.num} · ${ch.name} (${ch.freq})`,
      uart: appendLog(`IR RX ${keyName} (${frameHex}) -> M3031 lock ${ch.freq} Q=${ch.quality}%`, 'ir'),
    };
  }

  // MENU / EXIT / EPG / INFO shortcuts
  if (keyName === 'MENU') {
    return {
      ...base,
      screen: 'dock',
      geOps: state.geOps + 3,
      panelText: 'MENU',
      statusLine: `Main menu · ${HW102_DOCK_CATEGORIES[state.dockIndex].label}`,
      regs: { ...state.regs, pc: '0x80268420' },
      uart: appendLog(`IR RX MENU (${frameHex}) -> GMA redraw dock (ge=${state.geOps + 3})`, 'ir'),
    };
  }

  if (keyName === 'EPG') {
    return {
      ...base,
      screen: state.screen === 'epg' ? 'live_tv' : 'epg',
      geOps: state.geOps + 2,
      panelText: state.screen === 'epg' ? String(state.channelIndex + 1).padStart(4, '0') : 'EPG ',
      statusLine: state.screen === 'epg' ? 'Closed EPG' : 'Electronic Program Guide',
      uart: appendLog(`IR RX EPG (${frameHex}) -> toggle EIT schedule table`, 'ir'),
    };
  }

  if (keyName === 'INFO') {
    return {
      ...base,
      screen: state.screen === 'info' ? 'live_tv' : 'info',
      geOps: state.geOps + 1,
      statusLine: 'Signal & firmware info overlay',
      uart: appendLog(`IR RX INFO (${frameHex}) -> demod 0xB804C000 SNR poll`, 'ir'),
    };
  }

  if (keyName === 'EXIT') {
    if (state.screen === 'submenu') {
      return {
        ...base,
        screen: 'dock',
        geOps: state.geOps + 2,
        panelText: 'MENU',
        statusLine: `Returned to dock · ${HW102_DOCK_CATEGORIES[state.dockIndex].label}`,
        uart: appendLog(`IR RX EXIT (${frameHex}) -> back to dock menu`, 'ir'),
      };
    }
    const ch = SAMPLE_CHANNELS[state.channelIndex];
    return {
      ...base,
      screen: 'live_tv',
      geOps: state.geOps + 2,
      panelText: String(ch.num).padStart(4, '0'),
      statusLine: `Live TV · CH ${ch.num} ${ch.name}`,
      uart: appendLog(`IR RX EXIT (${frameHex}) -> live TV service ${ch.num}`, 'ir'),
    };
  }

  // Navigation inside Dock
  if (state.screen === 'dock') {
    if (keyName === 'RIGHT' || keyName === 'LEFT') {
      const step = keyName === 'RIGHT' ? 1 : -1;
      const dockIndex =
        (state.dockIndex + step + HW102_DOCK_CATEGORIES.length) % HW102_DOCK_CATEGORIES.length;
      const cat = HW102_DOCK_CATEGORIES[dockIndex];
      return {
        ...base,
        dockIndex,
        subIndex: 0,
        geOps: state.geOps + 3,
        panelText: 'MENU',
        statusLine: `Selected ${cat.label} (${cat.subtitle})`,
        regs: { ...state.regs, pc: '0x8026A8C4', a0: `0x0000000${dockIndex}` },
        uart: appendLog(
          `IR RX ${keyName} (${frameHex}) -> dock[${dockIndex}] "${cat.label}" (ge=${state.geOps + 3})`,
          'ir'
        ),
      };
    }
    if (keyName === 'OK' || keyName === 'DOWN' || keyName === 'UP') {
      const cat = HW102_DOCK_CATEGORIES[state.dockIndex];
      return {
        ...base,
        screen: 'submenu',
        subIndex: 0,
        geOps: state.geOps + 3,
        panelText: `M-0${state.dockIndex + 1}`,
        statusLine: `Opened ${cat.label}`,
        regs: { ...state.regs, pc: '0x80281100' },
        uart: appendLog(`IR RX ${keyName} (${frameHex}) -> open submenu "${cat.label}"`, 'ir'),
      };
    }
  }

  // Navigation inside Submenu
  if (state.screen === 'submenu') {
    const cat = HW102_DOCK_CATEGORIES[state.dockIndex];
    const count = cat.id === 'usb' ? Math.max(cat.items.length, state.usbFiles.length) : cat.items.length;
    if (keyName === 'DOWN' || keyName === 'UP') {
      const step = keyName === 'DOWN' ? 1 : -1;
      const subIndex = (state.subIndex + step + count) % count;
      return {
        ...base,
        subIndex,
        geOps: state.geOps + 1,
        statusLine: `${cat.label} · item ${subIndex + 1}/${count}`,
        uart: appendLog(`IR RX ${keyName} (${frameHex}) -> ${cat.id}[${subIndex}]`, 'ir'),
      };
    }
    if (keyName === 'OK') {
      if (cat.id === 'channel' && state.subIndex === 0) {
        const ch = SAMPLE_CHANNELS[state.channelIndex];
        return {
          ...base,
          screen: 'live_tv',
          panelText: String(ch.num).padStart(4, '0'),
          geOps: state.geOps + 2,
          statusLine: `Switched to CH ${ch.num} · ${ch.name}`,
          uart: appendLog(`IR RX OK (${frameHex}) -> open live TV service`, 'ir'),
        };
      }
      const item = cat.items[state.subIndex % cat.items.length];
      return {
        ...base,
        geOps: state.geOps + 1,
        statusLine: `${item.title}: ${item.value}`,
        uart: appendLog(`IR RX OK (${frameHex}) -> activate "${item.title}"`, 'ir'),
      };
    }
    if (keyName === 'LEFT' || keyName === 'RIGHT') {
      const step = keyName === 'RIGHT' ? 1 : -1;
      const dockIndex =
        (state.dockIndex + step + HW102_DOCK_CATEGORIES.length) % HW102_DOCK_CATEGORIES.length;
      return {
        ...base,
        dockIndex,
        subIndex: 0,
        geOps: state.geOps + 2,
        panelText: `M-0${dockIndex + 1}`,
        statusLine: `Switched to ${HW102_DOCK_CATEGORIES[dockIndex].label}`,
        uart: appendLog(`IR RX ${keyName} (${frameHex}) -> submenu "${HW102_DOCK_CATEGORIES[dockIndex].label}"`, 'ir'),
      };
    }
  }

  // Navigation on Live TV / EPG
  if (state.screen === 'live_tv' || state.screen === 'epg' || state.screen === 'info') {
    if (keyName === 'UP' || keyName === 'DOWN') {
      const step = keyName === 'UP' ? 1 : -1;
      const channelIndex = (state.channelIndex + step + SAMPLE_CHANNELS.length) % SAMPLE_CHANNELS.length;
      const ch = SAMPLE_CHANNELS[channelIndex];
      return {
        ...base,
        channelIndex,
        geOps: state.geOps + 1,
        panelText: String(ch.num).padStart(4, '0'),
        statusLine: `CH ${ch.num} · ${ch.name}`,
        uart: appendLog(`IR RX ${keyName} (${frameHex}) -> select CH ${ch.num}`, 'ir'),
      };
    }
    if (keyName === 'OK') {
      return {
        ...base,
        screen: state.screen === 'epg' ? 'live_tv' : 'info',
        geOps: state.geOps + 1,
        statusLine: `CH ${SAMPLE_CHANNELS[state.channelIndex].num} · ${SAMPLE_CHANNELS[state.channelIndex].name}`,
        uart: appendLog(`IR RX OK (${frameHex}) -> banner refresh`, 'ir'),
      };
    }
    if (keyName === 'LEFT' || keyName === 'RIGHT') {
      const delta = keyName === 'RIGHT' ? 5 : -5;
      const volume = Math.max(0, Math.min(100, state.volume + delta));
      return {
        ...base,
        volume,
        muted: false,
        showVolumeOsd: true,
        geOps: state.geOps + 1,
        statusLine: `Volume ${volume}%`,
        uart: appendLog(`IR RX ${keyName} (${frameHex}) -> volume=${volume}%`, 'ir'),
      };
    }
  }

  return {
    ...base,
    statusLine: `Sent ${keyName} (${coding} ${frameHex})`,
    uart: appendLog(`IR RX ${keyName} (${frameHex})`, 'ir'),
  };
}
