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

export function downloadHospitalNodeInstaller(
  hospital: HospitalRecord,
  options: NodeProvisioningOptions = {}
): string {
  const filename = buildHospitalNodeInstallerFilename(hospital);
  const content = generateHospitalNodeInstallerContent(hospital, options);
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
