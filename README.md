# WP SMART F&B – Vận hành tiệc

Web xếp nhân sự và đếm khách theo sảnh. Dữ liệu nằm trên Firebase (dự án `vanhanhtiec`), tự lưu và đồng bộ giữa các thiết bị.

## Cài đặt một lần

1. **Đăng nhập Google:** Firebase Console → Authentication → Get started → Sign-in method → Google → Enable → Save.
2. **Database:** Firestore Database → Create database → chọn vị trí `asia-southeast1` → Production mode.
3. **Luật bảo mật:** Firestore Database → Rules → xóa hết, dán toàn bộ tệp `firestore.rules` → Publish.
4. **Đưa trang lên mạng:** GitHub repo → Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.
5. **Tên miền:** Authentication → Settings → Authorized domains → Add domain → `haiduc0082998.github.io`.

Trang: https://haiduc0082998.github.io/quan-ly-sanh/

## Vai trò

| | Admin chính | Admin phụ |
|---|---|---|
| Thêm, sửa, xóa sảnh | Có | Không |
| Phân quyền người dùng | Có | Không |
| Tạo, sửa, xóa tiệc, xếp nhân sự, đếm khách | Mọi sảnh | Chỉ sảnh được giao |

Admin chính gốc là email trong hàm `isRoot()` của `firestore.rules`. Đổi email thì sửa ở đó rồi Publish lại.

## Thêm nhiều sảnh

Mỗi dòng: `Tên ; dãy bàn ; bar ; băng chuyền ; lau mâm ; khách/bàn` (bốn số cuối có thể bỏ trống)

```
NORA ; 5-6-6-5 | 5-6-6-5 ; 2 ; 1 ; 1 ; 10
LUNA ; 4-5-4 | 4-5-4
```

## Cấu trúc

- `JS/phan-bo.js`: thuật toán xếp nhân sự, sơ đồ, xuất CSV
- `JS/dem-khach.js`: đếm khách
- `JS/app.js`: đăng nhập, phân quyền, sảnh, tự lưu, đồng bộ
- `firestore.rules`: luật phân quyền trên máy chủ

Dữ liệu: `users/{email}`, `halls/{sảnh}`, `halls/{sảnh}/events/{tiệc}`.


## V20 — kiểm tra trước triển khai

- Sơ đồ chính hỗ trợ 0–4 bar; giữ quy tắc nhân sự cửa hiện hành (4 nữ đón khách, 2 nam mở cửa làm lễ).
- Module đếm khách chờ xác nhận tạo sơ đồ trước khi cho nhập, và giữ thứ tự DP khi tải lại.
- Module riêng [Tự phân bổ thử nghiệm](./auto-allocation.html) theo đặc tả 8 ô cửa, lưu nháp trên **thiết bị**, không dùng thay module chính. Các quy tắc tạm, điểm danh/lịch sử và chốt liên thiết bị chưa được xác nhận triển khai sản xuất.
- Chạy kiểm thử: `node --test tests/*.test.*`. Công việc GitHub Pages kiểm tra cú pháp và toàn bộ các bài test trước triển khai.


## V21 – Checklist tiệc

Trong từng tiệc, mở **Checklist tiệc** cạnh Đếm khách. Có 32 công việc cố định, chia theo Trước / Trong / Sau tiệc và FOYER / BALLROOM / BOH. Người phụ trách được lấy từ trưởng nhóm, Fulltime hoặc thêm riêng vào tiệc. Chọn incharge trước khi đánh dấu đã làm. Các mục có điều kiện (sảnh 2, bàn tăng và trực sau tiệc) có thể chọn Không áp dụng; không tính là đã làm. Đổi người phụ trách của mục đã xử lý sẽ đưa mục về Chưa làm.

Dữ liệu checklist nằm trong `halls/{hallId}/events/{eventId}.checklist`, tách theo ID công việc; những tiệc cũ chưa có trường này tự hiện trạng thái chưa giao. Lưu người phụ trách, tài khoản ghi nhận và thời gian máy chủ; các tài khoản có quyền sảnh hiện tại được thao tác. Cùng một công việc sửa đồng thời áp dụng giá trị ghi cuối; các công việc khác nhau lưu độc lập. Không thay đổi luật Firestore hiện hành.

Xuất CSV để kiểm tra toàn bộ công việc, trạng thái và incharge. Tiến độ đã xử lý = đã làm + không áp dụng; hai số luôn hiển thị riêng.
