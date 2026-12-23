# Tính năng của fork (so với Kanzo gốc)

## 1. Wiki
- Thanh trái, dưới Projects: cây danh mục lồng nhiều cấp, thu gọn được, kéo thả đổi cha/thứ tự, menu ⋯ (New page, New subcategory, Rename, Move to the top, Delete).
- Bấm danh mục → danh sách trang (lọc, theo status, sắp xếp, công tắc "With subcategories").
- Trang: title, tags, status (draft/review/published/archived), priority, danh mục, mô tả Markdown (dán/kéo ảnh), comment.
- Mặc định **Read**; **Edit**/nhấp đúp để sửa, **Done** hoặc ra ngoài để lưu, **Copy** chép Markdown. Trang trống mở thẳng ở Edit.
- Không kanban cho wiki; không có MCP cho wiki; wiki **không** bị tìm bởi ô tìm kiếm/lọc task.

## 2. Trường mở rộng của task
Chọn **màu nền** của card (palette ở card và panel, chọn nhiều task rồi đổi màu hàng loạt). Các trường:

| Trường | Kiểu | Toán tử tìm |
|---|---|---|
| Issue type | nhiều, chọn từ danh sách tự định nghĩa (Settings) | `type:` |
| Developer, Reporter, Help people, Tester | nhiều người | `developer: reporter: helper: tester:` |
| Customer PIC | nhiều người | `pic:` |
| Customer request date | ngày | `requested:` |
| Must complete date (hạn phải xong) | ngày+giờ | `due:` (chip đỏ khi quá hạn) |
| Estimate done date (dự kiến xong) | ngày+giờ | `eta:` |
| Finish date (hoàn thành thực tế) | ngày+giờ | `finish:` |
| Dev estimate, Boss estimate | text tự do | `has:estimate` |
| Màu | 8 màu | `color:` |

**Settings → Task fields**: chọn trường nào hiện trên card thành **một dòng chip không nhãn**, riêng cho Board và List;
gồm cả mục **Description** (mặc định tắt ở cả hai view); khai báo danh sách Issue types. List sort theo Finish date, group theo Issue type/Developer.
Agent MCP đọc được các trường; ghi được issue_types, developers, dev_estimate, finish_at.

## 3. Tìm kiếm / lọc
Từ thường tìm cả người & loại issue, **không** tìm comment (`comment:` vẫn có) và không tìm wiki.
Hộp tìm kiếm có nút **Filters** (form theo từng trường + khoảng ngày + nút Hôm nay/Tuần này/Quá hạn/"Chưa xong").
Ví dụ: `developer:huy -status:done -status:closed`, `reporter:Lan due:<=2026-12-31`, `no:tester`.

## 4. Điện thoại
≤700px: ẩn sidebar+header, chỉ còn ô lọc và danh sách, nút ☰ mở/gập (nhớ lựa chọn). Settings → Board:
**Default filter on computers / on phones**.

## 5. Khác
- Tên hiển thị **ITVINA** (sidebar, tiêu đề tab, màn chào); logo vẫn là logo gốc (chưa có logo ITVINA).
- Ngôn ngữ **English / Tiếng Việt / 中文** (Settings → Board → Language); lưu theo trình duyệt (Kanzo không có tài khoản).
- Tự cập nhật bị tắt (xem ARCHITECTURE.md).
