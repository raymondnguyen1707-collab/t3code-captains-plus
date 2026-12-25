# Captains Plus

A custom T3 Code interface: Captains, Observatory, Calendar, News and a usage clock, loaded into the T3 Code app you already have.

> **Unofficial.** This is a custom frontend for [T3 Code](https://github.com/pingdotgg/t3code). It isn't affiliated with or endorsed by T3 Tools, Inc. It builds on [Captains](https://github.com/SoulSniper-V2/captains) by SoulSniper-V2.

Bạn **không cần cài lại app hay fork**. T3 Code có sẵn menu **View → Use Custom Frontend…** để nạp giao diện khác. App và server vẫn tự cập nhật như thường, bấm một lần là về giao diện gốc.

## Có gì

- **Captains.** Ghim agent thành ô trên đầu sidebar, mỗi captain giữ các thread của nó.
- **Observatory.** Một màn xem thread nào cần bạn, vừa xong, đang chạy. Duyệt và trả lời ngay trên dòng.
- **Calendar.** Lịch Ngày, Tuần, Tháng cho các automation của T3.
- **News.** Tin công nghệ và ecommerce trong T3.
- **Usage clock.** Thời gian dùng T3, token và chi phí ước tính trong ngày.

Phần lớn chữ trong các màn mới là tiếng Việt.

## Cài

Cần [T3 Code](https://t3.codes) Nightly trên macOS. Dán đoạn này vào một thread T3 Code, agent sẽ làm phần còn lại:

```text
Cài Captains Plus cho mình: https://github.com/raymondnguyen1707-collab/t3code-captains-plus

Đọc install.sh trước và nói ngắn gọn nó làm gì. Sau đó chạy nó.
Xong thì đưa mình đường dẫn nó in ra và các bước còn lại.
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

## Phần cần app phụ (không kèm theo)

Một số nút cần app phụ macOS chạy riêng trên máy tác giả. Không có nó thì:

| Phần | Bạn sẽ thấy |
|---|---|
| Ngày của anh, Brain | Báo "T3 Companion chưa chạy" |
| News | Tin hiện tiếng Anh, không dịch |
| Trợ lý giọng nói, ⌥Space | Không dùng được |

Các phần còn lại chạy bình thường.

## Phiên bản và cập nhật

Đã chạy trên T3 Code `0.1.18-nightly.20261223.6701`. App tự cập nhật nhưng giao diện này đứng yên ở bản đã build. Nếu sau khi cập nhật thấy lỗi, chọn **View → Restore Bundled Frontend**, chờ bản mới ở đây rồi chạy lại lệnh cài.

## Gỡ

Chọn **View → Restore Bundled Frontend**, rồi xóa `~/t3code-captains-plus`.

## Mã nguồn

Repo này chỉ chứa script cài và bản build. Mã nguồn ở [t3code-custom-premium](https://github.com/raymondnguyen1707-collab/t3code-custom-premium).

## License

MIT. Xem [LICENSE](LICENSE). License áp dụng cho mã, không áp dụng cho tên hay logo T3 Code.
