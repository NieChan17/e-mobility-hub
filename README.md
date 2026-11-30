# SMART E-MOBILITY HUB — MVP ARCHITECTURE & DEVELOPMENT GUIDE

> **Mục đích tài liệu:** Tài liệu chuẩn hóa kiến trúc, phân công chuyên trách, cấu trúc mã nguồn và hợp đồng API cho giai đoạn phát triển bản chạy thử sản phẩm (**MVP Demo**) của môn Công nghệ Phần mềm (CO3001 - HK26). Tài liệu này đóng vai trò là ngữ cảnh gốc (`System Context / Rules`) cho cả **7 thành viên nhóm** và **AI Coding Agents** (Cursor, GitHub Copilot, Gemini, Claude...) trong suốt quá trình lập trình và tích hợp.

---

## 1. Mục tiêu Kỹ thuật & Phạm vi MVP

Hệ thống **Smart E-Mobility Hub** điều phối mạng lưới phương tiện điện (xe đạp điện, xe máy điện), vị trí đỗ và trụ sạc trong Khu đô thị Đại học Quốc gia TP.HCM (kết nối Ga Metro số 1 – KTX Khu A/B – các trường đại học thành viên).

* **Trọng tâm công nghệ phần mềm:** Không xây dựng phần cứng IoT thật hay bản đồ 3D phức tạp. Toàn bộ hệ thống tập trung thể hiện 4 năng lực lõi đã thiết kế ở Submission #3:
  1. **Quản lý trạng thái & Giao dịch đồng thời:** Chống xung đột khi nhiều sinh viên đặt cùng một xe hoặc cùng một chỗ đỗ (`409 Conflict`).
  2. **Tách biệt Thu hồi vật lý & Công nợ:** Khi trả xe, giải phóng trụ đỗ và phân loại tình trạng xe ngay lập tức; nếu thanh toán lỗi thì ghi nhận công nợ mà không làm treo xe.
  3. **Giám sát thời gian thực & Lọc nhiễu cảm biến:** Cập nhật mạng lưới Hub mỗi 5 giây qua WebSocket; đối chiếu cảm biến phụ trước khi phát cảnh báo quá tải.
  4. **Lập lịch sạc thông minh & Mô phỏng What-if:** Ưu tiên sạc xe pin yếu; chạy mô phỏng kịch bản trên bản sao dữ liệu (`deep clone`) mà không làm hỏng trạng thái vận hành thật.
* **Vận hành không phụ thuộc hạ tầng ngoài (Zero External Dependency):** Sử dụng **In-Memory Singleton Store** kết hợp **Telemetry Simulator** chạy nền để khởi động toàn bộ hệ thống chỉ bằng một lệnh duy nhất khi thuyết trình.

---

## 2. Phân công Nhiệm vụ Toàn nhóm (Cơ cấu 4 – 2 – 1)

### 2.1. Đội Phát triển MVP Demo (4 thành viên)
| Thành viên | MSSV | Nhánh Git | Phạm vi Chức năng (Use Cases) | Thư mục Phụ trách Chính |
| :--- | :--- | :--- | :--- | :--- |
| **Lâm Chí Nguyên** *(Tech Lead)* | 2412332 | `feat/monitoring-core` | Dựng khung repo, Domain Models, Seed Data ĐHQG-HCM, Telemetry Loop, **Giám sát mạng lưới & Cảnh báo quá tải (`UC8, UC9`)**, tích hợp hệ thống. | `backend/src/domain/`, `store/`, `simulator/`, `modules/monitoring/`; `frontend/src/App.tsx`, `pages/operator/LiveNetworkPage.tsx` |
| **Nguyễn Đình Nguyên** | 2412347 | `feat/student-booking-trip` | Luồng nghiệp vụ cốt lõi phía Sinh viên: **Đặt xe (`UC3`), Đặt chỗ đỗ (`UC4`), Nhận/Mở khóa QR (`UC5`), Trả xe & Thanh toán/Công nợ (`UC6`)**. | `backend/src/modules/booking-trip/`; `frontend/src/pages/student/MyTripPage.tsx` |
| **Hoàng Mai Phát** | 2412570 | `feat/operator-dispatch-charging` | Luồng điều hành phía Operator: **Điều phối phương tiện giữa các Hub (`UC10`)** và **Quản lý lịch sạc thông minh (`UC12`)**. | `backend/src/modules/dispatch-charging/`; `frontend/src/pages/operator/DispatchPage.tsx`, `SmartChargingPage.tsx` |
| **Ngô Võ Gia Minh** | 2412069 | `feat/search-incident-whatif` | **Tra cứu Hub & Trạng thái pin (`UC1, UC2`)**, **Đăng ký sạc (`UC7`)**, **Báo cáo & Xử lý sự cố (`UC11`)**, **Mô phỏng kịch bản What-if (`UC13`)** và quay video demo dự phòng. | `backend/src/modules/search-incident-sim/`; `frontend/src/pages/student/HubExplorerPage.tsx`, `ChargingIncident.tsx`; `pages/operator/WhatIfSimPage.tsx` |

### 2.2. Đội Tổng hợp Báo cáo & Thuyết trình (3 thành viên)
| Thành viên | MSSV | Mảng đầu việc | Nhiệm vụ Chuyên trách & Đầu ra Bàn giao |
| :--- | :--- | :--- | :--- |
| **Trần Minh Nhật** | 2412490 | Báo cáo Cuối kỳ (`#final`) | Gom & chuẩn hóa nội dung từ `Submission #1, #2, #3`; bổ sung đặc tả Service/Entity cụm **`UC4, UC6`** (Mục 4.3.3); rà soát Ma trận truy vết; sửa lỗi ký tự LaTeX; chốt danh sách **Key Technical Decisions** gửi cho Thiện Nhân. |
| **Nguyễn Huỳnh Tấn Phát** | 2412585 | Báo cáo Cuối kỳ (`#final`) | Hoàn thiện bảng đặc tả **17 Test Cases** (bổ sung `UC12`); biên tập **chuỗi ảnh màn hình demo** (*Working demonstration by sequence of screens*); viết mục **Khai báo Generative AI** và xuất **01 file PDF `Submission #final`**. |
| **Nguyễn Hồng Thiện Nhân** | 2412418 | Slide & Thuyết trình | Thiết kế trọn bộ **Slide cô đọng** theo đúng 5 mục của GVHD (*Tổng quan – Demo – Quyết định kỹ thuật – Rủi ro & Giải pháp – Bài học kinh nghiệm*); viết kịch bản thuyết trình; tổng hợp biên bản họp & đánh giá chéo cuối kỳ. |

---

## 3. Tech Stack & Kiến trúc Thư mục Repo

* **Frontend:** React 18 + TypeScript + Vite + Lucide Icons (Single Web App tích hợp thanh chuyển đổi nhanh giữa góc nhìn **Student Portal** và **Operator Dashboard** + nút **Reset Demo Data**).
* **Backend:** Node.js + Express + TypeScript + `ws` (WebSocket Server).

```text
smart-emobility-hub-mvp/
├── PROJECT_ARCHITECTURE_AND_GUIDE.md  # Tài liệu ngữ cảnh gốc cho Team & AI Agent
├── package.json                       # Script gốc: "dev": "concurrently \"npm run dev -w backend\" \"npm run dev -w frontend\""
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

## 4. Hợp đồng Dữ liệu & Quy tắc Nghiệp vụ Lõi (Cho AI Agent & Dev)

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
   * Bước 1: Giải phóng `ParkingSlot` cũ (nếu có), gán xe vào `ParkingSlot` đích, chuyển `Trip.status = 'COMPLETED'`.
   * Bước 2 (Triage): Nếu sinh viên báo hỏng hoặc `batteryLevel < 20`, chuyển `Vehicle.status = 'MAINTENANCE'` và tự động tạo `IncidentReport` mức `HIGH`; ngược lại chuyển `Vehicle.status = 'AVAILABLE'`.
   * Bước 3 (Thanh toán): Tạo `Invoice`. Nếu thanh toán thành công $\rightarrow$ `Invoice.paymentStatus = 'PAID'`; nếu số dư không đủ / lỗi cổng thanh toán $\rightarrow$ `Invoice.paymentStatus = 'UNPAID'` và bật `Student.hasPendingDebt = true` (không khóa/treo xe tại trụ).
4. **Cảnh báo Quá tải & Lọc nhiễu (`UC9`):**
   * Ngưỡng an toàn tỷ lệ lấp đầy của Hub là `[10%, 85%]`. Khi vượt ngưỡng (`> 85%` hoặc `< 10%`), hệ thống đối chiếu cảm biến phụ (`crossCheckHardwareSensors()`).
   * Nếu bật cờ mô phỏng *Nhiễu cảm biến*, hệ thống chỉ ghi log lỗi phần cứng và **không** phát cảnh báo giả. Nếu là quá tải thực tế, phát sự kiện `OVERLOAD_ALERT` qua WebSocket; nếu Operator không xử lý trong thời gian quy định (có nút tua nhanh thời gian trên UI để demo), kích hoạt `AUTO_MITIGATED`.
5. **Mô phỏng What-if (`UC13`):**
   * Bắt buộc sao chép sâu trạng thái hiện tại (`structuredClone(store.getState())`) trước khi chạy tính toán kịch bản để **không làm thay đổi dữ liệu thật**. Chỉ khi Operator bấm *"Áp dụng khuyến nghị điều phối"* mới gọi sang service tạo lệnh điều phối (`UC10`).

---

## 5. Danh sách API Endpoints Chuẩn hóa

| Nhóm | Method & Endpoint | Người phụ trách | Mô tả Request / Response chính |
| :--- | :--- | :--- | :--- |
| **Core & Demo** | `GET /api/state` | Chí Nguyên | Lấy toàn bộ snapshot mạng lưới (Hubs, Vehicles, Trips, Alerts, Incidents) |
| | `POST /api/demo/reset` | Chí Nguyên | Khôi phục toàn bộ dữ liệu mẫu ĐHQG-HCM về trạng thái ban đầu |
| | `WS /ws/metrics` | Chí Nguyên | Kênh WebSocket đẩy `{ type: 'METRICS_UPDATE' | 'OVERLOAD_ALERT', payload }` mỗi 5s |
| **Monitoring (`UC8, UC9`)** | `POST /api/alerts/simulate` | Chí Nguyên | Kích hoạt giả lập sự kiện quá tải thật hoặc nhiễu cảm biến tại một Hub |
| | `POST /api/alerts/:id/mitigate` | Chí Nguyên | Xác nhận phương án giảm tải (`RESOLVED`) hoặc kích hoạt `AUTO_MITIGATED` |
| **Booking & Trip (`UC3–UC6`)** | `POST /api/reservations/vehicle` | Đình Nguyên | Body: `{ studentId, hubId, vehicleId }` $\rightarrow$ Giữ xe 15 phút (`201` hoặc `409`) |
| | `POST /api/reservations/parking` | Đình Nguyên | Body: `{ studentId, hubId, vehicleType, durationMinutes }` $\rightarrow$ Giữ chỗ đỗ xe cá nhân |
| | `POST /api/trips/pickup` | Đình Nguyên | Body: `{ studentId, reservationId }` $\rightarrow$ Mở khóa IoT & tạo `Trip` (`IN_PROGRESS`) |
| | `POST /api/trips/:id/return` | Đình Nguyên | Body: `{ targetHubId, slotId, simulatePaymentFail?, issueDesc? }` $\rightarrow$ Trả xe & lập `Invoice` |
| **Dispatch & Charge (`UC10, UC12`)** | `POST /api/dispatch` | Mai Phát | Body: `{ sourceHubId, targetHubId, vehicleIds }` $\rightarrow$ Tạo `DispatchOrder` & khóa xe |
| | `PATCH /api/dispatch/:id/complete` | Mai Phát | Xác nhận xe đã tới Hub đích, cập nhật `Vehicle.currentHubId` & `status = 'AVAILABLE'` |
| | `POST /api/smart-charging/preview` | Mai Phát | Body: `{ hubId }` $\rightarrow$ Trả về hàng đợi sạc ưu tiên pin thấp & danh sách đơn `UC7` bị ảnh hưởng |
| | `POST /api/smart-charging/apply` | Mai Phát | Body: `{ hubId, scheduleItems }` $\rightarrow$ Áp dụng lịch sạc tối ưu xuống các trụ sạc |
| **Search, Sim & Incident (`UC1, UC2, UC7, UC11, UC13`)** | `GET /api/hubs/nearby` | Gia Minh | Query: `?lat=&lng=&radiusKm=&vehicleType=` $\rightarrow$ Trả về Hub khả dụng + gợi ý dự phòng |
| | `POST /api/charging-bookings` | Gia Minh | Body: `{ studentId, hubId, startTime, durationMin, requiredPowerKw }` $\rightarrow$ Đặt suất sạc |
| | `POST /api/incidents` | Gia Minh | Body: `{ reporterId, hubId, vehicleId?, portId?, issueType, severity, desc }` $\rightarrow$ Báo sự cố & khóa thiết bị |
| | `POST /api/simulations/what-if` | Gia Minh | Body: `{ areaId, scenarioType, surgePercentage, durationMinutes }` $\rightarrow$ Trả về `SimulationResult` & khuyến nghị |

---

## 6. Quy tắc Làm việc dành cho AI Coding Agent & Thành viên

1. **Tôn trọng ranh giới thư mục:** Mỗi thành viên (hoặc Agent chạy trên máy của thành viên đó) chỉ tạo và chỉnh sửa file trong thư mục `modules/<ten-module>` và `pages/<ten-trang>` được phân công ở Mục 2.1. Không tự ý đổi tên trường trong `domain/models.ts` nếu chưa thống nhất với Tech Lead.
2. **Thiết kế giao diện (UI/UX):** Đọc file DESIGN.md và thống nhất theo quy tắc trong đó.
3. **Kịch bản Demo Chuẩn (Dùng để kiểm thử & chụp ảnh báo cáo):**
   * **Luồng 1 (Sinh viên):** Mở `HubExplorerPage` tìm xe tại *Ga Metro ĐHQG* $\rightarrow$ Đặt xe đạp điện pin $85\%$ (`UC3`) $\rightarrow$ Mở khóa nhận xe (`UC5`) $\rightarrow$ Trả xe tại *KTX Khu A* và thử nghiệm thanh toán thành công / thanh toán lỗi (`UC6`).
   * **Luồng 2 (Operator & What-if):** Mở `LiveNetworkPage` xem bản đồ nhiệt thời gian thực (`UC8`) $\rightarrow$ Chạy mô phỏng *What-if: Tăng $150\%$ lượng sinh viên tại Ga Metro giờ cao điểm* (`UC13`) $\rightarrow$ Bấm áp dụng khuyến nghị điều phối xe từ *Thư viện Trung tâm* sang *Ga Metro* (`UC10`) $\rightarrow$ Chạy *Lịch sạc thông minh* ưu tiên các xe pin dưới $20\%$ (`UC12`).