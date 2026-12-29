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
| Issue type | **chọn 1** từ danh sách trong Settings | `type:` |
| Developer, Reporter, Help people, Tester | **chọn 1 người** từ danh sách nhân viên trong Settings | `developer: reporter: helper: tester:` |
| Developer status | chọn 1 từ danh sách trong Settings | `devstatus:done`, `devstatus:"in progress"`, `has:devstatus` |
| Link ID | text tự do: link, hoặc ô/ID trong file Excel | `linkid:`, `has:linkid` |
| Document link | text tự do; có dữ liệu = task có tài liệu | `doc:`, `has:doc`, `no:doc` |
| Waits on (task phụ thuộc) | bấm vào là hiện danh sách task, chọn nhiều | `is:waiting` |
| Tags, URL | bấm chọn từ danh sách trong Settings, vẫn gõ được giá trị khác | `tag:`, `url:` |
| Created, Updated | hệ thống tự ghi, hiện `29.12.2026 (4 days ago)`, định dạng chọn trong Settings | `created:`, `updated:` (theo giờ máy chạy Kanzo) |
| Tester test status | chọn: trống / doing / done / failed | `test:failed`, `has:test` |
| Tester test failed count | text tự do ("2 - lỗi login lần 2") | tìm thường |
| Customer PIC | nhiều người | `pic:` |
| Customer request date | ngày | `requested:` |
| Must complete date (hạn phải xong) | **chỉ ngày** (không giờ; quá hạn khi hết ngày đó) | `due:` (chip đỏ khi quá hạn) |
| Estimate done date (dự kiến xong) | ngày+giờ | `eta:` |
| Finish date (hoàn thành thực tế) | ngày+giờ | `finish:` |
| Dev estimate, Boss estimate | text tự do | `has:estimate` |
| Màu | 8 màu | `color:` |

**Settings → Task fields**: chọn trường nào hiện trên card thành **một dòng chip không nhãn**, riêng cho Board và List;
gồm cả mục **Description** (mặc định tắt ở cả hai view); khai báo các danh sách Nhân viên, Issue types, Developer statuses, Tags, Links và định dạng ngày.
Tags, URL, Waits on, Created, Updated cũng bật/tắt được ở đây. List sort theo Finish date, group theo Issue type/Developer/Developer status.
Agent MCP đọc được các trường; ghi được issue_types, developers, developer_status, link_id, doc_link, dev_estimate, finish_at.

## 2b. Editor WYSIWYG (Description của task và trang wiki)
Soạn thảo trực quan, **lưu vẫn là Markdown** (nên tìm kiếm, export, MCP không đổi). Thanh công cụ hiện khi đang gõ:
đậm / nghiêng / gạch ngang / code, H2 H3, danh sách chấm / số / checklist, **thụt vào ⇥ / lùi ra ⇤ (phím Tab / Shift+Tab)**,
trích dẫn, khối code, liên kết, bảng (Tab sang ô, Tab ở ô cuối thêm hàng), đường kẻ, **Collapsible block ▸** (bấm lần nữa khi đang ở trong khối để gỡ),
nút **MD** chuyển qua lại với văn bản Markdown thô. Dán văn bản Markdown thì được định dạng; dán ảnh: wiki chèn tại con trỏ, task đính kèm dạng thumbnail như cũ.

Cú pháp mới trong Markdown: list lồng nhau (thụt 2 dấu cách mỗi cấp) và khối thu gọn:
```
:::collapse Tiêu đề
nội dung (có thể có list, code...)
:::
```
Hiển thị bằng `<details>` (bấm tiêu đề để mở/đóng, mặc định đóng); khối thu gọn lồng nhau được ở chế độ xem/Markdown, trong editor nên gõ ở Markdown thô.
Ký tự `* _ ~ [ ]` gõ thường được lưu kèm dấu `\` để đọc lại không thành định dạng.

## 3. Tìm kiếm / lọc
Từ thường tìm cả người & loại issue, **không** tìm comment (`comment:` vẫn có) và không tìm wiki.
Hộp tìm kiếm có nút **Filters** (form theo từng trường + khoảng ngày + nút Hôm nay/Tuần này/Quá hạn/"Chưa xong").
Ví dụ: `developer:huy -status:done -status:closed`, `reporter:Lan due:<=2026-12-31`, `no:tester`.

## 4. Điện thoại
≤700px: ẩn sidebar+header, chỉ còn ô lọc và danh sách, nút ☰ mở/gập (nhớ lựa chọn). Settings → Board:
**Default filter on computers / on phones**.

## 5. Khác
- Tên hiển thị **ITVINA** (tiêu đề tab, màn chào, manifest). Sidebar dùng **logo ITVINA** (`src/logo-itvina.png`, nền trắng để đọc được ở dark mode);
  **bấm logo → danh sách task của tất cả dự án** (chế độ List). Favicon/icon PWA (`logo.png`, `icon.png`) là logo ITVINA đặt trên nền trắng.
- Ngôn ngữ **English / Tiếng Việt / 中文** (Settings → Board → Language); lưu theo trình duyệt (Kanzo không có tài khoản).
- Tự cập nhật bị tắt (xem ARCHITECTURE.md).
