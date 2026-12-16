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


## Nâng cấp V2.2 Online – bản ứng viên

Bản này sử dụng trực tiếp Firebase/GitHub Pages hiện hữu, không cần Google Apps Script
hay chuyển dữ liệu. Không thay đổi tài khoản đăng nhập và không tự sửa dữ liệu tiệc cũ.

### Triển khai an toàn (một lần)

1. Sao lưu Rules hiện hành và dữ liệu Firestore (hoặc thử trên một Firebase project riêng).
2. Chạy `node --test tests/*.test.cjs` và `node --check JS/app.js`.
3. Kiểm thử `firestore.rules` trên Firebase Emulator với các trường hợp bên dưới. **Chưa phát hành
   production cho đến khi Rules và tài khoản thử đã được nghiệm thu.**
4. Trong cửa sổ bảo trì, Publish toàn bộ `firestore.rules` tại Firebase Console → Firestore Database → Rules,
   sau đó merge nhánh nâng cấp vào main và chờ GitHub Pages deploy. Bản JS cũ sẽ không ghi được
   số khách theo Rules mới, yêu cầu mọi quản lý refresh trang. Không chỉ merge frontend mà bỏ qua Rules.
5. Nếu cần rollback: khôi phục đồng bộ phiên bản code và Rules; lưu ý code cũ không hiểu trạng thái chốt.
   Không rollback vào tiệc đang chốt số liệu mà chưa sao lưu.

### Thao tác trên app

- Mở tiệc, xếp sơ đồ như V2.1. Chỉnh roster hoặc layout thì phải xếp lại. Sơ đồ cũ chưa có chữ ký
  đầu vào sẽ cảnh báo kiểm tra/xếp lại (không tự xóa).
- Admin chính mở **Đếm khách → Thiết lập đếm khách**. Nếu bảng đếm cũ trùng layout, giữ các số đã nhập
  và nâng cấp phiên bản. Nếu khác, app từ chối thay đổi: khôi phục cấu hình layout cũ trước khi kích hoạt.
  Layout, danh tính thời gian tiệc và số bàn dự phòng được cố định sau khi bật đếm. Tiệc mới mặc định đánh
  dấu N bàn dự phòng cuối sơ đồ; có thể điều chỉnh thủ công bằng checkbox.
- Trong **Phân quyền đếm khách theo dãy**, chọn một admin phụ làm quản lý chính, nhập các dãy
  như `1,2` cho từng admin phụ. Người chưa được giao dãy chỉ xem đếm khách; admin chính/leader
  thao tác mọi bàn. Nếu chưa cấu hình, các admin phụ đã được giao sảnh vẫn có toàn quyền đếm như trước.
  Sau khi cấu hình, chỉ admin chính và leader sửa sơ đồ/roster toàn sự kiện. Phân quyền sảnh giữ nguyên.
- Mỗi bàn nhập số mặn/chay rồi **Lưu bàn**. Ô trống khác 0. Nếu dùng bản cũ của cùng bàn, hệ thống
  từ chối lưu; bấm Bỏ nhập xem số mới và nhập lại. Hai quản lý sửa hai bàn khác nhau được lưu độc lập.
  Ghi số khách cần mạng vì phải đối chiếu phiên bản trên máy chủ.
- Admin chính chọn Bếp F2/F3 theo từng dãy. Khi mọi bàn mở đã đủ 2 ô, **Chốt số khách**;
  các bàn bị khóa, dashboard hiện số chính thức. Admin chính có thể mở lại.
- Thêm người dùng vai trò **Bếp · chỉ xem**, bật sảnh được phép. Người này chỉ xem bản tổng hợp
  đếm khách của các tiệc đã bật; Firestore Rules không cho họ đọc tài liệu sự kiện có roster.
  Bản sao dữ liệu đếm được cập nhật cùng một transaction và Rules đối chiếu chính xác với sự kiện nguồn.

### Nghiệm thu thử – không nhập vào tiệc thật chưa được phép

Dùng sự kiện [TEST V2.2] mới, 4 dãy 6-5 | 5-6, 22 bàn, 10 khách/bàn, 2 dự phòng, dữ liệu giả.
- Admin chính: xếp sơ đồ Portion, Share; thử kéo từng tên, người chưa phân bổ, bar/lau mâm.
- Kiểm tra cảnh báo sau khi đổi roster; xếp lại. Bật đếm; kiểm tra DP và F2/F3.
- Giao hai quản lý dãy 1–2 và 3–4. Đăng nhập trên hai trình duyệt; đồng thời lưu bàn khác nhau,
  sau đó dùng một admin và leader sửa cùng một bàn từ phiên bản cũ → báo xung đột, không ghi đè.
- Manager thử sửa bàn ngoài phạm vi (kể cả gọi Firestore trực tiếp), sửa phân quyền hoặc chốt → bị từ chối.
- Tài khoản Bếp xem dashboard, thử đọc sự kiện/ghi số liệu qua Firestore → bị từ chối.
- Nhập 0 cho khách chay không có; nhập đủ tất cả bàn mở, chốt và kiểm tra tất cả tài khoản bị khóa.
  Mở lại, cập nhật, so sánh tổng F2/F3 và tổng CSV. Kiểm tra mất mạng rồi kết nối lại.
- Sau khi các bước trên đạt mới chọn một tiệc thực tế với trưởng nhóm, quản lý, bếp cùng đối chiếu
  phương án giấy. Không dùng dữ liệu thử làm số liệu báo bếp vận hành.
