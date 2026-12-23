# Build, kiểm thử, đóng gói, triển khai

## Môi trường
- Máy dev: Windows 11, **không có Rust**. Build bằng **WSL Debian 13** (glibc, khớp máy chạy Debian 13 x86_64).
  Rust cài bằng rustup trong WSL: `$HOME/.cargo/bin/cargo` (`$HOME`=`/var/www`), `CARGO_TARGET_DIR=$HOME/kanzo-target`.
- Repo ở `D:\Rustagon\www\kanzo` (WSL: `/mnt/d/Rustagon/www/kanzo`). Nhánh làm việc: `feature/wiki-task-fields` (tách từ `main`).
- Server cài đặt: Debian 13, cài bản gốc bằng `curl ... kanzo-installer.sh | sh` → binary `~/.cargo/bin/kanzo`, dữ liệu `~/kanzo`,
  service systemd người dùng `kanzo.service`.

## Script (nằm ngoài repo: `D:\Rustagon\www\kanzo-dist\dev-scripts\`)
| Script | Việc |
|---|---|
| `target-wsl.sh test\|check\|release\|serve` | chạy trong WSL; `serve` mở board thử ở :4343, dữ liệu `/tmp/kanzo-try` |
| `fresh-serve.sh` | xoá dữ liệu thử, build debug, chạy nền :4343, nạp dữ liệu mẫu (`seed-try.sh`) |
| `pack.sh` | đóng `kanzo-0.4.3-wiki-linux-x86_64.tar.gz` (+ `.sha256`) từ binary release và `pkg/install.sh`, `pkg/README-VI.md` |
| `upgrade-test.sh` | thử DB tạo bởi bản upstream mở được bằng fork và ngược lại |
| `install-test.sh` | thử `install.sh` trong một HOME giả lập kiểu cài chính thức |

Gọi từ PowerShell: `wsl -d Debian -- bash /mnt/d/Rustagon/www/kanzo-dist/dev-scripts/target-wsl.sh test`.

## Cạm bẫy đã gặp
- PowerShell→WSL làm hỏng dấu nháy/pipe (shell của WSL là zsh): **luôn chạy bằng file script**, đừng nhét lệnh phức tạp vào `bash -c`.
- `pkill -f <mẫu>` giết luôn shell đang chạy nó; dùng `pkill -x kanzo`.
- Không có Python trên máy; dùng Node (v24) cho script phụ.
- Git Bash đổi `/mnt/...` thành `C:/Program Files/Git/mnt/...`; gọi `wsl`/đường dẫn WSL từ PowerShell.
- Gửi JSON tiếng Việt qua curl trong Git Bash bị sai mã hoá → ghi ra file hoặc dùng `\uXXXX`.
- Công cụ sửa file đôi khi làm `src/app.js` thành CRLF; chạy `sed -i 's/\r$//' src/app.js` (repo là LF).
- Build release ~1m40s; `cargo test` ~10s sau lần đầu.

## Test giao diện tự động
Script Node + headless Edge qua CDP ở `C:\Users\Develop\kanzo-shots\` (`interact.mjs`: tính năng đợt 1; `t2.mjs`: đợt 2 —
mô tả kanban, trường mới, form Filters, wiki Read/Edit, tiếng Việt, điện thoại). Chạy: bật board thử bằng `fresh-serve.sh`, rồi
`node t2.mjs "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" "C:\Users\Develop\kanzo-shots\outN"`
(**đường dẫn thư mục ra phải tuyệt đối**; cần `Emulation.setFocusEmulationEnabled` để blur-lưu hoạt động; script tự bấm `#ask-cancel`
cho hộp xin quyền thông báo và dùng `Page.reload` sau khi đổi hash). Biểu tượng emoji bị vỡ ô trong headless → dùng icon SVG.
Ghi chú: một check của `t2.mjs` ("brand says ITVINA") sai do kiểm tiêu đề tab khi đang ở trang wiki — là lỗi của test, không phải của app.

## Đóng gói và cài đè (Debian 13 x86_64)
1. `target-wsl.sh test` → `target-wsl.sh release` → `pack.sh` → `kanzo-dist/kanzo-0.4.3-wiki-linux-x86_64.tar.gz`.
2. Chép lên máy (scp), rồi:
   ```sh
   tar -xzf kanzo-0.4.3-wiki-linux-x86_64.tar.gz && cd kanzo-0.4.3-wiki-linux-x86_64
   sha256sum -c kanzo.sha256 && sh install.sh
   ```
   `install.sh`: dừng service/tiến trình → sao lưu `~/kanzo` thành `~/kanzo.bak-<stamp>` và binary cũ thành `kanzo.old-<stamp>` →
   ghi binary mới vào chỗ `command -v kanzo` (mặc định `~/.cargo/bin/kanzo`) → khởi động lại service nếu trước đó đang chạy.
   Sau đó mở trình duyệt, Ctrl+F5.
3. Rollback: dừng kanzo, `mv ~/.cargo/bin/kanzo.old-<stamp> ~/.cargo/bin/kanzo`, khởi động lại. Bản gốc vẫn đọc được DB mới.
4. Có thể xoá hẳn binary cũ rồi cài lại; **không xoá `~/kanzo`** (toàn bộ dữ liệu ở đó).
5. Không dùng nút Update / `kanzo update` (đã vô hiệu hoá).

Phiên bản vẫn `0.4.3` (chưa đổi `Cargo.toml`). Nên đổi số phiên bản fork (ví dụ `0.4.3-itvina.1`) nếu muốn phân biệt bản.
