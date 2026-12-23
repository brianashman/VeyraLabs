#!/usr/bin/env bash
# Run once, inside the Linux VM you want to use as a Veyra Labs lab:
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
  *) echo "Pass the public key shown in Veyra Labs Settings, in quotes." >&2; exit 1 ;;
esac
. /etc/os-release
name=${PRETTY_NAME:-$ID}
# The exercises are built on systemd services, timers and the journal.
if [ ! -d /run/systemd/system ]; then echo "$name does not run systemd, which the exercises need." >&2; exit 1; fi
# NixOS manages users and /etc from its own configuration, which would undo this setup.
if [ "$ID" = "nixos" ]; then echo "NixOS is not supported." >&2; exit 1; fi

manager=
for candidate in apt-get dnf yum zypper pacman; do
  if command -v "$candidate" >/dev/null 2>&1; then manager=$candidate; break; fi
done
missing=()
# need COMMAND PACKAGE: queue the package when the command is not there.
need() { command -v "$1" >/dev/null 2>&1 || missing+=("$2"); }
case "$manager" in
  zypper) ssh_package=openssh python_package=python3 ip_package=iproute2 ;;
  pacman) ssh_package=openssh python_package=python ip_package=iproute2 ;;
  dnf|yum) ssh_package=openssh-server python_package=python3 ip_package=iproute ;;
  *) ssh_package=openssh-server python_package=python3 ip_package=iproute2 ;;
esac
need sshd "$ssh_package"
need sudo sudo
need python3 "$python_package"
need curl curl
need ss "$ip_package"
need nano nano
# These two let each problem run in its own container instead of taking over the whole VM.
need systemd-nspawn systemd-container
need rsync rsync
# The Rocky Linux problems use a web server, SELinux's tools, a firewall and LVM.
family=" $ID ${ID_LIKE:-} "
if [[ $family == *" rhel "* ]]; then
  need httpd httpd
  need semanage policycoreutils-python-utils
  need matchpathcon libselinux-utils
  need firewall-cmd firewalld
  need lvcreate lvm2
  need mkfs.xfs xfsprogs
  need createrepo_c createrepo_c
fi
# Veyra Labs asks VMware for the VM's address, which only works with VMware's guest tools.
if [ "$(systemd-detect-virt 2>/dev/null || true)" = "vmware" ]; then need vmtoolsd open-vm-tools; fi

if [ "${#missing[@]}" -gt 0 ]; then
  # Needs internet access, so run this before switching the adapter to Host-only.
  case "$manager" in
    apt-get) apt-get update && apt-get install -y "${missing[@]}" ;;
    dnf|yum) "$manager" install -y "${missing[@]}" ;;
    zypper) zypper --non-interactive install "${missing[@]}" ;;
    # Arch does not support installing onto a system that is not up to date.
    pacman) pacman -Syu --noconfirm --needed "${missing[@]}" ;;
    *) echo "No supported package manager. Install these, then run this again: ${missing[*]}" >&2; exit 1 ;;
  esac
fi
python3 -c 'import sys; sys.exit(sys.version_info < (3, 7))' || { echo "The exercises need Python 3.7 or newer as python3." >&2; exit 1; }

# One problem installs a package from a repository on the VM itself, since the lab has no internet afterwards.
if [[ $family == *" rhel "* ]]; then
  systemctl enable --now firewalld
  if [ ! -d /var/lib/veyralab/repo/repodata ]; then
    dnf install -y 'dnf-command(download)'
    install -d -m 755 /var/lib/veyralab /var/lib/veyralab/repo
    dnf download --destdir /var/lib/veyralab/repo tree
    createrepo_c --quiet /var/lib/veyralab/repo
  fi
fi

# The service is "ssh" on Debian and Ubuntu and "sshd" elsewhere.
systemctl enable --now ssh 2>/dev/null || systemctl enable --now sshd
systemctl enable --now vmtoolsd 2>/dev/null || systemctl enable --now open-vm-tools 2>/dev/null || true
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --quiet --permanent --add-service=ssh
  firewall-cmd --quiet --reload
elif command -v ufw >/dev/null 2>&1 && ufw status | grep -q '^Status: active'; then
  ufw allow 22/tcp >/dev/null
fi

id veyralab >/dev/null 2>&1 || useradd --create-home --user-group --shell /bin/bash veyralab
# Lets the lab user read logs without sudo, under whichever of these groups this distribution has.
for group in adm systemd-journal; do
  if getent group "$group" >/dev/null; then usermod -aG "$group" veyralab; fi
done
install -d -m 700 -o veyralab -g veyralab /home/veyralab/.ssh
printf '%s\n' "$key" > /home/veyralab/.ssh/authorized_keys
chown veyralab:veyralab /home/veyralab/.ssh/authorized_keys
chmod 600 /home/veyralab/.ssh/authorized_keys
# With SELinux, sshd only reads keys that carry the right label.
if command -v restorecon >/dev/null 2>&1; then restorecon -R /home/veyralab/.ssh; fi

echo 'veyralab ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/90-veyralab
chmod 440 /etc/sudoers.d/90-veyralab

install -d -m 755 /etc/veyralab
date -u +%FT%TZ > /etc/veyralab/authorized-lab

echo "Done. Addresses of this VM:"
ip -4 -brief addr show
echo "Now power off, set the network adapter to Host-only, power on, and run 'ip -4 a' again."
