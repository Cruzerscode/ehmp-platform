import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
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

export interface HospitalSetupSeedHospital {
  id: string;
  tenantCode: string;
  name: string;
  type?: string;
  city?: string;
  state?: string;
  country?: string;
  address?: string;
  telephone?: string;
  email?: string;
  website?: string;
  timezone?: string;
  currency?: string;
  status?: string;
  deploymentType?: string;
  planId?: string;
  billingCycle?: string;
  subscriptionStatus?: string;
  registrationDate?: string;
  renewalDate?: string;
  bedCapacity?: number;
  occupiedBedsCount?: number;
  activeUsersCount?: number;
  storageUsedGb?: number;
  enabledModuleIds?: string[];
  branding?: Record<string, unknown>;
  administrators?: Array<{
    id?: string;
    name?: string;
    email?: string;
    role?: string;
    lastLogin?: string;
    status?: string;
  }>;
  [key: string]: unknown;
}

export interface HospitalSetupBundleRequest {
  tenantCode: string;
  hospital: HospitalSetupSeedHospital;
  controlPlane?: Record<string, unknown> | null;
  hospitalOpsData?: Record<string, unknown> | null;
  envContent?: string | null;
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

export function buildHospitalSetupZipFilename(tenantCode: string): string {
  return `Multiv8X-${sanitizeBundleCode(tenantCode)}-Complete-Hospital.zip`;
}

function patchBundledPackageJson(rawPkg: string): string {
  try {
    const pkg = JSON.parse(rawPkg) as Record<string, unknown>;
    const deps =
      pkg.dependencies && typeof pkg.dependencies === 'object' && !Array.isArray(pkg.dependencies)
        ? { ...(pkg.dependencies as Record<string, string>) }
        : {};
    const devDeps =
      pkg.devDependencies &&
      typeof pkg.devDependencies === 'object' &&
      !Array.isArray(pkg.devDependencies)
        ? { ...(pkg.devDependencies as Record<string, string>) }
        : {};

    deps['react-is'] = '^19.0.0';
    devDeps['esbuild'] = '^0.28.0';
    if (Object.prototype.hasOwnProperty.call(deps, 'esbuild')) {
      deps['esbuild'] = '^0.28.0';
    }

    pkg.dependencies = deps;
    pkg.devDependencies = devDeps;
    return JSON.stringify(pkg, null, 2) + '\n';
  } catch {
    return rawPkg;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeEnvContent(rawEnv: string, safeCode: string): string {
  const lines = rawEnv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((trimmed) => /^VITE_(DEFAULT_TENANT_CODE|SUPABASE_URL|SUPABASE_ANON_KEY)=/.test(trimmed))
    .filter((trimmed) => !trimmed.startsWith('VITE_DEFAULT_TENANT_CODE='));

  const serverSupabaseUrl = (process.env.VITE_SUPABASE_URL || '').trim();
  const serverSupabaseKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const hasUrl = lines.some((l) => l.startsWith('VITE_SUPABASE_URL='));
  const hasKey = lines.some((l) => l.startsWith('VITE_SUPABASE_ANON_KEY='));

  if (!hasUrl && serverSupabaseUrl) lines.push(`VITE_SUPABASE_URL=${serverSupabaseUrl}`);
  if (!hasKey && serverSupabaseKey) lines.push(`VITE_SUPABASE_ANON_KEY=${serverSupabaseKey}`);
  lines.push(`VITE_DEFAULT_TENANT_CODE=${safeCode}`);
  return lines.join('\r\n') + '\r\n';
}

export function buildServerInstallHospitalBat(_tenantCode?: string): string {
  return [
    '@echo off',
    'cd /d "%~dp0"',
    'title Multiv8X Hospital Server Installer — %~n0',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (',
    '    powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    '    exit /b',
    ')',
    'cd /d "%~dp0"',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-hospital.ps1"',
    'echo.',
    'pause',
    '',
  ].join('\r\n');
}

export function buildServerSetupHospitalPs1(tenantCode: string): string {
  const safeCode = sanitizeBundleCode(tenantCode);
  return [
    '#Requires -RunAsAdministrator',
    '<#',
    '.SYNOPSIS',
    `    One-click Windows installer for Multiv8X Hospital LAN Server (${safeCode}).`,
    '.DESCRIPTION',
    '    Installs dependencies if missing, builds the production app if needed,',
    '    opens Windows Firewall TCP port 3000, registers the Multiv8X-Hospital-Server',
    '    Windows startup task, starts the server, and prints the hospital LAN URL.',
    '#>',
    '',
    "$ErrorActionPreference = 'Stop'",
    '',
    '$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path',
    "$DataDir = Join-Path $ProjectRoot 'data'",
    "$NodeConfigPath = Join-Path $DataDir 'hospital-node.json'",
    "$DbPath = Join-Path $DataDir 'multiv8x-hospital-db.json'",
    "$EnvPath = Join-Path $ProjectRoot '.env'",
    "$NodeModulesPath = Join-Path $ProjectRoot 'node_modules'",
    "$DistIndexPath = Join-Path $ProjectRoot 'dist\\index.html'",
    "$PackageJsonPath = Join-Path $ProjectRoot 'package.json'",
    "$FirewallRuleName = 'Multiv8X Hospital LAN Server'",
    "$TaskName = 'Multiv8X-Hospital-Server'",
    '$Port = 3000',
    '$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)',
    '',
    "Write-Host ''",
    "Write-Host 'Multiv8X Hospital Server Setup' -ForegroundColor Cyan",
    "Write-Host '------------------------------' -ForegroundColor DarkGray",
    'Write-Host "Installation folder: $ProjectRoot" -ForegroundColor Gray',
    "Write-Host ''",
    '',
    '# 1. Verify Node.js and npm are installed',
    '$NodeCmd = Get-Command node -ErrorAction SilentlyContinue',
    '$NpmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue',
    'if (-not $NpmCmd) { $NpmCmd = Get-Command npm -ErrorAction SilentlyContinue }',
    'if (-not $NodeCmd -or -not $NpmCmd) {',
    "    Write-Host '[ERROR] Node.js is not installed or not found in PATH.' -ForegroundColor Red",
    "    Write-Host '        Please download and install Node.js LTS from:' -ForegroundColor Yellow",
    "    Write-Host '        https://nodejs.org' -ForegroundColor Cyan",
    "    Write-Host '        Then re-run Install-Hospital-Server.bat as Administrator.' -ForegroundColor Yellow",
    "    exit 1",
    '}',
    '',
    '# 2. Read pre-configured hospital-node.json (or fall back to embedded tenant code)',
    `$TenantCode = '${safeCode}'`,
    '$HospitalName = $TenantCode',
    'if (Test-Path $NodeConfigPath) {',
    '    try {',
    '        $Cfg = Get-Content -LiteralPath $NodeConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json',
    '        if ($Cfg.defaultTenantCode) { $TenantCode = ([string]$Cfg.defaultTenantCode).Trim().ToUpperInvariant() }',
    '        if ($Cfg.hospitalName) { $HospitalName = [string]$Cfg.hospitalName }',
    '    } catch {',
    "        Write-Host '[WARN] Could not parse data/hospital-node.json; using fallback code.' -ForegroundColor Yellow",
    '    }',
    '} else {',
    '    if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }',
    '    $CfgJson = (@{ defaultTenantCode = $TenantCode; hospitalName = $HospitalName } | ConvertTo-Json -Compress)',
    '    [System.IO.File]::WriteAllText($NodeConfigPath, $CfgJson, $Utf8NoBom)',
    '}',
    'Write-Host "[OK] Hospital: $HospitalName ($TenantCode)" -ForegroundColor Green',
    '',
    'if (-not (Test-Path $PackageJsonPath)) {',
    "    throw 'package.json is missing from this folder. Extract the entire ZIP archive before running Install-Hospital-Server.bat.'",
    '}',
    '',
    '# 3. Install dependencies and build production frontend',
    'Push-Location $ProjectRoot',
    'try {',
    "    Write-Host '[..] Running npm install --legacy-peer-deps...' -ForegroundColor Cyan",
    '    & $NpmCmd.Source install --legacy-peer-deps',
    '    if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE." }',
    "    Write-Host '[OK] Dependencies installed.' -ForegroundColor Green",
    '',
    "    Write-Host '[..] Running npm run build...' -ForegroundColor Cyan",
    '    & $NpmCmd.Source run build',
    '    if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE." }',
    "    Write-Host '[OK] Production build complete.' -ForegroundColor Green",
    '} finally {',
    '    Pop-Location',
    '}',
    '',
    '# 4. Open Windows Firewall inbound TCP port 3000',
    'try {',
    '    $ExistingRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue',
    '    if ($ExistingRule) { Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue }',
    '    New-NetFirewallRule -DisplayName $FirewallRuleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Profile Any -Description \'Allows LAN workstations to access the Multiv8X Hospital Server.\' | Out-Null',
    '    Write-Host "[OK] Windows Firewall rule enabled (TCP $Port)." -ForegroundColor Green',
    '} catch {',
    '    Write-Host "[WARN] Firewall rule could not be updated: $($_.Exception.Message)" -ForegroundColor Yellow',
    '}',
    '',
    '# 5. Create silent launcher & register boot startup Scheduled Task',
    '$NodeDir = Split-Path -Parent $NodeCmd.Source',
    '$NpmExe = $NpmCmd.Source',
    "$LauncherDir = Join-Path $ProjectRoot 'installer'",
    'if (-not (Test-Path $LauncherDir)) { New-Item -ItemType Directory -Path $LauncherDir -Force | Out-Null }',
    "$LauncherPath = Join-Path $LauncherDir 'start-server.cmd'",
    '$LauncherLines = @(',
    "    '@echo off',",
    '    "set `"PATH=$NodeDir;%PATH%`"",',
    '    "cd /d `"$ProjectRoot`"",',
    '    "set `"PORT=$Port`"",',
    '    "`"$NpmExe`" start"',
    ')',
    '[System.IO.File]::WriteAllLines($LauncherPath, $LauncherLines, $Utf8NoBom)',
    '',
    '$ExistingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue',
    'if ($ExistingTask) {',
    '    try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}',
    '    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue',
    '}',
    '',
    '$TaskAction = New-ScheduledTaskAction -Execute \'powershell.exe\' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"Start-Process -FilePath \'$LauncherPath\' -WindowStyle Hidden -Wait`"" -WorkingDirectory $ProjectRoot',
    '$TaskTrigger = New-ScheduledTaskTrigger -AtStartup',
    "$TaskPrincipal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest",
    '$TaskSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)',
    "Register-ScheduledTask -TaskName $TaskName -Action $TaskAction -Trigger $TaskTrigger -Principal $TaskPrincipal -Settings $TaskSettings -Description 'Auto-starts the Multiv8X Technology Hospital LAN Server silently on Windows boot.' | Out-Null",
    'Write-Host "[OK] Registered Windows boot task: $TaskName" -ForegroundColor Green',
    '',
    '# 6. Start the server immediately and wait for readiness',
    'Start-ScheduledTask -TaskName $TaskName',
    "Write-Host '[..] Starting Multiv8X Hospital Server...' -ForegroundColor Cyan",
    '$Ready = $false',
    'for ($i = 0; $i -lt 20; $i++) {',
    '    Start-Sleep -Seconds 1',
    '    try {',
    '        $Check = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/node-config" -TimeoutSec 2',
    '        if ($Check -and $Check.defaultTenantCode -eq $TenantCode) { $Ready = $true; break }',
    '    } catch {}',
    '}',
    'if ($Ready) {',
    '    Write-Host "[OK] Hospital server is live for $TenantCode!" -ForegroundColor Green',
    '} else {',
    '    Write-Host "[WARN] Task started. Wait a few seconds and open the URL below." -ForegroundColor Yellow',
    '}',
    '',
    '# 7. Detect primary LAN IPv4 address & create Public Desktop shortcut',
    '$LanIp = $null',
    'try {',
    '    $Candidates = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object { $_.IPAddress -notlike \'127.*\' -and $_.IPAddress -notlike \'169.254.*\' -and $_.InterfaceAlias -notmatch \'Loopback|vEthernet|VirtualBox|VMware\' } | Sort-Object -Property @{ Expression = { if ($_.IPAddress -like \'192.168.*\') { 0 } elseif ($_.IPAddress -like \'10.*\') { 1 } elseif ($_.IPAddress -match \'^172\\.(1[6-9]|2[0-9]|3[0-1])\\.\') { 2 } else { 3 } } }',
    '    if ($Candidates) { $LanIp = ($Candidates | Select-Object -First 1).IPAddress }',
    '} catch { $LanIp = $null }',
    "if (-not $LanIp) { $LanIp = 'localhost' }",
    '$LanUrl = "http://${LanIp}:${Port}"',
    '',
    "$PublicDesktop = [Environment]::GetFolderPath('CommonDesktopDirectory')",
    "$ShortcutPath = Join-Path $PublicDesktop 'Multiv8X Hospital Portal.url'",
    "[System.IO.File]::WriteAllLines($ShortcutPath, @('[InternetShortcut]', \"URL=$LanUrl\", 'IconIndex=0'), $Utf8NoBom)",
    '',
    "Write-Host ''",
    "Write-Host '====================================================================' -ForegroundColor Green",
    "Write-Host '  Multiv8X Hospital Server is Ready!' -ForegroundColor Green",
    "Write-Host '====================================================================' -ForegroundColor Green",
    'Write-Host "  Hospital             : $HospitalName ($TenantCode)" -ForegroundColor White',
    'Write-Host "  Host PC Local URL    : http://localhost:${Port}" -ForegroundColor White',
    'Write-Host "  Hospital LAN URL     : $LanUrl" -ForegroundColor Cyan',
    'Write-Host "  Super-Admin Console  : $LanUrl/super-admin" -ForegroundColor DarkGray',
    'Write-Host "  Database File        : $DbPath" -ForegroundColor DarkGray',
    'Write-Host "  Env File             : $EnvPath" -ForegroundColor DarkGray',
    "Write-Host ''",
    "Write-Host '  Open the Hospital LAN URL on Reception, Nurse, Doctor, Lab, and' -ForegroundColor Gray",
    "Write-Host '  Pharmacy computers connected to this hospital Wi-Fi / LAN router.' -ForegroundColor Gray",
    "Write-Host '  Initial Admin Login: Select Primary Admin, password: admin' -ForegroundColor Gray",
    "Write-Host ''",
    '',
  ].join('\r\n');
}

export function buildServerHospitalSetupReadme(hospital: HospitalSetupSeedHospital): string {
  const safeCode = sanitizeBundleCode(hospital.tenantCode);
  const primaryAdmin = Array.isArray(hospital.administrators) ? hospital.administrators[0] : undefined;
  const location = [hospital.city, hospital.country].filter(Boolean).join(', ') || 'On-Premise Facility';

  return [
    '====================================================================',
    '  Multiv8X Technology - Hospital Installation & Deployment Guide',
    `  Facility   : ${hospital.name || safeCode}`,
    `  Tenant Code: ${safeCode}`,
    `  Location   : ${location}`,
    `  Packaged   : ${new Date().toISOString()}`,
    '====================================================================',
    '',
    'INCLUDED FILES',
    '--------------',
    '- Install-Hospital-Server.bat       One-click Windows Host PC installer',
    '- setup-hospital.ps1                Automated provisioning script',
    '- data/hospital-node.json           Locked tenant configuration',
    '- data/multiv8x-hospital-db.json    Pre-seeded offline-ready hospital DB',
    '- .env                              Hospital runtime environment config',
    '- README-HOSPITAL-INSTALLATION.txt  This guide',
    '- Platform source & build files     (src/, public/, supabase/, server.ts, dist/)',
    '',
    'STEP 1: INSTALL ON THE HOSPITAL HOST PC',
    '---------------------------------------',
    '1. Install Node.js LTS (v20 or newer) from https://nodejs.org on the',
    '   hospital Host PC (Windows 10 / 11 recommended).',
    `2. Extract this entire ZIP archive to C:\\Multiv8X-${safeCode}\\`,
    '3. Right-click "Install-Hospital-Server.bat" and choose',
    '   "Run as administrator".',
    '4. The installer automatically:',
    '   - Installs npm dependencies if node_modules is missing',
    '   - Builds dist/ if a pre-built production bundle is not present',
    '   - Opens Windows Firewall TCP port 3000 for local LAN access',
    '   - Registers the "Multiv8X-Hospital-Server" Windows boot startup task',
    '   - Starts the hospital server immediately',
    '   - Prints your Hospital LAN URL (example: http://192.168.1.50:3000)',
    '   - Creates a Desktop shortcut for hospital staff',
    '',
    'STEP 2: CONNECT DEPARTMENT WORKSTATIONS OVER LAN',
    '------------------------------------------------',
    'Ensure all hospital PCs and tablets are connected to the same Wi-Fi',
    'or Ethernet router as the Host PC. Open Chrome or Edge and visit the',
    'Hospital LAN URL printed by the installer on:',
    '  - Reception / Front Desk PCs',
    '  - Nurses Station PCs',
    '  - Doctors Consultation PCs',
    '  - Laboratory PCs',
    '  - Pharmacy PCs',
    '',
    'All workstations sync automatically in real time with the Host PC',
    'database even with zero internet connectivity.',
    '',
    'STEP 3: FIRST HOSPITAL ADMIN SIGN-IN',
    '------------------------------------',
    '1. Open http://localhost:3000 (on Host PC) or the Hospital LAN URL.',
    primaryAdmin?.name
      ? `2. Select "${primaryAdmin.name}" (${primaryAdmin.email || 'Hospital Admin'}) from the dropdown.`
      : '2. Select the Primary Administrator from the Hospital Admin dropdown.',
    '3. Enter the default password: admin',
    '4. Immediately update staff credentials and verify department rosters.',
    '',
    'DAILY AUTOMATIC BACKUPS',
    '-----------------------',
    'Local saves automatically write daily snapshots to:',
    '  data\\backups\\multiv8x-backup-YYYY-MM-DD.json (14-day retention).',
    '',
    'CLOUD DEPLOYMENT OPTION (VERCEL + SUPABASE)',
    '-------------------------------------------',
    'If deploying in the cloud, import supabase/schema.sql into Supabase,',
    'deploy with vercel.json, and configure VITE_SUPABASE_URL,',
    'VITE_SUPABASE_ANON_KEY, and VITE_DEFAULT_TENANT_CODE=' + safeCode + '.',
    '',
    '====================================================================',
    '',
  ].join('\r\n');
}

export function readHospitalFromLocalDb(
  projectRoot: string,
  tenantCode: string
): { hospital: HospitalSetupSeedHospital; controlPlane: Record<string, unknown> | null; hospitalOpsData: Record<string, unknown> | null } | null {
  const safeCode = sanitizeBundleCode(tenantCode);
  const dbPath = path.resolve(projectRoot, 'data', 'multiv8x-hospital-db.json');
  const dataDir = path.resolve(projectRoot, 'data');
  if (!dbPath.startsWith(dataDir + path.sep) || !fs.existsSync(dbPath)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(dbPath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) return null;

    const controlPlane = isPlainObject(parsed.controlPlane) ? parsed.controlPlane : null;
    const hospitals = controlPlane && Array.isArray(controlPlane.hospitals) ? controlPlane.hospitals : [];
    const match = hospitals.find((entry) => {
      if (!isPlainObject(entry)) return false;
      const entryCode = typeof entry.tenantCode === 'string' ? sanitizeBundleCode(entry.tenantCode) : '';
      const entryId = typeof entry.id === 'string' ? sanitizeBundleCode(entry.id) : '';
      return entryCode === safeCode || entryId === safeCode;
    });

    if (!match || !isPlainObject(match)) return null;
    const hospitalId = typeof match.id === 'string' ? match.id : `HOSP-${safeCode}`;
    const opsMap = isPlainObject(parsed.hospitalOps) ? parsed.hospitalOps : null;
    const hospitalOpsData = opsMap && isPlainObject(opsMap[hospitalId]) ? opsMap[hospitalId] : null;

    return {
      hospital: {
        ...match,
        id: hospitalId,
        tenantCode: safeCode,
        name: typeof match.name === 'string' && match.name.trim() ? match.name : `Hospital ${safeCode}`,
        currency: 'NGN',
      },
      controlPlane,
      hospitalOpsData,
    };
  } catch {
    return null;
  }
}

export function createFallbackHospitalSeed(tenantCode: string): HospitalSetupSeedHospital {
  const safeCode = sanitizeBundleCode(tenantCode);
  const now = new Date().toISOString().slice(0, 10);
  const renewal = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return {
    id: `HOSP-${safeCode}`,
    tenantCode: safeCode,
    name: `Multiv8X Hospital (${safeCode})`,
    type: 'General Hospital',
    city: 'Lagos',
    state: 'Lagos',
    country: 'Nigeria',
    address: 'Main Hospital Road',
    telephone: '+234 000 000 0000',
    email: `admin@${safeCode.toLowerCase()}.local`,
    website: '',
    timezone: 'Africa/Lagos',
    currency: 'NGN',
    status: 'active',
    deploymentType: 'on-premise',
    planId: 'plan-enterprise',
    billingCycle: 'annual',
    subscriptionStatus: 'active',
    registrationDate: now,
    renewalDate: renewal,
    bedCapacity: 100,
    activeUsersCount: 1,
    storageUsedGb: 1,
    enabledModuleIds: [
      'mod-patient',
      'mod-emr',
      'mod-appointments',
      'mod-clinical',
      'mod-lab',
      'mod-radiology',
      'mod-pharmacy',
      'mod-billing',
      'mod-wards',
    ],
    branding: {
      primaryColor: '#0B1628',
      accentColor: '#E52421',
      tagline: 'Enterprise Healthcare Operations',
      loginWelcomeTitle: 'Hospital Staff Portal',
    },
    administrators: [
      {
        id: `ADM-${safeCode}-1`,
        name: 'Primary Administrator',
        email: `admin@${safeCode.toLowerCase()}.local`,
        role: 'Primary Administrator',
        lastLogin: new Date().toISOString(),
        status: 'active',
      },
    ],
  };
}

export function validateHospitalSetupRequest(
  tenantCodeParam: string,
  body: unknown
): { ok: true; data: HospitalSetupBundleRequest } | { ok: false; error: string } {
  const safeCode = sanitizeBundleCode(tenantCodeParam);
  if (!safeCode || !TENANT_CODE_REGEX.test(safeCode)) {
    return { ok: false, error: 'Invalid hospital tenant code.' };
  }

  if (body === undefined || body === null) {
    return {
      ok: true,
      data: {
        tenantCode: safeCode,
        hospital: createFallbackHospitalSeed(safeCode),
      },
    };
  }

  if (!isPlainObject(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const rawHospital = isPlainObject(body.hospital) ? body.hospital : null;
  const fallback = createFallbackHospitalSeed(safeCode);
  const hospital: HospitalSetupSeedHospital = rawHospital
    ? {
        ...fallback,
        ...rawHospital,
        id:
          typeof rawHospital.id === 'string' && rawHospital.id.trim()
            ? rawHospital.id.trim().slice(0, 120)
            : fallback.id,
        tenantCode: safeCode,
        name:
          typeof rawHospital.name === 'string' && rawHospital.name.trim()
            ? rawHospital.name.trim().slice(0, 200)
            : fallback.name,
        currency: 'NGN',
      }
    : fallback;

  return {
    ok: true,
    data: {
      tenantCode: safeCode,
      hospital,
      controlPlane: isPlainObject(body.controlPlane) ? body.controlPlane : null,
      hospitalOpsData: isPlainObject(body.hospitalOpsData) ? body.hospitalOpsData : null,
      envContent: typeof body.envContent === 'string' ? body.envContent : null,
    },
  };
}

function addDirectoryToJsZip(
  rootDir: string,
  relDir: string,
  zip: JSZip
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
    if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) continue;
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
      addDirectoryToJsZip(rootDir, childRel, zip);
    } else if (stat.isFile()) {
      if (stat.size > 20 * 1024 * 1024) continue;
      const ext = path.extname(name).toLowerCase();
      const buffer = fs.readFileSync(childAbs);
      zip.file(normalizedRel, buffer, {
        compression: PRECOMPRESSED_EXTENSIONS.has(ext) ? 'STORE' : 'DEFLATE',
        compressionOptions: PRECOMPRESSED_EXTENSIONS.has(ext) ? undefined : { level: 6 },
      });
    }
  }
}

export async function buildCompleteHospitalSetupZip(
  projectRoot: string,
  request: HospitalSetupBundleRequest
): Promise<{ filename: string; buffer: Buffer; includedDist: boolean }> {
  const resolvedRoot = path.resolve(projectRoot);
  const safeCode = sanitizeBundleCode(request.tenantCode);
  const filename = buildHospitalSetupZipFilename(safeCode);
  const zip = new JSZip();

  // 1. Add allowlisted root configuration and server files
  for (const relFile of ROOT_FILES_ALLOWLIST) {
    const absFile = path.resolve(resolvedRoot, relFile);
    if (!absFile.startsWith(resolvedRoot + path.sep) || !fs.existsSync(absFile)) continue;
    try {
      const stat = fs.lstatSync(absFile);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      if (relFile === 'package.json') {
        const rawPkg = fs.readFileSync(absFile, 'utf8');
        zip.file(relFile, patchBundledPackageJson(rawPkg), {
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });
      } else {
        zip.file(relFile, fs.readFileSync(absFile), {
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });
      }
    } catch {
      // Skip unreadable optional files
    }
  }

  // 2. Add allowlisted platform directories (src/, public/, supabase/, installer/, and dist/ if built)
  for (const relDir of DIRECTORIES_ALLOWLIST) {
    addDirectoryToJsZip(resolvedRoot, relDir, zip);
  }

  // Stub hospitalBundleRawFiles.ts inside the exported ZIP so rebuilding on a hospital PC stays lean
  zip.file(
    'src/services/hospitalBundleRawFiles.ts',
    [
      '// Stubbed inside exported hospital bundle to prevent recursive self-embedding.',
      'export const BUNDLED_RAW_FILES: Record<string, string> = {};',
      'export const BUNDLED_SRC_ASSET_URLS: Record<string, string> = {};',
      'export const BUNDLED_PUBLIC_FILES: string[] = [];',
      '',
    ].join('\n'),
    {
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    }
  );

  const includedDist = fs.existsSync(path.resolve(resolvedRoot, 'dist', 'index.html'));

  // 3. Inject hospital-specific files at the root of the ZIP archive
  const hospital: HospitalSetupSeedHospital = {
    ...request.hospital,
    tenantCode: safeCode,
    currency: 'NGN',
  };

  const nodeConfig = {
    defaultTenantCode: safeCode,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
  };

  const controlPlane = request.controlPlane
    ? {
        ...request.controlPlane,
        hospitals: [hospital],
      }
    : {
        hospitals: [hospital],
        plans: [],
        modules: [],
        deployments: [],
        licenses: [],
        platformUsers: [],
        activityLogs: [],
        settings: {},
      };

  const seedDb = {
    version: 1,
    updatedAt: new Date().toISOString(),
    sourceClientId: 'hospital-bundle-seed',
    controlPlane,
    hospitalOps: request.hospitalOpsData ? { [hospital.id]: request.hospitalOpsData } : {},
  };

  const envContent = sanitizeEnvContent(request.envContent || '', safeCode);

  zip.file('data/hospital-node.json', JSON.stringify(nodeConfig, null, 2) + '\r\n', {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  zip.file('data/multiv8x-hospital-db.json', JSON.stringify(seedDb, null, 2) + '\r\n', {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  zip.file('.env', envContent, {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  zip.file('Install-Hospital-Server.bat', buildServerInstallHospitalBat(safeCode), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  zip.file('setup-hospital.ps1', buildServerSetupHospitalPs1(safeCode), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  zip.file('README-HOSPITAL-INSTALLATION.txt', buildServerHospitalSetupReadme(hospital), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    filename,
    buffer,
    includedDist,
  };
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
    if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) continue;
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
