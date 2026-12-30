import express, { Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildCompleteHospitalSetupZip,
  buildHospitalBundleZip,
  readHospitalFromLocalDb,
  sanitizeBundleCode,
  validateBundleRequestBody,
  validateHospitalSetupRequest,
} from './serverBundle';

interface LanDatabaseFile {
  version: number;
  updatedAt: string;
  sourceClientId: string | null;
  controlPlane: Record<string, unknown> | null;
  hospitalOps: Record<string, unknown> | null;
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const DB_PATH = path.resolve(DATA_DIR, 'multiv8x-hospital-db.json');
const NODE_CONFIG_PATH = path.resolve(DATA_DIR, 'hospital-node.json');
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MAX_BACKUP_DAYS = 14;
const BACKUP_FILE_REGEX = /^multiv8x-backup-(\d{4}-\d{2}-\d{2})\.json$/;

// Ensure resolved database, config, and backup paths strictly stay inside DATA_DIR
if (
  !DB_PATH.startsWith(DATA_DIR + path.sep) ||
  !NODE_CONFIG_PATH.startsWith(DATA_DIR + path.sep) ||
  !BACKUPS_DIR.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Invalid server data file path configuration.');
}

const TENANT_CODE_REGEX = /^[A-Z0-9][A-Z0-9._-]{1,63}$/;

function sanitizeTenantCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || !TENANT_CODE_REGEX.test(cleaned)) return null;
  return cleaned;
}

function readNodeConfig(): { defaultTenantCode: string | null } {
  try {
    if (!fs.existsSync(NODE_CONFIG_PATH)) {
      return { defaultTenantCode: null };
    }
    const raw = fs.readFileSync(NODE_CONFIG_PATH, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      return { defaultTenantCode: null };
    }
    return { defaultTenantCode: sanitizeTenantCode(parsed.defaultTenantCode) };
  } catch {
    return { defaultTenantCode: null };
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getLocalIpv4Addresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && info.address) {
        if (!addresses.includes(info.address)) {
          addresses.push(info.address);
        }
      }
    }
  }
  return addresses;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDatabase(): LanDatabaseFile {
  try {
    if (!fs.existsSync(DB_PATH)) {
      return {
        version: 0,
        updatedAt: '',
        sourceClientId: null,
        controlPlane: null,
        hospitalOps: null,
      };
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      return {
        version: 0,
        updatedAt: '',
        sourceClientId: null,
        controlPlane: null,
        hospitalOps: null,
      };
    }
    return {
      version: typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? parsed.version : 0,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      sourceClientId: typeof parsed.sourceClientId === 'string' ? parsed.sourceClientId : null,
      controlPlane: isPlainObject(parsed.controlPlane) ? parsed.controlPlane : null,
      hospitalOps: isPlainObject(parsed.hospitalOps) ? parsed.hospitalOps : null,
    };
  } catch {
    return {
      version: 0,
      updatedAt: '',
      sourceClientId: null,
      controlPlane: null,
      hospitalOps: null,
    };
  }
}

function pruneOldBackups(): void {
  if (!fs.existsSync(BACKUPS_DIR)) return;
  const cutoffMs = Date.now() - MAX_BACKUP_DAYS * 24 * 60 * 60 * 1000;
  const entries = fs.readdirSync(BACKUPS_DIR);
  for (const name of entries) {
    const match = BACKUP_FILE_REGEX.exec(name);
    if (!match) continue;
    const dateMs = Date.parse(`${match[1]}T00:00:00.000Z`);
    if (!Number.isFinite(dateMs) || dateMs >= cutoffMs) continue;
    const targetPath = path.resolve(BACKUPS_DIR, name);
    if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) continue;
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // Ignore individual cleanup errors so saves remain resilient
    }
  }
}

function writeDailyBackup(snapshot: LanDatabaseFile): void {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const today = new Date().toISOString().slice(0, 10);
    const backupName = `multiv8x-backup-${today}.json`;
    const backupPath = path.resolve(BACKUPS_DIR, backupName);
    const tmpBackupPath = path.resolve(
      BACKUPS_DIR,
      `multiv8x-backup-${today}.${process.pid}.${Date.now()}.tmp`
    );
    if (
      !backupPath.startsWith(BACKUPS_DIR + path.sep) ||
      !tmpBackupPath.startsWith(BACKUPS_DIR + path.sep)
    ) {
      return;
    }
    fs.writeFileSync(tmpBackupPath, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmpBackupPath, backupPath);
    pruneOldBackups();
  } catch {
    // Do not fail primary database write if daily snapshot creation hits a disk error
  }
}

function writeDatabaseAtomic(next: LanDatabaseFile): void {
  ensureDataDir();
  const tmpName = `multiv8x-hospital-db.${process.pid}.${Date.now()}.tmp`;
  const tmpPath = path.resolve(DATA_DIR, tmpName);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temporary database path.');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(next), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  writeDailyBackup(next);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.get('/api/node-config', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(readNodeConfig());
});

app.get('/api/lan-info', (_req: Request, res: Response) => {
  const db = readDatabase();
  const hostIps = getLocalIpv4Addresses();
  const urls = hostIps.map((ip) => `http://${ip}:${PORT}`);
  res.json({
    mode: 'lan',
    port: PORT,
    hostIps,
    urls: urls.length > 0 ? urls : [`http://localhost:${PORT}`],
    version: db.version,
    updatedAt: db.updatedAt || null,
  });
});

app.get('/api/state', (_req: Request, res: Response) => {
  const db = readDatabase();
  res.json({
    exists: db.version > 0 || Boolean(db.controlPlane) || Boolean(db.hospitalOps),
    version: db.version,
    updatedAt: db.updatedAt || null,
    sourceClientId: db.sourceClientId,
    controlPlane: db.controlPlane,
    hospitalOps: db.hospitalOps,
  });
});

app.post('/api/state', (req: Request, res: Response) => {
  const body = req.body as unknown;
  if (!isPlainObject(body)) {
    res.status(400).json({ ok: false, error: 'Request body must be a JSON object.' });
    return;
  }

  const hasControlPlane = Object.prototype.hasOwnProperty.call(body, 'controlPlane');
  const hasHospitalOps = Object.prototype.hasOwnProperty.call(body, 'hospitalOps');

  if (!hasControlPlane && !hasHospitalOps) {
    res.status(400).json({ ok: false, error: 'Provide controlPlane and/or hospitalOps data.' });
    return;
  }

  if (hasControlPlane && body.controlPlane !== null && !isPlainObject(body.controlPlane)) {
    res.status(400).json({ ok: false, error: 'controlPlane must be a JSON object.' });
    return;
  }

  if (hasHospitalOps && body.hospitalOps !== null && !isPlainObject(body.hospitalOps)) {
    res.status(400).json({ ok: false, error: 'hospitalOps must be a JSON object.' });
    return;
  }

  const rawClientId = body.sourceClientId;
  const sourceClientId =
    typeof rawClientId === 'string' && rawClientId.trim().length > 0
      ? rawClientId.trim().slice(0, 80)
      : null;

  try {
    const current = readDatabase();
    const updated: LanDatabaseFile = {
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
      sourceClientId,
      controlPlane:
        hasControlPlane && isPlainObject(body.controlPlane)
          ? body.controlPlane
          : current.controlPlane,
      hospitalOps:
        hasHospitalOps && isPlainObject(body.hospitalOps)
          ? body.hospitalOps
          : current.hospitalOps,
    };

    writeDatabaseAtomic(updated);
    res.json({
      ok: true,
      version: updated.version,
      updatedAt: updated.updatedAt,
      sourceClientId: updated.sourceClientId,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'Failed to save local hospital database.' });
  }
});

app.get('/api/bundle-hospital/:tenantCode', async (req: Request, res: Response) => {
  const rawCode = String(req.params.tenantCode || '').trim().toUpperCase();
  if (!TENANT_CODE_REGEX.test(rawCode)) {
    res.status(400).json({ ok: false, error: 'Invalid hospital tenant code.' });
    return;
  }
  const safeCode = sanitizeBundleCode(rawCode);

  const fromDb = readHospitalFromLocalDb(process.cwd(), safeCode);
  const validated = validateHospitalSetupRequest(
    safeCode,
    fromDb
      ? {
          hospital: fromDb.hospital,
          controlPlane: fromDb.controlPlane,
          hospitalOpsData: fromDb.hospitalOpsData,
        }
      : undefined
  );
  if (!validated.ok) {
    res.status(400).json({ ok: false, error: validated.error });
    return;
  }

  try {
    const { filename, buffer, includedDist } = await buildCompleteHospitalSetupZip(
      process.cwd(),
      validated.data
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Bundle-Includes-Dist', includedDist ? 'true' : 'false');
    res.status(200).send(buffer);
  } catch {
    res.status(500).json({ ok: false, error: 'Failed to build hospital setup archive.' });
  }
});

app.post('/api/bundle-hospital/:tenantCode', async (req: Request, res: Response) => {
  const rawCode = String(req.params.tenantCode || '').trim().toUpperCase();
  if (!TENANT_CODE_REGEX.test(rawCode)) {
    res.status(400).json({ ok: false, error: 'Invalid hospital tenant code.' });
    return;
  }
  const validated = validateHospitalSetupRequest(rawCode, req.body);
  if (!validated.ok) {
    res.status(400).json({ ok: false, error: validated.error });
    return;
  }

  try {
    const { filename, buffer, includedDist } = await buildCompleteHospitalSetupZip(
      process.cwd(),
      validated.data
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Bundle-Includes-Dist', includedDist ? 'true' : 'false');
    res.status(200).send(buffer);
  } catch {
    res.status(500).json({ ok: false, error: 'Failed to build hospital setup archive.' });
  }
});

app.post('/api/export-hospital-bundle', (req: Request, res: Response) => {
  const validated = validateBundleRequestBody(req.body);
  if (!validated.ok) {
    res.status(400).json({ ok: false, error: validated.error });
    return;
  }

  try {
    const { filename, buffer, includedDist } = buildHospitalBundleZip(
      process.cwd(),
      validated.payload
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Bundle-Includes-Dist', includedDist ? 'true' : 'false');
    res.status(200).send(buffer);
  } catch {
    res.status(500).json({ ok: false, error: 'Failed to build hospital platform package.' });
  }
});

// Serve built production frontend when dist/ exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req: Request, res: Response) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ ok: false, error: 'API route not found.' });
      return;
    }
    const indexPath = path.resolve(DIST_DIR, 'index.html');
    if (indexPath.startsWith(DIST_DIR + path.sep) && fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
      return;
    }
    res.status(404).send('Production build not found. Run npm run build first.');
  });
}

// Clean JSON error handler without leaking stack traces
app.use((err: Error & { type?: string }, _req: Request, res: Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err && err.type === 'entity.too.large') {
    res.status(413).json({ ok: false, error: 'Payload exceeds 15MB limit.' });
    return;
  }
  res.status(500).json({ ok: false, error: 'Unexpected server error.' });
});

app.listen(PORT, HOST, () => {
  const ips = getLocalIpv4Addresses();
  console.log(`\nMultiv8X Technology — Local Hospital LAN Sync Server running on port ${PORT}`);
  console.log(`Local access:   http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`Hospital LAN:   http://${ip}:${PORT}`);
  }
  console.log(`Database file:  ${DB_PATH}\n`);
});
