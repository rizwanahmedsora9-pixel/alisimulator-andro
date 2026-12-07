import {
  AbsChunk,
  ChipFamilyId,
  FirmwareProfile,
  HW102_MAINCODE_SHA256,
  HW102_REPO_DUMP_SHA1,
  HW102_SHA1,
  IrCoding,
} from '../data/simulatorData';

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    const c = bytes[start + i];
    if (c === 0) break;
    out += c >= 32 && c < 127 ? String.fromCharCode(c) : '·';
  }
  return out.trim();
}

export function formatHex32(val: number): string {
  return '0x' + (val >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function buildIrFrameHex(
  coding: Exclude<IrCoding, 'auto'>,
  ext00Code: number,
  necCmd: number
): string {
  if (coding === 'nec') {
    const inv = (~necCmd) & 0xff;
    const frame = ((inv << 24) | (necCmd << 16) | (0xff << 8) | 0x00) >>> 0;
    return formatHex32(frame);
  }
  const hi = (ext00Code >> 8) & 0xff;
  const lo = ext00Code & 0xff;
  const invLo = (~lo) & 0xff;
  const frame = ((invLo << 24) | (lo << 16) | (hi << 8) | 0x00) >>> 0;
  return formatHex32(frame);
}

export function detectChipFamily(bytes: Uint8Array): Exclude<ChipFamilyId, 'Auto'> {
  if (bytes.length < 0x100) return 'M3801';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const firstId = view.getUint32(0, false);

  // Check common ALi NCRC chunk headers & magic words
  if (firstId === 0x23010010) {
    // Scan first 128 KB for C3503 / C3505 / M3821 markers
    const limit = Math.min(bytes.length - 4, 0x20000);
    for (let i = 0; i < limit; i += 4) {
      const w = view.getUint32(i, true);
      if ((w & 0xffff0000) === 0x35050000) return 'C3505';
      if ((w & 0xffff0000) === 0x38210000) return 'M3821';
    }
    return 'C3503';
  }
  if (firstId === 0x22010010 || firstId === 0x00ff0100) return 'M3602';
  if (firstId === 0x21010010) return 'M3503';
  if (firstId === 0x00000000 && bytes.length <= 0x200000) return 'M3329';
  return 'M3801';
}

export function parseNcrcChunks(bytes: Uint8Array): { chunks: AbsChunk[]; hasCorrupt: boolean } {
  const chunks: AbsChunk[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;
  let hasCorrupt = false;

  for (let i = 0; i < 32; i++) {
    if (off + 128 > bytes.length) break;
    const cid = view.getUint32(off, false);
    const clen = view.getUint32(off + 4, false);
    const coff = view.getUint32(off + 8, false);
    const crc = view.getUint32(off + 12, false);

    if (cid === 0 || cid === 0xffffffff) break;

    const name = readAscii(bytes, off + 16, 16) || '<unnamed>';
    const version = readAscii(bytes, off + 32, 16) || '—';
    const date = readAscii(bytes, off + 48, 16) || '—';

    const corrupt =
      coff > bytes.length ||
      clen > bytes.length ||
      (coff !== 0 && off + coff > bytes.length);

    chunks.push({
      index: i,
      offset: off,
      idHex: formatHex32(cid),
      length: clen,
      nextOffset: coff,
      crcHex: formatHex32(crc),
      name: corrupt ? '<invalid>' : name,
      version: corrupt ? 'corrupt' : version,
      date: corrupt ? 'unknown' : date,
      corrupt,
    });

    if (corrupt) {
      hasCorrupt = true;
      break;
    }
    if (coff === 0) break;
    off += coff;
  }

  return { chunks, hasCorrupt };
}

let uploadCounter = 1;

export async function parseUploadedFirmware(
  file: File,
  signal?: AbortSignal
): Promise<FirmwareProfile> {
  const buffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const bytes = new Uint8Array(buffer);

  const [sha1Buf, sha256Buf] = await Promise.all([
    crypto.subtle.digest('SHA-1', buffer),
    crypto.subtle.digest('SHA-256', buffer),
  ]);
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const sha1 = toHex(sha1Buf);
  const sha256 = toHex(sha256Buf);
  const family = detectChipFamily(bytes);
  const { chunks, hasCorrupt } = parseNcrcChunks(bytes);

  const isKnownHw102 = sha1 === HW102_SHA1 || sha1 === HW102_REPO_DUMP_SHA1;
  const isCustomNec =
    file.name.toLowerCase().includes('firmware') ||
    file.name.toLowerCase().includes('ali_m3510c_fw') ||
    file.name.toLowerCase().includes('repacked');

  const mainChunk = chunks.find((c) => c.name.toLowerCase().includes('maincode'));
  const blChunk = chunks[0];

  let visuals: FirmwareProfile['visuals'] = [];
  let sysDataLabel: string | undefined;
  let satellites: string[] = [];
  let channels: string[] = [];

  const timeoutCtrl = new AbortController();
  const timer = window.setTimeout(() => timeoutCtrl.abort(), 60000);
  const onOuterAbort = () => timeoutCtrl.abort();
  signal?.addEventListener('abort', onOuterAbort, { once: true });

  try {
    const resp = await fetch('/api/extract-abs-visuals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buffer,
      signal: timeoutCtrl.signal,
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        visuals?: FirmwareProfile['visuals'];
        sysDataLabel?: string | null;
        satellites?: string[];
        channels?: string[];
      };
      if (Array.isArray(data.visuals)) visuals = data.visuals;
      if (data.sysDataLabel) sysDataLabel = data.sysDataLabel;
      if (Array.isArray(data.satellites)) satellites = data.satellites;
      if (Array.isArray(data.channels)) channels = data.channels;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    // Fallback gracefully on timeout or unreachable extraction route
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onOuterAbort);
  }

  return {
    id: `upload_${Date.now()}_${uploadCounter++}`,
    file: file.name,
    label: file.name,
    brand: isKnownHw102
      ? 'Verified HW102 SHA-1 match'
      : sysDataLabel
        ? sysDataLabel
        : 'User uploaded image',
    model: isKnownHw102
      ? 'HW102 / build 5079 maincode'
      : mainChunk
        ? `${family} (${mainChunk.version})`
        : `${family} binary image`,
    type: 'Local ABS / BIN firmware',
    soc: family === 'C3503' ? 'ALi C3503C' : `ALi ${family}`,
    family,
    chipId: family === 'M3801' ? '0x3811' : `0x${family.slice(1)}`,
    demod: family === 'C3503' ? 'Internal DVB-S2 (0xB804C000)' : 'Family default demod',
    tuner: isKnownHw102 ? 'ALi M3031 (I2C 0x20)' : 'Auto-probed I2C tuner',
    flash: `${(bytes.length / (1024 * 1024)).toFixed(2)} MiB (${bytes.length.toLocaleString()} B)`,
    panel: isCustomNec ? 'CH455' : 'TM1650',
    panelPins: isCustomNec ? 'MMIO mailbox 0xB8070004' : 'SCL GPIO 31 · SDA GPIO 9',
    irCoding: isCustomNec ? 'nec' : 'ext00',
    otp1c0: isKnownHw102 ? '15e857a6be62471248a852a3e886b8ed' : undefined,
    otp210: isKnownHw102 ? '00005000' : undefined,
    version: mainChunk?.version ?? blChunk?.version ?? 'unknown',
    date: mainChunk?.date ?? blChunk?.date ?? 'unknown',
    size: bytes.length,
    sha1,
    sha256,
    maincodeSha256: isKnownHw102 ? HW102_MAINCODE_SHA256 : undefined,
    layout:
      chunks.length > 0
        ? `NCRC container (${chunks.length} chunk${chunks.length === 1 ? '' : 's'})`
        : 'Raw flat binary (no NCRC chunk header at 0x0)',
    sysDataLabel,
    isHw102Maincode: isKnownHw102,
    isCustomNec,
    isCorruptMaincode: hasCorrupt,
    boots: !hasCorrupt,
    omittedKeys: isCustomNec ? ['TVRADIO', 'RECALL', 'PAGE+', 'PAGE-', 'SUBTITLE'] : undefined,
    note: isKnownHw102
      ? 'Exact HW102 SHA-1 matched! Click "Real CPU" to execute live MIPS32-LE Unicorn opcodes and render original firmware submenus.'
      : visuals.length > 0
        ? `Decoded ${visuals.length} visual asset(s), ${satellites.length} satellites, and ${channels.length} channels. Click "Real CPU" to boot in live Unicorn MIPS32-LE.`
        : hasCorrupt
          ? 'Chunk parser flagged an out-of-bounds header offset.'
          : 'Parsed binary chunks. Click "Real CPU" to attempt live Unicorn MIPS32-LE boot.',
    chunks,
    visuals,
    satellites: satellites.length ? satellites : undefined,
    channels: channels.length ? channels : undefined,
    isUploaded: true,
  };
}
