import React, { useState, useEffect, useMemo } from 'react';
import { api, apiFetch, useMetricsSocket } from '../../services/api';
import {
  Truck,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  XCircle,
  Play,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { DispatchOrder, Hub, Vehicle } from '../../types/domain';

type DispatchItemStatus = 'RESERVED' | 'IN_TRANSIT' | 'ARRIVED' | 'FAILED';

interface DispatchItemRecord {
  vehicleId: string;
  plateNumber: string;
  type: string;
  status: DispatchItemStatus;
  failureReason?: string;
}

interface EnrichedDispatchOrder extends DispatchOrder {
  items: DispatchItemRecord[];
}

interface ValidationSummary {
  sourceHub: Hub;
  targetHub: Hub;
  vehicles: Vehicle[];
  remainingTargetCapacity: number;
}

interface StatusBanner {
  text: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

const ORDER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'CHỜ XUẤT PHÁT', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  IN_TRANSIT: { label: 'ĐANG VẬN CHUYỂN', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  COMPLETED: { label: 'HOÀN TẤT', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'ĐÃ HỦY', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const ITEM_STATUS_BADGE: Record<DispatchItemStatus, { label: string; cls: string }> = {
  RESERVED: { label: 'ĐÃ GIỮ CHỖ', cls: 'bg-amber-50 text-amber-700' },
  IN_TRANSIT: { label: 'ĐANG CHUYỂN', cls: 'bg-blue-50 text-blue-700' },
  ARRIVED: { label: 'ĐÃ ĐẾN ĐÍCH', cls: 'bg-emerald-50 text-emerald-700' },
  FAILED: { label: 'SỰ CỐ / HỦY', cls: 'bg-red-50 text-red-700' },
};

interface DispatchPageProps {
  initialPreset?: { sourceHubId?: string; targetHubId?: string } | null;
}

export const DispatchPage: React.FC<DispatchPageProps> = ({ initialPreset }) => {
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [orders, setOrders] = useState<EnrichedDispatchOrder[]>([]);
  const [reservedIncoming, setReservedIncoming] = useState<Record<string, number>>({});

  const [sourceHubId, setSourceHubId] = useState(initialPreset?.sourceHubId || 'hub-metro');
  const [targetHubId, setTargetHubId] = useState(initialPreset?.targetHubId || 'hub-ktxa');

  useEffect(() => {
    if (!initialPreset) return;
    if (initialPreset.sourceHubId) setSourceHubId(initialPreset.sourceHubId);
    if (initialPreset.targetHubId) setTargetHubId(initialPreset.targetHubId);
    setSelectedVehicleIds([]);
    setValidationSummary(null);
  }, [initialPreset]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);
  const [validationSummary, setValidationSummary] = useState<ValidationSummary | null>(null);
  const [failureReasonByItem, setFailureReasonByItem] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<StatusBanner | null>(null);
  const { latestMetrics } = useMetricsSocket();

  const loadData = async () => {
    try {
      const [state, dispatchRes] = await Promise.all([
        api.getState(),
        apiFetch<{ orders: EnrichedDispatchOrder[]; reservedIncomingByHub: Record<string, number> }>('/api/dispatch'),
      ]);
      setHubs(state.hubs || []);
      setVehicles(state.vehicles || []);
      setOrders([...(dispatchRes.orders || [])].reverse());
      setReservedIncoming(dispatchRes.reservedIncomingByHub || {});
    } catch (err: any) {
      setBanner({ text: `Không thể tải dữ liệu điều phối: ${err.message}`, type: 'error' });
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (latestMetrics?.hubs) {
      setHubs(latestMetrics.hubs);
    }
  }, [latestMetrics]);

  const hubNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    hubs.forEach((h) => {
      map[h.id] = h.name;
    });
    return map;
  }, [hubs]);

  const availableSourceVehicles = useMemo(
    () => vehicles.filter((v) => v.currentHubId === sourceHubId && v.status === 'AVAILABLE'),
    [vehicles, sourceHubId]
  );

  const handleSourceHubChange = (nextSourceId: string) => {
    setSourceHubId(nextSourceId);
    setSelectedVehicleIds([]);
    setValidationSummary(null);
    if (nextSourceId === targetHubId) {
      const fallback = hubs.find((h) => h.id !== nextSourceId);
      if (fallback) setTargetHubId(fallback.id);
    }
  };

  const handleTargetHubChange = (nextTargetId: string) => {
    setTargetHubId(nextTargetId);
    setValidationSummary(null);
  };

  const toggleVehicle = (vid: string) => {
    setValidationSummary(null);
    setSelectedVehicleIds((prev) =>
      prev.includes(vid) ? prev.filter((id) => id !== vid) : [...prev, vid]
    );
  };

  const toggleSelectAll = () => {
    setValidationSummary(null);
    if (selectedVehicleIds.length === availableSourceVehicles.length) {
      setSelectedVehicleIds([]);
    } else {
      setSelectedVehicleIds(availableSourceVehicles.map((v) => v.id));
    }
  };

  const handleValidateDispatch = async () => {
    if (selectedVehicleIds.length === 0) {
      setBanner({ text: 'Vui lòng chọn ít nhất 1 phương tiện để điều phối.', type: 'warning' });
      return;
    }
    setLoading(true);
    setBanner(null);
    try {
      const summary = await apiFetch<ValidationSummary>('/api/dispatch/validate', {
        method: 'POST',
        body: JSON.stringify({ sourceHubId, targetHubId, vehicleIds: selectedVehicleIds }),
      });
      setValidationSummary(summary);
    } catch (err: any) {
      setValidationSummary(null);
      setBanner({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCreateDispatch = async () => {
    setLoading(true);
    setBanner(null);
    try {
      await api.createDispatch(sourceHubId, targetHubId, selectedVehicleIds);
      setBanner({
        text: `Đã tạo lệnh điều phối ${selectedVehicleIds.length} xe từ ${hubNameMap[sourceHubId] || sourceHubId} sang ${hubNameMap[targetHubId] || targetHubId}.`,
        type: 'success',
      });
      setSelectedVehicleIds([]);
      setValidationSummary(null);
      await loadData();
    } catch (err: any) {
      setBanner({ text: `Lỗi tạo lệnh: ${err.message}`, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const runOrderAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    setLoading(true);
    setBanner(null);
    try {
      await fn();
      setBanner({ text: successMsg, type: 'success' });
      await loadData();
    } catch (err: any) {
      setBanner({ text: `Thao tác thất bại: ${err.message}`, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // KPI Metrics
  const activeOrdersCount = orders.filter((o) => o.status === 'PENDING' || o.status === 'IN_TRANSIT').length;
  const completedOrdersCount = orders.filter((o) => o.status === 'COMPLETED').length;
  const vehiclesInDispatch = vehicles.filter(
    (v) => v.status === 'RESERVED_FOR_DISPATCH' || v.status === 'IN_TRANSIT'
  ).length;
  const totalAvailableFleet = vehicles.filter((v) => v.status === 'AVAILABLE').length;

  const getTargetFreeCapacity = (hub: Hub) => {
    const occupied = hub.availableBikes + hub.availableMotorcycles;
    const incoming = reservedIncoming[hub.id] || 0;
    return Math.max(0, hub.totalSlots - occupied - incoming);
  };

  return (
    <div className="dispatch-page_01 flex flex-col gap-8" data-component="DispatchPage">
      {/* Header */}
      <header className="dispatch-page__header_01 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="dispatch-page__title_01 text-lg font-semibold text-[#111827] tracking-tight">
            Điều phối Đội xe Liên trạm (UC10)
          </h1>
          <p className="dispatch-page__subtitle_01 text-xs text-[#4B5563] mt-1">
            Cân bằng cung – cầu phương tiện, kiểm tra sức chứa Hub đích và giám sát từng xe trong quá trình luân chuyển
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="dispatch-page__refresh_01 h-8 px-3 text-xs font-medium border border-[#E5E7EB] bg-white rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] transition-colors inline-flex items-center gap-1.5 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới dữ liệu
        </button>
      </header>

      {/* Banner thông báo */}
      {banner && (
        <div
          className={`dispatch-page__banner_01 p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : banner.type === 'info'
              ? 'bg-blue-50 border-blue-200 text-blue-700'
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
            onClick={() => setBanner(null)}
            className="text-[11px] font-mono underline hover:opacity-80 ml-4"
          >
            Đóng
          </button>
        </div>
      )}

      {/* KPI Strip (SCADA Style) */}
      <section
        className="dispatch-kpi_01 grid grid-cols-2 md:grid-cols-4 gap-6 bg-white border border-[#E5E7EB] rounded-lg p-6"
        data-component="DispatchKpiStrip"
      >
        <div className="dispatch-kpi__item_01 flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">Lệnh đang xử lý</span>
          <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827] mt-2">
            {activeOrdersCount}
          </span>
          <span className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-1">PENDING / IN_TRANSIT</span>
        </div>

        <div className="dispatch-kpi__item_02 flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">Xe đang điều chuyển</span>
          <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-blue-600 mt-2">
            {vehiclesInDispatch}
          </span>
          <span className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-1">Đã khóa điều phối</span>
        </div>

        <div className="dispatch-kpi__item_03 flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">Xe sẵn sàng điều phối</span>
          <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-brand mt-2">
            {totalAvailableFleet}
          </span>
          <span className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-1">Toàn mạng lưới</span>
        </div>

        <div className="dispatch-kpi__item_04 flex flex-col">
          <span className="text-xs font-medium text-[#6B7280] tracking-wide">Lệnh đã hoàn tất</span>
          <span className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827] mt-2">
            {completedOrdersCount}
          </span>
          <span className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-1">COMPLETED</span>
        </div>
      </section>

      {/* Main 2-column Grid */}
      <div className="dispatch-layout_01 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Form tạo lệnh điều phối */}
        <section
          className="dispatch-form_01 bg-white border border-[#E5E7EB] rounded-lg p-6 lg:col-span-5 flex flex-col gap-5"
          data-component="DispatchForm"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="dispatch-form__title_01 text-sm font-semibold text-[#111827] flex items-center gap-2">
              <Truck className="w-4 h-4 text-brand" />
              Khởi tạo Lệnh Điều phối Mới
            </h2>
            <span className="text-[11px] font-mono text-[#6B7280]">LOCK + CAPACITY CHECK</span>
          </div>

          {/* Hub nguồn */}
          <div className="dispatch-form__field_01">
            <label htmlFor="dispatch-source-hub" className="block text-xs font-medium text-[#4B5563] mb-1.5">
              Hub xuất phát (Nguồn)
            </label>
            <select
              id="dispatch-source-hub"
              name="sourceHubId"
              value={sourceHubId}
              onChange={(e) => handleSourceHubChange(e.target.value)}
              className="dispatch-form__select_01 w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs text-[#111827] focus:border-brand"
            >
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name} — {hub.availableBikes + hub.availableMotorcycles} xe ({hub.capacityRate}%)
                </option>
              ))}
            </select>
          </div>

          {/* Hub đích */}
          <div className="dispatch-form__field_02">
            <label htmlFor="dispatch-target-hub" className="block text-xs font-medium text-[#4B5563] mb-1.5">
              Hub tiếp nhận (Đích)
            </label>
            <select
              id="dispatch-target-hub"
              name="targetHubId"
              value={targetHubId}
              onChange={(e) => handleTargetHubChange(e.target.value)}
              className="dispatch-form__select_02 w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs text-[#111827] focus:border-brand"
            >
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.id} disabled={hub.id === sourceHubId}>
                  {hub.name} — Còn {getTargetFreeCapacity(hub)}/{hub.totalSlots} chỗ trống
                </option>
              ))}
            </select>
          </div>

          {/* Danh sách xe khả dụng tại Hub nguồn */}
          <div className="dispatch-form__vehicles_01">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#4B5563]">
                Chọn xe khả dụng tại nguồn ({selectedVehicleIds.length}/{availableSourceVehicles.length})
              </span>
              {availableSourceVehicles.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-[11px] font-medium text-brand hover:underline"
                >
                  {selectedVehicleIds.length === availableSourceVehicles.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                </button>
              )}
            </div>

            {availableSourceVehicles.length === 0 ? (
              <div className="p-4 border border-[#E5E7EB] rounded bg-[#FAFAFA] text-xs text-[#6B7280] text-center">
                Không có xe nào ở trạng thái AVAILABLE tại Hub nguồn này.
              </div>
            ) : (
              <div className="border border-[#E5E7EB] rounded divide-y divide-[#E5E7EB] max-h-56 overflow-y-auto">
                {availableSourceVehicles.map((v) => {
                  const checked = selectedVehicleIds.includes(v.id);
                  return (
                    <label
                      key={v.id}
                      className={`dispatch-form__vehicle-row_01 flex items-center justify-between px-3 py-2.5 cursor-pointer text-xs transition-colors ${
                        checked ? 'bg-brand-subtle' : 'hover:bg-[#FAFAFA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleVehicle(v.id)}
                          className="accent-[#0F5B39] w-3.5 h-3.5"
                        />
                        <div>
                          <div className="font-mono font-semibold text-[#111827]">{v.plateNumber}</div>
                          <div className="text-[11px] text-[#6B7280] font-mono">
                            {v.id} · {v.type === 'ELECTRIC_BICYCLE' ? 'Xe đạp điện' : 'Xe máy điện'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono font-mono-num">
                        <span className={`font-semibold ${v.batteryLevel < 20 ? 'text-[#DC2626]' : 'text-emerald-600'}`}>
                          {v.batteryLevel}%
                        </span>
                        <div className="text-[11px] text-[#6B7280]">~{v.estimatedRangeKm} km</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Hộp tóm tắt & xác nhận (theo Sequence_UC10_after) */}
          {validationSummary ? (
            <div className="dispatch-form__summary_01 p-4 border border-brand-border bg-brand-subtle rounded-lg space-y-3">
              <div className="text-xs font-semibold text-brand">Tóm tắt Lệnh Điều phối (Đã đạt kiểm tra)</div>
              <div className="text-xs text-[#111827] space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#4B5563]">Tuyến điều chuyển:</span>
                  <span className="font-medium">
                    {validationSummary.sourceHub.name} → {validationSummary.targetHub.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5563]">Số lượng xe:</span>
                  <span className="font-mono font-mono-num font-semibold">{validationSummary.vehicles.length} xe</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5563]">Chỗ trống còn lại tại đích:</span>
                  <span className="font-mono font-mono-num font-semibold">
                    {validationSummary.remainingTargetCapacity} slot
                  </span>
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setValidationSummary(null)}
                  className="dispatch-form__btn_01 h-8 px-3 text-xs font-medium border border-[#E5E7EB] bg-white rounded text-[#4B5563] hover:text-[#111827] transition-colors"
                >
                  Quay lại sửa
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleConfirmCreateDispatch}
                  className="dispatch-form__btn_02 flex-1 h-8 px-4 bg-brand text-white hover:bg-brand-hover disabled:opacity-50 rounded text-xs font-medium transition-colors"
                >
                  Xác nhận Tạo Lệnh
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={loading || selectedVehicleIds.length === 0}
              onClick={handleValidateDispatch}
              className="dispatch-form__submit_01 h-9 px-4 bg-brand text-white hover:bg-brand-hover disabled:opacity-50 rounded text-xs font-medium transition-colors w-full"
            >
              Kiểm tra Điều kiện & Xem Tóm tắt
            </button>
          )}
        </section>

        {/* Cột phải: Danh sách & Theo dõi lệnh điều phối */}
        <section
          className="dispatch-orders_01 bg-white border border-[#E5E7EB] rounded-lg p-6 lg:col-span-7 flex flex-col gap-4"
          data-component="DispatchOrderList"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="dispatch-orders__title_01 text-sm font-semibold text-[#111827]">
              Danh sách & Trạng thái Lệnh Điều phối
            </h2>
            <span className="text-[11px] font-mono font-mono-num text-[#6B7280]">{orders.length} lệnh</span>
          </div>

          {orders.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B7280] border border-dashed border-[#E5E7EB] rounded-lg">
              Chưa có lệnh điều phối nào được khởi tạo. Chọn xe ở bảng bên trái để bắt đầu.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => {
                const badge = ORDER_STATUS_BADGE[ord.status] || ORDER_STATUS_BADGE.PENDING;
                return (
                  <article
                    key={ord.id}
                    className="dispatch-orders__card_01 border border-[#E5E7EB] rounded-lg p-4 space-y-3"
                  >
                    {/* Header của 1 lệnh */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                          <span>{hubNameMap[ord.sourceHubId] || ord.sourceHubId}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#6B7280]" />
                          <span>{hubNameMap[ord.targetHubId] || ord.targetHubId}</span>
                        </div>
                        <div className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-0.5">
                          {ord.id} · Tạo lúc {new Date(ord.createdAt).toLocaleTimeString()}
                          {ord.completedAt && ` · Xong lúc ${new Date(ord.completedAt).toLocaleTimeString()}`}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold border rounded ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    {/* Danh sách từng xe (DispatchItem) */}
                    <div className="border border-[#E5E7EB] rounded divide-y divide-[#E5E7EB] bg-[#FAFAFA]">
                      {ord.items.map((item) => {
                        const itemBadge = ITEM_STATUS_BADGE[item.status];
                        const key = `${ord.id}_${item.vehicleId}`;
                        return (
                          <div
                            key={item.vehicleId}
                            className="dispatch-orders__item_01 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-[#111827]">{item.plateNumber}</span>
                              <span className="font-mono text-[11px] text-[#6B7280]">({item.vehicleId})</span>
                              <span className={`px-1.5 py-0.5 text-[10px] font-mono font-medium rounded ${itemBadge.cls}`}>
                                {itemBadge.label}
                              </span>
                            </div>

                            {ord.status === 'IN_TRANSIT' && item.status === 'IN_TRANSIT' && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Lý do nếu lỗi..."
                                  value={failureReasonByItem[key] || ''}
                                  onChange={(e) =>
                                    setFailureReasonByItem((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  className="h-7 px-2 w-32 text-[11px] bg-white border border-[#E5E7EB] rounded"
                                />
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() =>
                                    runOrderAction(
                                      () =>
                                        apiFetch(`/api/dispatch/${ord.id}/vehicles/${item.vehicleId}/arrive`, {
                                          method: 'PATCH',
                                        }),
                                      `Đã xác nhận xe ${item.plateNumber} đến Hub đích.`
                                    )
                                  }
                                  className="h-7 px-2.5 bg-brand text-white hover:bg-brand-hover rounded text-[11px] font-medium transition-colors"
                                >
                                  Đã đến
                                </button>
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() =>
                                    runOrderAction(
                                      () =>
                                        apiFetch(`/api/dispatch/${ord.id}/vehicles/${item.vehicleId}/fail`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({
                                            reason: failureReasonByItem[key] || 'Sự cố kỹ thuật trên đường điều phối',
                                          }),
                                        }),
                                      `Đã ghi nhận sự cố xe ${item.plateNumber} và chuyển sang MAINTENANCE.`
                                    )
                                  }
                                  className="h-7 px-2.5 border border-red-200 bg-red-50 text-[#DC2626] hover:bg-red-100 rounded text-[11px] font-medium transition-colors inline-flex items-center gap-1"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  Sự cố
                                </button>
                              </div>
                            )}

                            {item.failureReason && (
                              <span className="text-[11px] text-[#DC2626]">{item.failureReason}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Action buttons ở cấp độ Lệnh */}
                    {(ord.status === 'PENDING' || ord.status === 'IN_TRANSIT') && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {ord.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() =>
                                runOrderAction(
                                  () =>
                                    apiFetch(`/api/dispatch/${ord.id}/cancel`, {
                                      method: 'POST',
                                    }),
                                  `Đã hủy lệnh ${ord.id} và hoàn trả tài nguyên.`
                                )
                              }
                              className="dispatch-orders__btn-cancel_01 h-8 px-3 text-xs font-medium border border-[#E5E7EB] rounded text-[#DC2626] hover:bg-red-50 transition-colors inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Hủy lệnh
                            </button>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() =>
                                runOrderAction(
                                  () =>
                                    apiFetch(`/api/dispatch/${ord.id}/depart`, {
                                      method: 'PATCH',
                                    }),
                                  `Lệnh ${ord.id} đã xuất phát (IN_TRANSIT).`
                                )
                              }
                              className="dispatch-orders__btn-depart_01 h-8 px-3 text-xs font-medium border border-[#E5E7EB] rounded text-[#111827] hover:bg-[#FAFAFA] transition-colors inline-flex items-center gap-1"
                            >
                              <Play className="w-3.5 h-3.5 text-blue-600" />
                              Xác nhận rời trạm
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            runOrderAction(
                              () => api.completeDispatch(ord.id),
                              `Đã hoàn tất toàn bộ lệnh ${ord.id}, xe đã sẵn sàng tại Hub đích.`
                            )
                          }
                          className="dispatch-orders__btn-complete_01 h-8 px-4 bg-brand text-white hover:bg-brand-hover rounded text-xs font-medium transition-colors"
                        >
                          Hoàn tất toàn bộ
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default DispatchPage;
