# Run once, in an administrator PowerShell inside the Windows Server VM you want to use as a Veyra Labs lab:
#   powershell -ExecutionPolicy Bypass -File lab-vm-setup.ps1 "ssh-ed25519 AAAA... veyralabs-lab-key"
# It turns on the OpenSSH server, creates a "veyralab" administrator that logs in with your lab key, and marks the
# machine as an authorized lab. Use a disposable VM only.
#
# SECURITY: whoever holds the lab key is an administrator of this VM. Do not run this on a machine that holds
# personal data or does real work. Use NAT during setup and Host-only for exercises, never Bridged.
param([Parameter(Mandatory)][ValidatePattern('^ssh-(ed25519|rsa) ')][string]$Key)
$ErrorActionPreference = 'Stop'

if ((Get-CimInstance Win32_OperatingSystem).ProductType -eq 1) { throw 'This is for Windows Server only.' }
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run this as an administrator.'
}

# Windows Server 2025 includes OpenSSH; older versions need it added, which uses the internet.
if (-not (Get-Service sshd -ErrorAction SilentlyContinue)) {
    Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0 | Out-Null
}
Set-Service sshd -StartupType Automatic
Start-Service sshd

# The host-only network counts as public, so the rule covers every profile.
if (Get-NetFirewallRule -Name OpenSSH-Server-In-TCP -ErrorAction SilentlyContinue) {
    Set-NetFirewallRule -Name OpenSSH-Server-In-TCP -Profile Any -Enabled True
} else {
    New-NetFirewallRule -Name OpenSSH-Server-In-TCP -DisplayName 'OpenSSH Server (sshd)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 22 | Out-Null
}
New-ItemProperty 'HKLM:\SOFTWARE\OpenSSH' -Name DefaultShell -Value "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -PropertyType String -Force | Out-Null

# The password is random and never shown: this account signs in with the key only.
if (-not (Get-LocalUser veyralab -ErrorAction SilentlyContinue)) {
    $password = ConvertTo-SecureString ([guid]::NewGuid().ToString() + 'aA1!') -AsPlainText -Force
    New-LocalUser veyralab -Password $password -PasswordNeverExpires -Description 'Veyra Labs' | Out-Null
    Add-LocalGroupMember -SID 'S-1-5-32-544' -Member veyralab
}

# OpenSSH reads administrators' keys from this file, and refuses it if others can write to it.
$keys = "$env:ProgramData\ssh\administrators_authorized_keys"
# Added to the file, so that keys already there keep working.
if (-not (Test-Path $keys) -or (Get-Content $keys) -notcontains $Key) { Add-Content $keys "`r`n$Key" -Encoding ascii }
icacls $keys /inheritance:r /grant '*S-1-5-18:(F)' '*S-1-5-32-544:(F)' | Out-Null

New-Item -ItemType Directory -Force "$env:ProgramData\VeyraLab" | Out-Null
Set-Content "$env:ProgramData\VeyraLab\authorized-lab" 'This VM may be changed by Veyra Labs.'

$addresses = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -ne '127.0.0.1').IPAddress -join ', '
Write-Host "Ready. User: veyralab. Address now: $addresses"
Write-Host 'Shut the VM down, set its network adapter to Host-only, and start it again. Its address will change.'
