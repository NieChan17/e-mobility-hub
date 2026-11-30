# SMART E-MOBILITY HUB — UI/UX DESIGN SYSTEM & GUIDELINES

> **Mục đích tài liệu:** Quy chuẩn hóa toàn diện phong cách thiết kế, Design Tokens, cấu trúc thành phần (Component Guidelines) và quy ước đặt tên CSS cho giai đoạn phát triển **MVP Demo** môn Công nghệ Phần mềm (CO3001 - HK26). Tài liệu này được trích xuất trực tiếp từ dự án Stitch **Campus E-Mobility Portal** (`projects/18002685131064709509`), đóng vai trò là **khung tham chiếu bắt buộc** cho cả 4 thành viên đội phát triển và các AI Coding Agents.

---

## 1. Triết lý Thiết kế (Design Philosophy)

Hệ thống áp dụng ngôn ngữ thiết kế **Linear / Swiss Minimalist & SCADA Industrial Clean**:
1. **Phẳng & Tinh gọn (Flat & No Heavy Shadows):** Tuyệt đối không dùng drop-shadow lòe loẹt hay gradient màu mè (`box-shadow: none !important`). Tách bạch các phân vùng bằng viền mỏng 1px (`#E5E7EB`) và khoảng đệm (padding/margin) thoáng đãng.
2. **Mật độ Thông tin Cao (High Information Density):** Tối ưu không gian hiển thị số liệu telemetry, tỷ lệ lấp đầy, thông số sạc pin và trạng thái trạm theo phong cách bảng điều khiển công nghiệp hiện đại.
3. **Typography Rõ ràng & Có Chủ đích:**
   - Số liệu KPI to bản, trang trọng dùng font **Space Grotesk**.
   - Nhãn, tiêu đề, nội dung văn bản dùng font **Inter**.
   - Mã trạm, ID xe, tọa độ, thông số kỹ thuật dùng font **JetBrains Mono** kèm `font-variant-numeric: tabular-nums` để các con số không bị xô lệch khi cập nhật realtime.

---

## 2. Hệ Thống Design Tokens (Color Palette)

Tất cả thành viên **BẮT BUỘC** sử dụng các token màu định nghĩa sẵn dưới đây (đã khai báo trong `tailwind.config.js`), không hardcode mã màu ngẫu nhiên.

### 2.1. Màu Thương hiệu (Brand Colors — ĐHQG-HCM Green)
| Token Name | Mã HEX | Tailwind Class | Vai trò sử dụng |
| :--- | :--- | :--- | :--- |
| **`brand.DEFAULT`** | `#0F5B39` | `bg-brand`, `text-brand`, `border-brand` | Màu nhận diện chính, nút bấm Primary, icon active, viền focus |
| **`brand.dark` / `hover`** | `#0A442A` | `bg-brand-dark`, `hover:bg-brand-hover` | Trạng thái hover của nút bấm chính, logo background |
| **`brand.subtle`** | `#F0FDF4` | `bg-brand-subtle` | Nền thẻ active, badge trạng thái bình thường/thành công |
| **`brand.border`** | `#DCFCE7` | `border-brand-border` | Viền thẻ active, viền thông báo nhẹ |

### 2.2. Màu Nền & Đường viền (Neutrals & Structure)
| Token Name | Mã HEX | Tailwind Class | Vai trò sử dụng |
| :--- | :--- | :--- | :--- |
| **`surface`** | `#FAFAFA` | `bg-surface` (`bg-[#FAFAFA]`) | Màu nền toàn bộ trang web (Body background) |
| **`card`** | `#FFFFFF` | `bg-white` | Màu nền của các khối Card, Table, Panel điều khiển |
| **`borderline`** | `#E5E7EB` | `border-borderline` (`border-[#E5E7EB]`) | Đường viền ngăn cách 1px cho bảng, thẻ, header |
| **`text.primary`** | `#111827` | `text-[#111827]` | Tiêu đề chính, số liệu quan trọng, text đậm |
| **`text.secondary`** | `#4B5563` | `text-[#4B5563]` | Nội dung mô tả phụ, nhãn thông số |
| **`text.muted`** | `#6B7280` / `#9CA3AF` | `text-[#6B7280]`, `text-[#9CA3AF]` | Chú thích nhỏ, timestamp, mã mờ |

### 2.3. Màu Trạng thái Nghiệp vụ (Semantic Colors)
| Trạng thái | Mã HEX | Text Class | Badge Class | Ý nghĩa trong hệ thống |
| :--- | :--- | :--- | :--- | :--- |
| **Nguy cấp / Quá tải** | `#DC2626` | `text-[#DC2626]` | `bg-red-50 text-red-700` | Trạm quá tải (>85%), xe hỏng, lỗi thanh toán |
| **Cảnh báo / Cao tải** | `#F59E0B` | `text-amber-600` | `bg-amber-50 text-amber-700` | Trạm cao tải (70-85%), pin yếu (<20%), lịch sạc xung đột |
| **Bình thường / Sẵn sàng** | `#10B981` | `text-emerald-600` | `bg-emerald-50 text-emerald-700` | Trạm vận hành an toàn [10-70%], xe AVAILABLE |
| **Điều phối / Dự phòng** | `#3B82F6` | `text-blue-600` | `bg-blue-50 text-blue-700` | Trạm thừa xe, lệnh điều chuyển xe, kết nối WebSocket |

---

## 3. Typography & Cỡ chữ Tiêu chuẩn

Hệ thống nhúng trực tiếp 3 font chữ từ Google Fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
```

1. **Font Space Grotesk (`font-display`):**
   - Áp dụng độc quyền cho các con số KPI to bản:
   ```html
   <span class="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827]">148</span>
   ```
2. **Font Inter (`font-sans`):**
   - Font mặc định cho toàn bộ ứng dụng:
     - Header / Title: `text-sm font-semibold text-[#111827]`
     - Body Text: `text-xs text-[#4B5563]`
     - Micro Label / Subtitle: `text-[11px] font-medium text-[#6B7280]`
3. **Font JetBrains Mono (`font-mono`):**
   - Mã trạm (`HUB-01`), mã xe (`EV-102`), mã chuyến (`#TRIP-8842`), địa chỉ IP, timestamp (`11:42:15`), số liệu phụ tải (`42.8 kW`), tỷ lệ phần trăm (`92%`).
   - Kết hợp class `.font-mono-num` để giữ khoảng cách số liệu đồng đều khi số thay đổi liên tục.

---

## 4. Quy ước Đặt tên Class Name (BEM Functional Naming)

Tuân thủ quy chuẩn của dự án:
$$\text{\{Block\}\_\_\{Sub\}\_\{Index\}}$$

Ví dụ thực tế trong codebase:
```html
<!-- Khối Top Header -->
<header class="navbar_01" data-component="TopNavbar">
  <div class="navbar__brand_01">...</div>
  <button class="navbar__button_01">Student Portal</button>
  <button class="navbar__button_02">Operator Dashboard</button>
</header>

<!-- Khối Thẻ KPI -->
<div class="kpi-card_01" data-component="KpiCard">
  <span class="kpi-card__title_01">Tổng xe đang chạy</span>
  <span class="kpi-card__numeral_01 font-display">148</span>
</div>

<!-- Khối Bảng SCADA -->
<table class="scada-table_01" data-component="HubTable">
  <tr class="scada-table__row_01">
    <td class="scada-table__cell_01 font-mono">HUB-01</td>
  </tr>
</table>
```

---

## 5. Quy chuẩn Thiết kế Component (Component Specifications)

### 5.1. Thẻ KPI Số liệu (KPI Cards)
- Bọc trong khung: `bg-white border border-[#E5E7EB] rounded-lg p-6`
- Tiêu đề nhỏ: `text-xs font-medium text-[#6B7280] tracking-wide`
- Con số hiển thị: `font-display text-3xl md:text-4xl font-semibold tracking-tight`
- Dòng trạng thái phụ: `text-xs font-mono-num text-[#6B7280]`

### 5.2. Thanh Tiến trình Phụ tải / Dung lượng (Micro Progress Bar)
- Chiều cao cực mỏng (1-1.5 = 4-6px), bo tròn phẳng, không đổ bóng:
```html
<div class="w-full h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
  <div class="h-full bg-brand w-[60%] transition-all duration-500"></div>
</div>
```
- Đổi màu động theo ngưỡng an toàn:
  - `< 70%`: `bg-brand` (`#0F5B39`)
  - `70% - 85%`: `bg-amber-500` (`#F59E0B`)
  - `> 85%` hoặc `< 10%`: `bg-[#DC2626]`

### 5.3. Nút Bấm Thao tác (Action Buttons)
- **Primary Button:**
  ```html
  <button class="h-8 px-4 bg-brand text-white hover:bg-brand-hover rounded text-xs font-medium transition-colors">
    Xác nhận điều phối
  </button>
  ```
- **Secondary / Outline Button:**
  ```html
  <button class="h-8 px-3 text-xs font-medium border border-[#E5E7EB] rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] transition-colors">
    Lọc dữ liệu
  </button>
  ```
- **Danger Action:**
  ```html
  <button class="text-xs font-medium text-[#DC2626] hover:underline">
    Xử lý khẩn cấp →
  </button>
  ```

### 5.4. Trạng thái Live WebSocket (Ping Dot)
```html
<span class="relative flex h-2 w-2">
  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
  <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
</span>
```

---

## 6. Phân công Ranh giới & Trách nhiệm UI cho 4 Thành viên Dev

Các thành viên khi code trang của mình phải đối chiếu đúng màn hình mẫu trên Stitch:

1. **Lâm Chí Nguyên (`feat/monitoring-core`):**
   - Phụ trách khung sườn chung: Top Navigation (`App.tsx`) và Giám sát Mạng lưới Realtime (`LiveNetworkPage.tsx`).
   - Màn hình đối chiếu Stitch: `Bảng Điều Hành Vận Hành E-Mobility VNU-HCM (Tối Giản)`.
2. **Nguyễn Đình Nguyên (`feat/student-booking-trip`):**
   - Phụ trách hành trình sinh viên (`MyTripPage.tsx`): Banner giữ xe countdown, nút mở khóa QR, trả xe và tách biệt công nợ.
   - Màn hình đối chiếu Stitch: `Cổng Dịch Vụ E-Mobility Sinh Viên VNU-HCM (Tối Giản)` (Khối *Active Reservation* và *Chuyến đi hiện tại*).
3. **Hoàng Mai Phát (`feat/operator-dispatch-charging`):**
   - Phụ trách Điều phối (`DispatchPage.tsx`) và Sạc thông minh (`SmartChargingPage.tsx`).
   - Màn hình đối chiếu Stitch: Khối *Tạo lệnh điều phối xe* và bảng *Hàng đợi sạc thông minh* (cột trái của Dashboard điều hành).
4. **Ngô Võ Gia Minh (`feat/search-incident-sim`):**
   - Phụ trách Tra cứu Hub (`HubExplorerPage.tsx`), Sạc cá nhân & Báo sự cố (`ChargingIncident.tsx`), Kịch bản What-if (`WhatIfSimPage.tsx`).
   - Màn hình đối chiếu Stitch: Danh sách trạm sinh viên, khối sự cố vận hành và khối *Mô phỏng kịch bản What-if*.
