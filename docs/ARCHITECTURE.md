# Kiến trúc

## Tổng quan

Một file thực thi Rust duy nhất (`kanzo`) làm 3 việc:

1. **Web server** (axum) phục vụ giao diện và REST API (`/api/...`) — mặc định `127.0.0.1`, cổng 4300.
2. **MCP server** (`kanzo mcp`, rmcp) để agent đọc/ghi task qua stdio.
3. **CLI** (clap): `kanzo`, `kanzo service install|uninstall`, `kanzo share|join|leave`, `kanzo update`...

Dữ liệu ở SQLite (`~/kanzo/kanzo.db`, hoặc `$KANZO_HOME`). Ảnh ở `~/kanzo/images/<16 hex>.<ext>`.
Giao diện là JS thuần (không framework), nhúng vào binary bằng `include_str!` — **sửa frontend phải build lại binary**.

```
src/
  main.rs        CLI, vào web/mcp/service
  web.rs         axum: route, handler, nhúng static (APP_JS, WIKI_JS, VI_JS, ZH_CN_JS, INDEX, SW_JS)
  store.rs       SQLite: migrations, Task/Project, filter/search, settings (meta)
  wiki_store.rs  (module con của store) wiki: category/page/comment
  mcp.rs         công cụ MCP cho agent (không có wiki)
  update.rs      tự cập nhật (đã tắt trong fork, xem dưới)
  push.rs, sw.js Web Push khi agent "escalate" task
  share.rs, sync.rs, connect.rs   chia sẻ board trong LAN, đồng bộ qua git
  index.html     HTML + toàn bộ CSS + 1 script theme inline (hash CSP được test kiểm tra)
  app.js         giao diện board/list/panel/settings/search
  wiki.js        giao diện wiki (tải sau app.js, dùng chung helper)
  zh-cn.js, vi.js  từ điển i18n (khoá = chuỗi tiếng Anh)
```

## Mô hình dữ liệu và migration

- Schema đổi **chỉ bằng cách thêm phần tử mới vào cuối `MIGRATIONS`** trong `store.rs`.
  `COMPATIBLE_FROM = 4` không đổi → bản Kanzo gốc vẫn mở được DB của fork (chỉ không hiện phần mới).
- `meta` (key/value) giữ bộ đếm thay đổi (`changes`) và cài đặt (`hidden_properties`, `issue_types`,
  `card_fields_board`, `card_fields_list`...). Trigger tăng `changes` mỗi khi dữ liệu đổi → client poll `/api/changes`.
- **Fork dùng migration số 18 đến 22.** Khi merge upstream, các migration mới của upstream sẽ đụng số — xử lý thủ công
  (đánh lại số / chèn migration chuyển tiếp).

| # | Nội dung |
|---|---|
| 18 | Cột task: `color, finish_at, dev_estimate, boss_estimate, customer_pic, requested_at, issue_types, developers, reporters` (đều `TEXT NOT NULL DEFAULT ''`); tạo lại trigger `events_task_updated` |
| 19 | Bảng `wiki_categories` (cây, `parent_id` ON DELETE CASCADE), `wiki_pages`, `wiki_comments`, chỉ mục, trigger tăng `changes` |
| 20 | Cột task: `must_complete_at, estimate_done_at, helpers, testers`; tạo lại trigger |

Quy ước giá trị: danh sách người/loại là chuỗi phân cách dấu phẩy (như `tags`); ngày giờ `YYYY-MM-DDTHH:MM`
(giờ địa phương); `requested_at` chỉ ngày `YYYY-MM-DD`; rỗng = chưa đặt. Tên người: giữ cách viết của lần gõ đầu,
khử trùng không phân biệt hoa thường (`clean_names`). Ngày nhập dạng `2026-12-31`, có/không giờ đều được (`clean_datetime`).

Migration 22: `developer_status, link_id, doc_link`; `issue_types, developers, reporters, helpers, testers` chỉ còn **1 giá trị** (danh sách cũ giữ mục đầu, server từ chối nhiều hơn 1);
thêm `tags,url,waiting_on` vào `card_fields_*` đã lưu để card không mất các chip đó. Danh sách cấu hình nằm ở `meta`: `people, developer_statuses, tag_options, url_options, issue_types` (`Store::set_list`), và `date_format`.

Migration 21: `test_status`, `test_failed_count` (+ trigger sự kiện), `must_complete_at` cắt còn `YYYY-MM-DD` (`clean_day`).

### Thêm một trường task mới (công thức)
1. Migration mới: `ALTER TABLE tasks ADD COLUMN ...` + tạo lại trigger `events_task_updated` có cột đó.
2. `store.rs`: `Task` (+`skip_serializing_if`), `ExtraPatch`, `EXTRA_COLUMNS`, `CleanExtra` (đổi kích thước mảng),
   `TASK_SELECT` + `task_row` (chỉ số cột), `check_extra` (thứ tự **phải khớp** `EXTRA_COLUMNS`), `CARD_FIELDS` (nếu hiện trên card).
3. Tìm kiếm: `Filter::word` (nếu muốn gõ chữ thường cũng tìm), `qualifier` (toán tử mới), `QUALIFIERS` (đổi kích thước).
4. `web.rs` struct `Patch` + `ExtraPatch {...}`; tuỳ chọn `mcp.rs`.
5. Frontend: `index.html` (ô trong panel `data-extra="..."`), `app.js` (`EXTRA_FIELDS`, `extraLine`, danh sách `many` nếu là nhiều người,
   `QUALIFIERS` + `isField` phía client), từ điển `vi.js`/`zh-cn.js`.

## Tìm kiếm / lọc

`Filter` (store.rs) dịch chuỗi truy vấn → SQL. Từ thường: tìm trong `slug#id`, title, description, tags, developers, reporters,
helpers, testers, customer_pic, issue_types (**không** tìm comment — cho nhẹ; dùng `comment:`; **không** tìm wiki).
Toán tử: `tag status project title description url comment id comments images created updated priority`
`type developer reporter helper tester pic color finish requested due eta` + `is:` `has:` `no:`; phủ định bằng `-`;
khoảng giá trị: `a..b`, `>=a`, `<=a`, `>a`, `<a`. Phía client `QUALIFIERS` (app.js) phải khớp để tô màu/nhận diện.
Agent bị chặn lọc qua thuộc tính đã ẩn (`hidden_properties`).

## Wiki

Độc lập với project, agent không thấy. Cây danh mục đệ quy; trang có title, tags, status riêng
(`draft/review/published/archived`), priority, mô tả Markdown, comment. API `/api/wiki/...` (danh mục, trang, comment;
di chuyển danh mục dùng CTE đệ quy chặn đưa vào chính con cháu). Ảnh dán vào trang lưu như ảnh task, chèn `![image](images/<file>)`;
`unused_images` tính ảnh còn được trang wiki dùng. Hash điều hướng: `#~wiki`, `#~wiki/c<id>`, `#~wiki/p<id>`.
Trang đọc mặc định ở chế độ **Read** (click không sửa); nút Edit / nhấp đúp để sửa; nút Copy chép Markdown.

## Frontend

- Helper: `el()`, `icon()`, `api()`, `tr()`, `markdown()`, hệ menu `toggleMenu/closeMenu`; polling `/api/changes`.
- Card (`card()`): màu nền (`--task-color`, `color-mix`), một dòng chip các trường (`extraLine`) theo cấu hình
  Settings → Task fields cho từng view (`board`/`list`), description chỉ hiện nếu bật (`cardSummary`).
- Tìm kiếm: hộp thoại `#search-dialog`, nút **Filters** mở form (`buildFilterForm`) sinh/đọc ngược chuỗi truy vấn (`applyForm`/`syncForm`).
- Điện thoại (≤700px): `body.compact` ẩn sidebar + header trừ ô lọc; nút `#mobile-menu` (☰) bật/tắt, lưu `kanzo.compact`.
  Bộ lọc mặc định theo thiết bị: localStorage `kanzo.defaultFilter.phone|desktop`, điền vào `#filter` lúc khởi động.
- Editor WYSIWYG: `src/editor.js` (nạp trước `app.js`, route `/editor.js`). `mdEditor(textarea, opts)` bọc một textarea (giữ Markdown, code cũ vẫn đọc `.value`)
  bằng toolbar + vùng `contenteditable`. HTML→Markdown: `htmlToMarkdown()`; Markdown→HTML cho editor: `markdownToEditable()` (dùng `markdown()`).
  `markdown()` (app.js) hỗ trợ list lồng nhau (`nestedList`), `:::collapse`, escape bằng `\`. Thụt/lùi list tự viết (`indent()`), vì execCommand sinh DOM sai;
  lệnh khác bọc `keepCaret()` vì Chrome đưa con trỏ về đầu khối. Tránh lookbehind regex (trình duyệt cũ).
- Quy tắc cho editor (đã từng lỗi, đừng phá):
  - Phím tắt một chữ (`n f h /`) phải qua `isTyping()` (tính cả `contenteditable`) và chỉ chạy khi không mở task/hộp thoại.
  - Phím bộ gõ đang dùng (`isComposing`/229) bị chặn ở capture trên `document`; không sửa DOM của editor giữa `compositionstart` và `compositionend`.
  - Việc làm trang xê dịch (hiện toolbar, đổi sang chế độ đọc) đi qua `afterPress()`, nếu không cú click sẽ trượt.
  - Lưu qua `patchTask()`: xếp hàng tuần tự, bỏ phản hồi cũ hơn lần sửa, giữ chữ chưa lưu được trong `unsaved`.
- i18n: `LANG` (`localStorage kanzo.lang`, mặc định theo trình duyệt: en / vi / zh-cn); từ điển nạp `i18n/<lang>.js`;
  `walkStatic()` dịch chữ tĩnh của HTML theo khớp nguyên chuỗi; chuỗi thiếu → giữ tiếng Anh. Đổi ngôn ngữ = reload.
- File JS/HTML ở working tree có thể bị đổi CRLF bởi công cụ; repo dùng **LF** (`git ls-files --eol` để kiểm).

## Cập nhật phần mềm (đã tắt)

Bản gốc tự tải `dist-manifest.json`/`kanzo-installer.sh` từ GitHub releases của upstream — sẽ ghi đè fork. Trong fork:
`update::enabled()` chỉ true khi đặt biến `KANZO_RELEASES_URL`; mặc định không gọi mạng, `/api/update` trả `disabled:true`,
giao diện ẩn nút Update/Check for updates, `kanzo update` báo "updated by hand". Muốn bật lại: tự dựng release server có đủ 2 file trên
(pipeline `cargo-dist`) rồi đặt `KANZO_RELEASES_URL`.

## Kiểm thử

- `cargo test`: ~179 test (store, web, mcp, migration, tìm kiếm, wiki...). Có test hash CSP của script theme inline trong `index.html`.
- Test giao diện: headless Edge qua Chrome DevTools Protocol (script Node, ngoài repo ở `C:\Users\Develop\kanzo-shots\`), xem BUILD-DEPLOY.md.
