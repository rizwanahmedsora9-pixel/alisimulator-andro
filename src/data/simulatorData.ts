export type ChipFamilyId =
  | 'Auto'
  | 'C3503'
  | 'C3505'
  | 'M3821'
  | 'M3503'
  | 'M3602'
  | 'M3329'
  | 'M3801';

export type IrCoding = 'auto' | 'ext00' | 'nec';

export type PanelChipType = 'TM1650' | 'TM1628' | 'CH455' | 'GPIO' | 'None';

export interface AbsChunk {
  index: number;
  offset: number;
  idHex: string;
  length: number;
  nextOffset: number;
  crcHex: string;
  name: string;
  version: string;
  date: string;
  corrupt?: boolean;
}

export interface FirmwareVisual {
  id: string;
  name: string;
  format: 'MPEG-2 I-frame' | 'JPEG' | 'GMA Capture';
  offsetHex: string;
  width: number;
  height: number;
  byteLength: number;
  dataUrl: string;
}

export interface FirmwareProfile {
  id: string;
  file: string;
  label: string;
  brand: string;
  model: string;
  type: string;
  soc: string;
  family: Exclude<ChipFamilyId, 'Auto'>;
  chipId: string;
  demod: string;
  tuner: string;
  flash: string;
  panel: PanelChipType;
  panelPins: string;
  irCoding: Exclude<IrCoding, 'auto'>;
  otp1c0?: string;
  otp210?: string;
  version: string;
  date: string;
  size: number;
  sha1: string;
  sha256?: string;
  maincodeSha256?: string;
  layout: string;
  sysDataLabel?: string;
  isHw102Maincode: boolean;
  isCustomNec: boolean;
  isCorruptMaincode?: boolean;
  boots: boolean;
  note: string;
  omittedKeys?: string[];
  chunks: AbsChunk[];
  visuals: FirmwareVisual[];
  satellites?: string[];
  channels?: string[];
  isUploaded?: boolean;
}

export interface ChipFamilySpec {
  id: Exclude<ChipFamilyId, 'Auto'>;
  chipId: string;
  bootVector: string;
  ramBase: string;
  mmioBase: string;
  uartBase: string;
  gmaPolicy: string;
  summary: string;
}

export const HW102_SHA1 = 'b1572174fac6da422591b6e9049a9696049af0cd';
export const HW102_REPO_DUMP_SHA1 = 'abca1371e892857ccb5dfca478a464a37dc1c9d1';
export const HW102_MAINCODE_SHA256 =
  '76f025bddfdaace40eb42f4706e49c9f585c13557dd166d37c72bb313db4bb2b';
export const HW102_GATE_GP_OFFSET = '0x6E68';

export const CHIP_FAMILIES: ChipFamilySpec[] = [
  {
    id: 'C3503',
    chipId: '0x3503',
    bootVector: '0x9FE00800',
    ramBase: '0x80000200',
    mmioBase: '0xB8000000',
    uartBase: '0xB8018300',
    gmaPolicy: 'Preserve GMA layer-0 enable bit 0 (0x01000400)',
    summary: 'ALi C3503C / M3510C DVB-S2 SoC with internal demod at 0xB804C000',
  },
  {
    id: 'C3505',
    chipId: '0x3505',
    bootVector: '0x9FE00800',
    ramBase: '0x80000200',
    mmioBase: '0xB8000300',
    uartBase: '0xB8018300',
    gmaPolicy: 'Standard GMA2 dual-layer compositor',
    summary: 'ALi C3505 HD DVB-S2 SoC with dual-core SEE coprocessor',
  },
  {
    id: 'M3821',
    chipId: '0x3821',
    bootVector: '0x9FE00000',
    ramBase: '0x80000200',
    mmioBase: '0xB8001000',
    uartBase: '0xB8018300',
    gmaPolicy: 'HEVC/H.265 DVB-T2 OSD layer',
    summary: 'ALi M3821 / M3822P terrestrial HD receiver family',
  },
  {
    id: 'M3503',
    chipId: '0x3503',
    bootVector: '0xAFC00000',
    ramBase: '0x80000200',
    mmioBase: '0xB8028000',
    uartBase: '0xB8018300',
    gmaPolicy: 'Standard M36F GE + GMA surface',
    summary: 'ALi M3503 satellite receiver generation',
  },
  {
    id: 'M3602',
    chipId: '0x3602',
    bootVector: '0xBFC00000',
    ramBase: '0x80000200',
    mmioBase: '0xB800A000',
    uartBase: '0xB8018300',
    gmaPolicy: 'GE M3602 command-queue renderer',
    summary: 'ALi M3602 / C3603 HD STB processor',
  },
  {
    id: 'M3329',
    chipId: '0x3329',
    bootVector: '0xBFC00000',
    ramBase: '0x80000180',
    mmioBase: '0xB8000080',
    uartBase: '0xB8018300',
    gmaPolicy: 'SD CLUT8 / OSD region framebuffer',
    summary: 'Legacy ALi M3329 / M3327 SD DVB-S family',
  },
  {
    id: 'M3801',
    chipId: '0x3811',
    bootVector: '0xBFC00000',
    ramBase: '0x80000200',
    mmioBase: '0xB803E000',
    uartBase: '0xB8018300',
    gmaPolicy: 'Default ALi M3801 OSD fallback',
    summary: 'Default simulator family for DVB-T M3801/M3811 dumps',
  },
];

const HW102_CHUNKS: AbsChunk[] = [
  { index: 0, offset: 0x000000, idHex: '0x23010010', length: 0, nextOffset: 130560, crcHex: '0x4E435243', name: 'bootloader', version: '1.0.0', date: '2016-07-22' },
  { index: 1, offset: 0x01FE00, idHex: '0x09F60100', length: 112, nextOffset: 512, crcHex: '0x4E435243', name: 'HDCPKey', version: '00000001', date: '2015-09-24' },
  { index: 2, offset: 0x020000, idHex: '0x0BF40200', length: 671, nextOffset: 4096, crcHex: '0x4E435243', name: 'blcommondata', version: '1.0.0', date: '2012-02-15' },
  { index: 3, offset: 0x021000, idHex: '0x08F70300', length: 671, nextOffset: 4096, crcHex: '0x4E435243', name: 'commondata', version: '030101FE.2608', date: '2016-11-25' },
  { index: 4, offset: 0x022000, idHex: '0x01FE0101', length: 2728817, nextOffset: 2764800, crcHex: '0x4E435243', name: 'maincode', version: '03010121.5079', date: '2017-12-26' },
  { index: 5, offset: 0x2C5000, idHex: '0x54AB0100', length: 72393, nextOffset: 110592, crcHex: '0x4E435243', name: 'osd_string', version: '03010121.5079', date: '2017-12-18' },
  { index: 6, offset: 0x2E0000, idHex: '0x03FC0100', length: 21520, nextOffset: 196480, crcHex: '0x4E435243', name: 'defaultdb', version: '1.0.0', date: '2017-12-28' },
  { index: 7, offset: 0x30FF80, idHex: '0x08F70400', length: 168, nextOffset: 65664, crcHex: '0x4E435243', name: 'Sys Data', version: '03010121.4980', date: '2017-12-14' },
  { index: 8, offset: 0x320000, idHex: '0x41BE0100', length: 12265, nextOffset: 12288, crcHex: '0x4E435243', name: 'DefTurnRoundKey', version: '1.0.0', date: '2016-07-22' },
  { index: 9, offset: 0x323000, idHex: '0x02FD0300', length: 52489, nextOffset: 53120, crcHex: '0x4E435243', name: 'MenuBackground', version: '1.0.0', date: '2016-07-22' },
  { index: 10, offset: 0x32FF80, idHex: '0x40BF0100', length: 49571, nextOffset: 65664, crcHex: '0x4E435243', name: 'TurnRoundKey', version: '1.0.0', date: '2016-07-22' },
  { index: 11, offset: 0x340000, idHex: '0x02FD0100', length: 52489, nextOffset: 65408, crcHex: '0x4E435243', name: 'Radioback', version: '1.0.0', date: '2016-07-22' },
];

const HW102_VISUALS: FirmwareVisual[] = [
  {
    id: 'hw102_menubg',
    name: 'MenuBackground',
    format: 'MPEG-2 I-frame',
    offsetHex: '0x323080',
    width: 1280,
    height: 720,
    byteLength: 52489,
    dataUrl: '/src/assets/images/hw102_menubg.jpg',
  },
  {
    id: 'hw102_radiobg',
    name: 'Radioback',
    format: 'MPEG-2 I-frame',
    offsetHex: '0x340080',
    width: 1280,
    height: 720,
    byteLength: 52489,
    dataUrl: '/src/assets/images/hw102_menubg.jpg',
  },
  {
    id: 'hw102_gma_before',
    name: 'GMA Capture · Instalasi',
    format: 'GMA Capture',
    offsetHex: 't=89.04s',
    width: 1280,
    height: 720,
    byteLength: 140828,
    dataUrl: '/src/assets/images/hw102_before.png',
  },
  {
    id: 'hw102_gma_after',
    name: 'GMA Capture · Ubah Siaran',
    format: 'GMA Capture',
    offsetHex: 't=93.76s',
    width: 1280,
    height: 720,
    byteLength: 160167,
    dataUrl: '/src/assets/images/hw102_after_right.png',
  },
];

export const BUNDLED_FIRMWARES: FirmwareProfile[] = [
  {
    id: 'dump202611220911',
    file: 'dump202611220911.abs',
    label: 'dump202611220911.abs',
    brand: 'Satelit Indonesia (Sys Data)',
    model: 'HW102 / build 5079 maincode',
    type: 'DVB-S2 set-top box dump',
    soc: 'ALi C3503C',
    family: 'C3503',
    chipId: '0x3503',
    demod: 'Internal DVB-S2 (0xB804C000)',
    tuner: 'ALi M3031 (I2C 0x20)',
    flash: '4 MiB ABS image',
    panel: 'TM1650',
    panelPins: 'SCL GPIO 31 · SDA GPIO 9',
    irCoding: 'ext00',
    otp1c0: '15e857a6be62471248a852a3e886b8ed',
    otp210: '00005000',
    version: 'HW102.02.033 build 5079',
    date: '2017-12-26',
    size: 4194304,
    sha1: HW102_REPO_DUMP_SHA1,
    maincodeSha256: HW102_MAINCODE_SHA256,
    layout: 'NCRC bootloader 1.0.0 (2016-07-22); maincode at 0x022000',
    sysDataLabel: 'Satelit Indonesia',
    isHw102Maincode: true,
    isCustomNec: false,
    boots: true,
    note: 'Displays the real MenuBackground MPEG-2 I-frame decoded from chunk 9 (0x323080) and the real Unicorn GMA Layer-0 dock captured from this build. Press RIGHT once to bind 0x4040, then RIGHT again to move selection.',
    chunks: HW102_CHUNKS,
    visuals: HW102_VISUALS,
  },
  {
    id: 'hw102_5079',
    file: 'HW102.02.999-V-5079-By-www.receiveroption.com.abs',
    label: 'HW102.02.999-V-5079.abs',
    brand: 'Satelit Indonesia (Sys Data)',
    model: 'HW102 / software 02.033 build 5079',
    type: 'DVB-S2 firmware update',
    soc: 'ALi C3503C',
    family: 'C3503',
    chipId: '0x3503',
    demod: 'Internal DVB-S2 (0xB804C000)',
    tuner: 'ALi M3031 (I2C 0x20)',
    flash: '4 MiB ABS image',
    panel: 'TM1650',
    panelPins: 'SCL GPIO 31 · SDA GPIO 9',
    irCoding: 'ext00',
    otp1c0: '15e857a6be62471248a852a3e886b8ed',
    otp210: '00005000',
    version: 'HW102.02.033 build 5079',
    date: '2017-12-26',
    size: 4194304,
    sha1: HW102_SHA1,
    maincodeSha256: HW102_MAINCODE_SHA256,
    layout: 'NCRC bootloader 1.0.0 (2016-07-22); maincode at 0x022000',
    sysDataLabel: 'Satelit Indonesia',
    isHw102Maincode: true,
    isCustomNec: false,
    boots: true,
    note: 'Outer container SHA-1 differs from dump202611220911.abs, while maincode and MenuBackground (MD5 d14bcb07cf6c) are byte-for-byte identical.',
    chunks: HW102_CHUNKS,
    visuals: HW102_VISUALS,
  },
  {
    id: 'firmware_0001',
    file: 'firmware_0001.abs',
    label: 'firmware_0001.abs (AMS C99)',
    brand: 'AMS Networks',
    model: 'ALi M3510C / C3503C custom firmware',
    type: 'DVB-S2 simulator build',
    soc: 'ALi M3510C / C3503C',
    family: 'C3503',
    chipId: '0x3503',
    demod: 'Unverified (not modelled)',
    tuner: 'Unverified (not modelled)',
    flash: '4 MiB SPI-NOR NCRC',
    panel: 'CH455',
    panelPins: 'MMIO mailbox 0xB8070004',
    irCoding: 'nec',
    version: '1.1.0',
    date: '2026-12-06',
    size: 4194304,
    sha1: '9af24bdb5f3cbbcbac3777ab969cea94ac11bfcb',
    sha256: '683a17b750450554b05e544fb6d0450cf6d79ea376e72e8de7730861dfec0c82',
    layout: 'ALi NCRC (bootloader 0x000000, maincode LZMA 0x022000 -> 0x80000200)',
    isHw102Maincode: false,
    isCustomNec: true,
    boots: true,
    omittedKeys: ['TVRADIO', 'RECALL', 'PAGE+', 'PAGE-', 'SUBTITLE'],
    note: 'Sidecar profile from the repository (the .abs binary itself is not bundled in the zip). Standard NEC addr 0x00 (~0xFF) with 5 verified spec keys.',
    chunks: [
      { index: 0, offset: 0x000000, idHex: '0x23010010', length: 0, nextOffset: 130560, crcHex: '0x4E435243', name: 'bootloader', version: '1.0.0', date: '2016-07-22' },
      { index: 1, offset: 0x022000, idHex: '0x01FE0101', length: 184320, nextOffset: 262144, crcHex: '0x4E435243', name: 'maincode', version: '1.1.0-c99', date: '2026-12-06' },
      { index: 2, offset: 0x062000, idHex: '0x08F70300', length: 1024, nextOffset: 4096, crcHex: '0x4E435243', name: 'sidecar_cfg', version: '1.1.0', date: '2026-12-06' },
    ],
    visuals: [],
  },
  {
    id: 'dump202611220912new',
    file: 'dump202611220912new.abs',
    label: 'dump202611220912new.abs',
    brand: 'Unverified repository dump',
    model: 'Corrupt chunk-4 container',
    type: 'DVB-S2 raw SPI dump',
    soc: 'ALi C3503C',
    family: 'C3503',
    chipId: '0x3503',
    demod: 'Internal DVB-S2 (0xB804C000)',
    tuner: 'Unknown',
    flash: '4 MiB ABS image',
    panel: 'TM1650',
    panelPins: 'SCL GPIO 31 · SDA GPIO 9',
    irCoding: 'ext00',
    version: 'Invalid maincode header',
    date: '2026-11-25',
    size: 4194304,
    sha1: '8ad2269283cb2438d2ae7bf1051145b3ae316549',
    layout: 'NCRC bootloader 1.0.0 valid; chunk 4 header invalid (0xC651917D)',
    sysDataLabel: 'Satelit Indonesia',
    isHw102Maincode: false,
    isCustomNec: false,
    isCorruptMaincode: true,
    boots: false,
    note: 'Chunk 4 at 0x022000 is corrupt (Err4 halt), though raw MPEG-2 I-frames at 0x323080 and 0x340080 are still intact and viewable under Visuals.',
    chunks: [
      { index: 0, offset: 0x000000, idHex: '0x23010010', length: 0, nextOffset: 130560, crcHex: '0x4E435243', name: 'bootloader', version: '1.0.0', date: '2016-07-22' },
      { index: 1, offset: 0x01FE00, idHex: '0x09F60100', length: 112, nextOffset: 512, crcHex: '0x4E435243', name: 'HDCPKey', version: '00000001', date: '2015-09-24' },
      { index: 2, offset: 0x020000, idHex: '0x0BF40200', length: 671, nextOffset: 4096, crcHex: '0x4E435243', name: 'blcommondata', version: '1.0.0', date: '2012-02-15' },
      { index: 3, offset: 0x021000, idHex: '0x08F70300', length: 671, nextOffset: 4096, crcHex: '0x4E435243', name: 'commondata', version: '030101FE.2608', date: '2016-11-25' },
      { index: 4, offset: 0x022000, idHex: '0xC651917D', length: 2622705698, nextOffset: 3235063891, crcHex: '0xDEADBEEF', name: '<invalid>', version: 'corrupt', date: 'unknown', corrupt: true },
    ],
    visuals: [
      {
        id: '912new_bg1',
        name: 'Embedded MPEG-2 @ 0x323080',
        format: 'MPEG-2 I-frame',
        offsetHex: '0x323080',
        width: 1280,
        height: 720,
        byteLength: 52489,
        dataUrl: '/src/assets/images/hw102_menubg.jpg',
      },
    ],
  },
];

export interface RemoteKeyDef {
  label: string;
  key: string;
  row: number;
  col: number;
  ext00Code: number;
  necCmd: number;
  verifiedNec?: boolean;
  tone?: 'power' | 'primary' | 'nav' | 'default';
}

export const REMOTE_KEYS: RemoteKeyDef[] = [
  { label: 'POWER', key: 'POWER', row: 0, col: 0, ext00Code: 0x40af, necCmd: 0x48, tone: 'power' },
  { label: 'MENU', key: 'MENU', row: 0, col: 1, ext00Code: 0x4057, necCmd: 0x09, verifiedNec: true },
  { label: 'EXIT', key: 'EXIT', row: 0, col: 2, ext00Code: 0x40c7, necCmd: 0x45, verifiedNec: true },

  { label: 'TV/R', key: 'TVRADIO', row: 1, col: 0, ext00Code: 0x407d, necCmd: 0x00 },
  { label: '▲', key: 'UP', row: 1, col: 1, ext00Code: 0x4077, necCmd: 0x40, verifiedNec: true, tone: 'nav' },
  { label: 'RECALL', key: 'RECALL', row: 1, col: 2, ext00Code: 0x40a5, necCmd: 0x00 },

  { label: '◀', key: 'LEFT', row: 2, col: 0, ext00Code: 0x408f, necCmd: 0x07, tone: 'nav' },
  { label: 'OK', key: 'OK', row: 2, col: 1, ext00Code: 0x40fd, necCmd: 0x44, verifiedNec: true, tone: 'primary' },
  { label: '▶', key: 'RIGHT', row: 2, col: 2, ext00Code: 0x404f, necCmd: 0x0c, tone: 'nav' },

  { label: 'PG+', key: 'PAGE+', row: 3, col: 0, ext00Code: 0x4027, necCmd: 0x00 },
  { label: '▼', key: 'DOWN', row: 3, col: 1, ext00Code: 0x402f, necCmd: 0x19, verifiedNec: true, tone: 'nav' },
  { label: 'PG-', key: 'PAGE-', row: 3, col: 2, ext00Code: 0x4047, necCmd: 0x00 },

  { label: '1', key: '1', row: 4, col: 0, ext00Code: 0x4007, necCmd: 0x17 },
  { label: '2', key: '2', row: 4, col: 1, ext00Code: 0x4087, necCmd: 0xd7 },
  { label: '3', key: '3', row: 4, col: 2, ext00Code: 0x40a7, necCmd: 0x47 },

  { label: '4', key: '4', row: 5, col: 0, ext00Code: 0x4025, necCmd: 0xb7 },
  { label: '5', key: '5', row: 5, col: 1, ext00Code: 0x4035, necCmd: 0x37 },
  { label: '6', key: '6', row: 5, col: 2, ext00Code: 0x4015, necCmd: 0x83 },

  { label: '7', key: '7', row: 6, col: 0, ext00Code: 0x405d, necCmd: 0x77 },
  { label: '8', key: '8', row: 6, col: 1, ext00Code: 0x40c5, necCmd: 0xfb },
  { label: '9', key: '9', row: 6, col: 2, ext00Code: 0x4097, necCmd: 0x7b },

  { label: 'INFO', key: 'INFO', row: 7, col: 0, ext00Code: 0x40cf, necCmd: 0x1c },
  { label: '0', key: '0', row: 7, col: 1, ext00Code: 0x40bd, necCmd: 0x97 },
  { label: 'EPG', key: 'EPG', row: 7, col: 2, ext00Code: 0x40d5, necCmd: 0x52 },

  { label: 'CH+', key: 'CH+', row: 8, col: 0, ext00Code: 0x4017, necCmd: 0x18 },
  { label: 'VOL+', key: 'VOL+', row: 8, col: 1, ext00Code: 0x40e7, necCmd: 0x15 },
  { label: 'FAV', key: 'FAV', row: 8, col: 2, ext00Code: 0x400f, necCmd: 0x42 },

  { label: 'CH-', key: 'CH-', row: 9, col: 0, ext00Code: 0x4067, necCmd: 0x5e },
  { label: 'VOL-', key: 'VOL-', row: 9, col: 1, ext00Code: 0x40ed, necCmd: 0x16 },
  { label: 'MUTE', key: 'MUTE', row: 9, col: 2, ext00Code: 0x40d7, necCmd: 0x4a },

  { label: 'AUDIO', key: 'AUDIO', row: 10, col: 0, ext00Code: 0x4037, necCmd: 0x08 },
  { label: 'SUBT', key: 'SUBTITLE', row: 10, col: 1, ext00Code: 0x409d, necCmd: 0x00 },
  { label: 'TEXT', key: 'TEXT', row: 10, col: 2, ext00Code: 0x40b7, necCmd: 0x5a },
];

export const COLOR_KEYS = [
  { label: 'RED', key: 'RED', hex: '#c0392b', ext00Code: 0x401d, necCmd: 0x6d },
  { label: 'GREEN', key: 'GREEN', hex: '#27ae60', ext00Code: 0x403d, necCmd: 0xad },
  { label: 'YELLOW', key: 'YELLOW', hex: '#d4ac0d', ext00Code: 0x40ad, necCmd: 0x2d },
  { label: 'BLUE', key: 'BLUE', hex: '#2471a3', ext00Code: 0x40dd, necCmd: 0xed },
];

export interface DockCategory {
  id: string;
  label: string;
  subtitle: string;
  items: { title: string; value: string }[];
}

export const HW102_DOCK_CATEGORIES: DockCategory[] = [
  {
    id: 'install',
    label: 'Instalasi',
    subtitle: 'osd_string · chunk 5 (ALIOSDRSC)',
    items: [
      { title: 'Pengaturan Antena', value: 'Palapa D (271 sats in defaultdb)' },
      { title: 'Cari Buta', value: 'Blind Scan · DVB-S2' },
      { title: 'Pengaturan Parabola', value: 'Dish Setup' },
      { title: 'Atur LNB', value: 'Universal / C-Band 5150' },
      { title: 'Mencari Multi Satelit', value: 'Telkom 3S · Asiasat 7 · Asiasat 5' },
      { title: 'TP Baru', value: 'New TP' },
      { title: 'Mencari Jaringan', value: 'Network Search' },
    ],
  },
  {
    id: 'channel',
    label: 'Ubah Siaran',
    subtitle: 'userdb · 1,201 entries extracted',
    items: [
      { title: 'Ubah Siaran TV', value: 'TV Channel Edit' },
      { title: 'Daftar Siaran TV', value: 'DD Sahyadri, DD Yadagiri, Dangal...' },
      { title: 'Ubah Siaran Radio', value: 'Radio Channel Edit' },
      { title: 'Daftar Siaran Radio', value: 'AIR Gujrati, FM Gold Delhi...' },
      { title: 'Edit FAV name', value: 'Fav group 1 .. 32' },
    ],
  },
  {
    id: 'system',
    label: 'Pengaturan',
    subtitle: 'Alat-alat & Sistem TV (osd_string)',
    items: [
      { title: 'Bahasa', value: 'Indonesia / Inggris / Chinese' },
      { title: 'Sistem TV', value: 'Auto / NTSC / PAL · Dual Output' },
      { title: 'Video Resolution', value: 'HDMI Video Out · 1080p' },
      { title: 'Mode SPDIF', value: 'CVBS / PCM' },
      { title: 'Seting Pabrik', value: 'Kata Sandi Baru · Angka Default' },
      { title: 'STB Information', value: 'HW102.02.033 build 5079' },
    ],
  },
  {
    id: 'apps',
    label: 'Permainan',
    subtitle: 'osd_string · Built-in games & tools',
    items: [
      { title: 'Tetris', value: 'New Game / Replay' },
      { title: 'Othello', value: 'Mudah / Sulit' },
      { title: 'Sudoku', value: 'Ready' },
      { title: 'Snake', value: 'Setup / Score' },
      { title: 'Panduan Satelit', value: 'Elevasi / Orientasi' },
    ],
  },
  {
    id: 'network',
    label: 'Jaringan',
    subtitle: 'osd_string · Preset & Network Search',
    items: [
      { title: 'Mencari Jaringan', value: 'Network Search' },
      { title: 'Satelit Preset', value: 'Preset Satellite' },
      { title: 'Cari Preset', value: 'Preset Scan' },
      { title: 'Cari Siaran', value: 'Scan Channel' },
      { title: 'Mode Pencarian', value: 'FTA / Semua' },
    ],
  },
  {
    id: 'usb',
    label: 'USB',
    subtitle: 'MEDIA PLAYER & EHCI FAT32',
    items: [
      { title: 'MEDIA PLAYER', value: 'Music / Image / Play Image' },
      { title: 'Record Manager', value: 'PVR Recordings' },
      { title: 'Upgrade By USB', value: 'Allcode (.abs)' },
      { title: 'USB Device Information', value: 'FAT32 Root' },
      { title: 'HDD Format', value: 'FAT32 / NTFS' },
    ],
  },
];

export const HW102_REAL_SATELLITES: string[] = [
  'Palapa D',
  'Telkom 3S',
  'Asiasat 7',
  'Asiasat 5',
  'Insat 3A/4B',
  'Measat 3/3A',
  'ST 2',
  'Insat 4A',
  'Thaicom 5/6',
  'Apstar 7',
  'ABS 2',
  'Intelsat 20',
  'Intelsat 17',
  'NSS 12',
  'Yamal 202',
  'ChinaSat 10',
  'Chinasat 6B',
  'AsiaSat 9',
];

export interface StbChannel {
  num: number;
  name: string;
  sat: string;
  freq: string;
  signal: number;
  quality: number;
  program: string;
  time: string;
  isRadio?: boolean;
}

/* Real UTF-16BE service names extracted from dump202611220911.abs userdb (chunk 12) */
export const SAMPLE_CHANNELS: StbChannel[] = [
  { num: 1, name: 'DD Sahyadri', sat: 'Insat 4A', freq: 'userdb · chunk 12', signal: 88, quality: 76, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 2, name: 'DD Yadagiri', sat: 'Insat 4A', freq: 'userdb · chunk 12', signal: 87, quality: 75, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 3, name: 'DD Malayalam', sat: 'Insat 4A', freq: 'userdb · chunk 12', signal: 86, quality: 74, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 4, name: 'Lok Sabha', sat: 'Insat 4A', freq: 'userdb · chunk 12', signal: 89, quality: 79, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 5, name: 'Rajya Sabha', sat: 'Insat 4A', freq: 'userdb · chunk 12', signal: 88, quality: 77, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 6, name: 'Surya Samachar', sat: 'Asiasat 5', freq: 'userdb · chunk 12', signal: 84, quality: 71, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 7, name: 'Dangal', sat: 'Asiasat 5', freq: 'userdb · chunk 12', signal: 90, quality: 81, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 8, name: 'Bhojpuri Cinema', sat: 'Asiasat 5', freq: 'userdb · chunk 12', signal: 85, quality: 73, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 9, name: 'News18 Bihar', sat: 'Asiasat 5', freq: 'userdb · chunk 12', signal: 83, quality: 70, program: 'Extracted from userdb', time: 'DVB-S2' },
  { num: 10, name: 'AIR Gujrati', sat: 'Insat 4A', freq: 'userdb · Radio', signal: 86, quality: 75, program: 'Radio service (userdb)', time: 'Radio', isRadio: true },
  { num: 11, name: 'FM Gold Delhi', sat: 'Insat 4A', freq: 'userdb · Radio', signal: 88, quality: 78, program: 'Radio service (userdb)', time: 'Radio', isRadio: true },
  { num: 12, name: 'Rainbow Delhi', sat: 'Insat 4A', freq: 'userdb · Radio', signal: 85, quality: 74, program: 'Radio service (userdb)', time: 'Radio', isRadio: true },
];

export const REFERENCE_CAPTURE_METRICS = {
  tBefore: 89.04,
  profileBefore: '0xffffffff',
  gateBefore: '00000000',
  gmaBefore: '01000400',
  geBefore: 7,
  colorsBefore: 3118,
  right1: { t: 91.4, geAfter: 7, diff: 0, profile: '0x4040', colors: 3118 },
  right2: { t: 93.76, geAfter: 10, diff: 142362, profile: '0x4040', colors: 3463 },
  otpReads: 36,
};
