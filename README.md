# Captains Plus

A custom T3 Code interface: Captains, Observatory, Calendar, News and a usage clock, loaded into the T3 Code app you already have.

> **Unofficial.** This is a custom frontend for [T3 Code](https://github.com/pingdotgg/t3code). It isn't affiliated with or endorsed by T3 Tools, Inc. It builds on [Captains](https://github.com/SoulSniper-V2/captains) by SoulSniper-V2.

Bạn **không cần cài lại app hay fork**. T3 Code có sẵn menu **View → Use Custom Frontend…** để nạp giao diện khác. App và server vẫn tự cập nhật như thường, bấm một lần là về giao diện gốc.

## Có gì

- **Captains.** Ghim agent thành ô trên đầu sidebar, mỗi captain giữ các thread của nó.
- **Observatory.** Một màn xem thread nào cần bạn, vừa xong, đang chạy. Duyệt và trả lời ngay trên dòng.
- **Calendar.** Lịch Ngày, Tuần, Tháng cho các automation của T3.
- **News.** Tin công nghệ và ecommerce trong T3.
- **Workspace.** Tối đa 6 panel cạnh nhau (thread, trang web, ChatGPT, NotebookLM, X, các trang của T3): kéo đổi chỗ, chia đôi, phóng to; mở lại vẫn còn. Trang web chỉ chạy trong app desktop.
- **Usage clock.** Thời gian dùng T3, token và chi phí ước tính trong ngày.

Phần lớn chữ trong các màn mới là tiếng Việt.

## Cài

Cần [T3 Code](https://t3.codes) Nightly trên macOS hoặc Windows 11. Trên macOS, dán đoạn này vào một thread T3 Code, agent sẽ làm phần còn lại:

```text
Cài Captains Plus cho mình: https://github.com/raymondnguyen1707-collab/t3code-captains-plus

Đọc install.sh trước và nói ngắn gọn nó làm gì. Sau đó chạy nó.
Xong thì đưa mình đường dẫn nó in ra và các bước còn lại.
Sau đó hỏi mình có muốn cài app phụ không (Brain, lịch Lark, trợ lý giọng nói, nhắc sao nhãng). Nếu có, đọc companion.sh rồi chạy nó và nối trợ lý theo README.
```

Hoặc tự chạy trong Terminal:

```sh
curl -fsSL https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/install.sh | bash
```

Trên Windows 11, chạy trong PowerShell (không cần quyền admin):

```powershell
irm https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/install.ps1 | iex
```

Rồi trong T3 Code:

1. Mở **View → Use Custom Frontend…** (trên Windows bấm **Alt** để hiện menu).
2. Dán đường dẫn (đã có sẵn trong clipboard).
3. Chọn **Trust and Use**.

Nếu chưa tạo được captain, bật **Thread groups** trong Settings.

Script tải bản đã build từ [Releases](../../releases), kiểm mã SHA-256 và giải nén vào `~/t3code-captains-plus/dist`. Không cần Node hay build gì.

**Windows tự cập nhật.** `install.ps1` tạo một tác vụ chạy 4 giờ sáng mỗi ngày: có Release mới thì tải về, kiểm mã rồi thay giao diện, và T3 Code tự nạp lại. Tắt: `powershell -ExecutionPolicy Bypass -File "$HOME\t3code-captains-plus\update.ps1" -Remove`. Trên macOS thì chạy lại `install.sh`. Script Windows mới, chưa được thử nhiều.

**Nên biết trước khi tin.** Giao diện tùy chỉnh chạy với quyền của app desktop: nó đọc được hội thoại và chạy được lệnh. Chỉ cài nếu bạn tin người phát hành.

## Bộ ảnh cá nhân

Trên Windows hoặc macOS, mở **Settings → Appearance → Avengers → Import artwork ZIP**. Chọn một tệp ZIP chứa ảnh WebP tĩnh bạn có quyền sử dụng. T3 giữ ảnh trong hồ sơ cục bộ, tách khỏi thư mục giao diện mà trình cập nhật thay thế. Không cần nhập lại khi cập nhật trên cùng hồ sơ. Nếu đổi máy, đổi hồ sơ hoặc xóa dữ liệu trang, hãy nhập lại từ ZIP gốc. Dùng **Replace artwork ZIP** để đổi bộ hoặc **Remove** để quay về nền chuyển sắc và biểu tượng pixel.

Đặt ảnh trực tiếp ở gốc ZIP, không bọc trong một thư mục nữa. Giới hạn 32 MiB cho cả gói và 8 MiB cho mỗi ảnh.

- Bốn nền 3840 × 2160 mang tên `doom.webp`, `jarvis.webp`, `incursion.webp` và `wakanda.webp`.
- Bốn ảnh 640 × 360 có cùng tên và thêm `-thumb` trước đuôi tệp, chẳng hạn `doom-thumb.webp`.
- Thư mục `portraits/` chứa 64 ảnh 192 × 192. Tên tệp là giá trị `icon` trong danh sách [PORTRAITS](packages/shared/src/threadSprites.ts) kèm đuôi `.webp`.

## App phụ (tùy chọn, nên cài)

Một số phần cần một app nhỏ chạy trên máy bạn, chỉ có cho macOS. Không cài thì chúng **tự ẩn**, phần còn lại vẫn dùng bình thường.

```sh
curl -fsSL https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/companion.sh | bash
```

| Có thêm                                 | Cần gì                                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Brain**: đọc, tìm, sửa note           | Vault Obsidian. Nhiều vault thì chạy lại với `VAULT="/đường/dẫn"`                                                |
| **Ngày của anh**: lịch, việc, lịch tuần | [lark-cli](https://www.npmjs.com/package/@larksuite/cli) đăng nhập tài khoản của bạn; script in lệnh nếu chưa có |
| **Tập trung và nhắc sao nhãng**         | Cho phép đọc tab trình duyệt khi macOS hỏi                                                                       |
| **Dịch tin sang tiếng Việt, đọc bài**   | macOS 26 để dịch                                                                                                 |
| **Trợ lý giọng nói** (Ctrl+D, orb nổi)  | Một thread trợ lý (xem dưới), đã bật Voice trong Settings của T3. `uv` nếu muốn ngắt câu tốt hơn                 |

Cần macOS 14 trở lên.

### Trợ lý điều khiển máy (OpenDive)

`companion.sh` cài thêm [OpenDive](companion/opendive) (macOS 26): nói "mở YouTube", "bấm nút Lọc", "trên màn hình đang có gì" là trợ lý tự làm. Sau khi cài:

1. Bật OpenDive trong System Settings › Privacy & Security, mục **Screen & System Audio Recording** và **Accessibility**.
2. Mở Terminal, chạy `/Applications/OpenDive.app/Contents/MacOS/OpenDive login` và đăng nhập gói Claude của bạn. Có `ANTHROPIC_API_KEY` trong `~/.zshenv` thì không cần bước này (tính tiền theo API).

**Nên biết.** Lúc chạy, ảnh màn hình được gửi cho Claude. Nó hỏi trước khi bấm gửi, đăng, xóa, mua; muốn tắt hỏi thì `touch ~/.opendive/no-ask`, khi đó câu nghe nhầm có thể gửi hay xóa mà không ai chặn. Việc liên quan đến tiền (mua, đặt hàng, thanh toán, chuyển khoản, đăng ký gói, ads) luôn hiện hộp duyệt, không tắt được. Nó nhận ra tiền qua chữ, giá và địa chỉ trang, nên biểu tượng không chữ ở app lạ vẫn có thể lọt. App chat, mail, mật khẩu, terminal và T3 bị chặn; bản web của chúng (ví dụ Gmail) thì không. Bấm Esc hai lần để dừng. Không muốn cài: `NO_OPENDIVE=1`.

**Giọng đọc.** Mặc định là Hoài My của Microsoft: câu đọc to được gửi sang Microsoft. Cần `uv`, không có thì đọc bằng giọng trên máy. Đổi trong Settings.

**Nối trợ lý:** sau khi cài app phụ, dán vào một thread T3:

```text
Tạo một thread mới tên "Trợ lý", tin đầu là: "Đọc ~/t3code-captains-plus/companion/assistant/ASSISTANT.md và làm theo."
Lấy environmentId và threadId của thread đó rồi chạy:
curl -fsSL https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/companion.sh | bash -s assistant <environmentId> <threadId>
```

**Nên biết.** App phụ chỉ nghe ở `127.0.0.1`. Nó ghi lại app và trang web bạn đang mở để tính thời gian tập trung (giữ 30 ngày trên máy, tạm dừng được). Khi đã nối trợ lý, nó giữ phím Ctrl+D ở mọi app trừ terminal và editor. Gỡ: `curl … | bash -s remove`.

## Phiên bản và cập nhật

Đã chạy trên T3 Code `0.1.18-nightly.20261223.6701`. App tự cập nhật nhưng giao diện này đứng yên ở bản đã build. Nếu sau khi cập nhật thấy lỗi, chọn **View → Restore Bundled Frontend**, chờ bản mới ở đây rồi chạy lại lệnh cài.

## Gỡ

Chọn **View → Restore Bundled Frontend**. Đã cài app phụ thì gỡ nó trước (lệnh ở trên), rồi xóa `~/t3code-captains-plus`.

## Trong repo này

- `install.sh`, `install.ps1` (Windows), `companion.sh`: script cài, tải bản build sẵn từ Releases.
- `apps/web`: mã giao diện Captains Plus. `apps/mobile`: app iPhone đi kèm (đang thử, chưa phát hành).
- Phần còn lại là mã T3 Code tại commit [`e6cb4d2b`](https://github.com/pingdotgg/t3code/commit/e6cb4d2b), chụp thành một lần, không kèm lịch sử. README gốc: [docs/T3CODE-README.md](docs/T3CODE-README.md). Các GitHub Actions của T3 Code đã được bỏ ra.

Mã app phụ macOS ở [companion/](companion/).

### Build từ mã nguồn

```sh
corepack enable && pnpm install
cd apps/web && pnpm build
```

Rồi chọn thư mục `apps/web/dist` trong **View → Use Custom Frontend…**.

## License

MIT. Xem [LICENSE](LICENSE). License áp dụng cho mã, không áp dụng cho tên hay logo T3 Code.
