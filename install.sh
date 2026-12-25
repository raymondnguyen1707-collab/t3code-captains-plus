#!/bin/bash
# Captains Plus: downloads a prebuilt T3 Code interface into ~/t3code-captains-plus/dist.
# It does not modify T3 Code or its settings. You turn it on from T3 Code's View menu.
set -euo pipefail

main() {
  repo="raymondnguyen1707-collab/t3code-captains-plus"
  base="${CAPTAINS_PLUS_URL:-https://github.com/$repo/releases/latest/download}"
  target="${CAPTAINS_PLUS_DIR:-$HOME/t3code-captains-plus}"
  name="captains-plus-dist.tar.xz"
  fail() { echo "LỖI: $*" >&2; exit 1; }

  [ "$(uname -s)" = Darwin ] || fail "Script này mới chỉ thử trên macOS."

  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT

  echo "1/3 Tải giao diện (khoảng 120 MB)"
  curl -fL --progress-bar -o "$work/$name" "$base/$name"
  curl -fsSL -o "$work/$name.sha256" "$base/$name.sha256"

  echo "2/3 Kiểm tra file tải về"
  (cd "$work" && shasum -a 256 -c "$name.sha256" >/dev/null) || fail "File tải về bị hỏng, chạy lại."

  echo "3/3 Giải nén"
  mkdir -p "$target"
  target="$(cd "$target" && pwd -P)"
  next="$(mktemp -d "$target/dist.new.XXXXXX")"
  tar -xJf "$work/$name" -C "$next"
  [ -f "$next/index.html" ] || fail "Gói thiếu index.html."
  chmod 755 "$next"
  if [ -e "$target/dist" ]; then
    backup="$target/dist-backup-$(date +%Y%m%d-%H%M%S)"
    mv "$target/dist" "$backup"
    echo "    Bản cũ: $backup"
  fi
  mv "$next" "$target/dist"

  printf '%s' "$target/dist" | pbcopy 2>/dev/null || true

  cat <<DONE

Xong. Thư mục giao diện (đã copy vào clipboard):
  $target/dist

Còn 3 bước trong T3 Code:
  1. Mở View → Use Custom Frontend…
  2. Dán đường dẫn trên
  3. Chọn Trust and Use

Quay lại giao diện gốc: View → Restore Bundled Frontend.
DONE
}

main "$@"
