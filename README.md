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

Cần [T3 Code](https://t3.codes) Nightly trên macOS. Dán đoạn này vào một thread T3 Code, agent sẽ làm phần còn lại:

```text
Cài Captains Plus cho mình: https://github.com/raymondnguyen1707-collab/t3code-captains-plus

Đọc install.sh trước và nói ngắn gọn nó làm gì. Sau đó chạy nó.
Xong thì đưa mình đường dẫn nó in ra và các bước còn lại.
Sau đó hỏi mình có muốn xem lịch Lark và vault Obsidian không. Nếu có, đọc companion.sh rồi chạy nó.
```

Hoặc tự chạy:

```sh
curl -fsSL https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/install.sh | bash
```

Rồi trong T3 Code:

1. Mở **View → Use Custom Frontend…**
2. Dán đường dẫn (đã có sẵn trong clipboard).
3. Chọn **Trust and Use**.

Nếu chưa tạo được captain, bật **Thread groups** trong Settings.

Script tải bản đã build từ [Releases](../../releases), kiểm mã SHA-256 và giải nén vào `~/t3code-captains-plus/dist`. Không cần Node hay build gì.

**Nên biết trước khi tin.** Giao diện tùy chỉnh chạy với quyền của app desktop: nó đọc được hội thoại và chạy được lệnh. Chỉ cài nếu bạn tin người phát hành.

## Lark và Obsidian (tùy chọn)

Lịch Lark, việc Lark và trang Brain (đọc, tìm, sửa note trong vault Obsidian) cần thêm một app phụ nhỏ chạy trên máy bạn. Không cài thì các phần này **tự ẩn**, phần còn lại vẫn dùng bình thường.

```sh
curl -fsSL https://raw.githubusercontent.com/raymondnguyen1707-collab/t3code-captains-plus/main/companion.sh | bash
```

- Cần macOS 13 trở lên.
- Obsidian có nhiều vault thì script liệt kê ra. Chạy lại: `curl … | VAULT="/đường/dẫn/vault" bash`.
- Lark dùng [lark-cli](https://www.npmjs.com/package/@larksuite/cli) đăng nhập bằng tài khoản của bạn. Chưa có thì script in ba lệnh cần chạy.
- App phụ chỉ nghe ở `127.0.0.1:18990`, chỉ đọc Lark, chỉ đọc và ghi `.md` trong vault bạn chọn. Nó không theo dõi app hay trình duyệt.
- Gỡ: `curl … | bash -s remove`.

Trợ lý giọng nói, dịch tin sang tiếng Việt và phần nhắc sao nhãng không có trong app phụ này.

## Phiên bản và cập nhật

Đã chạy trên T3 Code `0.1.18-nightly.20261223.6701`. App tự cập nhật nhưng giao diện này đứng yên ở bản đã build. Nếu sau khi cập nhật thấy lỗi, chọn **View → Restore Bundled Frontend**, chờ bản mới ở đây rồi chạy lại lệnh cài.

## Gỡ

Chọn **View → Restore Bundled Frontend**. Đã cài app phụ thì gỡ nó trước (lệnh ở trên), rồi xóa `~/t3code-captains-plus`.

## Trong repo này

- `install.sh`, `companion.sh`: hai script cài, tải bản build sẵn từ Releases.
- `apps/web`: mã giao diện Captains Plus. `apps/mobile`: app iPhone đi kèm (đang thử, chưa phát hành).
- Phần còn lại là mã T3 Code tại commit [`e6cb4d2b`](https://github.com/pingdotgg/t3code/commit/e6cb4d2b), chụp thành một lần, không kèm lịch sử. README gốc: [docs/T3CODE-README.md](docs/T3CODE-README.md). Các GitHub Actions của T3 Code đã được bỏ ra.

Mã của app phụ macOS không nằm trong repo.

### Build từ mã nguồn

```sh
corepack enable && pnpm install
cd apps/web && pnpm build
```

Rồi chọn thư mục `apps/web/dist` trong **View → Use Custom Frontend…**.

## License

MIT. Xem [LICENSE](LICENSE). License áp dụng cho mã, không áp dụng cho tên hay logo T3 Code.
