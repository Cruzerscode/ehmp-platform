import { createInitialSeedState } from '../data/seedData';
import { HospitalRecord } from '../types/ehmp';
import { bootstrapTenantData } from './hospitalOpsStorage';

export interface NodeProvisioningOptions {
  /** Optional live operational data snapshot for this hospital to pre-seed instead of empty bootstrap data. */
  existingOpsData?: ReturnType<typeof bootstrapTenantData> | null;
}

/**
 * Safely sanitizes a hospital tenant code for filenames and config keys.
 */
export function sanitizeInstallerCode(raw: string): string {
  const cleaned = (raw || 'HOSP').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '-');
  return cleaned.replace(/-+/g, '-').slice(0, 64) || 'HOSP';
}

/**
 * Encodes a UTF-8 string to Base64 safely across all browsers and Unicode characters.
 */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Splits Base64 into neat lines so embedded script payloads stay readable and line-length safe.
 */
function wrapBase64(b64: string, width = 100): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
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

export function buildHospitalNodeInstallerFilename(hospital: Pick<HospitalRecord, 'tenantCode'>): string {
  return `Setup-Multiv8X-${sanitizeInstallerCode(hospital.tenantCode)}.bat`;
}

export function generateHospitalNodeInstallerContent(
  hospital: HospitalRecord,
  options: NodeProvisioningOptions = {}
): string {
  const safeCode = sanitizeInstallerCode(hospital.tenantCode);
  const nowIso = new Date().toISOString();

  // 1. Runtime hospital-node.json
  const nodeConfig = {
    defaultTenantCode: safeCode,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
  };
  const nodeConfigB64 = utf8ToBase64(JSON.stringify(nodeConfig, null, 2));

  // 2. Pre-seeded offline-ready multiv8x-hospital-db.json
  const baseControlPlane = createInitialSeedState();
  const controlPlane = {
    ...baseControlPlane,
    hospitals: [hospital],
  };
  const opsData = options.existingOpsData ?? bootstrapTenantData(hospital);
  const seedDb = {
    version: 1,
    updatedAt: nowIso,
    sourceClientId: 'installer-seed',
    controlPlane,
    hospitalOps: {
      [hospital.id]: opsData,
    },
  };
  const seedDbB64 = wrapBase64(utf8ToBase64(JSON.stringify(seedDb)));

  // 3. .env file contents (includes public Supabase vars only if configured in the control plane)
  const supabaseUrl = getPublicEnvValue('VITE_SUPABASE_URL');
  const supabaseAnonKey = getPublicEnvValue('VITE_SUPABASE_ANON_KEY');
  const envLines: string[] = [];
  if (supabaseUrl) envLines.push(`VITE_SUPABASE_URL=${supabaseUrl}`);
  if (supabaseAnonKey) envLines.push(`VITE_SUPABASE_ANON_KEY=${supabaseAnonKey}`);
  envLines.push(`VITE_DEFAULT_TENANT_CODE=${safeCode}`);
  const envB64 = utf8ToBase64(envLines.join('\r\n') + '\r\n');

  const safeDisplayCode = safeCode;

  const batLines = [
    '@echo off',
    'setlocal EnableExtensions',
    '',
    ':: Self-elevate to Administrator privileges if not already elevated',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (',
    `    echo Requesting Administrator privileges for Multiv8X Hospital Node (${safeDisplayCode})...`,
    '    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    '    exit /b %errorLevel%',
    ')',
    '',
    'cd /d "%~dp0"',
    `title Multiv8X Technology - Hospital Node Setup (${safeDisplayCode})`,
    '',
    'echo.',
    'echo ====================================================================',
    `echo   Multiv8X Technology - Hospital Node Installer (${safeDisplayCode})`,
    'echo ====================================================================',
    'echo.',
    '',
    'set "TMP_PS1=%TEMP%\\multiv8x-node-%RANDOM%.ps1"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$raw = [System.IO.File]::ReadAllText(\'%~f0\', [System.Text.Encoding]::UTF8); $m = \'#__MULTIV8X_PS_BODY__\'; $i = $raw.LastIndexOf($m); if ($i -lt 0) { throw \'Embedded setup payload not found.\' }; $ps = $raw.Substring($i + $m.Length); [System.IO.File]::WriteAllText(\'%TMP_PS1%\', $ps, (New-Object System.Text.UTF8Encoding($false)))"',
    'if %errorLevel% neq 0 (',
    '    echo [ERROR] Could not extract installer script.',
    '    pause',
    '    exit /b %errorLevel%',
    ')',
    '',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%TMP_PS1%" -ProjectRoot "%~dp0."',
    'set "EXIT_CODE=%errorLevel%"',
    'del /q "%TMP_PS1%" >nul 2>&1',
    '',
    'echo.',
    'if not "%EXIT_CODE%"=="0" (',
    '    echo [ERROR] Provisioning exited with code %EXIT_CODE%. Please review the log above.',
    ')',
    'pause',
    'exit /b %EXIT_CODE%',
    '',
    '#__MULTIV8X_PS_BODY__',
    'param([string]$ProjectRoot)',
    '$ErrorActionPreference = \'Stop\'',
    '',
    '$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot)',
    '$DataDir = Join-Path $ProjectRoot \'data\'',
    '$NodeConfigPath = Join-Path $DataDir \'hospital-node.json\'',
    '$DbPath = Join-Path $DataDir \'multiv8x-hospital-db.json\'',
    '$EnvPath = Join-Path $ProjectRoot \'.env\'',
    '$NodeModulesPath = Join-Path $ProjectRoot \'node_modules\'',
    '$DistIndexPath = Join-Path $ProjectRoot \'dist\\index.html\'',
    '$FirewallRuleName = \'Multiv8X Hospital LAN Server\'',
    '$TaskName = \'Multiv8X-Hospital-Server\'',
    '$Port = 3000',
    '$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)',
    '',
    'function Decode-Base64Text([string]$b64) {',
    '    $clean = ($b64 -replace \'\\s+\', \'\')',
    '    $bytes = [System.Convert]::FromBase64String($clean)',
    '    return [System.Text.Encoding]::UTF8.GetString($bytes)',
    '}',
    '',
    '$NodeConfigB64 = @\'',
    nodeConfigB64,
    '\'@',
    '',
    '$EnvB64 = @\'',
    envB64,
    '\'@',
    '',
    '$SeedDbB64 = @\'',
    seedDbB64,
    '\'@',
    '',
    'Write-Host "Provisioning folder: $ProjectRoot" -ForegroundColor Gray',
    '',
    '# 1. Ensure Node.js & npm are installed',
    '$NodeCmd = Get-Command node -ErrorAction SilentlyContinue',
    '$NpmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue',
    'if (-not $NpmCmd) { $NpmCmd = Get-Command npm -ErrorAction SilentlyContinue }',
    'if (-not $NodeCmd -or -not $NpmCmd) {',
    '    throw \'Node.js / npm is not installed or not in PATH. Install Node.js LTS from https://nodejs.org and re-run this script.\'',
    '}',
    '',
    '# 2. Write data/hospital-node.json and pre-seed data/multiv8x-hospital-db.json',
    'if (-not (Test-Path $DataDir)) {',
    '    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null',
    '}',
    '[System.IO.File]::WriteAllText($NodeConfigPath, (Decode-Base64Text $NodeConfigB64), $Utf8NoBom)',
    `Write-Host "[OK] Wrote data/hospital-node.json (${safeDisplayCode})" -ForegroundColor Green`,
    '',
    'if (Test-Path $DbPath) {',
    '    $BackupPath = Join-Path $DataDir ("multiv8x-hospital-db.backup-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".json")',
    '    Copy-Item -LiteralPath $DbPath -Destination $BackupPath -Force',
    '    Write-Host "[OK] Existing local database backed up to: $BackupPath" -ForegroundColor Yellow',
    '}',
    '[System.IO.File]::WriteAllText($DbPath, (Decode-Base64Text $SeedDbB64), $Utf8NoBom)',
    'Write-Host "[OK] Pre-seeded offline-ready data/multiv8x-hospital-db.json" -ForegroundColor Green',
    '',
    '# 3. Write .env file',
    '[System.IO.File]::WriteAllText($EnvPath, (Decode-Base64Text $EnvB64), $Utf8NoBom)',
    'Write-Host "[OK] Wrote .env configuration" -ForegroundColor Green',
    '',
    '# 4. Install dependencies and build dist/ if missing',
    'Push-Location $ProjectRoot',
    'try {',
    '    if (-not (Test-Path $NodeModulesPath)) {',
    '        Write-Host "[..] node_modules missing - running npm install --legacy-peer-deps..." -ForegroundColor Cyan',
    '        & $NpmCmd.Source install --legacy-peer-deps',
    '        if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE." }',
    '        Write-Host "[OK] Dependencies installed." -ForegroundColor Green',
    '    } else {',
    '        Write-Host "[OK] node_modules already present." -ForegroundColor DarkGreen',
    '    }',
    '',
    '    if (-not (Test-Path $DistIndexPath)) {',
    '        Write-Host "[..] dist/ missing - running npm run build..." -ForegroundColor Cyan',
    '        & $NpmCmd.Source run build',
    '        if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE." }',
    '        Write-Host "[OK] Production build complete." -ForegroundColor Green',
    '    } else {',
    '        Write-Host "[OK] Pre-built dist/ bundle found." -ForegroundColor DarkGreen',
    '    }',
    '} finally {',
    '    Pop-Location',
    '}',
    '',
    '# 5. Add Windows Firewall inbound rule for TCP port 3000',
    'try {',
    '    $ExistingRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue',
    '    if ($ExistingRule) { Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue }',
    '    New-NetFirewallRule -DisplayName $FirewallRuleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Profile Any -Description \'Allows LAN access to Multiv8X Hospital Portal.\' | Out-Null',
    '    Write-Host "[OK] Windows Firewall inbound rule enabled (TCP 3000)." -ForegroundColor Green',
    '} catch {',
    '    Write-Host "[WARN] Firewall rule could not be updated: $($_.Exception.Message)" -ForegroundColor Yellow',
    '}',
    '',
    '# 6. Create launcher & register boot startup task',
    '$NodeDir = Split-Path -Parent $NodeCmd.Source',
    '$NpmExe = $NpmCmd.Source',
    '$LauncherDir = Join-Path $ProjectRoot \'installer\'',
    'if (-not (Test-Path $LauncherDir)) { New-Item -ItemType Directory -Path $LauncherDir -Force | Out-Null }',
    '$LauncherPath = Join-Path $LauncherDir \'start-server.cmd\'',
    '$LauncherLines = @(',
    '    \'@echo off\',',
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
    '$TaskPrincipal = New-ScheduledTaskPrincipal -UserId \'SYSTEM\' -LogonType ServiceAccount -RunLevel Highest',
    '$TaskSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)',
    'Register-ScheduledTask -TaskName $TaskName -Action $TaskAction -Trigger $TaskTrigger -Principal $TaskPrincipal -Settings $TaskSettings -Description \'Auto-starts the Multiv8X Hospital LAN Sync Server on Windows boot.\' | Out-Null',
    'Write-Host "[OK] Registered boot task: $TaskName" -ForegroundColor Green',
    '',
    '# 7. Start the server immediately',
    'Start-ScheduledTask -TaskName $TaskName',
    'Write-Host "[..] Starting Multiv8X Hospital Server..." -ForegroundColor Cyan',
    '$Ready = $false',
    'for ($i = 0; $i -lt 15; $i++) {',
    '    Start-Sleep -Seconds 1',
    '    try {',
    '        $Check = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/node-config" -TimeoutSec 2',
    `        if ($Check -and $Check.defaultTenantCode -eq '${safeDisplayCode}') { $Ready = $true; break }`,
    '    } catch {}',
    '}',
    'if ($Ready) {',
    `    Write-Host "[OK] Server is live for hospital code ${safeDisplayCode}!" -ForegroundColor Green`,
    '} else {',
    '    Write-Host "[WARN] Task started. Wait a few seconds and open the URL below." -ForegroundColor Yellow',
    '}',
    '',
    '# 8. Detect local LAN IPv4 address & create Public Desktop shortcut',
    '$LanIp = $null',
    'try {',
    '    $Candidates = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object { $_.IPAddress -notlike \'127.*\' -and $_.IPAddress -notlike \'169.254.*\' -and $_.InterfaceAlias -notmatch \'Loopback|vEthernet|VirtualBox|VMware\' } | Sort-Object -Property @{ Expression = { if ($_.IPAddress -like \'192.168.*\') { 0 } elseif ($_.IPAddress -like \'10.*\') { 1 } elseif ($_.IPAddress -match \'^172\\.(1[6-9]|2[0-9]|3[0-1])\\.\') { 2 } else { 3 } } }',
    '    if ($Candidates) { $LanIp = ($Candidates | Select-Object -First 1).IPAddress }',
    '} catch { $LanIp = $null }',
    'if (-not $LanIp) { $LanIp = \'localhost\' }',
    '$LanUrl = "http://${LanIp}:${Port}"',
    '',
    '$PublicDesktop = [Environment]::GetFolderPath(\'CommonDesktopDirectory\')',
    '$ShortcutPath = Join-Path $PublicDesktop \'Multiv8X Hospital Portal.url\'',
    '[System.IO.File]::WriteAllLines($ShortcutPath, @(\'[InternetShortcut]\', "URL=$LanUrl", \'IconIndex=0\'), $Utf8NoBom)',
    '',
    'Write-Host \'\'',
    'Write-Host \'====================================================================\' -ForegroundColor Green',
    'Write-Host \'  Multiv8X Hospital Node is Ready (Zero-Internet First Boot Enabled)\' -ForegroundColor Green',
    'Write-Host \'====================================================================\' -ForegroundColor Green',
    `Write-Host "  Hospital Portal Code : ${safeDisplayCode}" -ForegroundColor White`,
    'Write-Host "  Host PC Local URL    : http://localhost:${Port}" -ForegroundColor White',
    'Write-Host "  Hospital LAN URL     : $LanUrl" -ForegroundColor Cyan',
    'Write-Host "  Super-Admin Console  : $LanUrl/super-admin" -ForegroundColor DarkGray',
    'Write-Host \'\'',
    'Write-Host \'  Initial Admin Login  : Select Primary Administrator, password: admin\' -ForegroundColor Gray',
    'Write-Host \'  Open the Hospital LAN URL on all other hospital computers on this Wi-Fi/LAN.\' -ForegroundColor Gray',
    'Write-Host \'\'',
  ];

  return batLines.join('\r\n') + '\r\n';
}

export function buildHospitalPackageFilename(hospital: Pick<HospitalRecord, 'tenantCode'>): string {
  return `Multiv8X-Hospital-${sanitizeInstallerCode(hospital.tenantCode)}.zip`;
}

export function generateStartHospitalServerBat(hospital: Pick<HospitalRecord, 'tenantCode' | 'name'>): string {
  const safeCode = sanitizeInstallerCode(hospital.tenantCode);
  return [
    '@echo off',
    'setlocal EnableExtensions',
    'cd /d "%~dp0"',
    `title Multiv8X Hospital Server - ${safeCode}`,
    'echo.',
    'echo ====================================================================',
    `echo   Multiv8X Technology - Hospital LAN Server (${safeCode})`,
    'echo ====================================================================',
    'echo.',
    'where node >nul 2>&1',
    'if %errorLevel% neq 0 (',
    '    echo [ERROR] Node.js LTS is not installed. Please install from https://nodejs.org',
    '    pause',
    '    exit /b 1',
    ')',
    'if not exist "node_modules" (',
    '    echo [..] Installing dependencies (first run only)...',
    '    call npm install --legacy-peer-deps',
    '    if %errorLevel% neq 0 (',
    '        echo [ERROR] npm install failed.',
    '        pause',
    '        exit /b %errorLevel%',
    '    )',
    ')',
    'if not exist "dist\\index.html" (',
    '    echo [..] Building production hospital portal (first run only)...',
    '    call npm run build',
    '    if %errorLevel% neq 0 (',
    '        echo [ERROR] Production build failed.',
    '        pause',
    '        exit /b %errorLevel%',
    '    )',
    ')',
    'set "PORT=3000"',
    'echo [OK] Starting server at http://localhost:3000 ...',
    'echo Keep this window open while hospital workstations are in use.',
    'echo.',
    'call npm start',
    'pause',
    '',
  ].join('\r\n');
}

export function generateHospitalInstallReadme(hospital: HospitalRecord): string {
  const safeCode = sanitizeInstallerCode(hospital.tenantCode);
  const admin = hospital.administrators[0];
  return [
    '====================================================================',
    `  Multiv8X Technology - Complete Hospital Platform Package`,
    `  Facility : ${hospital.name}`,
    `  Code     : ${safeCode}`,
    `  Location : ${hospital.city}, ${hospital.country}`,
    `  Packaged : ${new Date().toISOString()}`,
    '====================================================================',
    '',
    'WHAT IS INCLUDED IN THIS PACKAGE',
    '--------------------------------',
    `1. Setup-Multiv8X-${safeCode}.bat`,
    '   One-click automated Windows Host PC installer (Firewall + Auto-Start',
    '   on boot + Desktop shortcut + pre-seeded database verification).',
    '2. Start-Hospital-Server.bat',
    '   Simple manual launcher to run the server in a visible console window.',
    '3. installer/Install-Multiv8X.bat & installer/setup-hospital.ps1',
    '   Standard provisioning scripts for IT technicians.',
    '4. data/hospital-node.json',
    `   Runtime tenant lock configured exclusively for ${safeCode}.`,
    '5. data/multiv8x-hospital-db.json',
    '   Pre-seeded offline-ready database containing this hospital\'s branding,',
    '   enabled clinical modules, subscription plan, licence, administrators,',
    '   and operational snapshot (works with 0% internet on first boot).',
    '6. .env',
    '   Public runtime configuration for this hospital portal.',
    '7. Complete Multiv8X platform files (dist/, src/, public/, server.ts,',
    '   package.json, vite.config.ts, tsconfig.json).',
    '',
    'PREREQUISITES',
    '-------------',
    '- Windows 10 / 11 PC (Host Server PC connected to hospital Wi-Fi / LAN)',
    '- Node.js LTS (v20 or newer): https://nodejs.org',
    '',
    'QUICK 3-STEP INSTALLATION',
    '-------------------------',
    '1. Extract this ENTIRE ZIP folder to a permanent location such as:',
    `   C:\\Multiv8X-${safeCode}\\`,
    `2. Right-click "Setup-Multiv8X-${safeCode}.bat" and choose "Run as administrator".`,
    '   (On first run, if node_modules is missing, the installer automatically',
    '   installs dependencies and prepares the production bundle.)',
    '3. Once complete, the installer prints your Hospital LAN URL, e.g.:',
    '   http://192.168.1.50:3000',
    '   Open that URL in Chrome/Edge on every Reception, Doctor, Nurse,',
    '   Pharmacy, and Lab computer connected to the same Wi-Fi/LAN router.',
    '',
    'MANUAL START (ALTERNATIVE)',
    '--------------------------',
    'Double-click "Start-Hospital-Server.bat" inside this folder and keep the',
    'window open while staff are using the portal.',
    '',
    'INITIAL HOSPITAL ADMIN SIGN-IN',
    '------------------------------',
    `Hospital Portal URL  : http://localhost:3000`,
    admin ? `Primary Administrator: ${admin.name} (${admin.email})` : 'Primary Administrator: See Hospital Staff directory',
    'Initial Admin Pass   : admin (change immediately after first login)',
    '',
    'AUTOMATIC DAILY BACKUPS',
    '-----------------------',
    'All local database saves automatically create daily backup snapshots in:',
    '  data\\backups\\multiv8x-backup-YYYY-MM-DD.json',
    'Snapshots older than 14 days are rotated automatically.',
    '',
    'SUPPORT',
    '-------',
    'Multiv8X Technology Support: ops@multiv8x.com',
    '====================================================================',
    '',
  ].join('\r\n');
}

export function buildHospitalBundlePayload(
  hospital: HospitalRecord,
  options: NodeProvisioningOptions = {}
) {
  const safeCode = sanitizeInstallerCode(hospital.tenantCode);
  const nowIso = new Date().toISOString();

  const nodeConfig = {
    defaultTenantCode: safeCode,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
  };

  const baseControlPlane = createInitialSeedState();
  const controlPlane = {
    ...baseControlPlane,
    hospitals: [hospital],
  };
  const opsData = options.existingOpsData ?? bootstrapTenantData(hospital);
  const seedDb = {
    version: 1,
    updatedAt: nowIso,
    sourceClientId: 'hospital-bundle-seed',
    controlPlane,
    hospitalOps: {
      [hospital.id]: opsData,
    },
  };

  const supabaseUrl = getPublicEnvValue('VITE_SUPABASE_URL');
  const supabaseAnonKey = getPublicEnvValue('VITE_SUPABASE_ANON_KEY');
  const envLines: string[] = [];
  if (supabaseUrl) envLines.push(`VITE_SUPABASE_URL=${supabaseUrl}`);
  if (supabaseAnonKey) envLines.push(`VITE_SUPABASE_ANON_KEY=${supabaseAnonKey}`);
  envLines.push(`VITE_DEFAULT_TENANT_CODE=${safeCode}`);

  return {
    tenantCode: safeCode,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    hospitalCity: hospital.city,
    hospitalCountry: hospital.country,
    nodeConfigJson: JSON.stringify(nodeConfig, null, 2),
    seedDbJson: JSON.stringify(seedDb),
    envContent: envLines.join('\r\n') + '\r\n',
    installerBatContent: generateHospitalNodeInstallerContent(hospital, options),
    startServerBatContent: generateStartHospitalServerBat(hospital),
    readmeContent: generateHospitalInstallReadme(hospital),
  };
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

export function downloadHospitalNodeInstaller(
  hospital: HospitalRecord,
  options: NodeProvisioningOptions = {}
): string {
  const filename = buildHospitalNodeInstallerFilename(hospital);
  const content = generateHospitalNodeInstallerContent(hospital, options);
  const blob = new Blob([content], { type: 'application/octet-stream' });
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Downloads the complete standalone hospital platform package (.zip),
 * including the app files, server, installer scripts, pre-seeded hospital
 * database, node configuration, .env, and README-INSTALL.txt.
 */
export async function downloadHospitalFullBundle(
  hospital: HospitalRecord,
  options: NodeProvisioningOptions = {}
): Promise<{ filename: string; fullServerBundle: boolean }> {
  const filename = buildHospitalPackageFilename(hospital);
  const payload = buildHospitalBundlePayload(hospital, options);

  // Preferred path: real server-side ZIP containing full platform files (dist/, src/, public/, server.ts, installer/)
  try {
    const res = await fetch('/api/export-hospital-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/zip')) {
      const blob = await res.blob();
      triggerBlobDownload(blob, filename);
      return { filename, fullServerBundle: true };
    }
  } catch {
    // Fall back to client-side provisioning ZIP if running on static host without backend bundler
  }

  // Fallback path: browser-built ZIP with all unique hospital config, pre-seeded DB, installers, and README
  const { strToU8, zipSync } = await import('fflate');
  const prefix = `Multiv8X-${payload.tenantCode}`;
  const zipped = zipSync({
    [`${prefix}/Setup-Multiv8X-${payload.tenantCode}.bat`]: strToU8(payload.installerBatContent),
    [`${prefix}/Start-Hospital-Server.bat`]: strToU8(payload.startServerBatContent),
    [`${prefix}/README-INSTALL.txt`]: strToU8(payload.readmeContent),
    [`${prefix}/.env`]: strToU8(payload.envContent),
    [`${prefix}/data/hospital-node.json`]: strToU8(payload.nodeConfigJson),
    [`${prefix}/data/multiv8x-hospital-db.json`]: strToU8(payload.seedDbJson),
  });
  const blob = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
  triggerBlobDownload(blob, filename);
  return { filename, fullServerBundle: false };
}
