#!/usr/bin/env bash
# Runs inside the lab VM, as root. Veyra Labs sends it over SSH; you do not need to install it.
# Each problem gets a "box": a copy of the VM's Linux in a systemd-nspawn container. All boxes share one
# base copy of the VM's own system, and each stores only what was changed in it.
#
#   base          build the shared base (once)
#   up NAME       create the box if needed, start it and wait until it has booted
#   down NAME     stop it, keeping its files
#   remove NAME   stop it and delete its files
set -euo pipefail

root=/var/lib/veyralab
base=$root/base
command=${1:-}
name=${2:-}

fail() { echo "$*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "Run this as root."
command -v systemd-nspawn >/dev/null || fail "The systemd-container package is not installed in this VM."

need_name() { [[ "$name" =~ ^box-[a-z0-9]{4,32}$ ]] || fail "Not a box name: $name"; }
# One change at a time, so two terminals opening together cannot mount a box twice.
exec 9>/run/veyralab-box.lock
flock 9
running() { systemctl is-active --quiet "veyralab-$name.service"; }

build_base() {
  [ -f "$base/.ready" ] && return 0
  rm -rf "$base.new"
  mkdir -p "$base.new"
  # -x stays on one filesystem, so system folders mounted on their own (a separate partition, or the
  # btrfs subvolumes Fedora and openSUSE use) are named as sources too. -R keeps their paths.
  local sources=(/)
  for dir in /usr /usr/local /var /opt /srv /home /root; do
    if mountpoint -q "$dir"; then sources+=("$dir"); fi
  done
  # Left out: hardware files a container never loads, logs, caches and lab secrets.
  rsync -aHAXxR --numeric-ids \
    --exclude="$root/" --exclude='/var/lib/machines/*' --exclude='/boot/*' --exclude='/usr/lib/firmware/*' \
    --exclude='/usr/lib/modules/*' --exclude='/swap.img' --exclude='/tmp/*' --exclude='/var/tmp/*' \
    --exclude='/var/cache/apt/*' --exclude='/var/cache/dnf/*' --exclude='/var/cache/zypp/*' \
    --exclude='/var/cache/pacman/pkg/*' --exclude='/swapfile' --exclude='/swap/*' --exclude='/var/log/journal/*' --exclude='/var/lib/snapd/*' --exclude='/snap/*' \
    --exclude='/lost+found' --exclude='/home/*/.ssh' --exclude='/root/.ssh' --exclude='/etc/ssh/ssh_host_*' \
    --exclude='/etc/netplan/*' --exclude='/etc/NetworkManager/system-connections/*' --exclude='/etc/veyralab/' --exclude='/opt/veyralab/' \
    --exclude='/etc/systemd/system/veyra-inventory.service' --exclude='/etc/systemd/system/*.wants/veyra-inventory.service' \
    "${sources[@]}" "$base.new/"
  : > "$base.new/etc/fstab"
  : > "$base.new/etc/machine-id"
  echo labserver > "$base.new/etc/hostname"
  printf '127.0.0.1 localhost\n127.0.1.1 labserver\n::1 localhost ip6-localhost ip6-loopback\n' > "$base.new/etc/hosts"
  mkdir -p "$base.new/etc/cloud"
  touch "$base.new/etc/cloud/cloud-init.disabled"
  # Snaps and network setup cannot work in a box and would show up as failed units.
  rm -f "$base.new"/etc/systemd/system/snap*.mount "$base.new"/etc/systemd/system/*.wants/snap*
  ln -sfn /dev/null "$base.new/etc/systemd/system/netplan-configure.service"
  ln -sfn /dev/null "$base.new/etc/systemd/system/tpm-udev.path"
  ln -sfn /dev/null "$base.new/etc/systemd/system/tpm-udev.service"
  # Services that only make sense on the machine itself.
  for unit in ssh.service ssh.socket sshd.service sshd.socket firewalld.service auditd.service \
      NetworkManager-wait-online.service snapd.service snapd.socket snapd.seeded.service multipathd.service multipathd.socket \
      ModemManager.service udisks2.service unattended-upgrades.service fwupd.service fwupd-refresh.timer \
      systemd-networkd-wait-online.service apparmor.service; do
    ln -sfn /dev/null "$base.new/etc/systemd/system/$unit"
  done
  touch "$base.new/.ready"
  rm -rf "$base"
  mv "$base.new" "$base"
}

up() {
  need_name
  build_base
  local box=$root/boxes/$name
  mkdir -p "$box/upper" "$box/work" "$box/root"
  mountpoint -q "$box/root" || mount -t overlay "veyralab-$name" -o "lowerdir=$base,upperdir=$box/upper,workdir=$box/work" "$box/root"
  if ! running; then
    systemctl reset-failed "veyralab-$name.service" 2>/dev/null || true
    # A private network gives each box its own ports and no way out. Nothing in the VM's network changes.
    systemd-run --quiet --unit="veyralab-$name" --property=Delegate=yes --property=KillMode=mixed --property=Type=notify \
      --property=SuccessExitStatus=133 --property=RestartForceExitStatus=133 --property=CollectMode=inactive-or-failed \
      systemd-nspawn --quiet --keep-unit --boot --notify-ready=yes --private-network \
      --machine="$name" --directory="$box/root"
  fi
  # "degraded" means booted with a failed service, which is what many problems are.
  for _ in $(seq 60); do
    state=$(systemd-run --quiet --collect --machine="$name" --pipe --wait systemctl is-system-running 2>/dev/null || true)
    case "$state" in running|degraded) return 0 ;; esac
    sleep 0.5
  done
  fail "The box did not finish booting (state: ${state:-unreachable})."
}

down() {
  need_name
  # Also waits for one that is still stopping, which no longer counts as running.
  systemctl stop "veyralab-$name.service" 2>/dev/null || true
  if mountpoint -q "/run/systemd/nspawn/unix-export/$name"; then umount "/run/systemd/nspawn/unix-export/$name"; fi
  if mountpoint -q "$root/boxes/$name/root"; then umount "$root/boxes/$name/root"; fi
}

case "$command" in
  base) build_base ;;
  up) up ;;
  down) down ;;
  # The box is about to be deleted, so it is not given time to shut down politely.
  remove) need_name; if running; then systemctl kill --signal=SIGKILL "veyralab-$name.service" || true; fi; down; rm -rf "${root:?}/boxes/$name" ;;
  *) fail "Use: base, up NAME, down NAME or remove NAME." ;;
esac
