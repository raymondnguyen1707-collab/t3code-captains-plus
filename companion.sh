#!/bin/bash
# Captains Plus companion (light): a small local app that lets the interface read your Lark calendar and
# tasks, and read and edit one Obsidian vault. It listens on 127.0.0.1 only and starts at login.
#   install:  curl -fsSL <url>/companion.sh | bash            (or: ... | VAULT="/path/to/vault" bash)
#   remove:   curl -fsSL <url>/companion.sh | bash -s remove
set -euo pipefail

main() {
  repo="raymondnguyen1707-collab/t3code-captains-plus"
  base="${CAPTAINS_PLUS_URL:-https://github.com/$repo/releases/latest/download}"
  target="${CAPTAINS_PLUS_DIR:-$HOME/t3code-captains-plus}/companion"
  port="${CAPTAINS_PLUS_PORT:-18990}"
  name="captains-plus-companion.tar.xz"
  label="local.t3.companion.lite"
  plist="$HOME/Library/LaunchAgents/$label.plist"
  app="$target/T3 Companion Lite.app"
  domain="gui/$(id -u)"
  fail() { echo "LỖI: $*" >&2; exit 1; }

  [ "$(uname -s)" = Darwin ] || fail "Chỉ chạy trên macOS."

  if [ "${1:-}" = remove ]; then
    launchctl bootout "$domain/$label" 2>/dev/null || true
    rm -f "$plist"
    rm -rf "$target"
    echo "Đã gỡ app phụ. Dữ liệu lịch vẫn ở ~/Library/Application Support/T3 Companion."
    return
  fi

  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 13 ] || fail "Cần macOS 13 trở lên."
  [ ! -e "$HOME/Library/LaunchAgents/local.t3.companion.plist" ] ||
    fail "Máy này đã có T3 Companion bản đầy đủ, không cài đè."

  # The vault: VAULT=..., or the only one Obsidian knows.
  vault="${VAULT:-}"
  if [ -z "$vault" ]; then
    known="$HOME/Library/Application Support/obsidian/obsidian.json"
    vaults=""
    if [ -f "$known" ]; then
      vaults="$(osascript -l JavaScript -e 'function run(a) {
        const text = $.NSString.stringWithContentsOfFileEncodingError(a[0], 4, null).js
        const found = Object.values(JSON.parse(text).vaults || {}).map((v) => v.path)
        const files = $.NSFileManager.defaultManager
        return found.filter((p) => files.fileExistsAtPath(p)).join("\n")
      }' "$known")"
    fi
    if [ -n "$vaults" ] && [ "$(printf '%s\n' "$vaults" | wc -l)" -gt 1 ]; then
      echo "Obsidian có nhiều vault:"
      printf '%s\n' "$vaults" | sed 's/^/  /'
      echo "Chạy lại và chỉ một vault:"
      echo "  curl -fsSL https://raw.githubusercontent.com/$repo/main/companion.sh | VAULT=\"/đường/dẫn/vault\" bash"
      exit 1
    fi
    vault="$vaults"
  fi
  [ -z "$vault" ] || [ -d "$vault" ] || fail "Không thấy thư mục vault: $vault"

  lark="$(command -v lark-cli || true)"
  [ -n "$lark" ] || for c in /opt/homebrew/bin/lark-cli /usr/local/bin/lark-cli; do [ -x "$c" ] && lark="$c" && break; done
  path="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
  node="$(command -v node || true)"
  [ -z "$node" ] || path="$(dirname "$node"):$path"
  [ -z "$lark" ] || path="$(dirname "$lark"):$path"

  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  echo "1/3 Tải app phụ"
  curl -fL --progress-bar -o "$work/$name" "$base/$name"
  curl -fsSL -o "$work/$name.sha256" "$base/$name.sha256"
  (cd "$work" && shasum -a 256 -c "$name.sha256" >/dev/null) || fail "File tải về bị hỏng, chạy lại."

  echo "2/3 Cài vào $target"
  launchctl bootout "$domain/$label" 2>/dev/null || true
  mkdir -p "$target" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  rm -rf "$app"
  tar -xJf "$work/$name" -C "$target"
  [ -x "$app/Contents/MacOS/companion" ] || fail "Gói thiếu app."

  xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
  cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>$(xml "$app/Contents/MacOS/companion")</string></array>
<key>EnvironmentVariables</key><dict>
<key>T3_COMPANION_VAULT</key><string>$(xml "$vault")</string>
<key>T3_COMPANION_LARK</key><string>$(xml "$lark")</string>
<key>T3_COMPANION_PORT</key><string>$(xml "$port")</string>
<key>PATH</key><string>$(xml "$path")</string>
</dict>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>15</integer>
<key>StandardErrorPath</key><string>$(xml "$HOME/Library/Logs/t3-companion-lite.log")</string>
</dict></plist>
PLIST
  # Right after a bootout launchd can refuse for a moment.
  launchctl bootstrap "$domain" "$plist" 2>/dev/null || { sleep 2; launchctl bootstrap "$domain" "$plist"; }

  echo "3/3 Kiểm tra"
  health=""
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    health="$(curl -s -m 3 -H 'x-t3-companion: 1' "http://127.0.0.1:$port/day" || true)"
    case "$health" in *'"isLite":true'*) break ;; esac
    sleep 1
  done
  case "$health" in
    *'"isLite":true'*) ;;
    *)
      launchctl bootout "$domain/$label" 2>/dev/null || true
      rm -f "$plist"
      fail "App phụ không chạy (cổng $port có thể đang bận). Xem ~/Library/Logs/t3-companion-lite.log" ;;
  esac

  echo
  echo "Xong. Trong T3 Code: hàng \"Ngày của anh\" ở chân sidebar và tab Brain sẽ hiện trong khoảng 1 phút."
  if [ -n "$vault" ]; then
    echo "Vault: $vault"
    echo "Nếu macOS hỏi quyền đọc thư mục, chọn Allow."
  else
    echo "Chưa có vault Obsidian. Chạy lại với VAULT=\"/đường/dẫn/vault\" để bật Brain."
  fi
  if [ -z "$lark" ]; then
    cat <<'LARK'
Chưa có lark-cli. Để hiện lịch và việc trên Lark:
  npm install -g @larksuite/cli
  lark-cli config init --new --brand lark
  lark-cli auth login --domain calendar,task
rồi chạy lại lệnh cài app phụ.
LARK
  else
    echo "Lark: dùng $lark. Nếu lịch không hiện, chạy: lark-cli auth login --domain calendar,task"
  fi
}

main "$@"
