# Project memory

## Product intent & audience

- Ứng dụng quản lý tài chính cá nhân "Vi Ví" bằng tiếng Việt, đơn vị tiền VNĐ.
- Tối ưu cho điện thoại (mobile-first, PWA cài được lên màn hình chính), thao tác một tay, phong cách tối giản hiện đại.
- Toàn bộ dữ liệu lưu cục bộ trên máy (localStorage) — không dùng backend/Supabase.

## Brand personality & voice

- Tiếng Việt thân thiện, ngắn gọn; nhãn kỹ thuật kèm giải thích dễ hiểu (mã lỗi Gemini 400/403/429/404 hiển thị rõ thay vì báo chung chung).
- Giao tiếp tối giản, cập nhật trạng thái rõ ràng ("Đang phân tích...", "Đã lưu · AI Gemini" / "Đã lưu · Smart Parser").

## Visual design & UX direction

- 4 tab thanh điều hướng dưới cùng: Trang chủ (Chat), Lịch sử, Thống kê, Cài đặt.
- Thanh nhập chat cố định phía dưới màn hình kèm nút Gửi; bong bóng tin nhắn + thẻ trạng thái/tác vụ ("Sửa nhanh", "Xóa").
- Trang chủ: số dư, tổng thu/chi tháng ở trên; luồng chat bên dưới.
- Lịch sử: nhóm giao dịch theo ngày, lọc theo tháng + danh mục.
- Thống kê: biểu đồ tròn cơ cấu chi tiêu theo danh mục trong tháng.
- Bottom-sheet chỉnh sửa giao dịch (EditSheet).

## Decisions, constraints & rationale

- Stack: Vite + React, Tailwind, lucide-react; PapaParse (ngoại lệ được phép) cho đọc CSV UTF-8 tiếng Việt.
- Xử lý giao dịch qua chat: bóc tách type/amount/date/category/note; hiểu viết tắt tiền (40k, 1.5tr, 50 nghìn) và ngày tương đối (hôm nay, hôm qua, thứ X tuần trước, ngày X/Y) → chuẩn YYYY-MM-DD.
- Gemini API trong Cài đặt: key được `.trim()` khi lưu; model hiện tại `gemini-3.5-flash-lite`; chỉ lưu key trong localStorage, không ghi giá trị vào mã nguồn.
- Sau lỗi 400 "invalid argument": đã xóa `thinkingConfig` và mọi tham số mở rộng khỏi `generationConfig`; request body tối giản chỉ gồm `contents` (1 message: ngày hôm nay + danh sách danh mục + câu chat) và `generationConfig: { responseMimeType: "application/json" }`; lỗi hiển thị nguyên văn `data.error.message` từ Google. Không gửi lịch sử chat/giao dịch.
- Smart Parser dự phòng: không khớp từ khóa → danh mục "Khác"; từ khóa xe cộ mở rộng (sửa xe, đổ xăng, pcx, grab, xanh sm...).
- Nhập CSV Rolly: xem trước 5 dòng, tự nhận diện cột, chống trùng (ngày + số tiền + ghi chú). Xuất JSON/CSV và khôi phục từ JSON.
- Đã qua typecheck và build thành công.

## Open questions & assumptions

- Chưa kiểm thử trên điện thoại thật; cần user xác nhận cảm giác sử dụng và độ chính xác parser với câu thực tế.
- Chưa xác nhận `gemini-3.5-flash-lite` hoạt động với API key của user sau khi đơn giản hóa request body (lỗi 400 trước đó); cần kiểm chứng.
- Danh mục cố định 8 mục; chưa rõ nhu cầu tùy biến danh mục.