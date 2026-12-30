import JSZip from 'jszip';
import { createInitialSeedState } from '../data/seedData';
import { HospitalRecord } from '../types/ehmp';
import { TenantOperationalData } from '../types/hospitalOps';
import { bootstrapTenantData } from './hospitalOpsStorage';

export interface HospitalBundleExportOptions {
  /** Optional live operational snapshot to pre-seed instead of fresh bootstrap data. */
  existingOpsData?: TenantOperationalData | null;
}

export interface HospitalBundleExportResult {
  filename: string;
  fullServerBundle: boolean;
  includedDist: boolean;
}

const TENANT_CODE_REGEX = /^[A-Z0-9][A-Z0-9._-]{1,63}$/;

const BUNDLED_RAW_FILES_STUB = [
  '// Stubbed inside exported hospital bundle to prevent recursive self-embedding.',
  'export const BUNDLED_RAW_FILES: Record<string, string> = {};',
  'export const BUNDLED_SRC_ASSET_URLS: Record<string, string> = {};',
  'export const BUNDLED_PUBLIC_FILES: string[] = [];',
  '',
].join('\n');

export function sanitizeHospitalTenantCode(raw: string): string {
  const cleaned = (raw || 'HOSP')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  return cleaned && TENANT_CODE_REGEX.test(cleaned) ? cleaned : 'HOSP';
}

export function buildHospitalSetupZipFilename(
  hospitalOrCode: Pick<HospitalRecord, 'tenantCode'> | string
): string {
  const rawCode = typeof hospitalOrCode === 'string' ? hospitalOrCode : hospitalOrCode.tenantCode;
  return `Multiv8X-${sanitizeHospitalTenantCode(rawCode)}-Complete-Hospital.zip`;
}

export function patchBundledPackageJson(rawPkg: string): string {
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

function getPublicEnvValue(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function buildHospitalEnvContent(tenantCode: string): string {
  const safeCode = sanitizeHospitalTenantCode(tenantCode);
  const lines: string[] = [];
  const supabaseUrl = getPublicEnvValue('VITE_SUPABASE_URL');
  const supabaseAnonKey = getPublicEnvValue('VITE_SUPABASE_ANON_KEY');
  if (supabaseUrl) lines.push(`VITE_SUPABASE_URL=${supabaseUrl}`);
  if (supabaseAnonKey) lines.push(`VITE_SUPABASE_ANON_KEY=${supabaseAnonKey}`);
  lines.push(`VITE_DEFAULT_TENANT_CODE=${safeCode}`);
  return lines.join('\r\n') + '\r\n';
}

export function buildHospitalNodeConfigJson(hospital: HospitalRecord): string {
  const safeCode = sanitizeHospitalTenantCode(hospital.tenantCode);
  return (
    JSON.stringify(
      {
        defaultTenantCode: safeCode,
        hospitalId: hospital.id,
        hospitalName: hospital.name,
      },
      null,
      2
    ) + '\r\n'
  );
}

export function buildHospitalSeedDbPayload(
  hospital: HospitalRecord,
  options: HospitalBundleExportOptions = {}
) {
  const safeCode = sanitizeHospitalTenantCode(hospital.tenantCode);
  const normalizedHospital: HospitalRecord = {
    ...hospital,
    tenantCode: safeCode,
    currency: 'NGN',
  };
  const baseControlPlane = createInitialSeedState();
  const controlPlane = {
    ...baseControlPlane,
    hospitals: [normalizedHospital],
  };
  const opsData = options.existingOpsData ?? bootstrapTenantData(normalizedHospital);
  return {
    normalizedHospital,
    controlPlane,
    opsData,
    seedDb: {
      version: 1,
      updatedAt: new Date().toISOString(),
      sourceClientId: 'hospital-bundle-seed',
      controlPlane,
      hospitalOps: {
        [normalizedHospital.id]: opsData,
      },
    },
  };
}

export function generateInstallHospitalServerBat(_tenantCode?: string): string {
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

export function generateSetupHospitalPs1(tenantCode: string): string {
  const safeCode = sanitizeHospitalTenantCode(tenantCode);
  return [
    '#Requires -RunAsAdministrator',
    '<#',
    '.SYNOPSIS',
    `    One-click Windows installer for Multiv8X Hospital LAN Server (${safeCode}).`,
    '.DESCRIPTION',
    '    Verifies Node.js LTS, installs dependencies with --legacy-peer-deps, builds the',
    '    production app, opens Windows Firewall TCP port 3000, registers the',
    '    Multiv8X-Hospital-Server boot startup task, starts the server, and prints the',
    '    Hospital LAN URL and initial Hospital Admin login instructions.',
    '#>',
    '',
    "$ErrorActionPreference = 'Stop'",
    '',
    '$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path',
    "$DataDir = Join-Path $ProjectRoot 'data'",
    "$NodeConfigPath = Join-Path $DataDir 'hospital-node.json'",
    "$DbPath = Join-Path $DataDir 'multiv8x-hospital-db.json'",
    "$EnvPath = Join-Path $ProjectRoot '.env'",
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
    '# 1. Check if Node.js and npm are installed',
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
    '# 2. Read pre-configured hospital-node.json',
    `$TenantCode = '${safeCode}'`,
    '$HospitalName = $TenantCode',
    'if (Test-Path $NodeConfigPath) {',
    '    try {',
    '        $Cfg = Get-Content -LiteralPath $NodeConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json',
    '        if ($Cfg.defaultTenantCode) { $TenantCode = ([string]$Cfg.defaultTenantCode).Trim().ToUpperInvariant() }',
    '        if ($Cfg.hospitalName) { $HospitalName = [string]$Cfg.hospitalName }',
    '    } catch {',
    "        Write-Host '[WARN] Could not parse data/hospital-node.json; using fallback tenant code.' -ForegroundColor Yellow",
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
    '# 5. Create launcher & register Multiv8X-Hospital-Server boot startup task',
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
    'for ($i = 0; $i -lt 25; $i++) {',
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
    "Write-Host ''",
    "Write-Host '  Initial Hospital Admin Login:' -ForegroundColor White",
    "Write-Host '    1. Open the Hospital LAN URL in Chrome or Edge.' -ForegroundColor Gray",
    "Write-Host '    2. Select the Primary Administrator from the dropdown.' -ForegroundColor Gray",
    "Write-Host '    3. Sign in with the default password: admin' -ForegroundColor Cyan",
    "Write-Host ''",
    '',
  ].join('\r\n');
}

export function generateHospitalSetupReadme(hospital: HospitalRecord): string {
  const safeCode = sanitizeHospitalTenantCode(hospital.tenantCode);
  const primaryAdmin = hospital.administrators[0];

  return [
    '====================================================================',
    '  Multiv8X Technology - Complete Hospital Installation Guide',
    `  Facility   : ${hospital.name}`,
    `  Tenant Code: ${safeCode}`,
    `  Location   : ${hospital.city}, ${hospital.country}`,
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
    '- Full runnable platform codebase   (src/, public/, supabase/, server.ts, package.json)',
    '- README-HOSPITAL-INSTALLATION.txt  This guide',
    '',
    'STEP 1: INSTALL ON THE HOSPITAL HOST PC',
    '---------------------------------------',
    '1. Install Node.js LTS (v20 or newer) from https://nodejs.org on the',
    '   hospital Host PC (Windows 10 / 11 recommended).',
    `2. Extract this entire ZIP archive to C:\\Multiv8X-${safeCode}\\`,
    '3. Right-click "Install-Hospital-Server.bat" and choose',
    '   "Run as administrator".',
    '4. The installer automatically:',
    '   - Verifies Node.js is installed',
    '   - Runs npm install --legacy-peer-deps and npm run build',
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
    'STEP 3: FIRST HOSPITAL ADMIN SIGN-IN',
    '------------------------------------',
    '1. Open http://localhost:3000 (on Host PC) or the Hospital LAN URL.',
    primaryAdmin
      ? `2. Select "${primaryAdmin.name}" (${primaryAdmin.email}) from the dropdown.`
      : '2. Select the Primary Administrator from the Hospital Admin dropdown.',
    '3. Enter the default password: admin',
    '4. Immediately update staff credentials and verify department rosters.',
    '',
    'DAILY AUTOMATIC BACKUPS',
    '-----------------------',
    'Local saves automatically write daily snapshots to:',
    '  data\\backups\\multiv8x-backup-YYYY-MM-DD.json (14-day retention).',
    '',
    '====================================================================',
    '',
  ].join('\r\n');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function addBinaryAssetsToBrowserZip(zip: JSZip): Promise<void> {
  const { BUNDLED_SRC_ASSET_URLS, BUNDLED_PUBLIC_FILES } = await import(
    './hospitalBundleRawFiles'
  );

  // Add binary files inside src/assets/* using Vite ?url entries
  await Promise.all(
    Object.entries(BUNDLED_SRC_ASSET_URLS).map(async ([rawPath, assetUrl]) => {
      const zipPath = rawPath.replace(/^\/+/, '');
      if (!zipPath || !assetUrl) return;
      try {
        const res = await fetch(assetUrl);
        if (!res.ok) return;
        zip.file(zipPath, await res.arrayBuffer(), { compression: 'STORE' });
      } catch {
        // Skip optional asset if unavailable offline
      }
    })
  );

  // Add files inside public/* verbatim (preserves PNG/JPG binaries and SW/manifest)
  await Promise.all(
    BUNDLED_PUBLIC_FILES.map(async (relPath) => {
      try {
        const res = await fetch(`/${relPath}`);
        if (!res.ok) return;
        const isBinary = /\.(png|jpe?g|webp|gif|ico|woff2?|pdf)$/i.test(relPath);
        zip.file(`public/${relPath}`, await res.arrayBuffer(), {
          compression: isBinary ? 'STORE' : 'DEFLATE',
          compressionOptions: isBinary ? undefined : { level: 6 },
        });
      } catch {
        // Skip optional public asset if unavailable offline
      }
    })
  );
}

/**
 * Bundles the unique, fully functional hospital platform into
 * `Multiv8X-${hospital.tenantCode}-Complete-Hospital.zip`.
 *
 * 1. First attempts `POST /api/bundle-hospital/:tenantCode` on the local Node/Express
 *    server to produce a full-project ZIP (including `dist/` when built).
 * 2. Even without the Express endpoint (static cloud hosting / preview), uses `JSZip`
 *    plus Vite's embedded project sources (`import.meta.glob`) to pack the ENTIRE
 *    runnable application codebase, `Install-Hospital-Server.bat`, `setup-hospital.ps1`,
 *    pre-seeded hospital files, and `.env` directly in the browser.
 */
export async function downloadCompleteHospitalBundle(
  hospital: HospitalRecord,
  options: HospitalBundleExportOptions = {}
): Promise<HospitalBundleExportResult> {
  const safeCode = sanitizeHospitalTenantCode(hospital.tenantCode);
  const filename = buildHospitalSetupZipFilename(safeCode);
  const { normalizedHospital, controlPlane, opsData, seedDb } = buildHospitalSeedDbPayload(
    hospital,
    options
  );
  const envContent = buildHospitalEnvContent(safeCode);

  // Preferred path: Server-side full project ZIP via /api/bundle-hospital/:tenantCode
  try {
    const res = await fetch(`/api/bundle-hospital/${encodeURIComponent(safeCode)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hospital: normalizedHospital,
        controlPlane,
        hospitalOpsData: opsData,
        envContent,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/zip')) {
      const includedDist = res.headers.get('x-bundle-includes-dist') === 'true';
      const blob = await res.blob();
      triggerBlobDownload(blob, filename);
      return { filename, fullServerBundle: true, includedDist };
    }
  } catch {
    // Fall back to complete browser-side JSZip bundle
  }

  // Complete Browser-Side Fallback using JSZip + Vite import.meta.glob
  const { BUNDLED_RAW_FILES } = await import('./hospitalBundleRawFiles');
  const zip = new JSZip();

  for (const [rawPath, content] of Object.entries(BUNDLED_RAW_FILES)) {
    const zipPath = rawPath.replace(/^\/+/, '');
    if (!zipPath || typeof content !== 'string') continue;
    const finalContent =
      zipPath === 'package.json' ? patchBundledPackageJson(content) : content;
    zip.file(zipPath, finalContent, {
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }

  // Keep exported project buildable without recursively embedding itself
  zip.file('src/services/hospitalBundleRawFiles.ts', BUNDLED_RAW_FILES_STUB, {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  // Pack binary/public assets faithfully without UTF-8 corruption
  await addBinaryAssetsToBrowserZip(zip);

  // Always inject hospital-specific installer & pre-seeded tenant files at ZIP root
  zip.file('Install-Hospital-Server.bat', generateInstallHospitalServerBat(safeCode));
  zip.file('setup-hospital.ps1', generateSetupHospitalPs1(safeCode));
  zip.file('data/hospital-node.json', buildHospitalNodeConfigJson(normalizedHospital));
  zip.file('data/multiv8x-hospital-db.json', JSON.stringify(seedDb, null, 2) + '\r\n');
  zip.file('.env', envContent);
  zip.file('README-HOSPITAL-INSTALLATION.txt', generateHospitalSetupReadme(normalizedHospital));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerBlobDownload(blob, filename);
  return { filename, fullServerBundle: true, includedDist: false };
}
