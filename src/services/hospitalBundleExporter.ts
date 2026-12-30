import JSZip from 'jszip';
import schemaSqlRaw from '../../supabase/schema.sql?raw';
import vercelJsonRaw from '../../vercel.json?raw';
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
  return `Multiv8X-${sanitizeHospitalTenantCode(rawCode)}-Hospital-Setup.zip`;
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

export function generateInstallHospitalServerBat(tenantCode: string): string {
  const safeCode = sanitizeHospitalTenantCode(tenantCode);
  return [
    '@echo off',
    'setlocal EnableExtensions',
    '',
    ':: Self-elevate to Administrator privileges if not already elevated',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (',
    `    echo Requesting Administrator privileges for Multiv8X Hospital Server (${safeCode})...`,
    '    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    '    exit /b %errorLevel%',
    ')',
    '',
    'cd /d "%~dp0"',
    `title Multiv8X Technology - Hospital Server Installer (${safeCode})`,
    '',
    'echo.',
    'echo ====================================================================',
    `echo   Multiv8X Technology - One-Click Hospital Server Setup (${safeCode})`,
    'echo ====================================================================',
    'echo.',
    '',
    'if not exist "%~dp0setup-hospital.ps1" (',
    '    echo [ERROR] setup-hospital.ps1 was not found next to this installer.',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-hospital.ps1"',
    'set "EXIT_CODE=%errorLevel%"',
    '',
    'echo.',
    'if not "%EXIT_CODE%"=="0" (',
    '    echo [ERROR] Setup exited with code %EXIT_CODE%. Review the messages above.',
    ')',
    'pause',
    'exit /b %EXIT_CODE%',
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
    '$NodeCmd = Get-Command node -ErrorAction SilentlyContinue',
    '$NpmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue',
    'if (-not $NpmCmd) { $NpmCmd = Get-Command npm -ErrorAction SilentlyContinue }',
    'if (-not $NodeCmd -or -not $NpmCmd) {',
    "    throw 'Node.js LTS / npm is not installed or not in PATH. Install Node.js LTS from https://nodejs.org and re-run Install-Hospital-Server.bat.'",
    '}',
    '',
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
    "    throw 'Application files (package.json, src/, server.ts) are missing from this folder. Copy the contents of this setup kit into your Multiv8X platform folder and re-run Install-Hospital-Server.bat.'",
    '}',
    '',
    'Push-Location $ProjectRoot',
    'try {',
    '    if (-not (Test-Path $NodeModulesPath)) {',
    "        Write-Host '[..] Installing dependencies (npm install --legacy-peer-deps)...' -ForegroundColor Cyan",
    '        & $NpmCmd.Source install --legacy-peer-deps',
    '        if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE." }',
    "        Write-Host '[OK] Dependencies installed.' -ForegroundColor Green",
    '    } else {',
    "        Write-Host '[OK] node_modules already present.' -ForegroundColor DarkGreen",
    '    }',
    '',
    '    if (-not (Test-Path $DistIndexPath)) {',
    "        Write-Host '[..] Building production hospital portal (npm run build)...' -ForegroundColor Cyan",
    '        & $NpmCmd.Source run build',
    '        if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE." }',
    "        Write-Host '[OK] Production build complete.' -ForegroundColor Green",
    '    } else {',
    "        Write-Host '[OK] Pre-built dist/ bundle found.' -ForegroundColor DarkGreen",
    '    }',
    '} finally {',
    '    Pop-Location',
    '}',
    '',
    'try {',
    '    $ExistingRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue',
    '    if ($ExistingRule) { Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue }',
    '    New-NetFirewallRule -DisplayName $FirewallRuleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Profile Any -Description \'Allows LAN workstations to access the Multiv8X Hospital Server.\' | Out-Null',
    '    Write-Host "[OK] Windows Firewall rule enabled (TCP $Port)." -ForegroundColor Green',
    '} catch {',
    '    Write-Host "[WARN] Firewall rule could not be updated: $($_.Exception.Message)" -ForegroundColor Yellow',
    '}',
    '',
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

export function generateHospitalSetupReadme(hospital: HospitalRecord): string {
  const safeCode = sanitizeHospitalTenantCode(hospital.tenantCode);
  const primaryAdmin = hospital.administrators[0];

  return [
    '====================================================================',
    '  Multiv8X Technology - Hospital Installation & Deployment Guide',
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
    '- supabase/schema.sql               Cloud PostgreSQL schema (optional)',
    '- vercel.json                       Cloud SPA hosting config (optional)',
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
    'CLOUD DEPLOYMENT OPTION (VERCEL + SUPABASE)',
    '-------------------------------------------',
    'If deploying in the cloud, import supabase/schema.sql into Supabase,',
    'deploy with vercel.json, and configure VITE_SUPABASE_URL,',
    `VITE_SUPABASE_ANON_KEY, and VITE_DEFAULT_TENANT_CODE=${safeCode}.`,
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

/**
 * Bundles the unique, fully functional hospital platform into
 * `Multiv8X-${hospital.tenantCode}-Hospital-Setup.zip`.
 *
 * 1. First attempts `POST /api/bundle-hospital/:tenantCode` on the local Node/Express
 *    server to produce a full-project ZIP including `src/`, `public/`, `supabase/`,
 *    `server.ts`, `dist/` (when built), installer scripts, and pre-seeded hospital files.
 * 2. Falls back to client-side `JSZip` packaging when running on static cloud hosting,
 *    bundling the complete Windows installation & deployment kit.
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
    // Fall back to browser-side JSZip kit if running without local Express bundler
  }

  // Browser / Cloud Fallback using JSZip
  const zip = new JSZip();
  zip.file('Install-Hospital-Server.bat', generateInstallHospitalServerBat(safeCode));
  zip.file('setup-hospital.ps1', generateSetupHospitalPs1(safeCode));
  zip.file('data/hospital-node.json', buildHospitalNodeConfigJson(normalizedHospital));
  zip.file('data/multiv8x-hospital-db.json', JSON.stringify(seedDb, null, 2) + '\r\n');
  zip.file('.env', envContent);
  zip.file('supabase/schema.sql', schemaSqlRaw);
  zip.file('vercel.json', vercelJsonRaw);
  zip.file('README-HOSPITAL-INSTALLATION.txt', generateHospitalSetupReadme(normalizedHospital));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerBlobDownload(blob, filename);
  return { filename, fullServerBundle: false, includedDist: false };
}
