import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, apiFetch } from '../../services/api';
import { Hub, Student, Vehicle } from '../../types/domain';
import {
  AlertOctagon,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  Clock,
  RefreshCw,
  Trash2,
  Wrench,
} from 'lucide-react';

interface SlotRecord {
  id: string;
  hubId: string;
  slotNumber: string;
  status: string;
  hasChargingPort: boolean;
}

interface ChargingSlotSuggestion {
  startTime: string;
  endTime: string;
  portId: string;
  recommendedPowerKw: number;
}

interface NearestChargingHubSuggestion {
  hubId: string;
  name: string;
  distanceKm: number;
  availableChargingPorts: number;
  totalChargingPorts: number;
}

interface EnrichedChargingBooking {
  id: string;
  studentId: string;
  hubId: string;
  portId?: string;
  startTime: string;
  durationMin: number;
  requiredPowerKw: number;
  status: 'PENDING' | 'CONFIRMED' | 'CHARGING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  hubName?: string;
}

interface EnrichedIncident {
  id: string;
  reporterId: string;
  hubId: string;
  hubName: string;
  vehicleId?: string;
  vehiclePlate?: string;
  portId?: string;
  issueType: string;
  severity: string;
  description: string;
  reportedAt: string;
  resolvedAt?: string;
  workflowStatus: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  hardwareLocked: boolean;
  technicianName?: string;
  fixPlan?: string;
  affectedStudentsNotified: string[];
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

const SEVERITY_BADGE: Record<string, string> = {
  CRITICAL: 'bg-red-50 text-red-700 border-red-200',
  WARNING: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-blue-50 text-blue-700 border-blue-200',
};

const WORKFLOW_BADGE: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'MỚI TIẾP NHẬN', cls: 'bg-red-50 text-red-700 border-red-200' },
  IN_PROGRESS: { label: 'ĐANG XỬ LÝ', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  RESOLVED: { label: 'ĐÃ KHẮC PHỤC', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

interface ChargingIncidentProps {
  currentStudentId?: string;
}

export const ChargingIncident: React.FC<ChargingIncidentProps> = ({ currentStudentId = 'student-01' }) => {
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [slots, setSlots] = useState<SlotRecord[]>([]);
  const [bookings, setBookings] = useState<EnrichedChargingBooking[]>([]);
  const [incidents, setIncidents] = useState<EnrichedIncident[]>([]);

  const [studentId, setStudentId] = useState(currentStudentId);

  useEffect(() => {
    if (currentStudentId) {
      setStudentId(currentStudentId);
    }
  }, [currentStudentId]);

  // UC7 state
  const [chargeHubId, setChargeHubId] = useState('hub-metro');
  const [startTimeLocal, setStartTimeLocal] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 10 * 60 * 1000))
  );
  const [durationMin, setDurationMin] = useState(60);
  const [powerKw, setPowerKw] = useState(3.3);
  const [simulateOverload, setSimulateOverload] = useState(false);
  const [chargingSuggestions, setChargingSuggestions] = useState<{
    slots?: ChargingSlotSuggestion[];
    hubs?: NearestChargingHubSuggestion[];
  } | null>(null);

  // UC11 state
  const [incHubId, setIncHubId] = useState('hub-metro');
  const [incVehicleId, setIncVehicleId] = useState('');
  const [incPortId, setIncPortId] = useState('');
  const [issueType, setIssueType] = useState('CHARGING_PORT_ERROR');
  const [severity, setSeverity] = useState('WARNING');
  const [desc, setDesc] = useState('');

  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [state, bookingList, incidentList] = await Promise.all([
        api.getState(),
        apiFetch<EnrichedChargingBooking[]>('/api/charging-bookings'),
        apiFetch<EnrichedIncident[]>('/api/incidents'),
      ]);
      setHubs(state.hubs || []);
      setStudents(state.students || []);
      setVehicles(state.vehicles || []);
      setSlots(state.slots || []);
      setBookings(bookingList || []);
      setIncidents(incidentList || []);
    } catch (err: any) {
      setBanner({ type: 'error', text: `Không tải được dữ liệu: ${err.message}` });
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const hubVehicles = useMemo(
    () => vehicles.filter((v) => v.currentHubId === incHubId),
    [vehicles, incHubId]
  );

  const hubSlots = useMemo(
    () => slots.filter((s) => s.hubId === incHubId),
    [slots, incHubId]
  );

  const selectedChargeHub = useMemo(
    () => hubs.find((h) => h.id === chargeHubId),
    [hubs, chargeHubId]
  );

  // UC7: Đặt suất sạc cá nhân
  const handleBookCharging = async () => {
    setBusy(true);
    setBanner(null);
    setChargingSuggestions(null);
    try {
      const isoStart = new Date(startTimeLocal).toISOString();
      const response = await fetch('/api/charging-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          hubId: chargeHubId,
          startTime: isoStart,
          durationMin,
          requiredPowerKw: powerKw,
          simulateOverload,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setChargingSuggestions({
          slots: data.suggestedSlots,
          hubs: data.nearestHubs,
        });
        setBanner({
          type: 'warning',
          text: data.error || `Không thể đăng ký suất sạc (HTTP ${response.status})`,
        });
        return;
      }

      setSimulateOverload(false);
      setBanner({
        type: 'success',
        text: `Đăng ký sạc thành công tại ${data.hubName || chargeHubId} (Cổng ${
          data.portId
        }, ước tính ${Number(data.estimatedCostVnd || 0).toLocaleString('vi-VN')} đ).`,
      });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: `Lỗi kết nối: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/charging-bookings/${bookingId}/cancel`, {
        method: 'POST',
      });
      setBanner({ type: 'success', text: res.message || 'Đã hủy lịch sạc thành công.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  // UC11: Gửi báo cáo sự cố
  const handleReportIncident = async () => {
    if (!desc.trim()) {
      setBanner({ type: 'warning', text: 'Vui lòng nhập mô tả chi tiết sự cố trước khi gửi.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const created = await api.reportIncident({
        reporterId: studentId,
        hubId: incHubId,
        vehicleId: incVehicleId || undefined,
        portId: incPortId || undefined,
        issueType,
        severity,
        desc: desc.trim(),
      });
      const affectedCount = created.affectedStudentsNotified?.length || 0;
      setBanner({
        type: 'success',
        text: `Đã tiếp nhận sự cố ${created.id}. ${
          created.hardwareLocked ? 'Thiết bị đã tự động khóa -> MAINTENANCE. ' : ''
        }${affectedCount > 0 ? `Đã cảnh báo ${affectedCount} sinh viên bị ảnh hưởng.` : ''}`,
      });
      setDesc('');
      setIncVehicleId('');
      setIncPortId('');
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: `Lỗi gửi báo cáo: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="charging-incident_01 flex flex-col gap-6" data-component="ChargingIncident">
      {/* Header & Student Selector */}
      <header className="charging-incident__header_01 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#111827] tracking-tight">
            Đăng ký Lịch sạc Cá nhân &amp; Báo cáo Sự cố
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            UC7 (Đặt suất sạc &amp; kiểm tra công suất) · UC11 (Báo hỏng xe / lỗi trụ sạc &amp; khóa bảo trì)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#6B7280]">Tài khoản Sinh viên:</span>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="h-8 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white font-medium text-[#111827]"
          >
            {students.length > 0 ? (
              students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.studentCode})
                </option>
              ))
            ) : (
              <option value="student-01">student-01</option>
            )}
          </select>
        </div>
      </header>

      {/* Banner thông báo */}
      {banner && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="font-mono text-[11px] underline ml-4">
            Đóng
          </button>
        </div>
      )}

      {/* Gợi ý khung giờ & Hub thay thế khi UC7 gặp 409 Quá tải */}
      {chargingSuggestions && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
          <div className="text-xs font-semibold text-amber-900">
            Đề xuất Khung giờ &amp; Trạm sạc Thay thế (Ngoại lệ 4a — UC7):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {chargingSuggestions.slots && chargingSuggestions.slots.length > 0 && (
              <div>
                <span className="text-[11px] font-medium text-amber-800 block mb-1.5">
                  Khung giờ tối ưu tại trạm hiện tại:
                </span>
                <div className="flex flex-wrap gap-2">
                  {chargingSuggestions.slots.map((slot, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setStartTimeLocal(toLocalInputValue(new Date(slot.startTime)));
                        setPowerKw(slot.recommendedPowerKw);
                        setSimulateOverload(false);
                        setChargingSuggestions(null);
                      }}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded text-[11px] font-mono text-amber-900 hover:bg-amber-100"
                    >
                      {new Date(slot.startTime).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {slot.recommendedPowerKw} kW
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chargingSuggestions.hubs && chargingSuggestions.hubs.length > 0 && (
              <div>
                <span className="text-[11px] font-medium text-amber-800 block mb-1.5">
                  Trạm sạc lân cận còn cổng trống:
                </span>
                <div className="flex flex-wrap gap-2">
                  {chargingSuggestions.hubs.map((h) => (
                    <button
                      key={h.hubId}
                      onClick={() => {
                        setChargeHubId(h.hubId);
                        setSimulateOverload(false);
                        setChargingSuggestions(null);
                      }}
                      className="px-2.5 py-1.5 bg-white border border-amber-300 rounded text-[11px] text-amber-900 hover:bg-amber-100"
                    >
                      {h.name} ({h.distanceKm} km · {h.availableChargingPorts} cổng)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 1: Hai biểu mẫu UC7 & UC11 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* UC7: Đăng ký suất sạc */}
        <section className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <BatteryCharging className="w-4 h-4 text-brand" />
                Đăng ký Suất Sạc Xe Cá nhân (UC7)
              </h2>
              {selectedChargeHub && (
                <span className="text-[11px] font-mono font-mono-num px-2 py-0.5 rounded bg-brand-subtle border border-brand-border text-brand">
                  {selectedChargeHub.availableChargingPorts}/{selectedChargeHub.totalChargingPorts} cổng trống
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">Chọn Hub sạc</label>
              <select
                value={chargeHubId}
                onChange={(e) => setChargeHubId(e.target.value)}
                className="w-full h-9 px-3 border border-[#E5E7EB] rounded text-xs bg-white text-[#111827]"
              >
                {hubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.availableChargingPorts}/{h.totalChargingPorts} cổng trống)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Giờ bắt đầu</label>
                <input
                  type="datetime-local"
                  value={startTimeLocal}
                  onChange={(e) => setStartTimeLocal(e.target.value)}
                  className="w-full h-9 px-2 border border-[#E5E7EB] rounded text-[11px] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Thời lượng (phút)</label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Công suất (kW)</label>
                <select
                  value={powerKw}
                  onChange={(e) => setPowerKw(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono bg-white"
                >
                  <option value={2.2}>2.2 kW (Tiêu chuẩn)</option>
                  <option value={3.3}>3.3 kW (Nhanh vừa)</option>
                  <option value={7.4}>7.4 kW (Sạc nhanh)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={simulateOverload}
                onChange={(e) => setSimulateOverload(e.target.checked)}
              />
              <span>Giả lập trạm hết cổng / quá tải lưới (Ngoại lệ 4a)</span>
            </label>
          </div>

          <button
            onClick={handleBookCharging}
            disabled={busy}
            className="w-full h-9 bg-brand hover:bg-brand-hover text-white rounded text-xs font-medium transition-colors"
          >
            {busy ? 'Đang xử lý...' : 'Xác nhận Đăng ký Suất Sạc'}
          </button>
        </section>

        {/* UC11: Báo cáo sự cố */}
        <section className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-amber-600" />
                Báo cáo Sự cố Hạ tầng / Phương tiện (UC11)
              </h2>
              <span className="text-[11px] font-mono text-[#6B7280]">Auto-lock Maintenance</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Hub gặp sự cố</label>
                <select
                  value={incHubId}
                  onChange={(e) => {
                    setIncHubId(e.target.value);
                    setIncVehicleId('');
                    setIncPortId('');
                  }}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white"
                >
                  {hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Phương tiện (Tùy chọn)</label>
                <select
                  value={incVehicleId}
                  onChange={(e) => setIncVehicleId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white font-mono"
                >
                  <option value="">-- Không chọn xe --</option>
                  {hubVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} ({v.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Trụ / Cổng sạc (Tùy chọn)</label>
                <select
                  value={incPortId}
                  onChange={(e) => setIncPortId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white font-mono"
                >
                  <option value="">-- Không chọn trụ --</option>
                  {hubSlots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.slotNumber} ({s.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Loại sự cố</label>
                <select
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white"
                >
                  <option value="CHARGING_PORT_ERROR">Lỗi cổng sạc / Không nhận điện</option>
                  <option value="BROKEN_LOCK">Hỏng khóa điện tử / Trụ đỗ</option>
                  <option value="FLAT_TIRE">Thủng lốp / Xịt lốp</option>
                  <option value="BATTERY_FAULT">Lỗi pin BMS / Sụt áp nhanh</option>
                  <option value="BRAKE_FAILURE">Hỏng phanh / Mất an toàn</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Mức độ nghiêm trọng</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white"
                >
                  <option value="LOW">LOW — Nhẹ, chưa cản trở vận hành</option>
                  <option value="WARNING">WARNING — Cảnh báo cần kiểm tra</option>
                  <option value="CRITICAL">CRITICAL — Khẩn cấp, khóa thiết bị ngay</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">Mô tả chi tiết tình trạng</label>
              <textarea
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Ví dụ: Cổng sạc trụ M-02 báo đèn đỏ liên tục, không cấp điện..."
                className="w-full p-2.5 border border-[#E5E7EB] rounded text-xs"
              />
            </div>
          </div>

          <button
            onClick={handleReportIncident}
            disabled={busy}
            className="w-full h-9 bg-[#111827] hover:bg-[#1F2937] text-white rounded text-xs font-medium transition-colors"
          >
            {busy ? 'Đang gửi...' : 'Gửi Báo cáo Sự cố'}
          </button>
        </section>
      </div>

      {/* SECTION 2: Danh sách Lịch sạc UC7 & Sự cố UC11 đã ghi nhận */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bảng Lịch sạc UC7 */}
        <section className="bg-white border border-[#E5E7EB] rounded-lg p-5">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 mb-3">
            <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand" />
              Danh sách Lịch sạc Đã đặt ({bookings.length})
            </h3>
            <button onClick={loadData} className="text-xs text-[#6B7280] hover:text-brand flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> Làm mới
            </button>
          </div>

          {bookings.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              Chưa có suất sạc nào được đặt trong hệ thống.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#6B7280] text-[11px]">
                    <th className="py-2 pr-2 font-medium">Hub / Cổng</th>
                    <th className="py-2 pr-2 font-medium">Khung giờ &amp; Công suất</th>
                    <th className="py-2 pr-2 font-medium">Trạng thái</th>
                    <th className="py-2 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-[#111827]">{b.hubName || b.hubId}</div>
                        <div className="font-mono text-[10px] text-[#6B7280]">
                          {b.portId || b.id} · SV: {b.studentId}
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 font-mono font-mono-num text-[11px] text-[#4B5563]">
                        <div>{new Date(b.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div>
                        <div>
                          {b.durationMin}p · {b.requiredPowerKw} kW
                        </div>
                      </td>
                      <td className="py-2.5 pr-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono rounded border ${
                            b.status === 'CONFIRMED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : b.status === 'CANCELLED'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {b.status === 'CONFIRMED' && (
                          <button
                            onClick={() => handleCancelBooking(b.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#DC2626] hover:underline"
                          >
                            <Trash2 className="w-3 h-3" /> Hủy
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Bảng Sự cố đã gửi UC11 */}
        <section className="bg-white border border-[#E5E7EB] rounded-lg p-5">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 mb-3">
            <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-600" />
              Nhật ký Sự cố Đã tiếp nhận ({incidents.length})
            </h3>
            <span className="text-[11px] text-[#6B7280]">Đồng bộ sang Operator (UC11)</span>
          </div>

          {incidents.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              Chưa có báo cáo sự cố nào được ghi nhận.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {incidents.map((inc) => {
                const wf = WORKFLOW_BADGE[inc.workflowStatus] || WORKFLOW_BADGE.OPEN;
                return (
                  <div key={inc.id} className="p-3 border border-[#E5E7EB] rounded bg-[#FAFAFA] text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#111827]">{inc.issueType}</span>
                        <span className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${SEVERITY_BADGE[inc.severity] || ''}`}>
                          {inc.severity}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-mono rounded border ${wf.cls}`}>
                        {wf.label}
                      </span>
                    </div>
                    <p className="text-[#4B5563]">{inc.description || 'Không có mô tả thêm.'}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#6B7280]">
                      <span>
                        {inc.hubName}
                        {inc.vehiclePlate ? ` · Xe ${inc.vehiclePlate}` : ''}
                        {inc.portId ? ` · Cổng ${inc.portId}` : ''}
                      </span>
                      <span>
                        {inc.technicianName ? `KTV: ${inc.technicianName}` : new Date(inc.reportedAt).toLocaleTimeString('vi-VN')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default ChargingIncident;
