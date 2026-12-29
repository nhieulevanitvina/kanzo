# Kế hoạch

Cập nhật: 2026-12-23. Nhánh: `feature/wiki-task-fields` (đã commit mốc "df3c9c5", phần sau đó **chưa commit**, xem mục 4).

## 1. Đã hoàn thành

**Đợt 1 (2026-12-21)** — Wiki; màu + trường mở rộng cho task (issue type, developer, reporter, customer PIC, requested, dev/boss estimate, finish);
Settings → Task fields (chọn trường hiện trên card theo view, danh sách issue type); lọc/tìm theo trường mới, bỏ tìm comment và wiki khỏi tìm thường;
đóng gói Linux + `install.sh` + hướng dẫn cài đè.

**Tắt cập nhật tự động (2026-12-22)** — không gọi GitHub upstream, ẩn nút Update, `kanzo update` báo cập nhật thủ công;
link "All releases" trỏ repo của chúng tôi.

**Đợt 2 (2026-12-23)**
- 4 trường mới: Must complete date, Estimate done date, Help people, Tester (migration 20; `due:` `eta:` `helper:` `tester:`).
- Description trên card thành tuỳ chọn theo view (Settings → Task fields), mặc định tắt.
- Wiki: chế độ Read/Edit, nút Copy.
- Đổi tên hiển thị thành ITVINA.
- Form **Filters** trong hộp tìm kiếm.
- Giao diện điện thoại gập menu (☰) + bộ lọc mặc định theo thiết bị.
- Đa ngôn ngữ: English / Tiếng Việt / 中文 (`vi.js`).
- Kết quả: `cargo test` 179 pass; test giao diện tự động 20/21 (1 check sai của chính test); bản release đã build và đóng gói.

**Đợt 3 (2026-12-23, nhánh `feature/editor-test-fields`, chưa commit)**
- Tester test status (doing/done/failed) + Tester test failed count (text) — migration 21, card/Settings/lọc `test:`/Filters.
- Must complete date chỉ còn ngày.
- Editor WYSIWYG (task description + wiki), Markdown vẫn là định dạng lưu; list lồng nhau; **Collapsible block** (`:::collapse`).
- Logo ITVINA ở sidebar (bấm → List all projects); favicon/icon PWA tự tạo từ logo; manifest đổi tên ITVINA.
- Kiểm thử: `cargo test` 180 pass; test giao diện `kanzo-shots/t3.mjs` (round-trip Markdown, gõ phím thật, list/Tab, collapse, wiki, trường mới, logo) all pass.

**Đợt 4 (2026-12-29, nhánh `feature/task-fields-config`, đã gộp vào `main`)**
- Sửa editor: gõ `n`/`f`/`h`/`/` trong ô mô tả không còn tạo task mới hay nhảy ô; không nhảy cuộn; không mất chữ khi lưu; đúng với bộ gõ tiếng Việt. Wiki cũng vậy.
- Field mới: Developer status, Link ID, Document link (migration 22). Nhân viên và Issue type chọn 1.
- Cấu hình danh sách và định dạng ngày trong Settings → Task fields; chọn task phụ thuộc từ danh sách.

## 2. Việc tiếp theo (đề xuất, chưa được duyệt)

Ưu tiên cao
1. **Commit + push** phần đợt 2 lên `nhieulevanitvina/kanzo` (nhánh `feature/wiki-task-fields`); cân nhắc tách PR/nhánh `main` của fork.
2. **Kiểm thử thật trên máy Debian 13**: cài đè bằng gói mới, xác nhận dữ liệu cũ, wiki, trường mới, tiếng Việt, thông báo đẩy.
3. **Xác nhận giao diện điện thoại** theo "hình vẽ" của người dùng (hình chưa nhận được; hiện làm theo mô tả: ẩn sidebar+header, chỉ ô lọc + danh sách, nút ☰).
4. Thay **logo ITVINA** (đang dùng logo Kanzo `src/logo.png`, `src/icon.png`) — chờ file từ người dùng. Cân nhắc đổi tên PWA/manifest, `Welcome` text đã đổi.

Cải tiến có thể làm
5. MCP: cho agent **ghi** `helpers`, `testers`, `must_complete_at`, `estimate_done_at` (hiện chỉ đọc; `UpdateTaskArgs` ở `mcp.rs`).
6. List: sort theo `must_complete_at`/`estimate_done_at`, group theo helper/tester; cảnh báo quá hạn nổi bật hơn (badge, sắp xếp).
7. Filters form: áp dụng cho ô lọc của board (`#filter`) chứ không chỉ hộp tìm kiếm; lưu "bộ lọc đã lưu" theo tên.
8. i18n: rà các chuỗi chưa bọc `tr()` (ví dụ tên status của wiki, một số nhãn trong wiki.js, tuỳ chọn Sort/Group trong HTML tĩnh đã dịch khớp chuỗi nhưng chuỗi động thì chưa) và bổ sung `vi.js`.
9. Wiki: tìm kiếm riêng cho wiki (hiện chỉ có ô lọc trong danh sách trang), sắp xếp thủ công trang, xuất Markdown.
10. Release pipeline riêng (cargo-dist/GitHub Actions) để bật lại cập nhật từ repo của chúng tôi: cần `dist-manifest.json` + `kanzo-installer.sh` ở GitHub Releases, rồi `KANZO_RELEASES_URL`.
11. Số phiên bản riêng cho fork (đổi `Cargo.toml`, `CHANGELOG.md`) và tên gói tương ứng.
12. Dọn: cảnh báo cargo `package.homepage` trùng `repository` (đã có sẵn từ upstream).

## 3. Quyết định đã chốt (đừng hỏi lại)
- Wiki có status riêng (draft/review/published/archived); không kanban; danh mục độc lập project; agent **không** truy cập wiki.
- Developer, Reporter, Helper, Tester: mỗi ô **1 người**, chọn từ danh sách nhân viên chung. Issue type: **1**, chọn từ danh sách. (Đổi ngày 2026-12-29, trước đó là nhiều.)
- Created/Updated do hệ thống ghi, không sửa tay. Link ID nhập tự do.
- Tìm thường không tìm comment và không tìm wiki (cho nhẹ); các trường mới được tìm.
- Description card: tuỳ chọn theo view, mặc định tắt; Finish date giữ nguyên là "ngày hoàn thành thực tế", 2 ngày mới là trường riêng.
- "Người tạo task" = trường Reporter (không có tài khoản người dùng).
- Trang wiki mới mở ở Edit, trang có nội dung mở ở Read.
- Điện thoại: bộ lọc mặc định theo loại thiết bị (phone/desktop), lưu localStorage.
- Đổi tên chỉ ở giao diện: giữ `kanzo` cho binary/thư mục/service; logo giữ nguyên tới khi có logo mới.
- Ngôn ngữ lưu theo trình duyệt (không có tài khoản).
- Không tự cập nhật; cập nhật bằng gói thủ công.

## 4. Trạng thái repo khi chốt thread
- **Cập nhật 2026-12-24:** đang ở nhánh `feature/editor-test-fields` (tách từ `main`). **Đợt 3 chưa commit**: sửa `app.js index.html store.rs web.rs mcp.rs wiki.js vi.js icon.png logo.png` + docs; file mới `src/editor.js`, `src/logo-itvina.png`. Việc đầu tiên khi mở lại: commit + push nhánh này (hỏi người dùng).
- Gói mới nhất (gồm đợt 3) build 2026-12-23 19:17; chưa thử trên máy Debian 13 thật.
- Test giao diện: `C:\Users\Develop\kanzo-shots\t3.mjs` (cần `fresh-serve.sh` trước; ngoài repo).
- Còn tồn (đợt 3): collapsible lồng nhau chỉ gõ được ở chế độ MD thô; `zh-cn.js` chưa có chuỗi cho editor/field mới; MCP chưa ghi được test_status/test_failed_count.
- (Cũ) đợt 2: `src/app.js index.html mcp.rs push.rs store.rs sw.js web.rs wiki.js zh-cn.js`, `src/vi.js`, `docs/`.
- Đã commit: `df3c9c5` (đợt 1 + tắt cập nhật). `docs/mockup/` đã có.
- Gói mới nhất: `D:\Rustagon\www\kanzo-dist\kanzo-0.4.3-wiki-linux-x86_64.tar.gz` (+ `.sha256`) build ngày 2026-12-23, gồm toàn bộ đợt 2.
- Cần nhớ khi merge upstream: xung đột số migration (18–20), `update.rs`/`main.rs` (tắt cập nhật), `store.rs` (`CARD_FIELDS`, `QUALIFIERS`, `EXTRA_COLUMNS`), `app.js`/`index.html` (rất nhiều chỗ chèn).

## 5. Rủi ro / lưu ý
- `app.js` rất lớn, chèn nhiều chỗ; mỗi trường mới phải sửa ~10 nơi (xem công thức trong ARCHITECTURE.md). Thứ tự `check_extra` ↔ `EXTRA_COLUMNS` và chỉ số cột `task_row` dễ sai.
- `CARD_FIELDS` thêm mục mới: cấu hình đã lưu của người dùng không tự bật mục mới (mặc định chỉ áp dụng khi chưa lưu).
- Binary phụ thuộc glibc (Debian 13); không chạy trên bản glibc cũ hơn.
- Tên "Kanzo" còn trong CHANGELOG, README gốc, `push.rs` SUBJECT, `service.rs` LABEL (cố ý giữ).
