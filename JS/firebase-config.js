// Cấu hình công khai của dự án Firebase "vanhanhtiec".
// Các giá trị này được phép nằm trong mã nguồn web; dữ liệu được bảo vệ bằng firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyDQ8Jkngs-1Mb5mMph3AHvqv1w2U-hsgX8',
  authDomain: 'vanhanhtiec.firebaseapp.com',
  projectId: 'vanhanhtiec',
  storageBucket: 'vanhanhtiec.firebasestorage.app',
  messagingSenderId: '798953433365',
  appId: '1:798953433365:web:3b239703e1d737444ba11c',
  measurementId: 'G-JW0B632BW0',
};

// Firebase AI Logic (Gemini). Đổi model ở đây khi cần, không phải sửa code khác.
// App Check: dán site key reCAPTCHA vào một trong hai ô, đúng loại đã đăng ký trong Firebase → App Check → Apps.
export const aiConfig = {
  model: 'gemini-4-hydrogen',
  recaptchaEnterpriseKey: '6Lc34U4uAAAAAJ8f2LfsYPug6LUbsOeZCOFvno-A', // Fraud Defense (reCAPTCHA Enterprise)
  recaptchaV3Key: '', // loại reCAPTCHA v3
};
