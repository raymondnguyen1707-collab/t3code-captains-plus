#!/bin/bash
# Captains Plus companion: a small local app behind the parts of the interface that need your Mac:
# Lark, your Obsidian vault, the voice assistant, news translation and focus reminders.
# It listens on 127.0.0.1 only and starts at login.
# It also installs OpenDive (macOS 26) so the assistant can see the screen and use the mouse; NO_OPENDIVE=1 skips it.
#   install:          curl -fsSL <url>/companion.sh | bash        (or: ... | VAULT="/path/to/vault" bash)
#   link assistant:   curl -fsSL <url>/companion.sh | bash -s assistant <environmentId> <threadId>
#   remove:           curl -fsSL <url>/companion.sh | bash -s remove
set -euo pipefail

main() {
  repo="raymondnguyen1707-collab/t3code-captains-plus"
  base="${CAPTAINS_PLUS_URL:-https://github.com/$repo/releases/latest/download}"
  target="${CAPTAINS_PLUS_DIR:-$HOME/t3code-captains-plus}/companion"
  data="${CAPTAINS_PLUS_DATA:-$HOME/Library/Application Support/T3 Companion}"
  port="${CAPTAINS_PLUS_PORT:-18990}"
  ears_port="${CAPTAINS_PLUS_EARS_PORT:-18991}"
  name="captains-plus-companion.tar.xz"
  dive="captains-plus-opendive.tar.xz"
  diveapp="${CAPTAINS_PLUS_DIVE:-/Applications/OpenDive.app}"
  divemark="$target/.opendive-installed"
  label="local.t3.companion.share"
  ears="local.t3.ears.share"
  agents="$HOME/Library/LaunchAgents"
  app="$target/T3 Companion.app"
  domain="gui/$(id -u)"
  fail() { echo "LỖI: $*" >&2; exit 1; }
  stop() {
    local l
    for l in "$@"; do
      launchctl bootout "$domain/$l" 2>/dev/null || true
      rm -f "${agents:?}/${l:?}.plist"
    done
  }

  [ "$(uname -s)" = Darwin ] || fail "Chỉ chạy trên macOS."

  case "${1:-}" in
    remove)
      stop "$label" "$ears" local.t3.companion.lite
      if [ -f "$divemark" ]; then
        "$diveapp/Contents/MacOS/OpenDive" stop >/dev/null 2>&1 || true
        rm -rf "${diveapp:?}"
      fi
      rm -rf "${target:?}"
      echo "Đã gỡ app phụ. Dữ liệu của bạn vẫn ở $data."
      return ;;
    assistant)
      [ $# -eq 3 ] || fail "Dùng: assistant <environmentId> <threadId>"
      case "$2$3" in *[!A-Za-z0-9._:-]*) fail "Mã không hợp lệ." ;; esac
      [ -d "$app" ] || fail "Cài app phụ trước."
      mkdir -p "$data"
      printf '{"environmentId":"%s","threadId":"%s"}\n' "$2" "$3" > "$data/assistant.json"
      chmod 600 "$data/assistant.json"
      launchctl kickstart -k "$domain/$label" || fail "Không khởi động lại được app phụ."
      echo "Đã nối trợ lý. Trong khoảng 1 phút có nút \"Gọi trợ lý\" và phím Ctrl+D."
      return ;;
  esac

  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || fail "Cần macOS 14 trở lên."
  [ ! -e "$agents/local.t3.companion.plist" ] || fail "Máy này đã có T3 Companion bản riêng, không cài đè."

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
  trap 'rm -rf "${work:?}"' EXIT
  echo "1/5 Tải app phụ"
  curl -fL --progress-bar -o "$work/$name" "$base/$name"
  curl -fsSL -o "$work/$name.sha256" "$base/$name.sha256"
  (cd "$work" && shasum -a 256 -c "$name.sha256" >/dev/null) || fail "File tải về bị hỏng, chạy lại."

  echo "2/5 Cài vào $target"
  stop "$label" "$ears" local.t3.companion.lite
  mkdir -p "$target" "$agents" "$HOME/Library/Logs" "$data"
  rm -rf "${app:?}" "${target:?}/T3 Companion Lite.app" "${target:?}/assistant"
  tar -xJf "$work/$name" -C "$target"
  [ -x "$app/Contents/MacOS/companion" ] || fail "Gói thiếu app."
  V="$vault" D="$data" C="$target/assistant/check_plan.py" \
    perl -pi -e 's/\{\{VAULT\}\}/$ENV{V}/g; s/\{\{DATA\}\}/$ENV{D}/g; s/\{\{CHECK\}\}/$ENV{C}/g' "$target/assistant/ASSISTANT.md"
  ! lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 || fail "Cổng $port đang bận."

  xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
  # agent <label> <log> <program> [<argument>] -- [<KEY> <value>]...
  agent() {
    local id="$1" log="$2"; shift 2
    {
      echo '<?xml version="1.0" encoding="UTF-8"?>'
      echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
      echo "<plist version=\"1.0\"><dict><key>Label</key><string>$id</string>"
      echo '<key>ProgramArguments</key><array>'
      while [ "$1" != -- ]; do echo "<string>$(xml "$1")</string>"; shift; done
      shift
      echo '</array><key>EnvironmentVariables</key><dict>'
      while [ $# -gt 1 ]; do echo "<key>$1</key><string>$(xml "$2")</string>"; shift 2; done
      echo '</dict><key>RunAtLoad</key><true/><key>KeepAlive</key><true/>'
      echo '<key>ThrottleInterval</key><integer>15</integer><key>ProcessType</key><string>Interactive</string>'
      echo "<key>StandardErrorPath</key><string>$(xml "$HOME/Library/Logs/$log")</string></dict></plist>"
    } > "$agents/$id.plist"
    # Right after a bootout launchd can refuse for a moment.
    launchctl bootstrap "$domain" "$agents/$id.plist" 2>/dev/null || { sleep 2; launchctl bootstrap "$domain" "$agents/$id.plist"; }
  }

  agent "$label" t3-companion.log "$app/Contents/MacOS/companion" -- \
    T3_COMPANION_VAULT "$vault" T3_COMPANION_LARK "$lark" T3_COMPANION_PORT "$port" \
    T3_COMPANION_DATA "$data" PATH "$path"

  echo "3/5 Kiểm tra"
  health=""
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    health="$(curl -s -m 3 -H 'x-t3-companion: 1' "http://127.0.0.1:$port/day" || true)"
    case "$health" in *'"routine"'*) break ;; esac
    sleep 1
  done
  case "$health" in
    *'"routine"'*) ;;
    *) stop "$label"; fail "App phụ không chạy. Xem ~/Library/Logs/t3-companion.log" ;;
  esac

  # Optional: Pipecat tells the assistant when a sentence has ended. Without it the window listens by loudness.
  echo "4/5 Bộ nghe và giọng đọc Hoài My (tùy chọn)"
  uv="$(command -v uv || true)"
  [ -n "$uv" ] || [ ! -x "$HOME/.local/bin/uv" ] || uv="$HOME/.local/bin/uv"
  if [ -n "$uv" ]; then
    venv="$target/voice/.venv"
    if { [ -x "$venv/bin/python" ] || "$uv" venv -q --python 3.12 "$venv"; } &&
      VIRTUAL_ENV="$venv" "$uv" pip install -q -r "$target/voice/requirements.txt"; then
      agent "$ears" t3-ears.log "$venv/bin/python" "$target/voice/ears.py" -- T3_EARS_PORT "$ears_port"
    else
      echo "    Không cài được bộ nghe, trợ lý vẫn nghe theo âm lượng."
    fi
  else
    echo "    Chưa có uv nên bỏ qua. Muốn có: brew install uv rồi chạy lại."
  fi

  echo "5/5 OpenDive: để trợ lý xem màn hình, dùng chuột và bàn phím"
  diving=""
  if [ -n "${NO_OPENDIVE:-}" ]; then
    echo "    Bỏ qua vì NO_OPENDIVE."
  elif [ "$(sw_vers -productVersion | cut -d. -f1)" -lt 26 ]; then
    echo "    Cần macOS 26 trở lên, bỏ qua."
  elif [ -e "$diveapp" ] && [ ! -f "$divemark" ]; then
    echo "    $diveapp đã có sẵn và không do script này cài, giữ nguyên."
  else
    curl -fL --progress-bar -o "$work/$dive" "$base/$dive"
    curl -fsSL -o "$work/$dive.sha256" "$base/$dive.sha256"
    (cd "$work" && shasum -a 256 -c "$dive.sha256" >/dev/null) || fail "File OpenDive tải về bị hỏng, chạy lại."
    [ ! -x "$diveapp/Contents/MacOS/OpenDive" ] || "$diveapp/Contents/MacOS/OpenDive" stop >/dev/null 2>&1 || true
    mkdir "$work/dive"
    tar -xJf "$work/$dive" -C "$work/dive"
    rm -rf "${diveapp:?}"
    if mv "$work/dive/OpenDive.app" "$diveapp"; then
      touch "$divemark"
      diving=1
      "$diveapp/Contents/MacOS/OpenDive" permissions || true
    else
      echo "    Không ghi được vào /Applications (cần tài khoản quản trị), bỏ qua."
    fi
  fi

  echo
  if [ -n "$diving" ]; then
    cat <<DIVE
OpenDive đã cài. Còn 2 việc để trợ lý điều khiển được máy:
  1. System Settings › Privacy & Security: bật OpenDive ở "Screen & System Audio Recording" và "Accessibility".
  2. Mở Terminal, chạy rồi đăng nhập gói Claude của bạn (một lần):
       $diveapp/Contents/MacOS/OpenDive login
Nó chụp màn hình gửi cho Claude để hiểu, và hỏi trước khi bấm gửi, xóa, mua. Việc liên quan đến tiền luôn hỏi.
DIVE
  fi
  echo "Giọng Hoài My: câu trả lời đọc to được gửi sang Microsoft. Đổi giọng khác trong Settings nếu không muốn."
  echo "Xong. Trong khoảng 1 phút sidebar có \"Ngày của anh\" và tab Brain."
  if [ -n "$vault" ]; then
    echo "Vault: $vault (macOS hỏi quyền đọc thư mục thì chọn Allow)"
  else
    echo "Chưa có vault Obsidian. Chạy lại với VAULT=\"/đường/dẫn/vault\" để bật Brain."
  fi
  if [ -z "$lark" ]; then
    cat <<'LARK'
Chưa có lark-cli. Để hiện lịch và việc trên Lark, chạy rồi cài lại app phụ:
  npm install -g @larksuite/cli
  lark-cli config init --new --brand lark
  lark-cli auth login --domain calendar,task
LARK
  else
    echo "Lark: dùng $lark. Lịch không hiện thì chạy: lark-cli auth login --domain calendar,task"
  fi
  echo "Nhắc sao nhãng: app ghi lại app đang mở trên máy này (giữ 30 ngày, không gửi đi đâu), tạm dừng được ở tab Tập trung."
  if [ -f "$data/assistant.json" ]; then
    echo "Trợ lý giọng nói: đã nối từ trước."
  else
    echo "Trợ lý giọng nói: tạo một thread mới trong T3, tin đầu là:"
    echo "  Đọc $target/assistant/ASSISTANT.md và làm theo."
    echo "Rồi chạy: curl -fsSL https://raw.githubusercontent.com/$repo/main/companion.sh | bash -s assistant <environmentId> <threadId>"
  fi
}

main "$@"
