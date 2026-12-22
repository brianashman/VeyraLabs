#!/usr/bin/env bash
# Run once, inside the Ubuntu Server VM you want to use as a VeyraLabs lab:
#   sudo bash lab-vm-setup.sh "ssh-ed25519 AAAA... veyralabs-lab-key"
# It creates a "veyralab" user that can log in with your lab key and use sudo without a password,
# and marks the machine as an authorized lab. Use a disposable VM only.
#
# SECURITY: whoever holds the lab key gets root on this VM. Do not run this on a machine that holds
# personal data or does real work. Use NAT during setup and Host-only for exercises, never Bridged.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "Run this with sudo." >&2; exit 1; fi
key="${1:-}"
case "$key" in
  ssh-ed25519\ *|ssh-rsa\ *) ;;
  *) echo "Pass the public key shown in VeyraLabs Settings, in quotes." >&2; exit 1 ;;
esac
. /etc/os-release
if [ "$ID" != "ubuntu" ]; then echo "This lab setup supports Ubuntu only." >&2; exit 1; fi

missing=()
command -v sshd >/dev/null 2>&1 || missing+=(openssh-server)
command -v python3 >/dev/null 2>&1 || missing+=(python3)
command -v curl >/dev/null 2>&1 || missing+=(curl)
# These two let each problem run in its own container instead of taking over the whole VM.
command -v systemd-nspawn >/dev/null 2>&1 || missing+=(systemd-container)
command -v rsync >/dev/null 2>&1 || missing+=(rsync)
if [ "${#missing[@]}" -gt 0 ]; then
  # Needs internet access, so run this before switching the adapter to Host-only.
  apt-get update && apt-get install -y "${missing[@]}"
fi
systemctl enable --now ssh

id veyralab >/dev/null 2>&1 || useradd --create-home --shell /bin/bash --groups adm veyralab
install -d -m 700 -o veyralab -g veyralab /home/veyralab/.ssh
printf '%s\n' "$key" > /home/veyralab/.ssh/authorized_keys
chown veyralab:veyralab /home/veyralab/.ssh/authorized_keys
chmod 600 /home/veyralab/.ssh/authorized_keys

echo 'veyralab ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/90-veyralab
chmod 440 /etc/sudoers.d/90-veyralab

install -d -m 755 /etc/veyralab
date -u +%FT%TZ > /etc/veyralab/authorized-lab

echo "Done. Addresses of this VM:"
ip -4 -brief addr show
echo "Now power off, set the network adapter to Host-only, power on, and run 'ip -4 a' again."
