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

| | Chủ sở hữu | Admin chính | Admin phụ |
|---|---|---|---|
| Tạo, sửa sảnh | Có | Có | Không |
| Xóa sảnh và tiệc | Có | Không | Không |
| Phân quyền người dùng thông thường | Có | Có | Không |
| Tạo, sửa tiệc, xếp nhân sự, đếm khách, checklist | Mọi sảnh | Mọi sảnh | Sảnh được giao |
| Xem lịch sử thao tác | Có | Không | Không |

Hai chủ sở hữu cố định được định nghĩa trong `ownerEmail()` của `firestore.rules` và `OWNER_EMAILS` trong `JS/app.js`. Không thể cấp quyền chủ sở hữu qua giao diện.

**V21.5 – Bắt buộc cập nhật Rules:** sau khi GitHub Pages triển khai, cho mọi người lưu công việc và tải lại trang V21.5. Mở Firebase Console → Firestore Database → Rules, dán toàn bộ nội dung `firestore.rules`, bấm Publish, rồi tải lại V21.5 một lần nữa. Trước khi Publish, luật cũ vẫn tồn tại; giao diện khóa xóa nhưng không thể bảo vệ truy cập trực tiếp vào cơ sở dữ liệu. Sau Publish, các bản web cũ không thể ghi dữ liệu và phải tải lại.

Nhật ký `auditLogs` ghi tài khoản xác thực, thời gian máy chủ, loại thao tác, sảnh/tiệc, trường được sửa (không lưu lại danh sách nhân sự hoặc toàn bộ giá trị trước/sau). Hộp lịch sử có bộ lọc tìm kiếm/tác vụ và tải thêm. Thay đổi nghiệp vụ được ghi cùng lô với nhật ký; Rules kiểm tra bản ghi tương ứng. Nhật ký bất biến đối với client. Đăng nhập được ghi riêng sau khi hồ sơ đã tải; không thu thập thao tác đọc, zoom, in PDF hoặc gõ chưa lưu. Không thể khôi phục lịch sử cũ trước khi bật. Xóa sảnh vẫn xử lý từng nhóm tiệc, có thể cần thực hiện lại nếu mạng gián đoạn.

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


## V21.6 — Danh sách CL
Tab Danh sách CL cạnh Checklist: chọn ngày, sảnh, ca, lấy họ tên, số điện thoại, giới tính, tên 2 từ cuối - hạng, sắp Nữ A/B/C rồi Nam A/B/C. Sao chép nữ/nam riêng để dán vào Phân bổ nhân sự; không tự ghi vào tiệc. Bỏ các bản ghi trùng chính xác tên/giới tính/số/hạng. Các hạng khác đứng sau C.
- Nguồn: Google Sheet đã chia sẻ cho quản lý, tab gid 997637143. Cột B ngày, C họ tên, E giới tính, J điện thoại, K hạng, L sảnh, O ca (đối chiếu ảnh nguồn; kiểm tra lại khi bố cục Sheet thay đổi).
- Bật [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com?project=vanhanhtiec) cho dự án Firebase vanhanhtiec. Nếu màn hình Google OAuth ở Testing thì thêm người quản lý vào danh sách test users theo cấu hình Google Auth Platform, hoặc hoàn tất yêu cầu xác minh phù hợp trước khi dùng rộng rãi.
- Mỗi quản lý cấp quyền Google Sheets chỉ đọc khi bấm Kết nối hoặc Lấy danh sách lần đầu; Firebase xác thực lại cùng một tài khoản đang đăng nhập. Không mở quyền chia sẻ công khai Sheet. OAuth scope chỉ đọc áp dụng cho các Sheets mà chính tài khoản đã có quyền truy cập; mã này chỉ đọc ID nguồn nêu trên. API token và kết quả CL chỉ nằm trong RAM của trang; không đưa số điện thoại lên Firestore hoặc localStorage. Chỉ lấy B/L/O để lập chỉ mục, sau đó C/E/J/K của các dòng khớp, đọc lại B/L/O để xác nhận tiêu chí không đổi. Không truy cập CCCD. Quyền truy cập Sheet vẫn do Google quản lý.
- Không đổi Firestore Rules V21.5, sơ đồ, đếm khách, checklist hay cấu trúc dữ liệu tiệc. CL không có thao tác ghi dữ liệu hay nhật ký sửa tiệc.
- [Bản thử giao diện CL](./checklist-demo.html?build=21.6) chỉ có dữ liệu giả; không cần đăng nhập. 

V21.6.1: Tên rút gọn - Hạng tự động IN HOA, giữ nguyên dấu tiếng Việt và họ tên nguồn; nội dung sao chép đồng nhất với cột Tên - Hạng.

## Developer Viewer (ứng viên, không tự triển khai production)

Tài khoản kỹ thuật chỉ xem tất cả sảnh / tiệc / sơ đồ / đếm khách / checklist;
không tham gia danh sách users hoặc phân công. Danh sách CL vẫn cần Google Sheet chia sẻ cho tài khoản đó.
Quyền quản trị và lịch sử không cấp cho Viewer. Chủ sở hữu vẫn xem được tài khoản kỹ thuật
và nhật ký đăng nhập trong màn hình Lịch sử.

- Dùng một Gmail kỹ thuật riêng (không dùng Gmail chủ sở hữu). Tạo tài khoản Google Authentication
  trong Firebase và lấy UID. Nếu đã có hồ sơ nghiệp vụ, gỡ quyền nghiệp vụ trước khi cấp.
- Sau khi nghiệm thu Rules, trong Firebase Console tạo document `developerAccess/{UID}` với
  `email` (string, Gmail viết thường) và `enabled` (boolean, true).
  Chỉ người được cấp quyền IAM quản trị Firebase thay đổi document này; web không ghi được.
- Thu hồi bằng `enabled = false` (không xóa document để giữ trạng thái khóa).
- Kiểm tra trên Firebase Emulator trước khi Publish Rules: Viewer đọc được halls/events; không ghi
  được halls/events/users/auditHeads/developerAccess; không đọc được auditLogs hoặc liệt kê users;
  chỉ được ghi nhật ký login. Chủ sở hữu đọc được developerAccess và auditLogs. Tài khoản
  có enabled=false hoặc email sai không đọc được halls/events; admin và sub hiện hữu không đổi quyền.
- Kiểm tra trình duyệt với dữ liệu giả: login không tạo users; xem từng tab; không thay đổi dữ liệu;
  chủ sở hữu thấy grant và log đăng nhập; thu hồi trong lúc đang mở phải thoát. Kiểm tra CL với quyền
  Google Sheet độc lập. Không bật quyền cho tài khoản thật trước khi nghiệm thu.

### V21.6.3 – Cấp Developer Viewer trong role

Sau khi publish Rules mới, đổi trường string `role` của tài liệu `users/{gmail-viết-thường}` thành `developer-viewer` bằng Firebase Console. Trả về `sub` hoặc `main` qua Console để đổi quyền. Không áp dụng vào email chủ sở hữu. Tài khoản kỹ thuật được ghi rõ trong màn hình phân quyền và nhật ký bảo mật. Web không cho cấp, sửa hoặc xóa hồ sơ role Developer Viewer. Với UID đã có document developerAccess, cơ chế cũ được ưu tiên và nên tiếp tục quản lý bằng enabled.

### V21.7 – Hạng mục checklist phát sinh
Trong từng tiệc, bấm **+ Thêm hạng mục**, chọn giai đoạn, FOYER/BALLROOM/BOH, nhập nội dung (tối đa 300 ký tự) và tùy chọn cho phép Không áp dụng. Hạng mục mới nằm riêng trong `checklist.custom.<id>` của tiệc; trạng thái và incharge vẫn lưu tại `checklist.tasks.<id>`. Các tiệc cũ không có custom vẫn có 32 mục chuẩn. Hạng mục phát sinh được tính vào tiến độ toàn tiệc/giai đoạn/khu vực, giao việc hàng loạt, lọc, CSV, bản in/PDF và lịch sử thao tác. Giới hạn 60 mục phát sinh mỗi tiệc để giữ bộ cập nhật nhật ký dưới giới hạn hiện hành. Người chỉ xem không được thêm. Không thay đổi Firestore Rules; không xóa/sửa 32 hạng mục chuẩn. Bản demo dùng dữ liệu mẫu độc lập.

### V21.8 – Phân bổ công việc sau tiệc
12 công việc theo mẫu Excel, lựa chọn nhiều nhân sự hoặc ALL (TRẢ HOA mặc định ALL), lưu riêng từng hạng mục tại `afterWork.<id>`, không sửa checklist cũ. In / PDF A4 ngang. Dữ liệu mẫu: `checklist-demo.html`.

### V21.9 – Công việc sau tiệc: nhân viên nam/nữ và A4
Chỉ lấy nhân viên từ danh sách nam/nữ, không lấy quản lý/trưởng nhóm. ALL, ALL NAM, ALL NỮ là lựa chọn động; hỗ trợ thêm cá nhân khác nhóm. Bản in 12 hạng mục 2 cột ưu tiên một trang A4 ngang, tự tăng trang nếu nội dung quá dài để tránh cắt chữ.

### V22.0 – BEO PDF riêng tư
Mỗi tiệc có một BEO hiện hành, tối đa 5 MiB. File được lưu thành các phần 768 KiB trong Firestore, metadata trong tiệc, cập nhật nguyên tử cùng audit. Người có quyền sảnh xem; người có quyền vận hành tải lên/thay PDF; Developer Viewer chỉ xem. PDF.js được đóng gói vào GitHub Pages, không gửi BEO tới dịch vụ xem bên ngoài. **Cần Publish toàn bộ firestore.rules V22.0** trong Firebase Console (vanhanhtiec) trước khi tải BEO thật. Không cần Cloud Storage hoặc Blaze. Không có dữ liệu tiệc thật trong demo.

## AI (Firebase AI Logic, Gemini)

Nút **✨ Sắp xếp danh sách bằng AI** trong phần Danh sách nhân sự: dán danh sách lộn xộn, AI chia nam, nữ, trưởng nhóm và đổi sang dạng `Tên - Hạng`. Người nào thiếu hạng hoặc không rõ giới tính được liệt kê ở mục “Cần xem lại”, không tự đưa vào.

Bật một lần:
1. Firebase Console → **AI Logic** → Get started → chọn **Gemini Developer API**.
2. Nếu bước hướng dẫn bật **App Check** cho AI Logic: tạo site key reCAPTCHA Enterprise cho tên miền trang, dán vào `recaptchaEnterpriseKey` trong `JS/firebase-config.js`. Chưa có key thì vào Security → App Check → APIs và để Firebase AI Logic ở trạng thái Unenforced.
3. Đổi model: sửa `model` trong `JS/firebase-config.js`.

Code: `JS/ai.js` (gọi Gemini, hộp thoại), `JS/ai-core.mjs` (lời dặn và kiểm tra kết quả), test `tests/ai-core.test.mjs`.


## V24.0 – Checklist vận hành theo ngày

Tại màn hình **Sảnh tiệc**, bấm **Checklist** cạnh tiêu đề, chọn ngày rồi **Mở checklist**.
Có 88 tiêu chuẩn độc lập thuộc FOYER - 5A (23), HẬU CẦN SAU BẾP (30) và BALLROOM (35), chia đúng 11 khung giờ.
Dòng thực đơn chưa đánh số của hậu cần dùng mã 18a. Nội dung BALLROOM giữ theo tài liệu cung cấp.
Đánh Đạt / Chưa đạt ghi thời gian máy chủ và tài khoản thực hiện; ghi chú có thể lưu riêng mà không thay đổi thời điểm kiểm tra.
Các hạng mục không có kết quả là Chưa kiểm tra; quá hạn xét theo ngày và giờ Việt Nam.
Dữ liệu chung của cơ sở lưu từng mục tại `dailyChecklist/{yyyy-mm-dd}/items/{itemId}`, không liên quan checklist tiệc.
Chủ sở hữu, Admin chính và Admin phụ được giao ít nhất một sảnh có thể kiểm tra; Developer Viewer chỉ đọc. Tài khoản chưa được giao sảnh không có quyền.

**Triển khai bắt buộc:** GitHub Pages tự cập nhật giao diện sau khi merge/push main. Để đọc và ghi dữ liệu checklist mới,
quản trị viên Firebase phải Publish toàn bộ file `firestore.rules` trên đúng project hiện hành. Không cần tạo sẵn collection.
Không thay đổi quyền đọc/ghi của module tiệc; quy tắc mới chỉ thêm đường dẫn checklist theo ngày.
