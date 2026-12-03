import React, { useState, useEffect, useMemo } from 'react';
import { api, useMetricsSocket } from '../../services/api';
import {
  BatteryCharging,
  AlertTriangle,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  GripVertical,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { Hub, Vehicle } from '../../types/domain';

interface ChargingScheduleItem {
  vehicleId: string;
  plateNumber: string;
  type: string;
  batteryLevel: number;
  currentStatus: string;
  priorityRank: number;
  isCriticalBattery: boolean;
  allocatedPowerKw: number;
  recommendedState: 'CHARGING' | 'STANDBY';
}

interface AffectedBooking {
  id: string;
  studentId: string;
  hubId: string;
  startTime: string;
  durationMin: number;
  requiredPowerKw: number;
  status: string;
}

interface PreviewResponse {
  hubId: string;
  hubName: string;
  availableChargingPorts: number;
  totalChargingPorts: number;
  prioritizedVehicles: Vehicle[];
  scheduleItems: ChargingScheduleItem[];
  affectedBookings: AffectedBooking[];
}

interface StatusBanner {
  text: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

export const SmartChargingPage: React.FC = () => {
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [hubId, setHubId] = useState('hub-ktxa');
  const [scheduleItems, setScheduleItems] = useState<ChargingScheduleItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [affectedBookings, setAffectedBookings] = useState<AffectedBooking[]>([]);
  const [availablePorts, setAvailablePorts] = useState(0);
  const [totalPorts, setTotalPorts] = useState(0);
  const [chargingNow, setChargingNow] = useState<Vehicle[]>([]);

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [simulateHwError, setSimulateHwError] = useState(false);
  const [showOverrideConfirm, setShowOverrideConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<StatusBanner | null>(null);
  const { latestMetrics } = useMetricsSocket();

  const loadData = async (targetHubId = hubId) => {
    try {
      const [state, preview] = await Promise.all([
        api.getState(),
        api.previewSmartCharging(targetHubId) as Promise<PreviewResponse>,
      ]);
      const allHubs: Hub[] = state.hubs || [];
      const allVehicles: Vehicle[] = state.vehicles || [];
      setHubs(allHubs);
      setChargingNow(allVehicles.filter((v) => v.currentHubId === targetHubId && v.status === 'CHARGING'));

      const items = preview.scheduleItems || [];
      setScheduleItems(items);
      setAffectedBookings(preview.affectedBookings || []);
      setAvailablePorts(preview.availableChargingPorts ?? 0);
      setTotalPorts(preview.totalChargingPorts ?? 0);

      // Mặc định chọn các xe chưa CHARGING
      setSelectedIds(items.filter((i) => i.currentStatus !== 'CHARGING').map((i) => i.vehicleId));
      setShowOverrideConfirm(false);
    } catch (err: any) {
      setBanner({ text: `Không thể tải lịch sạc: ${err.message}`, type: 'error' });
    }
  };

  useEffect(() => {
    loadData(hubId);
  }, [hubId]);

  useEffect(() => {
    if (latestMetrics?.hubs) {
      setHubs(latestMetrics.hubs);
      const currentHub = latestMetrics.hubs.find((h) => h.id === hubId);
      if (currentHub) {
        setAvailablePorts(currentHub.availableChargingPorts);
        setTotalPorts(currentHub.totalChargingPorts);
      }
    }
  }, [latestMetrics, hubId]);

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= scheduleItems.length || fromIdx === toIdx) return;
    setScheduleItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next.map((item, idx) => ({ ...item, priorityRank: idx + 1 }));
    });
  };

  const toggleSelectVehicle = (vid: string) => {
    setSelectedIds((prev) => (prev.includes(vid) ? prev.filter((id) => id !== vid) : [...prev, vid]));
  };

  const orderedSelectedIds = useMemo(
    () => scheduleItems.filter((item) => selectedIds.includes(item.vehicleId)).map((item) => item.vehicleId),
    [scheduleItems, selectedIds]
  );

  const executeApply = async (confirmOverrideUC7: boolean) => {
    if (orderedSelectedIds.length === 0) {
      setBanner({ text: 'Vui lòng chọn ít nhất 1 phương tiện trong hàng đợi.', type: 'warning' });
      return;
    }

    setLoading(true);
    setBanner(null);
    try {
      const response = await fetch('/api/smart-charging/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hubId,
          vehicleIds: orderedSelectedIds,
          confirmOverrideUC7,
          simulateHardwareError: simulateHwError,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && data.conflictRequired) {
          setShowOverrideConfirm(true);
          if (Array.isArray(data.affectedBookings)) {
            setAffectedBookings(data.affectedBookings);
          }
          setBanner({ text: data.error || 'Phát hiện xung đột lịch sạc UC7.', type: 'warning' });
          return;
        }
        throw new Error(data.error || `HTTP error! status: ${response.status}`);
      }

      setShowOverrideConfirm(false);
      setBanner({
        text: data.message || `Đã áp dụng lịch sạc ưu tiên cho ${orderedSelectedIds.length} xe.`,
        type: 'success',
      });
      await loadData(hubId);
    } catch (err: any) {
      setBanner({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleApplyClick = () => {
    if (affectedBookings.length > 0 && !showOverrideConfirm) {
      setShowOverrideConfirm(true);
      return;
    }
    executeApply(true);
  };

  const usedPorts = Math.max(0, totalPorts - availablePorts);
  const portUsagePct = totalPorts > 0 ? Math.round((usedPorts / totalPorts) * 100) : 0;
  const portBarColor =
    portUsagePct > 85 ? 'bg-[#DC2626]' : portUsagePct >= 70 ? 'bg-amber-500' : 'bg-brand';

  const criticalCount = scheduleItems.filter((i) => i.isCriticalBattery).length;

  return (
    <div className="smart-charging-page_01 flex flex-col gap-8" data-component="SmartChargingPage">
      {/* Header */}
      <header className="smart-charging__header_01 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="smart-charging__title_01 text-lg font-semibold text-[#111827] tracking-tight">
            Lập lịch Sạc Thông minh & Giải quyết Xung đột (UC12)
          </h1>
          <p className="smart-charging__subtitle_01 text-xs text-[#4B5563] mt-1">
            Ưu tiên xe pin nguy cấp (&lt; 20%), cho phép sắp xếp lại hàng đợi và đối chiếu suất sạc sinh viên (UC7)
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData(hubId)}
          disabled={loading}
          className="smart-charging__refresh_01 h-8 px-3 text-xs font-medium border border-[#E5E7EB] bg-white rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] transition-colors inline-flex items-center gap-1.5 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </header>

      {/* Banner */}
      {banner && (
        <div
          className={`smart-charging__banner_01 p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : 'bg-brand-subtle border-brand-border text-brand'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' || banner.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-mono underline hover:opacity-80 ml-4"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Toolbar & KPI Hạ tầng cổng sạc */}
      <section
        className="charging-toolbar_01 bg-white border border-[#E5E7EB] rounded-lg p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        data-component="ChargingToolbar"
      >
        <div className="lg:col-span-4">
          <label htmlFor="smart-charging-hub" className="block text-xs font-medium text-[#6B7280] mb-1.5">
            Chọn Hub quản lý sạc
          </label>
          <select
            id="smart-charging-hub"
            name="hubId"
            value={hubId}
            onChange={(e) => setHubId(e.target.value)}
            className="charging-toolbar__select_01 w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs font-medium text-[#111827] focus:border-brand"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.availableChargingPorts}/{h.totalChargingPorts} cổng trống)
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#6B7280] font-medium">Phụ tải cổng sạc Hub</span>
            <span className="font-mono font-mono-num font-semibold text-[#111827]">
              {availablePorts}/{totalPorts} cổng trống ({portUsagePct}% đang dùng)
            </span>
          </div>
          <div className="w-full h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
            <div className={`h-full ${portBarColor} transition-all duration-300`} style={{ width: `${portUsagePct}%` }} />
          </div>
          <div className="text-[11px] font-mono font-mono-num text-[#6B7280]">
            Pin nguy cấp (&lt; 20%): <strong className="text-[#DC2626]">{criticalCount} xe</strong> · Đang sạc:{' '}
            <strong className="text-brand">{chargingNow.length} xe</strong>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center justify-end gap-3">
          <label className="charging-toolbar__toggle_01 flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer select-none border border-[#E5E7EB] rounded px-3 h-8 bg-[#FAFAFA]">
            <input
              type="checkbox"
              checked={simulateHwError}
              onChange={(e) => setSimulateHwError(e.target.checked)}
              className="accent-[#DC2626]"
            />
            <WifiOff className="w-3.5 h-3.5 text-[#DC2626]" />
            <span>Giả lập lỗi IoT</span>
          </label>

          <button
            type="button"
            onClick={handleApplyClick}
            disabled={loading || orderedSelectedIds.length === 0}
            className="charging-toolbar__apply_01 h-8 px-4 bg-brand text-white hover:bg-brand-hover disabled:opacity-50 rounded text-xs font-medium transition-colors"
          >
            Áp dụng Lịch sạc ({orderedSelectedIds.length})
          </button>
        </div>
      </section>

      {/* Main 2-column Grid */}
      <div className="charging-layout_01 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Hàng đợi ưu tiên & kéo thả thứ tự */}
        <section
          className="charging-queue_01 bg-white border border-[#E5E7EB] rounded-lg p-6 lg:col-span-7 flex flex-col gap-5"
          data-component="ChargingPriorityQueue"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="charging-queue__title_01 text-sm font-semibold text-[#111827] flex items-center gap-2">
              <BatteryCharging className="w-4 h-4 text-brand" />
              Hàng đợi Xe Cần Sạc (Kéo thả hoặc ↑↓ để đổi ưu tiên)
            </h2>
            <span className="text-[11px] font-mono font-mono-num text-[#6B7280]">{scheduleItems.length} xe</span>
          </div>

          {scheduleItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#E5E7EB] rounded-lg">
              Hiện không có xe nào cần ưu tiên sạc (&lt; 80% pin) tại Hub này.
            </div>
          ) : (
            <div className="border border-[#E5E7EB] rounded-lg divide-y divide-[#E5E7EB]">
              {scheduleItems.map((item, idx) => {
                const isSelected = selectedIds.includes(item.vehicleId);
                const selectedOrder = orderedSelectedIds.indexOf(item.vehicleId);
                const willChargeNow =
                  item.currentStatus === 'CHARGING' || (selectedOrder !== -1 && selectedOrder < availablePorts);

                return (
                  <div
                    key={item.vehicleId}
                    draggable
                    onDragStart={() => setDraggedIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedIndex !== null) {
                        moveItem(draggedIndex, idx);
                        setDraggedIndex(null);
                      }
                    }}
                    className={`charging-queue__row_01 p-3.5 flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-white' : 'bg-[#FAFAFA] opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-4 h-4 text-[#9CA3AF] cursor-grab flex-shrink-0" />
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={item.currentStatus === 'CHARGING'}
                        onChange={() => toggleSelectVehicle(item.vehicleId)}
                        className="accent-[#0F5B39] w-3.5 h-3.5 flex-shrink-0"
                      />
                      <span className="w-6 h-6 rounded bg-[#F3F4F6] text-[#111827] font-mono font-mono-num text-[11px] font-semibold flex items-center justify-center flex-shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-[#111827]">{item.plateNumber}</span>
                          <span className="font-mono text-[11px] text-[#6B7280]">({item.vehicleId})</span>
                          {item.isCriticalBattery ? (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium bg-red-50 text-red-700 rounded">
                              Pin nguy cấp
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 text-amber-700 rounded">
                              Cần sạc
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B7280] font-mono mt-0.5">
                          {item.type === 'ELECTRIC_BICYCLE' ? 'Xe đạp điện' : 'Xe máy điện'} · {item.allocatedPowerKw} kW
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="text-right font-mono font-mono-num">
                        <div
                          className={`text-xs font-semibold ${
                            item.isCriticalBattery ? 'text-[#DC2626]' : 'text-amber-600'
                          }`}
                        >
                          {item.batteryLevel}%
                        </div>
                        <div className="text-[10px] text-[#6B7280]">
                          {item.currentStatus === 'CHARGING'
                            ? 'ĐANG SẠC'
                            : isSelected
                            ? willChargeNow
                              ? 'CẤP DÒNG'
                              : 'CHỜ STANDBY'
                            : 'BỎ QUA'}
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx - 1)}
                          disabled={idx === 0}
                          className="p-0.5 text-[#6B7280] hover:text-[#111827] disabled:opacity-30"
                          title="Tăng ưu tiên"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx + 1)}
                          disabled={idx === scheduleItems.length - 1}
                          className="p-0.5 text-[#6B7280] hover:text-[#111827] disabled:opacity-30"
                          title="Giảm ưu tiên"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Xe đang sạc hiện tại */}
          <div className="charging-queue__active_01 pt-2 border-t border-[#E5E7EB]">
            <div className="text-xs font-medium text-[#4B5563] mb-2">
              Phương tiện đang ở trạng thái CHARGING tại Hub ({chargingNow.length})
            </div>
            {chargingNow.length === 0 ? (
              <p className="text-[11px] text-[#6B7280]">Chưa có xe nào đang cắm sạc.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {chargingNow.map((v) => (
                  <span
                    key={v.id}
                    className="px-2.5 py-1 rounded border border-brand-border bg-brand-subtle text-brand font-mono font-mono-num text-[11px] font-medium"
                  >
                    {v.plateNumber} · {v.batteryLevel}%
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Cột phải: Xung đột UC7 & Xác nhận ghi đè */}
        <section
          className="charging-conflicts_01 bg-white border border-[#E5E7EB] rounded-lg p-6 lg:col-span-5 flex flex-col gap-4"
          data-component="ChargingConflictsPanel"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="charging-conflicts__title_01 text-sm font-semibold text-[#111827] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Đối chiếu Suất sạc Sinh viên (UC7)
            </h2>
            <span className="text-[11px] font-mono font-mono-num text-[#6B7280]">
              {affectedBookings.length} đơn CONFIRMED
            </span>
          </div>

          {showOverrideConfirm && affectedBookings.length > 0 && (
            <div className="charging-conflicts__confirm_01 p-4 rounded-lg border border-amber-300 bg-amber-50 space-y-3">
              <div className="text-xs font-semibold text-amber-900">
                Xác nhận điều chỉnh lịch sạc sinh viên (UC7)
              </div>
              <p className="text-xs text-amber-800">
                Áp dụng lịch sạc ưu tiên sẽ điều phối lại cổng sạc hoặc dời giờ cho{' '}
                <strong className="font-mono">{affectedBookings.length}</strong> đơn đã xác nhận bên dưới và gửi
                thông báo cho sinh viên.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowOverrideConfirm(false)}
                  className="h-8 px-3 text-xs font-medium border border-[#E5E7EB] bg-white rounded text-[#4B5563] hover:text-[#111827] transition-colors"
                >
                  Quay lại chỉnh sửa
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => executeApply(true)}
                  className="flex-1 h-8 px-3 bg-brand text-white hover:bg-brand-hover rounded text-xs font-medium transition-colors"
                >
                  Xác nhận áp dụng & Thông báo SV
                </button>
              </div>
            </div>
          )}

          {affectedBookings.length === 0 ? (
            <div className="p-4 rounded-lg border border-brand-border bg-brand-subtle text-brand text-xs">
              Không có xung đột với lịch đăng ký sạc trước của sinh viên (UC7). Hạ tầng trụ sạc đáp ứng đủ công suất.
            </div>
          ) : (
            <div className="space-y-3">
              {affectedBookings.map((b) => (
                <div
                  key={b.id}
                  className="charging-conflicts__card_01 p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[#111827]">{b.id}</span>
                    <span className="font-mono font-mono-num text-[11px] font-medium text-amber-700">
                      {b.requiredPowerKw} kW · {b.durationMin} phút
                    </span>
                  </div>
                  <div className="text-[11px] text-[#4B5563] font-mono">
                    Sinh viên: {b.studentId} · Bắt đầu: {new Date(b.startTime).toLocaleTimeString()}
                  </div>
                  <p className="text-[11px] text-[#DC2626] font-medium pt-0.5">
                    Cần điều chỉnh cổng hoặc dời khung giờ nếu ưu tiên xe cứu trợ pin &lt; 20%.
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default SmartChargingPage;
