# SMART E-MOBILITY HUB — MVP ARCHITECTURE & DEVELOPMENT GUIDE

<p align="center">
  <img src="https://img.shields.io/badge/Course-CO3001--HK26-blue?style=flat-square" alt="Course" />
  <img src="https://img.shields.io/badge/Architecture-Monorepo-orange?style=flat-square" alt="Monorepo" />
  <img src="https://img.shields.io/badge/Backend-Node.js%20%7C%20Express%20%7C%20ws-green?style=flat-square" alt="Backend" />
  <img src="https://img.shields.io/badge/Frontend-React%2018%20%7C%20Vite%20%7C%20Tailwind-blueviolet?style=flat-square" alt="Frontend" />
  <img src="https://img.shields.io/badge/Language-TypeScript-blue?style=flat-square" alt="TypeScript" />
</p>

> **Mục đích tài liệu:** Tài liệu chuẩn hóa kiến trúc, phân công chuyên trách, cấu trúc mã nguồn và hợp đồng API cho giai đoạn phát triển bản chạy thử sản phẩm (**MVP Demo**) của môn Công nghệ Phần mềm (CO3001 - HK26). Tài liệu này đóng vai trò là ngữ cảnh gốc (`System Context / Rules`) cho cả **7 thành viên nhóm** và **AI Coding Agents** trong suốt quá trình lập trình và tích hợp.

---

## Mục lục nhanh
1. [Mục tiêu Kỹ thuật & Phạm vi MVP](#1-mục-tiêu-kỹ-thuật--phạm-vi-mvp)
2. [Phân công Nhiệm vụ Toàn nhóm](#2-phân-công-nhiệm-vụ-toàn-nhóm-cơ-cấu-4--2--1)
   - [2.1. Đội Phát triển MVP Demo (4 thành viên)](#21-đội-phát-triển-mvp-demo-4-thành-viên)
   - [2.2. Đội Tổng hợp Báo cáo & Thuyết trình (3 thành viên)](#22-đội-tổng-hợp-báo-cáo--thuyết-trình-3-thành-viên)
3. [Tech Stack & Kiến trúc Thư mục Repo](#3-tech-stack--kiến-trúc-thư-mục-repo)
4. [Hợp đồng Dữ liệu & Quy tắc Nghiệp vụ Lõi](#4-hợp-đồng-dữ-liệu--quy-tắc-nghiệp-vụ-lõi)
5. [Danh sách API Endpoints Chuẩn hóa](#5-danh-sách-api-endpoints-chuẩn-hóa)
6. [Quy tắc Làm việc & Kịch bản Demo Chuẩn](#6-quy-tắc-làm-việc-dành-cho-ai-coding-agent--thành-viên)
7. [Hướng dẫn Cài đặt & Khởi chạy Nhanh](#7-hướng-dẫn-cài-đặt--khởi-chạy-nhanh)

---

## 1. Mục tiêu Kỹ thuật & Phạm vi MVP

Hệ thống **Smart E-Mobility Hub** điều phối mạng lưới phương tiện điện (xe đạp điện, xe máy điện), vị trí đỗ và trụ sạc trong Khu đô thị Đại học Quốc gia TP.HCM (kết nối Ga Metro số 1 – KTX Khu A/B – các trường đại học thành viên).

* **Trọng tâm công nghệ phần mềm:** Không xây dựng phần cứng IoT thật hay bản đồ 3D phức tạp. Toàn bộ hệ thống tập trung thể hiện 4 năng lực lõi đã thiết kế ở Submission #3:
  1. **Quản lý trạng thái & Giao dịch đồng thời:** Chống xung đột khi nhiều sinh viên đặt cùng một xe hoặc cùng một chỗ đỗ (`409 Conflict`).
  2. **Tách biệt Thu hồi vật lý & Công nợ:** Khi trả xe, giải phóng trụ đỗ và phân loại tình trạng xe ngay lập tức; nếu thanh toán lỗi thì ghi nhận công nợ mà không làm treo xe tại trụ.
  3. **Giám sát thời gian thực & Lọc nhiễu cảm biến:** Cập nhật mạng lưới Hub mỗi 5 giây qua WebSocket; đối chiếu cảm biến phụ trước khi phát cảnh báo quá tải.
  4. **Lập lịch sạc thông minh & Mô phỏng What-if:** Ưu tiên sạc xe pin yếu; chạy mô phỏng kịch bản trên bản sao dữ liệu (`deep clone`) mà không làm hỏng trạng thái vận hành thật.
* **Vận hành không phụ thuộc hạ tầng ngoài (Zero External Dependency):** Sử dụng **In-Memory Singleton Store** kết hợp **Telemetry Simulator** chạy nền để khởi động toàn bộ hệ thống chỉ bằng một lệnh duy nhất khi thuyết trình.

---

## 2. Phân công Nhiệm vụ Toàn nhóm (Cơ cấu 4 – 2 – 1)

### 2.1. Đội Phát triển MVP Demo (4 thành viên)

| Thành viên & MSSV | Nhánh Git | Chức năng Phụ trách (Use Cases) | Thư mục & Tệp tin Chính |
| :--- | :--- | :--- | :--- |
| **Lâm Chí Nguyên**<br>`2412332`<br>*(Tech Lead)* | `feat/monitoring-core` | • Dựng repo, Domain Models, Seed Data<br>• Telemetry Loop định kỳ 5s<br>• **Giám sát mạng & Cảnh báo quá tải (`UC8, UC9`)**<br>• Tích hợp hệ thống tổng thể | **Backend:**<br>• `backend/src/domain/`<br>• `backend/src/store/`<br>• `backend/src/simulator/`<br>• `backend/src/modules/monitoring/`<br>**Frontend:**<br>• `frontend/src/App.tsx`<br>• `frontend/src/pages/operator/LiveNetworkPage.tsx` |
| **Nguyễn Đình Nguyên**<br>`2412347` | `feat/student-booking-trip` | • **Đặt xe (`UC3`)**<br>• **Đặt chỗ đỗ cá nhân (`UC4`)**<br>• **Nhận & Mở khóa QR (`UC5`)**<br>• **Trả xe & Xử lý công nợ (`UC6`)** | **Backend:**<br>• `backend/src/modules/booking-trip/`<br>**Frontend:**<br>• `frontend/src/pages/student/MyTripPage.tsx` |
| **Hoàng Mai Phát**<br>`2412570` | `feat/operator-dispatch-charging` | • **Điều phối xe giữa các Hub (`UC10`)**<br>• **Lập lịch sạc thông minh (`UC12`)** | **Backend:**<br>• `backend/src/modules/dispatch-charging/`<br>**Frontend:**<br>• `frontend/src/pages/operator/DispatchPage.tsx`<br>• `frontend/src/pages/operator/SmartChargingPage.tsx` |
| **Ngô Võ Gia Minh**<br>`2412069` | `feat/search-incident-sim` | • **Tra cứu Hub & Trạng thái pin (`UC1, UC2`)**<br>• **Đăng ký suất sạc (`UC7`)**<br>• **Báo cáo & Xử lý sự cố (`UC11`)**<br>• **Mô phỏng kịch bản What-if (`UC13`)**<br>• Quay video demo dự phòng | **Backend:**<br>• `backend/src/modules/search-incident-sim/`<br>**Frontend:**<br>• `frontend/src/pages/student/HubExplorerPage.tsx`<br>• `frontend/src/pages/student/ChargingIncident.tsx`<br>• `frontend/src/pages/operator/WhatIfSimPage.tsx` |

### 2.2. Đội Tổng hợp Báo cáo & Thuyết trình (3 thành viên)

| Thành viên & MSSV | Mảng Đầu việc | Nhiệm vụ Chuyên trách & Đầu ra Bàn giao |
| :--- | :--- | :--- |
| **Trần Minh Nhật**<br>`2412490` | Báo cáo Cuối kỳ<br>(`#final`) | • Gom & chuẩn hóa nội dung từ `Submission #1, #2, #3`<br>• Bổ sung đặc tả Service/Entity cụm **`UC4, UC6`** (Mục 4.3.3)<br>• Rà soát Ma trận truy vết & sửa lỗi ký tự LaTeX<br>• Chốt danh sách **Key Technical Decisions** gửi cho Thiện Nhân |
| **Nguyễn Huỳnh Tấn Phát**<br>`2412585` | Báo cáo Cuối kỳ<br>(`#final`) | • Hoàn thiện bảng đặc tả **17 Test Cases** (bổ sung `UC12`)<br>• Biên tập **chuỗi ảnh màn hình demo** (*Working demonstration by sequence of screens*)<br>• Viết mục **Khai báo Generative AI** và xuất file PDF `Submission #final` |
| **Nguyễn Hồng Thiện Nhân**<br>`2412418` | Slide & Thuyết trình | • Thiết kế trọn bộ **Slide cô đọng** theo đúng 5 mục chuẩn của GVHD (*Tổng quan – Demo – Quyết định kỹ thuật – Rủi ro & Giải pháp – Bài học kinh nghiệm*)<br>• Viết kịch bản thuyết trình và phân bổ thời lượng nhóm<br>• Tổng hợp biên bản họp & bảng đánh giá chéo cuối kỳ |

---

## 3. Tech Stack & Kiến trúc Thư mục Repo

* **Frontend:** React 18 + TypeScript + Vite + Lucide Icons + Tailwind CSS (Tích hợp chuyển đổi linh hoạt giữa **Student Portal** và **Operator Dashboard** + nút **Reset Demo Data**).
* **Backend:** Node.js + Express + TypeScript + `ws` (WebSocket Server).

```text
smart-emobility-hub-mvp/
├── package.json                       # Script gốc: "npm run dev", "npm run build"
│
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── server.ts                  # Khởi tạo Express HTTP Server & WebSocket Server (/ws/metrics)
│       ├── domain/
│       │   ├── enums.ts               # VehicleType, VehicleStatus, HubStatus, TripStatus, AlertSeverity...
│       │   └── models.ts              # Toàn bộ Entity & DTO khớp 100% với Class Diagram (Submission #3)
│       ├── store/
│       │   ├── memoryStore.ts         # Singleton State + acquireLock/releaseLock + Reset State
│       │   └── seedData.ts            # Dữ liệu mẫu 5 Hub ĐHQG-HCM (Ga Metro, KTX Khu A, KTX Khu B, ĐH Bách Khoa, Thư viện TW)
│       ├── simulator/
│       │   └── telemetryLoop.ts       # Vòng lặp 5s cập nhật pin/lưu lượng & phát sự kiện WebSocket
│       ├── modules/
│       │   ├── monitoring/            # [Chí Nguyên] monitoring.routes.ts, monitoring.service.ts
│       │   ├── booking-trip/          # [Đình Nguyên] booking.routes.ts, reservation.service.ts, trip.service.ts
│       │   ├── dispatch-charging/     # [Mai Phát]   dispatch.routes.ts, fleet.service.ts, smartCharging.service.ts
│       │   └── search-incident-sim/   # [Gia Minh]   searchSim.routes.ts, hub.service.ts, incident.service.ts, simulation.service.ts
│       └── routes/
│           └── index.ts               # Đăng ký tất cả router dưới tiền tố /api
│
└── frontend/
    ├── package.json
    ├── vite.config.ts                 # Proxy /api -> http://localhost:4000 và /ws -> ws://localhost:4000
    ├── tsconfig.json
    ├── tailwind.config.js
    └── src/
        ├── App.tsx                    # Top Navbar (Chuyển Role Student/Operator, trạng thái WS, nút Reset Demo)
        ├── types/
        │   └── domain.ts              # TypeScript types đồng bộ với backend/src/domain/
        ├── services/
        │   └── api.ts                 # Fetch/Axios wrapper + useMetricsSocket() hook
        └── pages/
            ├── student/
            │   ├── HubExplorerPage.tsx    # [Gia Minh]   UC1, UC2: Bản đồ 5 Hub, lọc loại xe, xem pin & quãng đường ước tính
            │   ├── MyTripPage.tsx         # [Đình Nguyên] UC3, UC4, UC5, UC6: Đặt xe/chỗ đỗ, mã QR mở khóa, trả xe & hóa đơn
            │   └── ChargingIncident.tsx   # [Gia Minh]   UC7, UC11: Đăng ký khung giờ sạc & gửi báo cáo sự cố
            └── operator/
                ├── LiveNetworkPage.tsx    # [Chí Nguyên] UC8, UC9: Heatmap realtime, KPI mạng lưới & xử lý cảnh báo quá tải
                ├── DispatchPage.tsx       # [Mai Phát]   UC10: Tạo và theo dõi lệnh điều chuyển xe giữa các Hub
                ├── SmartChargingPage.tsx  # [Mai Phát]   UC12: Bảng xếp hạng ưu tiên sạc & cảnh báo xung đột lịch UC7
                └── WhatIfSimPage.tsx      # [Gia Minh]   UC13: Giả lập tăng lưu lượng giờ cao điểm & áp dụng khuyến nghị
```

---

## 4. Hợp đồng Dữ liệu & Quy tắc Nghiệp vụ Lõi

Khi sinh mã nguồn mới, **bắt buộc tuân thủ tên lớp, tên trạng thái (`Enums`) và quy tắc nghiệp vụ dưới đây** để đảm bảo tính nhất quán với tài liệu thiết kế Submission #3:

### 4.1. Chuẩn hóa Enum Trạng thái (`backend/src/domain/enums.ts`)
* `VehicleType`: `'ELECTRIC_BICYCLE' | 'ELECTRIC_MOTORCYCLE'`
* `VehicleStatus`: `'AVAILABLE' | 'RESERVED' | 'RESERVED_FOR_DISPATCH' | 'IN_USE' | 'IN_TRANSIT' | 'CHARGING' | 'MAINTENANCE'`
* `HubStatus`: `'ACTIVE' | 'OVERLOADED' | 'OFFLINE'`
* `SpotStatus`: `'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE'`
* `ReservationStatus`: `'PENDING' | 'ACTIVE' | 'CONFIRMED' | 'HANDING_OVER' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED'`
* `TripStatus`: `'IN_PROGRESS' | 'COMPLETED'`
* `PaymentStatus`: `'PAID' | 'UNPAID'`
* `AlertSeverity`: `'LOW' | 'WARNING' | 'CRITICAL'`
* `AlertStatus`: `'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'AUTO_MITIGATED'`

### 4.2. Các Ràng buộc Nghiệp vụ Bắt buộc Cài đặt
1. **Ngưỡng pin khả dụng:** Chỉ các xe có `status === 'AVAILABLE'` và `batteryLevel >= 20` mới được phép đặt (`UC3`) hoặc mở khóa (`UC5`). Quãng đường ước tính: `estimatedRangeKm = Math.round((batteryLevel / 100) * maxRangeKm)`.
2. **Chống tranh chấp đồng thời (`acquireLock`):** Các thao tác `UC3` (đặt xe), `UC4` (đặt chỗ đỗ), `UC7` (đăng ký sạc) và `UC10` (điều phối xe) phải kiểm tra khóa tài nguyên trên `memoryStore`. Nếu tài nguyên đang bị khóa hoặc vừa đổi trạng thái, trả về HTTP `409 Conflict` kèm danh sách Hub lân cận gợi ý.
3. **Quy trình Trả xe (`UC6`):**
   * **Bước 1 (Thu hồi vật lý):** Giải phóng `ParkingSlot` cũ (nếu có), gán xe vào `ParkingSlot` đích, chuyển `Trip.status = 'COMPLETED'`.
   * **Bước 2 (Triage tình trạng xe):** Nếu sinh viên báo hỏng hoặc `batteryLevel < 20`, chuyển `Vehicle.status = 'MAINTENANCE'` và tự động tạo `IncidentReport` mức `HIGH`; ngược lại chuyển `Vehicle.status = 'AVAILABLE'`.
   * **Bước 3 (Thanh toán & Công nợ):** Tạo `Invoice`. Nếu thanh toán thành công → `Invoice.paymentStatus = 'PAID'`; nếu số dư không đủ / lỗi cổng thanh toán → `Invoice.paymentStatus = 'UNPAID'` và bật `Student.hasPendingDebt = true` (không khóa/treo xe tại trụ).
4. **Cảnh báo Quá tải & Lọc nhiễu (`UC9`):**
   * Ngưỡng an toàn tỷ lệ lấp đầy của Hub là `[10%, 85%]`. Khi vượt ngưỡng (`> 85%` hoặc `< 10%`), hệ thống đối chiếu cảm biến phụ (`crossCheckHardwareSensors()`).
   * Nếu bật cờ mô phỏng *Nhiễu cảm biến*, hệ thống chỉ ghi log lỗi phần cứng và **không** phát cảnh báo giả. Nếu là quá tải thực tế, phát sự kiện `OVERLOAD_ALERT` qua WebSocket; nếu Operator không xử lý trong thời gian quy định (có nút tua nhanh thời gian trên UI để demo), kích hoạt `AUTO_MITIGATED`.
5. **Mô phỏng What-if (`UC13`):**
   * Bắt buộc sao chép sâu trạng thái hiện tại (`structuredClone(store.getState())`) trước khi chạy tính toán kịch bản để **không làm thay đổi dữ liệu thật**. Chỉ khi Operator bấm *"Áp dụng khuyến nghị điều phối"* mới gọi sang service tạo lệnh điều phối (`UC10`).

---

## 5. Danh sách API Endpoints Chuẩn hóa

| Nhóm Chức năng | Phương thức & Đường dẫn | Phụ trách | Mô tả Yêu cầu / Phản hồi |
| :--- | :--- | :--- | :--- |
| **Core & Demo** | `<kbd>GET</kbd>` `/api/state` | Chí Nguyên | Lấy toàn bộ snapshot mạng lưới (Hubs, Vehicles, Trips, Alerts, Incidents) |
| | `<kbd>POST</kbd>` `/api/demo/reset` | Chí Nguyên | Khôi phục toàn bộ dữ liệu mẫu ĐHQG-HCM về trạng thái ban đầu |
| | `<kbd>WS</kbd>` `/ws/metrics` | Chí Nguyên | Kênh WebSocket đẩy `{ type: 'METRICS_UPDATE' \| 'OVERLOAD_ALERT', payload }` mỗi 5s |
| **Monitoring (`UC8, UC9`)** | `<kbd>POST</kbd>` `/api/alerts/simulate` | Chí Nguyên | Body: `{ hubId, isNoise }` → Giả lập quá tải thật hoặc nhiễu cảm biến tại Hub |
| | `<kbd>POST</kbd>` `/api/alerts/:id/mitigate` | Chí Nguyên | Body: `{ resolution }` → Xác nhận giảm tải (`RESOLVED`) hoặc `AUTO_MITIGATED` |
| **Booking & Trip (`UC3–UC6`)** | `<kbd>POST</kbd>` `/api/reservations/vehicle` | Đình Nguyên | Body: `{ studentId, hubId, vehicleId }` → Giữ xe 15 phút (`201` hoặc `409`) |
| | `<kbd>POST</kbd>` `/api/reservations/parking` | Đình Nguyên | Body: `{ studentId, hubId, vehicleType, durationMinutes }` → Giữ chỗ đỗ xe |
| | `<kbd>POST</kbd>` `/api/trips/pickup` | Đình Nguyên | Body: `{ studentId, reservationId }` → Mở khóa IoT & tạo `Trip` (`IN_PROGRESS`) |
| | `<kbd>POST</kbd>` `/api/trips/:id/return` | Đình Nguyên | Body: `{ targetHubId, slotId, simulatePaymentFail?, issueDesc? }` → Trả xe & lập hóa đơn |
| **Dispatch & Charge (`UC10, UC12`)** | `<kbd>POST</kbd>` `/api/dispatch` | Mai Phát | Body: `{ sourceHubId, targetHubId, vehicleIds }` → Tạo lệnh điều phối & khóa xe |
| | `<kbd>PATCH</kbd>` `/api/dispatch/:id/complete` | Mai Phát | Xác nhận xe đã tới đích, cập nhật `Vehicle.currentHubId` & `status = 'AVAILABLE'` |
| | `<kbd>POST</kbd>` `/api/smart-charging/preview` | Mai Phát | Body: `{ hubId }` → Trả về hàng đợi sạc ưu tiên pin thấp & danh sách đơn UC7 bị ảnh hưởng |
| | `<kbd>POST</kbd>` `/api/smart-charging/apply` | Mai Phát | Body: `{ hubId, vehicleIds }` → Áp dụng lịch sạc tối ưu xuống các trụ sạc |
| **Search, Sim & Incident (`UC1, 2, 7, 11, 13`)** | `<kbd>GET</kbd>` `/api/hubs/nearby` | Gia Minh | Query: `?lat=&lng=&radiusKm=&vehicleType=` → Hub khả dụng & gợi ý dự phòng |
| | `<kbd>POST</kbd>` `/api/charging-bookings` | Gia Minh | Body: `{ studentId, hubId, startTime, durationMin, requiredPowerKw }` → Đặt suất sạc |
| | `<kbd>POST</kbd>` `/api/incidents` | Gia Minh | Body: `{ reporterId, hubId, vehicleId?, portId?, issueType, severity, desc }` → Báo sự cố |
| | `<kbd>POST</kbd>` `/api/simulations/what-if` | Gia Minh | Body: `{ areaId, scenarioType, surgePercentage, durationMinutes }` → Kết quả & khuyến nghị |

---

## 6. Quy tắc Làm việc dành cho AI Coding Agent & Thành viên

1. **Tôn trọng ranh giới thư mục:** Mỗi thành viên (hoặc Agent chạy trên máy của thành viên đó) chỉ tạo và chỉnh sửa file trong thư mục `modules/<ten-module>` và `pages/<ten-trang>` được phân công ở Mục 2.1. Không tự ý đổi tên trường trong `domain/models.ts` nếu chưa thống nhất với Tech Lead.
2. **Kịch bản Demo Chuẩn (Dùng để kiểm thử & chụp ảnh báo cáo):**
   * **Luồng 1 (Sinh viên):** Mở `HubExplorerPage` tìm xe tại *Ga Metro ĐHQG* → Đặt xe đạp điện pin 85% (`UC3`) → Mở khóa nhận xe (`UC5`) → Trả xe tại *KTX Khu A* và thử nghiệm thanh toán thành công / thanh toán lỗi (`UC6`).
   * **Luồng 2 (Operator & What-if):** Mở `LiveNetworkPage` xem bản đồ nhiệt thời gian thực (`UC8`) → Chạy mô phỏng *What-if: Tăng 150% lượng sinh viên tại Ga Metro giờ cao điểm* (`UC13`) → Bấm áp dụng khuyến nghị điều phối xe từ *Thư viện Trung tâm* sang *Ga Metro* (`UC10`) → Chạy *Lịch sạc thông minh* ưu tiên các xe pin dưới 20% (`UC12`).

---

## 7. Hướng dẫn Cài đặt & Khởi chạy Nhanh

### Yêu cầu Môi trường
* Node.js: `>= 18.0.0` (Khuyến nghị `Node.js v24.x`)
* Trình quản lý gói: `npm >= 9.x`

### Các bước Khởi chạy
1. **Clone repository về máy:**
   ```bash
   git clone https://github.com/NieChan17/e-mobility-hub.git
   cd e-mobility-hub
   ```
2. **Cài đặt toàn bộ dependencies (Workspaces):**
   ```bash
   npm install
   ```
3. **Khởi chạy đồng thời Backend và Frontend:**
   ```bash
   npm run dev
   ```
   * **Frontend App:** [http://localhost:5173](http://localhost:5173)
   * **Backend API:** [http://localhost:4000/api](http://localhost:4000/api)
   * **WebSocket Stream:** `ws://localhost:4000/ws/metrics`
