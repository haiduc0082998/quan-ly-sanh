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
