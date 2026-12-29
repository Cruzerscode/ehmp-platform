import fs from 'fs';
import path from 'path';
import { strToU8, zipSync, Zippable } from 'fflate';

export interface HospitalBundlePayload {
  tenantCode: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity?: string;
  hospitalCountry?: string;
  nodeConfigJson: string;
  seedDbJson: string;
  envContent: string;
  installerBatContent: string;
  readmeContent: string;
  startServerBatContent: string;
}

const TENANT_CODE_REGEX = /^[A-Z0-9][A-Z0-9._-]{1,63}$/;

const ROOT_FILES_ALLOWLIST = [
  'index.html',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'vercel.json',
  'server.ts',
  'serverBundle.ts',
  '.env.example',
  'metadata.json',
];

const DIRECTORIES_ALLOWLIST = ['src', 'public', 'installer', 'supabase', 'dist'];

const PRECOMPRESSED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.woff',
  '.woff2',
  '.zip',
  '.gz',
  '.br',
  '.mp4',
  '.pdf',
  '.ico',
]);

export function sanitizeBundleCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'HOSP';
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 64);
  return cleaned && TENANT_CODE_REGEX.test(cleaned) ? cleaned : 'HOSP';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateBundleRequestBody(raw: unknown): { ok: true; payload: HospitalBundlePayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const requiredStrings: Array<keyof HospitalBundlePayload> = [
    'tenantCode',
    'hospitalId',
    'hospitalName',
    'nodeConfigJson',
    'seedDbJson',
    'envContent',
    'installerBatContent',
    'readmeContent',
    'startServerBatContent',
  ];

  for (const field of requiredStrings) {
    if (typeof raw[field] !== 'string' || (raw[field] as string).length === 0) {
      return { ok: false, error: `Missing or invalid field: ${field}.` };
    }
  }

  // Ensure JSON payloads are actually valid JSON
  try {
    JSON.parse(raw.nodeConfigJson as string);
    JSON.parse(raw.seedDbJson as string);
  } catch {
    return { ok: false, error: 'Invalid JSON configuration payload.' };
  }

  // Guard against accidental private secrets being passed in envContent
  const envLines = (raw.envContent as string)
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      return /^VITE_(DEFAULT_TENANT_CODE|SUPABASE_URL|SUPABASE_ANON_KEY)=/.test(trimmed);
    });

  return {
    ok: true,
    payload: {
      tenantCode: sanitizeBundleCode(raw.tenantCode),
      hospitalId: (raw.hospitalId as string).slice(0, 120),
      hospitalName: (raw.hospitalName as string).slice(0, 200),
      hospitalCity: typeof raw.hospitalCity === 'string' ? raw.hospitalCity.slice(0, 100) : undefined,
      hospitalCountry: typeof raw.hospitalCountry === 'string' ? raw.hospitalCountry.slice(0, 100) : undefined,
      nodeConfigJson: raw.nodeConfigJson as string,
      seedDbJson: raw.seedDbJson as string,
      envContent: envLines.join('\r\n') + '\r\n',
      installerBatContent: raw.installerBatContent as string,
      readmeContent: raw.readmeContent as string,
      startServerBatContent: raw.startServerBatContent as string,
    },
  };
}

function addDirectoryToZip(
  rootDir: string,
  relDir: string,
  zipPrefix: string,
  entries: Zippable
): void {
  const absDir = path.resolve(rootDir, relDir);
  if (!absDir.startsWith(rootDir + path.sep) || !fs.existsSync(absDir)) {
    return;
  }

  let dirStat: fs.Stats;
  try {
    dirStat = fs.lstatSync(absDir);
  } catch {
    return;
  }
  if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) {
    return;
  }

  const children = fs.readdirSync(absDir);
  for (const name of children) {
    // Never bundle hidden env files, git internals, node_modules, or host data
    if (name === '.env' || name.startsWith('.env.') && name !== '.env.example') continue;
    if (name === 'node_modules' || name === '.git' || name === 'backups') continue;
    if (name === '.DS_Store' || name === 'Thumbs.db') continue;

    const childRel = path.join(relDir, name);
    const childAbs = path.resolve(rootDir, childRel);
    if (!childAbs.startsWith(rootDir + path.sep)) continue;

    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(childAbs);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink()) continue;

    const normalizedRel = childRel.split(path.sep).join('/');
    if (stat.isDirectory()) {
      addDirectoryToZip(rootDir, childRel, zipPrefix, entries);
    } else if (stat.isFile()) {
      // Skip overly large single artifacts (>20MB) defensively
      if (stat.size > 20 * 1024 * 1024) continue;
      const ext = path.extname(name).toLowerCase();
      const buffer = fs.readFileSync(childAbs);
      const data = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      entries[`${zipPrefix}/${normalizedRel}`] = PRECOMPRESSED_EXTENSIONS.has(ext)
        ? [data, { level: 0 }]
        : [data, { level: 6 }];
    }
  }
}

export function buildHospitalBundleZip(
  projectRoot: string,
  payload: HospitalBundlePayload
): { filename: string; buffer: Buffer; includedDist: boolean } {
  const resolvedRoot = path.resolve(projectRoot);
  const safeCode = sanitizeBundleCode(payload.tenantCode);
  const zipPrefix = `Multiv8X-${safeCode}`;
  const filename = `Multiv8X-Hospital-${safeCode}.zip`;

  const entries: Zippable = {};

  // 1. Add allowlisted root configuration and server files
  for (const relFile of ROOT_FILES_ALLOWLIST) {
    const absFile = path.resolve(resolvedRoot, relFile);
    if (!absFile.startsWith(resolvedRoot + path.sep) || !fs.existsSync(absFile)) continue;
    try {
      const stat = fs.lstatSync(absFile);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      const buf = fs.readFileSync(absFile);
      entries[`${zipPrefix}/${relFile}`] = [
        new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        { level: 6 },
      ];
    } catch {
      // Skip unreadable optional files
    }
  }

  // 2. Add allowlisted platform directories (dist/, src/, public/, installer/, supabase/)
  for (const relDir of DIRECTORIES_ALLOWLIST) {
    addDirectoryToZip(resolvedRoot, relDir, zipPrefix, entries);
  }

  const includedDist = fs.existsSync(path.resolve(resolvedRoot, 'dist', 'index.html'));

  // 3. Inject hospital-specific offline-ready provisioning & database files
  entries[`${zipPrefix}/Setup-Multiv8X-${safeCode}.bat`] = [
    strToU8(payload.installerBatContent),
    { level: 6 },
  ];
  entries[`${zipPrefix}/Start-Hospital-Server.bat`] = [
    strToU8(payload.startServerBatContent),
    { level: 6 },
  ];
  entries[`${zipPrefix}/README-INSTALL.txt`] = [
    strToU8(payload.readmeContent),
    { level: 6 },
  ];
  entries[`${zipPrefix}/.env`] = [strToU8(payload.envContent), { level: 6 }];
  entries[`${zipPrefix}/data/hospital-node.json`] = [
    strToU8(payload.nodeConfigJson),
    { level: 6 },
  ];
  entries[`${zipPrefix}/data/multiv8x-hospital-db.json`] = [
    strToU8(payload.seedDbJson),
    { level: 6 },
  ];

  const zipped = zipSync(entries);
  return {
    filename,
    buffer: Buffer.from(zipped.buffer, zipped.byteOffset, zipped.byteLength),
    includedDist,
  };
}
