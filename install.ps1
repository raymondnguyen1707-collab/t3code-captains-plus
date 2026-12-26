# Captains Plus for Windows: puts a prebuilt T3 Code interface in ~\t3code-captains-plus\dist
# and adds a daily task that keeps it up to date. It needs no administrator rights and does not
# change T3 Code or its settings. You turn it on from T3 Code's View menu.
#   -Update  what the daily task runs: silent, and does nothing when there is no new version
#   -Remove  removes the daily task and leaves the interface
param([switch]$Update, [switch]$Remove)

function Install-CaptainsPlus([bool]$Update, [bool]$Remove) {
  $ErrorActionPreference = 'Stop'
  $repo = 'raymondnguyen1707-collab/t3code-captains-plus'
  $base = if ($env:CAPTAINS_PLUS_URL) { $env:CAPTAINS_PLUS_URL } else { "https://github.com/$repo/releases/latest/download" }
  $source = if ($env:CAPTAINS_PLUS_SCRIPT) { $env:CAPTAINS_PLUS_SCRIPT } else { "https://raw.githubusercontent.com/$repo/main/install.ps1" }
  $target = if ($env:CAPTAINS_PLUS_DIR) { $env:CAPTAINS_PLUS_DIR } else { Join-Path $HOME 't3code-captains-plus' }
  $task = 'Captains Plus update'
  $name = 'captains-plus-dist.zip'
  $dist = Join-Path $target 'dist'
  $installed = Join-Path $target 'installed.sha256'

  if ($Remove) {
    Unregister-ScheduledTask -TaskName $task -Confirm:$false
    Write-Host 'Đã tắt tự cập nhật. Giao diện vẫn còn.'
    return
  }

  $work = Join-Path ([IO.Path]::GetTempPath()) ('captains-plus-' + [guid]::NewGuid())
  New-Item -ItemType Directory -Force $work, $dist | Out-Null
  try {
    $zip = Join-Path $work $name
    curl.exe -fsSL -o "$zip.sha256" "$base/$name.sha256"
    if ($LASTEXITCODE) { throw 'Không tải được thông tin phiên bản. Kiểm tra mạng rồi chạy lại.' }
    $hash = ((Get-Content -Raw "$zip.sha256").Trim() -split '\s+')[0]
    $isNew = -not ((Test-Path $installed) -and (Get-Content -Raw $installed).Trim() -eq $hash)

    if ($isNew) {
      if (-not $Update) { Write-Host '1/3 Tải giao diện' }
      curl.exe -fL $(if ($Update) { '-sS' } else { '--progress-bar' }) -o $zip "$base/$name"
      if ($LASTEXITCODE) { throw 'Không tải được giao diện. Kiểm tra mạng rồi chạy lại.' }

      if (-not $Update) { Write-Host '2/3 Kiểm tra và giải nén' }
      if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $hash) { throw 'File tải về bị hỏng, chạy lại.' }
      $next = Join-Path $work 'dist'
      New-Item -ItemType Directory $next | Out-Null
      tar.exe -xf $zip -C $next
      if ($LASTEXITCODE -or -not (Test-Path (Join-Path $next 'index.html'))) { throw 'Giải nén lỗi, chạy lại.' }

      # T3 Code reloads when index.html changes, so it goes last. Until then the old version stays whole.
      robocopy.exe $next $dist /E /XF index.html /R:2 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
      if ($LASTEXITCODE -ge 8) { throw 'Không chép được giao diện.' }
      Copy-Item -Force (Join-Path $next 'index.html') $dist
      Start-Sleep 10 # the open window lets go of the old files
      robocopy.exe $next $dist /MIR /R:2 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
      if ($LASTEXITCODE -ge 8) { throw 'Không dọn được bản cũ.' }
      Set-Content $installed $hash
    }
    if ($Update) { return }

    Write-Host '3/3 Bật tự cập nhật mỗi ngày'
    # Windows PowerShell reads a file without a byte order mark in the old code page.
    $script = Join-Path $target 'update.ps1'
    curl.exe -fsSL -o (Join-Path $work 'install.ps1') $source
    if ($LASTEXITCODE) { throw 'Giao diện đã cài, nhưng không tải được phần tự cập nhật. Chạy lại.' }
    $text = [IO.File]::ReadAllText((Join-Path $work 'install.ps1'))
    [IO.File]::WriteAllText($script, $text, (New-Object Text.UTF8Encoding $true))
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`" -Update"
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -Force -TaskName $task -Action $action -Settings $settings -Trigger (New-ScheduledTaskTrigger -Daily -At '04:00') | Out-Null

    try { Set-Clipboard $dist } catch { }
    Write-Host @"

Xong. Thư mục giao diện (đã copy vào clipboard):
  $dist

Lần đầu, còn 3 bước trong T3 Code:
  1. Bấm Alt để hiện menu, mở View > Use Custom Frontend...
  2. Dán đường dẫn trên
  3. Chọn Trust and Use

Có bản mới thì máy tự tải lúc 4 giờ sáng, hoặc khi mở máy sau đó, rồi T3 Code tự nạp lại.
Quay lại giao diện gốc: View > Restore Bundled Frontend.
"@
  } finally {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
  }
}

Install-CaptainsPlus $Update.IsPresent $Remove.IsPresent
