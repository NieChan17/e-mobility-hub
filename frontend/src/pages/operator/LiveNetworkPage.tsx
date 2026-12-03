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
} from 'lucide-react';

export const LiveNetworkPage: React.FC = () => {
  const { latestMetrics, latestAlert } = useMetricsSocket();
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [selectedHub, setSelectedHub] = useState('hub-metro');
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
        setMsg({
          text: 'Đã kích hoạt giả lập QUÁ TẢI THỰC TẾ (>85%). Hệ thống phát cảnh báo OVERLOAD_ALERT tức thời qua WebSocket.',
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
      await api.mitigateAlert(alertId, resolution);
      const state = await api.getState();
      if (state.hubs) setHubs(state.hubs);
      if (state.alerts) setAlerts(state.alerts);
      setMsg({
        text: resolution === 'RESOLVED'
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

  return (
    <div className="live-scada-page flex flex-col gap-8" data-component="LiveNetworkPage">
      {/* Thông báo tương tác */}
      {msg && (
        <div
          className={`p-4 rounded-md border text-xs flex items-center justify-between ${
            msg.type === 'warning'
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
              className={`w-1.5 h-1.5 rounded-full ${
                overloadedHubs.length > 0 ? 'bg-[#DC2626] animate-pulse' : 'bg-emerald-500'
              }`}
            ></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-3xl md:text-4xl font-semibold tracking-tight ${
                overloadedHubs.length > 0 ? 'text-[#DC2626]' : 'text-[#111827]'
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
              className={`w-1.5 h-1.5 rounded-full ${
                openAlerts.length > 0 ? 'bg-amber-500 animate-pulse' : 'bg-gray-300'
              }`}
            ></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-3xl md:text-4xl font-semibold tracking-tight ${
                openAlerts.length > 0 ? 'text-amber-600' : 'text-[#111827]'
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

      {/* SECTION 3: BẢNG GIÁM SÁT SCADA HUB PHẲNG (Live SCADA Hub Monitoring) */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
        {/* Section Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Giám sát phụ tải & dung lượng Hub
            </h2>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Cập nhật trực tiếp mỗi 5s qua WebSocket Stream · Ngưỡng an toàn [10%, 85%]
            </p>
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
                <th className="py-3 px-4 text-right w-24 font-mono">Sức chứa</th>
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
                          className={`font-medium ${
                            isOverloaded ? 'text-[#DC2626]' : isWarning ? 'text-amber-600' : 'text-[#4B5563]'
                          }`}
                        >
                          {hub.capacityRate}% lấp đầy
                        </span>
                        <span className="text-[#9CA3AF]">
                          {Math.round(hub.totalSlots * (1 - hub.capacityRate / 100))} trống
                        </span>
                      </div>
                      {/* Micro Progress Bar 4px */}
                      <div className="w-full h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            isOverloaded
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
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOverloaded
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
                        onClick={() => setSelectedHub(hub.id)}
                        className="text-xs font-medium text-brand hover:underline"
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
              Nhật ký Cảnh báo Quá tải & Lọc Nhiễu Cảm biến (UC9)
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Hệ thống tự động phân loại sự cố thật và tín hiệu nhiễu phần cứng
            </p>
          </div>
          <span className="text-xs font-mono text-[#6B7280]">
            {openAlerts.length} cảnh báo đang mở
          </span>
        </div>

        {alerts.length === 0 ? (
          <p className="text-xs text-[#9CA3AF] py-6 text-center">
            Hệ thống SCADA đang vận hành ổn định. Chưa ghi nhận sự cố cảnh báo nào.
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
                    className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                      alert.status === 'RESOLVED' || alert.status === 'AUTO_MITIGATED'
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
                    className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                      alert.status === 'OPEN'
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
    </div>
  );
};

export default LiveNetworkPage;
