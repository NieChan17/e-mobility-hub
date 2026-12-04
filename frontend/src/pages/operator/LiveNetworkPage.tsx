import React, { useState, useEffect } from 'react';
import { api, useMetricsSocket } from '../../services/api';
import { SystemAlert, Hub } from '../../types/domain';
import {
  Search,
  Filter,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Zap,
  X,
} from 'lucide-react';

export interface DispatchPreset {
  sourceHubId?: string;
  targetHubId?: string;
}

interface LiveNetworkPageProps {
  onNavigateToDispatch?: (preset: DispatchPreset) => void;
}

export const LiveNetworkPage: React.FC<LiveNetworkPageProps> = ({ onNavigateToDispatch }) => {
  const { latestMetrics, latestAlert } = useMetricsSocket();
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [selectedHub, setSelectedHub] = useState('hub-metro');
  const [detailModalHubId, setDetailModalHubId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'warning' | 'info' } | null>(null);

  // Khởi tạo state ban đầu từ backend
  useEffect(() => {
    const fetchInitial = async () => {
      try {
        const state = await api.getState();
        if (state.hubs) setHubs(state.hubs);
        if (state.alerts) setAlerts(state.alerts);
      } catch (err) {
        console.error('Lỗi tải dữ liệu khởi tạo:', err);
      }
    };
    fetchInitial();
  }, []);

  // Lắng nghe cập nhật qua WebSocket
  useEffect(() => {
    if (latestMetrics?.hubs) {
      setHubs(latestMetrics.hubs);
    }
    if (latestMetrics?.alerts) {
      setAlerts(latestMetrics.alerts);
    }
  }, [latestMetrics]);

  useEffect(() => {
    if (latestAlert) {
      setAlerts((prev) => [latestAlert, ...prev.filter((a) => a.id !== latestAlert.id)]);
      setMsg({
        text: `[WebSocket] Nhận cảnh báo mới: ${latestAlert.message}`,
        type: latestAlert.severity === 'CRITICAL' ? 'warning' : 'info',
      });
    }
  }, [latestAlert]);

  // Giả lập kích hoạt sự kiện quá tải / nhiễu cảm biến (UC9)
  const handleSimulate = async (isNoise: boolean) => {
    try {
      setMsg(null);
      await api.simulateAlert(selectedHub, isNoise);
      const state = await api.getState();
      if (state.hubs) setHubs(state.hubs);
      if (state.alerts) setAlerts(state.alerts);

      if (isNoise) {
        setMsg({
          text: 'Đã kích hoạt giả lập NHIỄU CẢM BIẾN. Hệ thống đối chiếu cảm biến phụ (crossCheckHardwareSensors) và tự động lọc thành công, không phát báo động giả.',
          type: 'info',
        });
      } else {
        const updatedHub = state.hubs?.find((h: Hub) => h.id === selectedHub);
        const freeSlots = updatedHub
          ? Math.max(0, updatedHub.totalSlots - (updatedHub.availableBikes + updatedHub.availableMotorcycles))
          : null;
        setMsg({
          text: updatedHub
            ? `Đã kích hoạt giả lập QUÁ TẢI THỰC TẾ tại ${updatedHub.name} (${updatedHub.capacityRate}%, còn ${freeSlots}/${updatedHub.totalSlots} chỗ trống).`
            : 'Đã kích hoạt giả lập QUÁ TẢI THỰC TẾ (>85%). Hệ thống phát cảnh báo OVERLOAD_ALERT tức thời qua WebSocket.',
          type: 'warning',
        });
      }
    } catch (err: any) {
      setMsg({ text: `Lỗi kích hoạt giả lập: ${err.message}`, type: 'warning' });
    }
  };

  // Xử lý giảm tải / Khắc phục cảnh báo
  const handleMitigate = async (alertId: string, resolution: 'RESOLVED' | 'AUTO_MITIGATED') => {
    try {
      const targetAlert = alerts.find((a) => a.id === alertId);
      const prevDispatchCount = (await api.getState()).dispatchOrders?.length ?? 0;
      await api.mitigateAlert(alertId, resolution);
      const state = await api.getState();
      if (state.hubs) setHubs(state.hubs);
      if (state.alerts) setAlerts(state.alerts);

      const newOrders = (state.dispatchOrders || []).slice(prevDispatchCount);
      const dispatchSummary =
        newOrders.length > 0
          ? newOrders
              .map((o: any) => {
                const targetName =
                  state.hubs?.find((h: Hub) => h.id === o.targetHubId)?.name || o.targetHubId;
                return `${o.vehicleIds?.length || 0} xe → ${targetName}`;
              })
              .join(', ')
          : null;

      setMsg({
        text: dispatchSummary
          ? `Đã giảm tải (${resolution}) cho ${
              state.hubs?.find((h: Hub) => h.id === targetAlert?.hubId)?.name || targetAlert?.hubId || 'trạm'
            }: tự động điều phối ${dispatchSummary}.`
          : resolution === 'RESOLVED'
            ? 'Đã xác nhận phương án giảm tải (RESOLVED).'
            : 'Đã kích hoạt tự động cô lập giảm tải (AUTO_MITIGATED).',
        type: 'success',
      });
    } catch (err: any) {
      console.error(err);
    }
  };

  // Tính toán số liệu thống kê cho KPI Section
  const totalBikes = hubs.reduce((acc, h) => acc + h.availableBikes + h.availableMotorcycles, 0);
  const avgCapacity = hubs.length > 0
    ? Math.round(hubs.reduce((acc, h) => acc + h.capacityRate, 0) / hubs.length)
    : 0;
  const overloadedHubs = hubs.filter((h) => h.capacityRate > 85 || h.capacityRate < 10);
  const openAlerts = alerts.filter((a) => a.status === 'OPEN');

  const filteredHubs = hubs.filter((h) =>
    h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    h.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const activeMapHub = hubs.find((h) => h.id === selectedHub) || hubs[0];

  const mapProject = (lat: number, lng: number) => {
    const minLat = 10.865;
    const maxLat = 10.888;
    const minLng = 106.778;
    const maxLng = 106.81;
    const x = Math.max(48, Math.min(460, ((lng - minLng) / (maxLng - minLng)) * 390 + 55));
    const y = Math.max(32, Math.min(208, (1 - (lat - minLat) / (maxLat - minLat)) * 170 + 30));
    return { x, y };
  };

  return (
    <div className="live-scada-page flex flex-col gap-8" data-component="LiveNetworkPage">
      {/* Thông báo tương tác */}
      {msg && (
        <div
          className={`p-4 rounded-md border text-xs flex items-center justify-between ${msg.type === 'warning'
            ? 'bg-red-50 border-red-200 text-red-800'
            : msg.type === 'info'
              ? 'bg-blue-50 border-blue-200 text-blue-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
        >
          <div className="flex items-center gap-2">
            {msg.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-600" />
            ) : msg.type === 'info' ? (
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-blue-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
            )}
            <span className="font-medium">{msg.text}</span>
          </div>
          <button
            onClick={() => setMsg(null)}
            className="text-[11px] underline hover:opacity-80 ml-4 font-mono"
          >
            Đóng
          </button>
        </div>
      )}

      {/* SECTION 1: KPI SECTION (Space Grotesk Numerals, Minimal Border) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-6 bg-white border border-[#E5E7EB] rounded-lg p-6">
        {/* KPI 1: Tổng xe đang chạy */}
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">
            Tổng xe sẵn sàng
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827]">
              {totalBikes}
            </span>
            <span className="text-xs text-[#9CA3AF] font-mono">/ 130 xe</span>
          </div>
          <span className="mt-1 text-xs text-[#6B7280] font-mono-num">
            {Math.round((totalBikes / 130) * 100)}% tỷ lệ sẵn sàng
          </span>
        </div>

        {/* KPI 2: Tỷ lệ lấp đầy TB */}
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">
            Tỷ lệ lấp đầy TB
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827]">
              {avgCapacity}%
            </span>
          </div>
          <span className="mt-1 text-xs text-[#6B7280] font-mono-num">
            {hubs.length} Hubs trong mạng lưới
          </span>
        </div>

        {/* KPI 3: Trạm quá tải */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[#6B7280] tracking-wide">
              Trạm vượt ngưỡng
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${overloadedHubs.length > 0 ? 'bg-[#DC2626] animate-pulse' : 'bg-emerald-500'
                }`}
            ></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-3xl md:text-4xl font-semibold tracking-tight ${overloadedHubs.length > 0 ? 'text-[#DC2626]' : 'text-[#111827]'
                }`}
            >
              {overloadedHubs.length}
            </span>
            <span className="text-xs text-[#9CA3AF]">trạm</span>
          </div>
          <span className="mt-1 text-xs text-[#6B7280] truncate">
            {overloadedHubs.length > 0
              ? overloadedHubs.map((h) => h.name).join(', ')
              : 'Mạng lưới cân bằng'}
          </span>
        </div>

        {/* KPI 4: Cảnh báo cần xử lý */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[#6B7280] tracking-wide">
              Cảnh báo cần xử lý
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${openAlerts.length > 0 ? 'bg-amber-500 animate-pulse' : 'bg-gray-300'
                }`}
            ></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-3xl md:text-4xl font-semibold tracking-tight ${openAlerts.length > 0 ? 'text-amber-600' : 'text-[#111827]'
                }`}
            >
              {openAlerts.length}
            </span>
            <span className="text-xs text-[#9CA3AF]">vụ</span>
          </div>
          <span className="mt-1 text-xs text-[#6B7280]">
            {openAlerts.length > 0 ? `${openAlerts.length} sự cố chưa đóng` : '0 sự cố mở'}
          </span>
        </div>
      </section>

      {/* SECTION 2: BỘ GIẢ LẬP DEMO SCADA (UC9 - Presentation Controller) */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-brand-subtle text-brand flex items-center justify-center font-bold">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-semibold text-[#111827] block">
              Bảng Giả lập Thuyết trình Sự cố & Lọc Nhiễu (UC9)
            </span>
            <span className="text-[11px] text-[#6B7280]">
              Chọn trạm và kích hoạt để kiểm thử cơ chế đối chiếu cảm biến phụ & cảnh báo WebSocket
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            id="sim-hub-select"
            name="simHub"
            aria-label="Chọn trạm giả lập sự cố"
            value={selectedHub}
            onChange={(e) => setSelectedHub(e.target.value)}
            className="h-8 px-2.5 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded text-[#111827] focus:bg-white focus:border-brand"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.capacityRate}%)
              </option>
            ))}
          </select>

          <button
            onClick={() => handleSimulate(false)}
            type="button"
            className="h-8 px-3.5 bg-[#DC2626] hover:bg-red-700 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Giả lập Quá tải thật (&gt;85%)
          </button>

          <button
            onClick={() => handleSimulate(true)}
            type="button"
            className="h-8 px-3.5 border border-[#E5E7EB] hover:bg-[#FAFAFA] text-[#111827] rounded text-xs font-medium transition-colors flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#6B7280]" />
            Giả lập Nhiễu cảm biến
          </button>
        </div>
      </section>

      {/* SECTION 2.5: BẢN ĐỒ MẠNG LƯỚI HUB ĐHQG-HCM (SCADA Live Map) */}
      <section
        className="scada-map_01 bg-white border border-[#E5E7EB] rounded-lg p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
        data-component="OperatorHubMap"
      >
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">
                Mạng lưới Hub ĐHQG-HCM
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#4B5563]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand"></span> Bình thường
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Cao tải (70–85%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]"></span> Quá tải (&gt;85%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span> Thiếu xe (&lt;10%)
              </span>
            </div>
          </div>

          <div className="bg-[#EEF2F6] border border-[#E5E7EB] rounded overflow-hidden min-h-[280px]">
            <svg viewBox="0 0 640 270" className="w-full h-full">
              {/* Nền khu đô thị & mảng xanh công viên / khuôn viên trường */}
              <rect width="640" height="270" fill="#F1F3F4" />
              {/* Khuôn viên cây xanh ĐHQG */}
              <path d="M 35 28 L 210 22 L 225 110 L 45 125 Z" fill="#E6F4EA" stroke="#CEEAD6" strokeWidth="1" />
              <path d="M 275 45 L 430 35 L 450 135 L 285 135 Z" fill="#E6F4EA" stroke="#CEEAD6" strokeWidth="1" />
              <path d="M 250 155 L 410 150 L 420 245 L 245 245 Z" fill="#E6F4EA" stroke="#CEEAD6" strokeWidth="1" />
              {/* Hồ Đá ĐHQG */}
              <path d="M 235 60 Q 260 45 278 68 Q 290 92 262 98 Q 230 95 235 60 Z" fill="#D2E3FC" stroke="#AECBFA" strokeWidth="1" />
              <text x="257" y="77" textAnchor="middle" fontSize="7.5" fontFamily="Inter, sans-serif" fontWeight="500" fill="#1967D2">
                Hồ Đá
              </text>

              {/* Mạng lưới đường nội khu (viền xám + ruột trắng kiểu Google Maps) */}
              {/* Đường Tô Hiến Thành -> KTX Khu B -> KTX Khu A */}
              <path d="M 40 70 Q 150 92 295 132 L 420 148" fill="none" stroke="#DADCE0" strokeWidth="11" strokeLinecap="round" />
              <path d="M 40 70 Q 150 92 295 132 L 420 148" fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round" />

              {/* Đường Tạ Quang Bửu (trục Bắc - Nam nối KTX Khu A -> Thư viện TW -> Ga Metro) */}
              <path d="M 295 25 L 295 132 Q 300 175 350 205 L 400 245" fill="none" stroke="#DADCE0" strokeWidth="10" strokeLinecap="round" />
              <path d="M 295 25 L 295 132 Q 300 175 350 205 L 400 245" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" />

              {/* Đường nhánh vào ĐH Bách Khoa CS2 */}
              <path d="M 295 132 Q 345 108 388 106 L 560 95" fill="none" stroke="#DADCE0" strokeWidth="9" strokeLinecap="round" />
              <path d="M 295 132 Q 345 108 388 106 L 560 95" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />

              {/* Đường Nguyễn Du (nối Thư viện TW) */}
              <path d="M 160 218 L 365 205 L 540 165" fill="none" stroke="#DADCE0" strokeWidth="9" strokeLinecap="round" />
              <path d="M 160 218 L 365 205 L 540 165" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />

              {/* Đại lộ Xa lộ Hà Nội (màu vàng cam kiểu Google Maps Highway) */}
              <path d="M 280 258 L 395 190 L 580 78" fill="none" stroke="#E2A83B" strokeWidth="12" strokeLinecap="round" />
              <path d="M 280 258 L 395 190 L 580 78" fill="none" stroke="#FDE293" strokeWidth="8.5" strokeLinecap="round" />

              {/* Tuyến Metro số 1 (đường ray xanh dương đứt khúc chạy dọc Xa lộ Hà Nội) */}
              <path d="M 295 264 L 408 196 L 592 84" fill="none" stroke="#1A73E8" strokeWidth="2.5" strokeDasharray="6 4" />

              {/* Vòng xoay giao thông nội khu */}
              <circle cx="295" cy="132" r="8" fill="#FFFFFF" stroke="#DADCE0" strokeWidth="2" />
              <circle cx="295" cy="132" r="3.5" fill="#E6F4EA" />

              {/* Nhãn tên đường */}
              <text x="165" y="88" fontSize="8" fontFamily="Inter, sans-serif" fontWeight="600" fill="#5F6368" transform="rotate(13, 165, 88)">
                Đ. Tô Hiến Thành
              </text>
              <text x="283" y="102" fontSize="8" fontFamily="Inter, sans-serif" fontWeight="600" fill="#5F6368" transform="rotate(-90, 283, 102)">
                Đ. Tạ Quang Bửu
              </text>
              <text x="195" y="209" fontSize="8" fontFamily="Inter, sans-serif" fontWeight="600" fill="#5F6368" transform="rotate(-4, 195, 209)">
                Đ. Nguyễn Du
              </text>
              <text x="455" y="144" fontSize="8.5" fontFamily="Inter, sans-serif" fontWeight="700" fill="#B06000" transform="rotate(-31, 455, 144)">
                Xa lộ Hà Nội (QL1A) · Metro số 1
              </text>

              {/* Các nút Hub nhỏ gọn; thông tin chi tiết chỉ hiện khi nhấn chọn node */}
              {hubs.map((hub) => {
                const pos = mapProject(hub.location.latitude, hub.location.longitude);
                const isSelected = hub.id === selectedHub;
                const isOverloaded = hub.capacityRate > 85 || hub.status === 'OVERLOADED';
                const isWarning = !isOverloaded && hub.capacityRate >= 70;
                const isLow = hub.capacityRate < 10;
                const fill = isOverloaded
                  ? '#DC2626'
                  : isWarning
                    ? '#F59E0B'
                    : isLow
                      ? '#3B82F6'
                      : '#0F5B39';

                const shortName = hub.name
                  .replace(' ĐHQG', '')
                  .replace('Đại học Bách Khoa (Cơ sở 2)', 'ĐH Bách Khoa CS2');
                const labelLeft = hub.id === 'hub-ktxa';

                return (
                  <g
                    key={hub.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedHub(hub.id)}
                  >
                    {isOverloaded && (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={13}
                        fill="#DC2626"
                        fillOpacity={0.18}
                        stroke="#DC2626"
                        strokeWidth="1"
                      />
                    )}
                    {isSelected && (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={11.5}
                        fill="none"
                        stroke="#111827"
                        strokeWidth="1.5"
                        strokeDasharray="2.5 2"
                      />
                    )}
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={7.5}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />

                    {/* Tên trạm gọn nhẹ kiểu Google Maps (chữ có viền trắng halo, không che đường) */}
                    {!isSelected && (
                      <text
                        x={pos.x + (labelLeft ? -11 : 11)}
                        y={pos.y + 3}
                        textAnchor={labelLeft ? 'end' : 'start'}
                        fontSize="9"
                        fontFamily="Inter, sans-serif"
                        fontWeight="600"
                        fill="#1F2937"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {shortName}
                      </text>
                    )}

                    {/* Chỉ hiển thị thẻ thông số chi tiết khi người dùng nhấn chọn node */}
                    {isSelected && (
                      <g>
                        <rect
                          x={labelLeft ? pos.x - 146 : pos.x + 12}
                          y={pos.y - 16}
                          width="134"
                          height="32"
                          rx="4"
                          fill="#FFFFFF"
                          stroke="#0F5B39"
                          strokeWidth="1.2"
                        />
                        <text
                          x={pos.x + (labelLeft ? -140 : 18)}
                          y={pos.y - 3}
                          fontSize="9.5"
                          fontFamily="Inter, sans-serif"
                          fontWeight="700"
                          fill="#111827"
                        >
                          {shortName} ({hub.capacityRate}%)
                        </text>
                        <text
                          x={pos.x + (labelLeft ? -140 : 18)}
                          y={pos.y + 10}
                          fontSize="8"
                          fontFamily="JetBrains Mono, monospace"
                          fill="#4B5563"
                        >
                          {hub.availableBikes + hub.availableMotorcycles}/{hub.totalSlots} xe · Sạc {hub.availableChargingPorts}/{hub.totalChargingPorts}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Panel chi tiết trạm đang chọn trên bản đồ */}
        <div className="lg:col-span-4 border border-[#E5E7EB] rounded-lg p-4 bg-[#FAFAFA] flex flex-col justify-between gap-4">
          {activeMapHub ? (
            <>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] text-[#6B7280] uppercase">{activeMapHub.id}</span>
                    <h3 className="text-sm font-semibold text-[#111827]">{activeMapHub.name}</h3>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">{activeMapHub.location.address}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${activeMapHub.capacityRate > 85 || activeMapHub.status === 'OVERLOADED'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : activeMapHub.capacityRate >= 70
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                  >
                    {activeMapHub.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white border border-[#E5E7EB] rounded p-2.5">
                    <span className="text-[10px] text-[#6B7280]">Tổng chỗ đỗ</span>
                    <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                      {activeMapHub.totalSlots}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E5E7EB] rounded p-2.5">
                    <span className="text-[10px] text-[#6B7280]">Chỗ trống</span>
                    <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                      {Math.max(0, activeMapHub.totalSlots - (activeMapHub.availableBikes + activeMapHub.availableMotorcycles))}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E5E7EB] rounded p-2.5">
                    <span className="text-[10px] text-[#6B7280]">Xe đạp / Xe máy</span>
                    <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                      {activeMapHub.availableBikes} / {activeMapHub.availableMotorcycles}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E5E7EB] rounded p-2.5">
                    <span className="text-[10px] text-[#6B7280]">Trụ sạc trống</span>
                    <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                      {activeMapHub.availableChargingPorts}/{activeMapHub.totalChargingPorts}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
                <span>
                  {activeMapHub.location.latitude.toFixed(4)}, {activeMapHub.location.longitude.toFixed(4)}
                </span>
                <span className="font-semibold text-[#111827]">{activeMapHub.capacityRate}% lấp đầy</span>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6B7280]">Đang tải thông tin Hub...</p>
          )}
        </div>
      </section>

      {/* SECTION 3: BẢNG GIÁM SÁT SCADA HUB PHẲNG (Live SCADA Hub Monitoring) */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
        {/* Section Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Giám sát phụ tải & dung lượng Hub
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                id="scada-hub-search"
                name="hubSearch"
                aria-label="Lọc theo tên hub"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Lọc theo tên hub..."
                className="h-8 w-60 pl-7 pr-3 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded focus:bg-white focus:border-brand placeholder-[#9CA3AF] transition-colors"
              />
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#9CA3AF]" />
            </div>
            <button
              type="button"
              className="h-8 px-3 text-xs font-medium border border-[#E5E7EB] rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] transition-colors flex items-center gap-1"
            >
              <Filter className="w-3 h-3" />
              Lọc
            </button>
          </div>
        </div>

        {/* Flat Clean SCADA Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#6B7280] font-medium bg-[#FAFAFA]">
                <th className="py-3 px-6 font-mono w-24">Mã</th>
                <th className="py-3 px-4 min-w-[200px]">Trạm & Vị trí</th>
                <th className="py-3 px-4 text-right w-28 font-mono">Tổng chỗ đỗ</th>
                <th className="py-3 px-6 min-w-[200px]">Dock trống</th>
                <th className="py-3 px-6 min-w-[180px]">Phương tiện</th>
                <th className="py-3 px-4 min-w-[140px]">Tình trạng</th>
                <th className="py-3 px-6 text-right w-28">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[#374151] font-mono-num">
              {filteredHubs.map((hub, idx) => {
                const isOverloaded = hub.capacityRate > 85;
                const isLow = hub.capacityRate < 10;
                const isWarning = hub.capacityRate >= 70 && hub.capacityRate <= 85;

                return (
                  <tr key={hub.id} className="hover:bg-[#FAFAFA] transition-colors group">
                    <td className="py-3.5 px-6 font-mono text-[#6B7280]">
                      HUB-0{idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <div className="font-medium text-[#111827]">{hub.name}</div>
                      <div className="text-[11px] text-[#9CA3AF] truncate max-w-xs">
                        {hub.location.address}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-[#6B7280]">
                      {hub.totalSlots}
                    </td>
                    <td className="py-3.5 px-6">
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span
                          className={`font-medium ${isOverloaded ? 'text-[#DC2626]' : isWarning ? 'text-amber-600' : 'text-[#4B5563]'
                            }`}
                        >
                          {hub.capacityRate}% lấp đầy
                        </span>
                        <span className="text-[#9CA3AF]">
                          {Math.max(0, hub.totalSlots - (hub.availableBikes + hub.availableMotorcycles))}/{hub.totalSlots} trống
                        </span>
                      </div>
                      {/* Micro Progress Bar 4px */}
                      <div className="w-full h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${isOverloaded
                            ? 'bg-[#DC2626]'
                            : isWarning
                              ? 'bg-amber-500'
                              : isLow
                                ? 'bg-blue-500'
                                : 'bg-brand'
                            }`}
                          style={{ width: `${Math.min(100, hub.capacityRate)}%` }}
                        ></div>
                      </div>
                    </td>
                    <td className="py-3.5 px-6 font-sans">
                      <div className="text-xs text-[#111827]">
                        <span className="font-semibold">{hub.availableBikes}</span> xe đạp ·{' '}
                        <span className="font-semibold">{hub.availableMotorcycles}</span> xe máy
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5 font-mono">
                        Trụ sạc: {hub.availableChargingPorts}/{hub.totalChargingPorts} khả dụng
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isOverloaded
                            ? 'bg-[#DC2626]'
                            : isWarning
                              ? 'bg-amber-500'
                              : isLow
                                ? 'bg-blue-500'
                                : 'bg-emerald-500'
                            }`}
                        ></span>
                        <span
                          className={
                            isOverloaded
                              ? 'text-[#DC2626] font-medium'
                              : isWarning
                                ? 'text-amber-700'
                                : isLow
                                  ? 'text-blue-700'
                                  : 'text-[#6B7280]'
                          }
                        >
                          {isOverloaded
                            ? 'Thiếu dock'
                            : isWarning
                              ? 'Cao tải'
                              : isLow
                                ? 'Thừa xe'
                                : 'Bình thường'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-6 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHub(hub.id);
                          if ((isOverloaded || isLow) && onNavigateToDispatch) {
                            if (isOverloaded) {
                              const bestTarget = hubs
                                .filter((h) => h.id !== hub.id && h.status === 'ACTIVE' && h.capacityRate < 85)
                                .sort(
                                  (a, b) =>
                                    (b.totalSlots - (b.availableBikes + b.availableMotorcycles)) -
                                    (a.totalSlots - (a.availableBikes + a.availableMotorcycles))
                                )[0];
                              onNavigateToDispatch({
                                sourceHubId: hub.id,
                                targetHubId: bestTarget?.id,
                              });
                            } else {
                              const bestSource = hubs
                                .filter((h) => h.id !== hub.id && h.status === 'ACTIVE')
                                .sort(
                                  (a, b) =>
                                    (b.availableBikes + b.availableMotorcycles) -
                                    (a.availableBikes + a.availableMotorcycles)
                                )[0];
                              onNavigateToDispatch({
                                sourceHubId: bestSource?.id,
                                targetHubId: hub.id,
                              });
                            }
                            return;
                          }
                          setDetailModalHubId(hub.id);
                        }}
                        className="hub-table__action_01 text-xs font-medium text-brand hover:underline"
                      >
                        {isOverloaded || isLow ? 'Điều phối' : 'Chi tiết'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 4: NHẬT KÝ CẢNH BÁO QUÁ TẢI & LỌC NHIỄU (UC9 Alert Queue) */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-sm font-semibold text-[#111827]">
              Log Cảnh báo Quá tải & Lọc Nhiễu Cảm biến (UC9)
            </h3>
          </div>
          <span className="text-xs font-mono text-[#6B7280]">
            {openAlerts.length} cảnh báo
          </span>
        </div>

        {alerts.length === 0 ? (
          <p className="text-xs text-[#9CA3AF] py-6 text-center">
            Chưa ghi nhận sự cố cảnh báo nào.
          </p>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {alerts.slice(0, 8).map((alert) => (
              <div
                key={alert.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${alert.status === 'RESOLVED' || alert.status === 'AUTO_MITIGATED'
                      ? 'bg-gray-400'
                      : alert.severity === 'CRITICAL'
                        ? 'bg-[#DC2626]'
                        : 'bg-amber-500'
                      }`}
                  ></span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#111827]">
                        {alert.message}
                      </span>
                      {alert.isSimulatedNoise && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-[#4B5563]">
                          Nhiễu phần cứng đã lọc
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#9CA3AF] mt-1">
                      <span className="font-mono">
                        {new Date(alert.timestamp).toLocaleTimeString()}
                      </span>
                      <span>·</span>
                      <span className="font-mono">Hub ID: {alert.hubId}</span>
                      <span>·</span>
                      <span className="font-mono-num">Chỉ số: {alert.metricValue}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <span
                    className={`text-[11px] font-mono px-2 py-0.5 rounded ${alert.status === 'OPEN'
                      ? 'bg-red-50 text-red-700 font-semibold'
                      : alert.status === 'RESOLVED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-gray-100 text-gray-600'
                      }`}
                  >
                    {alert.status}
                  </span>

                  {alert.status === 'OPEN' && (
                    <>
                      <button
                        onClick={() => handleMitigate(alert.id, 'RESOLVED')}
                        type="button"
                        className="text-xs font-medium text-brand hover:underline px-2 py-1"
                      >
                        Xử lý giảm tải →
                      </button>
                      <button
                        onClick={() => handleMitigate(alert.id, 'AUTO_MITIGATED')}
                        type="button"
                        className="text-xs font-medium text-[#6B7280] hover:text-[#111827] px-2 py-1"
                      >
                        Tự động cô lập
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {/* MODAL CHI TIẾT TRẠM */}
      {(() => {
        const modalHub = detailModalHubId ? hubs.find((h) => h.id === detailModalHubId) : null;
        if (!modalHub) return null;
        const modalOccupied = modalHub.availableBikes + modalHub.availableMotorcycles;
        const modalFreeSlots = Math.max(0, modalHub.totalSlots - modalOccupied);
        const modalAlerts = alerts.filter((a) => a.hubId === modalHub.id && a.status === 'OPEN');

        return (
          <div
            className="hub-detail-modal__overlay_01 fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
            data-component="HubDetailModal"
            onClick={() => setDetailModalHubId(null)}
          >
            <div
              className="hub-detail-modal__container_01 bg-white border border-[#E5E7EB] rounded-lg max-w-lg w-full p-6 shadow-xl flex flex-col gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hub-detail-modal__header_01 flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
                <div>
                  <span className="text-[11px] font-mono uppercase text-[#6B7280]">{modalHub.id}</span>
                  <h3 className="hub-detail-modal__title_01 text-base font-semibold text-[#111827]">
                    {modalHub.name}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">{modalHub.location.address}</p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng chi tiết trạm"
                  onClick={() => setDetailModalHubId(null)}
                  className="hub-detail-modal__close_01 p-1 rounded text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="hub-detail-modal__stats_01 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded border border-[#E5E7EB] bg-[#F9FAFB]">
                  <span className="text-[11px] text-[#6B7280]">Tỷ lệ lấp đầy</span>
                  <p className="font-mono font-mono-num font-semibold text-[#111827] mt-1">
                    {modalHub.capacityRate}%
                  </p>
                </div>
                <div className="p-3 rounded border border-[#E5E7EB] bg-[#F9FAFB]">
                  <span className="text-[11px] text-[#6B7280]">Tổng chỗ đỗ</span>
                  <p className="font-mono font-mono-num font-semibold text-[#111827] mt-1">
                    {modalHub.totalSlots}
                  </p>
                </div>
                <div className="p-3 rounded border border-[#E5E7EB] bg-[#F9FAFB]">
                  <span className="text-[11px] text-[#6B7280]">Chỗ trống</span>
                  <p className="font-mono font-mono-num font-semibold text-[#111827] mt-1">
                    {modalFreeSlots}
                  </p>
                </div>
                <div className="p-3 rounded border border-[#E5E7EB] bg-[#F9FAFB]">
                  <span className="text-[11px] text-[#6B7280]">Trụ sạc khả dụng</span>
                  <p className="font-mono font-mono-num font-semibold text-[#111827] mt-1">
                    {modalHub.availableChargingPorts}/{modalHub.totalChargingPorts}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-3 py-2.5 rounded border border-[#E5E7EB]">
                <span className="text-[#6B7280]">Phương tiện sẵn sàng</span>
                <span className="font-mono font-semibold text-[#111827]">
                  {modalHub.availableBikes} xe đạp · {modalHub.availableMotorcycles} xe máy
                </span>
              </div>

              {modalAlerts.length > 0 && (
                <div className="p-3 rounded border border-red-200 bg-red-50 text-xs text-red-800">
                  <span className="font-semibold block mb-1">
                    Cảnh báo đang mở ({modalAlerts.length}):
                  </span>
                  {modalAlerts.map((a) => (
                    <p key={a.id}>• {a.message}</p>
                  ))}
                </div>
              )}

              <div className="hub-detail-modal__footer_01 flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                {onNavigateToDispatch && (
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackTarget = hubs.find((h) => h.id !== modalHub.id && h.status === 'ACTIVE');
                      setDetailModalHubId(null);
                      onNavigateToDispatch({
                        sourceHubId: modalHub.id,
                        targetHubId: fallbackTarget?.id,
                      });
                    }}
                    className="hub-detail-modal__button_01 h-8 px-3 rounded border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
                  >
                    Đi tới Điều phối
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailModalHubId(null)}
                  className="hub-detail-modal__button_02 h-8 px-4 rounded bg-brand text-white text-xs font-medium hover:opacity-95"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default LiveNetworkPage;
