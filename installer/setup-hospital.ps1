#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Automated one-click Windows installer for a Multiv8X Technology Hospital LAN Host PC.
.DESCRIPTION
    Provisions data/hospital-node.json, installs dependencies / builds dist/ if missing,
    opens TCP port 3000 in Windows Firewall, registers an auto-start Windows Scheduled Task,
    starts the server immediately, detects the host IPv4 LAN address, and creates a
    Public Desktop shortcut for hospital staff.
#>

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$DataDir = Join-Path $ProjectRoot 'data'
$NodeConfigPath = Join-Path $DataDir 'hospital-node.json'
$DistIndexPath = Join-Path $ProjectRoot 'dist\index.html'
$NodeModulesPath = Join-Path $ProjectRoot 'node_modules'
$FirewallRuleName = 'Multiv8X Hospital LAN Server'
$TaskName = 'Multiv8X-Hospital-Server'
$Port = 3000

Write-Host ''
Write-Host 'Multiv8X Hospital Host Provisioning' -ForegroundColor Cyan
Write-Host '-----------------------------------' -ForegroundColor DarkGray
Write-Host "Project directory: $ProjectRoot" -ForegroundColor Gray
Write-Host ''

# 1. Verify Node.js and npm are installed
$NodeCmd = Get-Command node -ErrorAction SilentlyContinue
$NpmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $NpmCmd) {
    $NpmCmd = Get-Command npm -ErrorAction SilentlyContinue
}
if (-not $NodeCmd -or -not $NpmCmd) {
    throw 'Node.js / npm is not installed or not in PATH. Please install Node.js LTS from https://nodejs.org and re-run this installer.'
}

# 2. Prompt technician once for the Hospital Portal Code
$TenantCode = ''
while ([string]::IsNullOrWhiteSpace($TenantCode)) {
    $RawInput = Read-Host 'Enter the Hospital Portal Code (e.g., EHMP-JU-629)'
    $Candidate = ($RawInput -as [string]).Trim().ToUpperInvariant()
    if ($Candidate -match '^[A-Z0-9][A-Z0-9._-]{1,63}$') {
        $TenantCode = $Candidate
    } else {
        Write-Host 'Invalid code format. Use 2-64 letters, numbers, hyphens, dots, or underscores (e.g., EHMP-JU-629).' -ForegroundColor Yellow
    }
}

# 3. Write data/hospital-node.json (UTF-8 without BOM)
if (-not (Test-Path $DataDir)) {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}
$ConfigJson = (@{ defaultTenantCode = $TenantCode } | ConvertTo-Json -Compress)
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($NodeConfigPath, $ConfigJson, $Utf8NoBom)
Write-Host "[OK] Saved runtime node config: $NodeConfigPath ($TenantCode)" -ForegroundColor Green

# 4. Install dependencies if node_modules is missing
Push-Location $ProjectRoot
try {
    if (-not (Test-Path $NodeModulesPath)) {
        Write-Host '[..] node_modules missing - running npm install --legacy-peer-deps...' -ForegroundColor Cyan
        & $NpmCmd.Source install --legacy-peer-deps
        if ($LASTEXITCODE -ne 0) {
            throw "npm install --legacy-peer-deps failed with exit code $LASTEXITCODE."
        }
        Write-Host '[OK] Dependencies installed.' -ForegroundColor Green
    } else {
        Write-Host '[OK] node_modules already present (skipping install).' -ForegroundColor DarkGreen
    }

    # 5. Build production bundle if dist/ is missing
    if (-not (Test-Path $DistIndexPath)) {
        Write-Host '[..] dist/ missing - running npm run build...' -ForegroundColor Cyan
        & $NpmCmd.Source run build
        if ($LASTEXITCODE -ne 0) {
            throw "npm run build failed with exit code $LASTEXITCODE."
        }
        Write-Host '[OK] Production bundle built.' -ForegroundColor Green
    } else {
        Write-Host '[OK] Pre-built dist/ bundle detected (skipping rebuild).' -ForegroundColor DarkGreen
    }
} finally {
    Pop-Location
}

# 6. Configure Windows Firewall Inbound Rule for TCP port 3000
try {
    $ExistingRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue
    if ($ExistingRule) {
        Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue
    }
    New-NetFirewallRule `
        -DisplayName $FirewallRuleName `
        -Direction Inbound `
        -Action Allow `
        -Protocol TCP `
        -LocalPort $Port `
        -Profile Any `
        -Description 'Allows hospital workstations on the local LAN to access the Multiv8X Hospital Portal.' | Out-Null
    Write-Host "[OK] Windows Firewall rule enabled: '$FirewallRuleName' (TCP $Port)." -ForegroundColor Green
} catch {
    Write-Host "[WARN] Could not configure firewall rule via NetSecurity cmdlets: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 7. Create a silent background launcher script for the Scheduled Task
$LauncherPath = Join-Path $ScriptDir 'start-server.cmd'
$NodeDir = Split-Path -Parent $NodeCmd.Source
$NpmExe = $NpmCmd.Source
$LauncherLines = @(
    '@echo off',
    "set `"PATH=$NodeDir;%PATH%`"",
    "cd /d `"$ProjectRoot`"",
    "set `"PORT=$Port`"",
    "`"$NpmExe`" start"
)
[System.IO.File]::WriteAllLines($LauncherPath, $LauncherLines, $Utf8NoBom)

# 8. Register Windows Scheduled Task to start silently on boot (even before user login)
$ExistingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($ExistingTask) {
    try {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    } catch {
        # Task may not currently be running
    }
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
}

$TaskAction = New-ScheduledTaskAction `
    -Execute 'powershell.exe' `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"Start-Process -FilePath '$LauncherPath' -WindowStyle Hidden -Wait`"" `
    -WorkingDirectory $ProjectRoot

$TaskTrigger = New-ScheduledTaskTrigger -AtStartup

$TaskPrincipal = New-ScheduledTaskPrincipal `
    -UserId 'SYSTEM' `
    -LogonType ServiceAccount `
    -RunLevel Highest

$TaskSettings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $TaskAction `
    -Trigger $TaskTrigger `
    -Principal $TaskPrincipal `
    -Settings $TaskSettings `
    -Description 'Auto-starts the Multiv8X Technology Hospital LAN Sync Server silently on Windows boot.' | Out-Null

Write-Host "[OK] Scheduled Task registered: '$TaskName' (auto-starts silently on boot)." -ForegroundColor Green

# 9. Start the server immediately
Start-ScheduledTask -TaskName $TaskName
Write-Host '[..] Starting Multiv8X Hospital LAN Server...' -ForegroundColor Cyan

$Ready = $false
for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 1
    try {
        $Check = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/node-config" -TimeoutSec 2
        if ($Check -and $Check.defaultTenantCode -eq $TenantCode) {
            $Ready = $true
            break
        }
    } catch {
        # Server still starting up
    }
}

if ($Ready) {
    Write-Host "[OK] Server is live and serving hospital portal code: $TenantCode" -ForegroundColor Green
} else {
    Write-Host "[WARN] Task started. If port $Port is not yet ready, wait a few seconds and refresh the browser." -ForegroundColor Yellow
}

# 10. Detect primary local IPv4 LAN address
$LanIp = $null
try {
    $Candidates = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object {
            $_.IPAddress -notlike '127.*' -and
            $_.IPAddress -notlike '169.254.*' -and
            $_.InterfaceAlias -notmatch 'Loopback|vEthernet|VirtualBox|VMware'
        } |
        Sort-Object -Property @{
            Expression = {
                if ($_.IPAddress -like '192.168.*') { 0 }
                elseif ($_.IPAddress -like '10.*') { 1 }
                elseif ($_.IPAddress -match '^172\.(1[6-9]|2[0-9]|3[0-1])\.') { 2 }
                else { 3 }
            }
        }
    if ($Candidates) {
        $LanIp = ($Candidates | Select-Object -First 1).IPAddress
    }
} catch {
    $LanIp = $null
}

if (-not $LanIp) {
    $LanIp = 'localhost'
}

$LanUrl = "http://${LanIp}:${Port}"
$SuperAdminUrl = "${LanUrl}/super-admin"

# 11. Create Public Desktop shortcut ("Multiv8X Hospital Portal")
$PublicDesktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
$ShortcutPath = Join-Path $PublicDesktop 'Multiv8X Hospital Portal.url'
$ShortcutContent = @(
    '[InternetShortcut]',
    "URL=$LanUrl",
    'IconIndex=0'
)
[System.IO.File]::WriteAllLines($ShortcutPath, $ShortcutContent, $Utf8NoBom)
Write-Host "[OK] Public Desktop shortcut created: $ShortcutPath" -ForegroundColor Green

# 12. Print clear summary for the technician
Write-Host ''
Write-Host '====================================================================' -ForegroundColor Green
Write-Host '  Multiv8X Hospital LAN Host PC is Ready!' -ForegroundColor Green
Write-Host '====================================================================' -ForegroundColor Green
Write-Host ''
Write-Host "  Hospital Portal Code : $TenantCode" -ForegroundColor White
Write-Host "  Host PC Local URL    : http://localhost:${Port}" -ForegroundColor White
Write-Host "  Hospital LAN URL     : $LanUrl" -ForegroundColor Cyan
Write-Host "  Super-Admin Console  : $SuperAdminUrl" -ForegroundColor DarkGray
Write-Host ''
Write-Host '  Open the Hospital LAN URL above on every Reception, Doctor, Nurse,' -ForegroundColor Gray
Write-Host '  Pharmacy, and Lab computer connected to this hospital Wi-Fi/router.' -ForegroundColor Gray
Write-Host ''
Write-Host '  (Note: Server restarts automatically whenever Windows reboots.)' -ForegroundColor DarkGray
Write-Host ''
