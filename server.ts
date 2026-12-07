import express from 'express';
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALISIM_SRC_DIR = '/tmp/alisim-extracted/alisim portable 3/src';
const ALISIM_DUMPS_DIR = '/tmp/alisim-extracted/alisim portable 3/dumps';
const ALISIM_PY_SITE = '/tmp/alisim-py';
const UPLOADS_DIR = '/tmp/alisim-uploads';
const LIVE_FRAME_PATH = '/tmp/alisim_live_frame.png';
const WORKER_SCRIPT = path.join(__dirname, 'scripts', 'unicorn_worker.py');
const SETUP_SCRIPT = path.join(__dirname, 'scripts', 'setup_unicorn.sh');

const BUNDLED_DUMP_FILES: Record<string, string> = {
  dump202611220911: path.join(ALISIM_DUMPS_DIR, 'dump202611220911.abs'),
  hw102_5079: path.join(ALISIM_DUMPS_DIR, 'HW102.02.999-V-5079-By-www.receiveroption.com.abs'),
  dump202611220912new: path.join(ALISIM_DUMPS_DIR, 'dump202611220912new.abs'),
};

interface ExtractedVisual {
  id: string;
  name: string;
  format: 'MPEG-2 I-frame' | 'JPEG';
  offsetHex: string;
  width: number;
  height: number;
  byteLength: number;
  dataUrl: string;
  md5: string;
}

interface ExtractedMeta {
  visuals: ExtractedVisual[];
  sysDataLabel: string | null;
  satellites: string[];
  channels: string[];
  sha1: string;
  canRunUnicorn: boolean;
}

function readAscii(buf: Buffer, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const c = buf[start + i];
    if (c === 0) break;
    out += c >= 32 && c < 127 ? String.fromCharCode(c) : '';
  }
  return out.trim();
}

function extractUtf16BeNames(buf: Buffer, limit: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let cur = '';
  for (let i = 0; i + 1 < buf.length; i += 2) {
    const hi = buf[i];
    const lo = buf[i + 1];
    const isValid =
      hi === 0 &&
      ((lo >= 0x41 && lo <= 0x5a) ||
        (lo >= 0x61 && lo <= 0x7a) ||
        (lo >= 0x30 && lo <= 0x39) ||
        lo === 0x20 ||
        lo === 0x2d ||
        lo === 0x2f ||
        lo === 0x2e ||
        lo === 0x2b);
    if (isValid) {
      cur += String.fromCharCode(lo);
    } else {
      const trimmed = cur.trim();
      if (
        trimmed.length >= 3 &&
        trimmed.length <= 26 &&
        /[A-Za-z]{2}/.test(trimmed) &&
        !trimmed.toLowerCase().includes('no name') &&
        !seen.has(trimmed)
      ) {
        seen.add(trimmed);
        out.push(trimmed);
        if (out.length >= limit) break;
      }
      cur = '';
    }
  }
  return out;
}

async function decodeMpeg2ToJpegDataUrl(slice: Buffer): Promise<string | null> {
  const token = crypto.randomBytes(8).toString('hex');
  const inPath = path.join(os.tmpdir(), `alisim_in_${token}.m2v`);
  const outPath = path.join(os.tmpdir(), `alisim_out_${token}.jpg`);
  try {
    await fs.promises.writeFile(inPath, slice);
    await execFileAsync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', inPath, '-frames:v', '1', '-q:v', '4', outPath],
      { timeout: 6000 }
    );
    const jpg = await fs.promises.readFile(outPath);
    if (jpg.length < 256) return null;
    return `data:image/jpeg;base64,${jpg.toString('base64')}`;
  } catch {
    return null;
  } finally {
    fs.promises.unlink(inPath).catch(() => {});
    fs.promises.unlink(outPath).catch(() => {});
  }
}

async function extractVisualsFromAbs(buf: Buffer, sha1: string): Promise<ExtractedMeta> {
  const visuals: ExtractedVisual[] = [];
  const seenMd5 = new Set<string>();
  const seenOffsets = new Set<number>();
  let sysDataLabel: string | null = null;
  let satellites: string[] = [];
  let channels: string[] = [];

  // Save uploaded binary so Real Unicorn CPU mode can boot it directly by sha1
  try {
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    const target = path.join(UPLOADS_DIR, `${sha1}.abs`);
    if (!fs.existsSync(target)) {
      const entries = (await fs.promises.readdir(UPLOADS_DIR)).filter((f) => f.endsWith('.abs'));
      if (entries.length >= 16) {
        const stats = await Promise.all(
          entries.map(async (f) => ({
            f,
            mtime: (await fs.promises.stat(path.join(UPLOADS_DIR, f)).catch(() => null))?.mtimeMs ?? 0,
          }))
        );
        stats.sort((a, b) => a.mtime - b.mtime);
        const oldest = stats[0]?.f;
        if (oldest) {
          await fs.promises.unlink(path.join(UPLOADS_DIR, oldest)).catch(() => {});
          await fs.promises
            .unlink(path.join(UPLOADS_DIR, oldest.replace(/\.abs$/, '_bg.jpg')))
            .catch(() => {});
        }
      }
      await fs.promises.writeFile(target, buf);
    }
  } catch {
    // Non-fatal if temp upload cache write fails
  }

  let off = 0;
  for (let i = 0; i < 32 && off + 128 <= buf.length; i++) {
    const cid = buf.readUInt32BE(off);
    const clen = buf.readUInt32BE(off + 4);
    const coff = buf.readUInt32BE(off + 8);
    if (cid === 0 || cid === 0xffffffff) break;
    if (coff > buf.length || clen > buf.length || (coff !== 0 && off + coff > buf.length)) {
      break;
    }

    const name = readAscii(buf, off + 16, 16) || `chunk_${i}`;
    const lower = name.toLowerCase();
    const payloadStart = off + 128;
    const payloadEnd = Math.min(buf.length, payloadStart + clen);

    if (lower === 'sys data' && clen >= 4) {
      const label = readAscii(buf, payloadStart, Math.min(32, clen));
      if (label.length >= 2) sysDataLabel = label;
    } else if (lower === 'defaultdb' && clen >= 64) {
      satellites = extractUtf16BeNames(buf.subarray(payloadStart, payloadEnd), 24);
    } else if (lower === 'userdb' && clen >= 64) {
      channels = extractUtf16BeNames(buf.subarray(payloadStart, payloadEnd), 32);
    }

    if (clen >= 64 && payloadEnd <= buf.length) {
      const b0 = buf[payloadStart];
      const b1 = buf[payloadStart + 1];
      const b2 = buf[payloadStart + 2];
      const b3 = buf[payloadStart + 3];

      if (b0 === 0x00 && b1 === 0x00 && b2 === 0x01 && b3 === 0xb3 && payloadStart + 7 < payloadEnd) {
        const w = (buf[payloadStart + 4] << 4) | (buf[payloadStart + 5] >> 4);
        const h = ((buf[payloadStart + 5] & 0x0f) << 8) | buf[payloadStart + 6];
        if (w >= 160 && w <= 1920 && h >= 120 && h <= 1080) {
          const slice = buf.subarray(payloadStart, payloadEnd);
          const md5 = crypto.createHash('md5').update(slice).digest('hex').slice(0, 12);
          seenOffsets.add(payloadStart);
          const existing = visuals.find((v) => v.md5 === md5);
          if (existing) {
            visuals.push({
              ...existing,
              id: `vis_${payloadStart.toString(16)}`,
              name,
              offsetHex: `0x${payloadStart.toString(16).toUpperCase().padStart(6, '0')}`,
            });
          } else if (visuals.length < 6) {
            const dataUrl = await decodeMpeg2ToJpegDataUrl(slice);
            if (dataUrl) {
              seenMd5.add(md5);
              visuals.push({
                id: `vis_${payloadStart.toString(16)}`,
                name,
                format: 'MPEG-2 I-frame',
                offsetHex: `0x${payloadStart.toString(16).toUpperCase().padStart(6, '0')}`,
                width: w,
                height: h,
                byteLength: slice.length,
                dataUrl,
                md5,
              });
            }
          }
        }
      }

      if (b0 === 0xff && b1 === 0xd8 && b2 === 0xff && visuals.length < 6) {
        const slice = buf.subarray(payloadStart, payloadEnd);
        const md5 = crypto.createHash('md5').update(slice).digest('hex').slice(0, 12);
        if (!seenMd5.has(md5)) {
          seenMd5.add(md5);
          seenOffsets.add(payloadStart);
          visuals.push({
            id: `vis_${payloadStart.toString(16)}`,
            name,
            format: 'JPEG',
            offsetHex: `0x${payloadStart.toString(16).toUpperCase().padStart(6, '0')}`,
            width: 0,
            height: 0,
            byteLength: slice.length,
            dataUrl: `data:image/jpeg;base64,${slice.toString('base64')}`,
            md5,
          });
        }
      }
    }

    if (coff === 0) break;
    off += coff;
  }

  if (visuals.length === 0) {
    const seqSig = Buffer.from([0x00, 0x00, 0x01, 0xb3]);
    const endSig = Buffer.from([0x00, 0x00, 0x01, 0xb7]);
    let pos = 0;
    while (pos < buf.length - 16 && visuals.length < 4) {
      const idx = buf.indexOf(seqSig, pos);
      if (idx === -1) break;
      pos = idx + 4;
      if (seenOffsets.has(idx) || idx + 8 >= buf.length) continue;

      const w = (buf[idx + 4] << 4) | (buf[idx + 5] >> 4);
      const h = ((buf[idx + 5] & 0x0f) << 8) | buf[idx + 6];
      const fpsCode = buf[idx + 7] & 0x0f;
      if (w >= 320 && w <= 1920 && h >= 200 && h <= 1080 && fpsCode >= 1 && fpsCode <= 8) {
        const maxEnd = Math.min(buf.length, idx + 256 * 1024);
        const endIdx = buf.indexOf(endSig, idx + 8);
        const sliceEnd =
          endIdx !== -1 && endIdx < maxEnd ? endIdx + 4 : Math.min(buf.length, idx + 96 * 1024);
        const slice = buf.subarray(idx, sliceEnd);
        const md5 = crypto.createHash('md5').update(slice).digest('hex').slice(0, 12);
        if (seenMd5.has(md5)) continue;
        const dataUrl = await decodeMpeg2ToJpegDataUrl(slice);
        if (dataUrl) {
          seenMd5.add(md5);
          seenOffsets.add(idx);
          visuals.push({
            id: `raw_${idx.toString(16)}`,
            name: `Embedded MPEG-2 @ 0x${idx.toString(16).toUpperCase()}`,
            format: 'MPEG-2 I-frame',
            offsetHex: `0x${idx.toString(16).toUpperCase().padStart(6, '0')}`,
            width: w,
            height: h,
            byteLength: slice.length,
            dataUrl,
            md5,
          });
        }
      }
    }
  }

  const primaryBg = visuals.find((v) => v.format === 'MPEG-2 I-frame' || v.format === 'JPEG');
  if (primaryBg && primaryBg.dataUrl.startsWith('data:image/jpeg;base64,')) {
    try {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const b64 = primaryBg.dataUrl.slice('data:image/jpeg;base64,'.length);
      fs.writeFileSync(path.join(UPLOADS_DIR, `${sha1}_bg.jpg`), Buffer.from(b64, 'base64'));
    } catch {
      // Optional background file
    }
  }

  return {
    visuals,
    sysDataLabel,
    satellites,
    channels,
    sha1,
    canRunUnicorn: isUnicornAvailable(),
  };
}

function isUnicornAvailable(): boolean {
  return (
    fs.existsSync(WORKER_SCRIPT) &&
    fs.existsSync(ALISIM_SRC_DIR) &&
    fs.existsSync(path.join(ALISIM_PY_SITE, 'unicorn'))
  );
}

/* Persistent single-session Python Unicorn MIPS32-LE worker manager */
interface UnicornPanelKey {
  label: string;
  code: number;
}

interface UnicornSessionState {
  available: boolean;
  state: 'stopped' | 'booting' | 'ready' | 'running' | 'halted' | 'error';
  message: string;
  file: string;
  sha1: string;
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

const DEFAULT_HW102_BG = path.join(__dirname, 'src', 'assets', 'images', 'hw102_menubg.jpg');

function resolveBgPath(dumpId: string, sha1: string): string {
  if (/^[0-9a-f]{40}$/i.test(sha1)) {
    const uploadedBg = path.join(UPLOADS_DIR, `${sha1.toLowerCase()}_bg.jpg`);
    if (fs.existsSync(uploadedBg)) return uploadedBg;
  }
  if (
    (dumpId === 'dump202611220911' ||
      dumpId === 'hw102_5079' ||
      dumpId === 'dump202611220912new') &&
    fs.existsSync(DEFAULT_HW102_BG)
  ) {
    return DEFAULT_HW102_BG;
  }
  return '';
}

let workerProc: ChildProcessWithoutNullStreams | null = null;
const unicornState: UnicornSessionState = {
  available: isUnicornAvailable(),
  state: 'stopped',
  message: 'Unicorn idle',
  file: '',
  sha1: '',
  chip: '',
  vtime: 0,
  geOps: 0,
  otpReads: 0,
  pc: '0x00000000',
  gp: '0x00000000',
  irProfile: '0xffffffff',
  gate: '00000000',
  panelText: '    ',
  panelDigits: [0, 0, 0, 0],
  panelDesc: '',
  panelKeys: [],
  signalOn: false,
  useBg: false,
  frameSeq: 0,
  queuedKeys: 0,
  uart: [],
};

function stopWorker() {
  if (workerProc) {
    try {
      workerProc.kill('SIGKILL');
    } catch {
      // Ignore
    }
    workerProc = null;
  }
  unicornState.state = 'stopped';
  unicornState.message = 'Unicorn stopped';
  unicornState.queuedKeys = 0;
}

function ensureWorker(): ChildProcessWithoutNullStreams {
  if (workerProc && !workerProc.killed && workerProc.exitCode === null) {
    return workerProc;
  }
  const proc = spawn('python3', [WORKER_SCRIPT], {
    env: {
      ...process.env,
      ALISIM_PY_SITE,
      ALISIM_SRC_DIR,
      ALISIM_FRAME_PATH: LIVE_FRAME_PATH,
      PYTHONUNBUFFERED: '1',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  workerProc = proc;

  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    try {
      const msg = JSON.parse(line);
      if (msg.type === 'status') {
        unicornState.state = msg.state ?? unicornState.state;
        unicornState.message = msg.message ?? unicornState.message;
        if (typeof msg.file === 'string') unicornState.file = msg.file;
        if (typeof msg.chip === 'string') unicornState.chip = msg.chip;
        if (typeof msg.vtime === 'number') unicornState.vtime = msg.vtime;
        if (typeof msg.geOps === 'number') unicornState.geOps = msg.geOps;
        if (typeof msg.otpReads === 'number') unicornState.otpReads = msg.otpReads;
        if (typeof msg.pc === 'string') unicornState.pc = msg.pc;
        if (typeof msg.gp === 'string') unicornState.gp = msg.gp;
        if (typeof msg.irProfile === 'string') unicornState.irProfile = msg.irProfile;
        if (typeof msg.gate === 'string') unicornState.gate = msg.gate;
        if (typeof msg.panelText === 'string') unicornState.panelText = msg.panelText;
        if (Array.isArray(msg.panelDigits) && msg.panelDigits.length === 4) {
          unicornState.panelDigits = [
            Number(msg.panelDigits[0]) & 0xff,
            Number(msg.panelDigits[1]) & 0xff,
            Number(msg.panelDigits[2]) & 0xff,
            Number(msg.panelDigits[3]) & 0xff,
          ];
        }
        if (typeof msg.panelDesc === 'string') unicornState.panelDesc = msg.panelDesc;
        if (Array.isArray(msg.panelKeys)) unicornState.panelKeys = msg.panelKeys;
        if (typeof msg.signalOn === 'boolean') unicornState.signalOn = msg.signalOn;
        if (typeof msg.useBg === 'boolean') unicornState.useBg = msg.useBg;
        if (typeof msg.frameSeq === 'number') unicornState.frameSeq = msg.frameSeq;
        if (typeof msg.queuedKeys === 'number') unicornState.queuedKeys = msg.queuedKeys;
      } else if (msg.type === 'uart' && typeof msg.text === 'string') {
        unicornState.uart = [...unicornState.uart.slice(-99), msg.text];
      } else if (msg.type === 'error' && typeof msg.message === 'string') {
        unicornState.state = 'error';
        unicornState.message = msg.message;
      }
    } catch {
      // Ignore non-JSON lines
    }
  });

  proc.stderr.on('data', (chunk: Buffer) => {
    const txt = chunk.toString('utf8').trim();
    if (txt) {
      unicornState.uart = [...unicornState.uart.slice(-99), `[stderr] ${txt.slice(0, 200)}`];
    }
  });

  proc.on('exit', () => {
    if (workerProc === proc) {
      workerProc = null;
      if (unicornState.state === 'booting' || unicornState.state === 'running') {
        unicornState.state = 'stopped';
        unicornState.message = 'Unicorn worker exited';
      }
    }
  });

  return proc;
}

function sendWorkerCmd(cmd: Record<string, unknown>) {
  const proc = ensureWorker();
  proc.stdin.write(JSON.stringify(cmd) + '\n');
}

const visualCache = new Map<string, ExtractedMeta>();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.post(
    '/api/extract-abs-visuals',
    express.raw({ type: ['application/octet-stream', 'application/*'], limit: '32mb' }),
    async (req, res) => {
      const started = performance.now();
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length < 64) {
          res.status(400).json({ error: 'Expected raw firmware binary payload.' });
          return;
        }
        const sha1 = crypto.createHash('sha1').update(body).digest('hex');
        const cached = visualCache.get(sha1);
        if (cached) {
          // Ensure binary still exists on disk for Unicorn even on metadata cache hit
          const target = path.join(UPLOADS_DIR, `${sha1}.abs`);
          if (!fs.existsSync(target)) {
            await fs.promises.mkdir(UPLOADS_DIR, { recursive: true }).catch(() => {});
            await fs.promises.writeFile(target, body).catch(() => {});
          }
          res.json({
            ...cached,
            cached: true,
            extractMs: Math.round((performance.now() - started) * 10) / 10,
          });
          return;
        }

        const result = await extractVisualsFromAbs(body, sha1);
        if (visualCache.size >= 16) {
          const oldestKey = visualCache.keys().next().value;
          if (oldestKey) visualCache.delete(oldestKey);
        }
        visualCache.set(sha1, result);

        res.json({
          ...result,
          cached: false,
          extractMs: Math.round((performance.now() - started) * 10) / 10,
        });
      } catch {
        res.status(500).json({ error: 'Failed to decode firmware visuals.' });
      }
    }
  );

  app.use('/api/unicorn', express.json({ limit: '64kb' }));

  app.get('/api/unicorn/status', (_req, res) => {
    unicornState.available = isUnicornAvailable();
    res.json(unicornState);
  });

  let setupProc: ChildProcessWithoutNullStreams | null = null;
  let pendingStartReq: {
    dumpId: string;
    sha1: string;
    chip: string;
    irCoding: string;
    gateFallback: boolean;
    signal: boolean;
    useBg: boolean;
  } | null = null;

  function launchUnicornSession(opts: {
    dumpId: string;
    sha1: string;
    fileName?: string;
    chip: string;
    irCoding: string;
    gateFallback: boolean;
    signal: boolean;
    useBg: boolean;
  }): { ok: boolean; error?: string; status?: number } {
    // Always stop previous worker and clear stale frame/UART first so polling can never
    // overwrite the newly selected firmware with the old firmware's screen or UART logs.
    stopWorker();
    unicornState.uart = [];
    unicornState.vtime = 0;
    unicornState.geOps = 0;
    unicornState.otpReads = 0;
    unicornState.frameSeq = 0;
    unicornState.panelText = '    ';
    unicornState.panelDigits = [0, 0, 0, 0];
    unicornState.panelKeys = [];
    unicornState.panelDesc = '';
    unicornState.sha1 = opts.sha1;
    try {
      fs.unlinkSync(LIVE_FRAME_PATH);
    } catch {
      // Ignore if absent
    }

    let targetPath: string | null = null;
    if (opts.dumpId && BUNDLED_DUMP_FILES[opts.dumpId] && fs.existsSync(BUNDLED_DUMP_FILES[opts.dumpId])) {
      targetPath = BUNDLED_DUMP_FILES[opts.dumpId];
    } else if (/^[0-9a-f]{40}$/i.test(opts.sha1)) {
      const candidate = path.join(UPLOADS_DIR, `${opts.sha1.toLowerCase()}.abs`);
      if (fs.existsSync(candidate)) targetPath = candidate;
    }

    if (!targetPath) {
      const errMsg = `No .abs binary on server for ${opts.fileName || opts.dumpId || 'this profile'}. Upload the .abs file again to boot it.`;
      unicornState.file = opts.fileName || opts.dumpId || '';
      unicornState.state = 'error';
      unicornState.message = errMsg;
      return {
        ok: false,
        status: 404,
        error: errMsg,
      };
    }

    const bgPath = resolveBgPath(opts.dumpId, opts.sha1);
    unicornState.signalOn = opts.signal;
    unicornState.useBg = opts.useBg;
    unicornState.file = opts.fileName || path.basename(targetPath);
    unicornState.state = 'booting';
    unicornState.message = `Starting Unicorn for ${unicornState.file}...`;

    sendWorkerCmd({
      cmd: 'load',
      path: targetPath,
      chip: opts.chip,
      irCoding: opts.irCoding,
      gateFallback: opts.gateFallback,
      signal: opts.signal,
      useBg: opts.useBg,
      bgPath,
    });
    return { ok: true };
  }

  function triggerAutoSetup() {
    if (setupProc || isUnicornAvailable() || !fs.existsSync(SETUP_SCRIPT)) return;
    unicornState.state = 'booting';
    unicornState.message = 'Restoring Unicorn MIPS32-LE runtime into /tmp (first boot after restart)...';
    const proc = spawn('bash', [SETUP_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    setupProc = proc;
    proc.stdout.on('data', (chunk: Buffer) => {
      const line = chunk.toString('utf8').trim().split('\n').pop();
      if (line) unicornState.message = line.slice(0, 140);
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      const line = chunk.toString('utf8').trim().split('\n').pop();
      if (line) unicornState.uart = [...unicornState.uart.slice(-99), `[setup] ${line.slice(0, 180)}`];
    });
    proc.on('exit', (code) => {
      setupProc = null;
      unicornState.available = isUnicornAvailable();
      if (code === 0 && unicornState.available) {
        const next = pendingStartReq;
        pendingStartReq = null;
        if (next) {
          const res = launchUnicornSession(next);
          if (!res.ok) {
            unicornState.state = 'error';
            unicornState.message = res.error ?? 'Failed to start Unicorn after setup.';
          }
        } else {
          unicornState.state = 'stopped';
          unicornState.message = 'Unicorn runtime ready';
        }
      } else {
        unicornState.state = 'error';
        unicornState.message = `Unicorn runtime setup failed (exit ${code ?? -1}).`;
      }
    });
  }

  app.post('/api/unicorn/start', (req, res) => {
    const dumpId = typeof req.body?.dumpId === 'string' ? req.body.dumpId : '';
    const sha1 = typeof req.body?.sha1 === 'string' ? req.body.sha1 : '';
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.slice(0, 120) : '';
    const chip = typeof req.body?.chip === 'string' ? req.body.chip.slice(0, 16) : 'Auto';
    const irCoding =
      req.body?.irCoding === 'ext00' || req.body?.irCoding === 'nec' ? req.body.irCoding : 'auto';
    const gateFallback = Boolean(req.body?.gateFallback);
    const signal = Boolean(req.body?.signal);
    const useBg = Boolean(req.body?.useBg);

    unicornState.available = isUnicornAvailable();
    if (!unicornState.available) {
      if (fs.existsSync(SETUP_SCRIPT)) {
        pendingStartReq = { dumpId, sha1, chip, irCoding, gateFallback, signal, useBg };
        triggerAutoSetup();
        res.json(unicornState);
        return;
      }
      res.status(503).json({ error: 'Unicorn Python runtime not installed on this server.' });
      return;
    }

    const launched = launchUnicornSession({
      dumpId,
      sha1,
      fileName,
      chip,
      irCoding,
      gateFallback,
      signal,
      useBg,
    });
    if (!launched.ok) {
      res.status(launched.status ?? 400).json({ error: launched.error });
      return;
    }
    res.json(unicornState);
  });

  app.post('/api/unicorn/key', (req, res) => {
    const key = typeof req.body?.key === 'string' ? req.body.key.trim().slice(0, 16) : '';
    if (!key || !/^[A-Z0-9+\-]+$/i.test(key)) {
      res.status(400).json({ error: 'Invalid IR key name.' });
      return;
    }
    if (!workerProc || unicornState.state === 'stopped') {
      res.status(409).json({ error: 'Unicorn CPU is not running.' });
      return;
    }
    sendWorkerCmd({ cmd: 'key', key: key.toUpperCase() });
    res.json({ ok: true, key: key.toUpperCase() });
  });

  app.post('/api/unicorn/bg', (req, res) => {
    const useBg = Boolean(req.body?.useBg);
    const dumpId = typeof req.body?.dumpId === 'string' ? req.body.dumpId : '';
    const sha1 = typeof req.body?.sha1 === 'string' ? req.body.sha1 : unicornState.sha1;
    unicornState.useBg = useBg;
    if (workerProc && unicornState.state !== 'stopped') {
      sendWorkerCmd({ cmd: 'bg', useBg, bgPath: resolveBgPath(dumpId, sha1) });
    }
    res.json({ ok: true, useBg });
  });

  app.post('/api/unicorn/signal', (req, res) => {
    const on = Boolean(req.body?.on);
    unicornState.signalOn = on;
    if (workerProc && unicornState.state !== 'stopped') {
      sendWorkerCmd({ cmd: 'signal', on });
    }
    res.json({ ok: true, signalOn: on });
  });

  app.post('/api/unicorn/config', (req, res) => {
    const irCoding =
      req.body?.irCoding === 'ext00' || req.body?.irCoding === 'nec' ? req.body.irCoding : 'auto';
    const gateFallback =
      typeof req.body?.gateFallback === 'boolean' ? req.body.gateFallback : undefined;
    if (workerProc && unicornState.state !== 'stopped') {
      sendWorkerCmd({
        cmd: 'config',
        irCoding,
        ...(gateFallback !== undefined ? { gateFallback } : {}),
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/unicorn/uart', (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, 200) : '';
    if (!text) {
      res.status(400).json({ error: 'Empty UART text.' });
      return;
    }
    if (!workerProc || unicornState.state === 'stopped') {
      res.status(409).json({ error: 'Unicorn CPU is not running.' });
      return;
    }
    sendWorkerCmd({ cmd: 'uart_send', text });
    res.json({ ok: true });
  });

  app.post('/api/unicorn/panel-key', (req, res) => {
    const code = Number(req.body?.code);
    if (!Number.isFinite(code)) {
      res.status(400).json({ error: 'Invalid panel key code.' });
      return;
    }
    if (!workerProc || unicornState.state === 'stopped') {
      res.status(409).json({ error: 'Unicorn CPU is not running.' });
      return;
    }
    sendWorkerCmd({ cmd: 'panel_key', code });
    res.json({ ok: true });
  });

  app.post('/api/unicorn/stop', (_req, res) => {
    stopWorker();
    res.json(unicornState);
  });

  app.get('/api/unicorn/frame', (req, res) => {
    if (!fs.existsSync(LIVE_FRAME_PATH)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (req.query.download === '1') {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(11, 19);
      res.setHeader('Content-Disposition', `attachment; filename="tv_${stamp}.png"`);
    }
    res.sendFile(LIVE_FRAME_PATH);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AliSim server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
