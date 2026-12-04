import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { Hub, Invoice, Reservation, Student, Trip, Vehicle, VehicleType } from '../../types/domain';
import {
  AlertTriangle,
  BatteryMedium,
  Bike,
  CheckCircle2,
  Clock,
  MapPin,
  ParkingSquare,
  QrCode,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';

// ===================== Kiểu dữ liệu cục bộ =====================
// ParkingSlot chưa có trong types/domain.ts nên khai báo tại đây (khớp backend/src/domain/models.ts)
interface ParkingSlot {
  id: string;
  hubId: string;
  slotNumber: string;
  status: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE';
  supportedVehicleType?: VehicleType;
  currentVehicleId?: string;
  hasChargingPort: boolean;
}

interface AppSnapshot {
  hubs: Hub[];
  vehicles: Vehicle[];
  slots: ParkingSlot[];
  students: Student[];
  reservations: Reservation[];
  trips: Trip[];
  invoices: Invoice[];
}

interface HubSuggestion {
  hubId: string;
  name: string;
  distanceKm: number;
  availableCount: number;
}

interface ReturnResult {
  trip: Trip;
  invoice: Invoice;
  vehicleStatus: string;
  incident?: { id: string; description: string; severity: string };
}

interface Notice {
  kind: 'success' | 'error';
  text: string;
  suggestions?: HubSuggestion[];
  suggestionTarget?: 'vehicle' | 'parking';
}

class BookingError extends Error {
  constructor(message: string, public suggestedHubs?: HubSuggestion[]) {
    super(message);
  }
}

// ===================== Hằng số hiển thị (khớp backend booking.helpers.ts) =====================
const MIN_BATTERY = 20;
const UNLOCK_FEE = 5000;
const PRICE_PER_MINUTE: Record<VehicleType, number> = { ELECTRIC_BICYCLE: 300, ELECTRIC_MOTORCYCLE: 500 };

const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  ELECTRIC_BICYCLE: 'Xe đạp điện',
  ELECTRIC_MOTORCYCLE: 'Xe máy điện',
};

const VEHICLE_STATUS_LABEL: Record<string, string> = {
  AVAILABLE: 'Sẵn sàng',
  RESERVED: 'Đã được đặt',
  RESERVED_FOR_DISPATCH: 'Giữ cho điều phối',
  IN_USE: 'Đang sử dụng',
  IN_TRANSIT: 'Đang điều chuyển',
  CHARGING: 'Đang sạc',
  MAINTENANCE: 'Bảo trì',
};

/**
 * Gọi API của module booking-trip mà vẫn giữ lại danh sách `suggestedHubs` khi lỗi 409.
 * (apiFetch dùng chung chỉ trả về message nên không dùng được cho trường hợp này.)
 */
async function bookingFetch<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new BookingError(data.error || `HTTP ${response.status}`, data.suggestedHubs);
  }
  return data as T;
}

const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')} đ`;

const formatCountdown = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
};

const batteryColor = (level: number) =>
  level < MIN_BATTERY ? 'bg-[#DC2626]' : level < 50 ? 'bg-amber-500' : 'bg-brand';

// ===================== Component chính =====================
interface MyTripPageProps {
  currentStudentId?: string;
}

export const MyTripPage: React.FC<MyTripPageProps> = ({ currentStudentId }) => {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [studentId, setStudentId] = useState(currentStudentId || 'student-01');

  useEffect(() => {
    if (currentStudentId) {
      setStudentId(currentStudentId);
    }
  }, [currentStudentId]);
  const [activeTab, setActiveTab] = useState<'RESERVE' | 'TRIP' | 'RESULT'>('RESERVE');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  // UC3
  const [hubId, setHubId] = useState('hub-metro');
  const [typeFilter, setTypeFilter] = useState<'ALL' | VehicleType>('ALL');
  const [vehicleId, setVehicleId] = useState<string>('');

  // UC4
  const [parkingHubId, setParkingHubId] = useState('hub-ktxa');
  const [parkingType, setParkingType] = useState<VehicleType>('ELECTRIC_BICYCLE');

  // UC6
  const [returnHubId, setReturnHubId] = useState('hub-ktxa');
  const [returnSlotId, setReturnSlotId] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [lastReturn, setLastReturn] = useState<ReturnResult | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.getState();
      setSnapshot(data);
    } catch (err) {
      console.error('[MyTripPage] Không tải được trạng thái hệ thống', err);
    }
  }, []);

  // Tải dữ liệu lần đầu + làm mới mỗi 5s (đồng bộ với telemetry loop)
  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 5000);
    return () => clearInterval(poll);
  }, [refresh]);

  // Đồng hồ 1s cho countdown giữ xe / giữ chỗ
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // ---------- Dữ liệu suy ra từ snapshot ----------
  const hubs = snapshot?.hubs ?? [];
  const hubName = (id?: string) => hubs.find((h) => h.id === id)?.name ?? id ?? '—';
  const student = snapshot?.students.find((s) => s.id === studentId);

  const isLive = (r: Reservation) => r.status === 'CONFIRMED' && Date.parse(r.expiresAt) > now;
  const vehicleReservation = snapshot?.reservations.find((r) => r.studentId === studentId && r.vehicleId && isLive(r));
  const parkingReservation = snapshot?.reservations.find((r) => r.studentId === studentId && r.slotId && isLive(r));
  const activeTrip = snapshot?.trips.find((t) => t.studentId === studentId && t.status === 'IN_PROGRESS');
  const tripVehicle = snapshot?.vehicles.find((v) => v.id === activeTrip?.vehicleId);
  const reservedSlot = snapshot?.slots.find((s) => s.id === parkingReservation?.slotId);

  // Đơn CONFIRMED đã quá hạn: backend chỉ chốt EXPIRED ở thao tác đặt/trả kế tiếp,
  // nên UI coi xe / vị trí đang bị giữ bởi các đơn này là đã được trả lại.
  const expiredHolds = useMemo(() => {
    const held = new Set<string>();
    (snapshot?.reservations ?? [])
      .filter((r) => r.status === 'CONFIRMED' && Date.parse(r.expiresAt) <= now)
      .forEach((r) => {
        if (r.vehicleId) held.add(r.vehicleId);
        if (r.slotId) held.add(r.slotId);
      });
    return held;
  }, [snapshot, now]);

  const vehicleStatusOf = (v: Vehicle) => (v.status === 'RESERVED' && expiredHolds.has(v.id) ? 'AVAILABLE' : v.status);
  const slotStatusOf = (s: ParkingSlot) => (s.status === 'RESERVED' && expiredHolds.has(s.id) ? 'AVAILABLE' : s.status);

  const isReservable = (v: Vehicle) => vehicleStatusOf(v) === 'AVAILABLE' && v.batteryLevel >= MIN_BATTERY;

  const hubVehicles = useMemo(
    () =>
      (snapshot?.vehicles ?? [])
        .filter((v) => v.currentHubId === hubId && (typeFilter === 'ALL' || v.type === typeFilter))
        .sort((a, b) => Number(isReservable(b)) - Number(isReservable(a)) || b.batteryLevel - a.batteryLevel),
    [snapshot, hubId, typeFilter, expiredHolds]
  );

  const countReservable = (id: string) => (snapshot?.vehicles ?? []).filter((v) => v.currentHubId === id && isReservable(v)).length;

  const freeSlotsAt = (id: string, type?: VehicleType) =>
    (snapshot?.slots ?? []).filter(
      (s) => s.hubId === id && slotStatusOf(s) === 'AVAILABLE' &&(!type || !s.supportedVehicleType || s.supportedVehicleType === type)
    );

  const returnSlotOptions = useMemo(() => {
    const free = freeSlotsAt(returnHubId, tripVehicle?.type);
    if (reservedSlot && reservedSlot.hubId === returnHubId) return [reservedSlot, ...free];
    return free;
  }, [snapshot, returnHubId, tripVehicle, reservedSlot, expiredHolds]);

  const elapsedMinutes = activeTrip ? Math.max(1, Math.ceil((now - Date.parse(activeTrip.startTime)) / 60000)) : 0;
  const estimatedFare = tripVehicle ? UNLOCK_FEE + PRICE_PER_MINUTE[tripVehicle.type] * elapsedMinutes : 0;

  // Tự chọn xe khả dụng đầu tiên khi đổi Hub / bộ lọc
  useEffect(() => {
    const current = hubVehicles.find((v) => v.id === vehicleId);
    if (!current || !isReservable(current)) {
      setVehicleId(hubVehicles.find(isReservable)?.id ?? '');
    }
  }, [hubVehicles]);

  // Có chuyến đi đang chạy thì nhảy sang tab 2; nếu đã giữ chỗ đỗ thì gợi ý trả xe tại Hub đó
  useEffect(() => {
    if (activeTrip && activeTab === 'RESERVE') setActiveTab('TRIP');
  }, [activeTrip?.id]);

  useEffect(() => {
    if (parkingReservation) setReturnHubId(parkingReservation.hubId);
  }, [parkingReservation?.id]);

  useEffect(() => setReturnSlotId(''), [returnHubId]);

  // ---------- Thao tác ----------
  const run = async (action: () => Promise<void>, target?: Notice['suggestionTarget']) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      const e = err as BookingError;
      setNotice({ kind: 'error', text: e.message, suggestions: e.suggestedHubs, suggestionTarget: target });
    } finally {
      setBusy(false);
      refresh();
    }
  };

  // UC3
  const handleReserveVehicle = () =>
    run(async () => {
      await bookingFetch<Reservation>('/api/reservations/vehicle', { studentId, hubId, vehicleId });
      setNotice({ kind: 'success', text: `Đặt xe ${vehicleId} thành công. Xe được giữ trong 15 phút.` });
    }, 'vehicle');

  // UC4
  const handleReserveParking = () =>
    run(async () => {
      await bookingFetch<Reservation>('/api/reservations/parking', {
        studentId,
        hubId: parkingHubId,
        vehicleType: parkingType,
        durationMinutes: 20,
      });
      setNotice({ kind: 'success', text: `Đã giữ chỗ đỗ tại ${hubName(parkingHubId)} trong 20 phút.` });
    }, 'parking');

  // Hủy đơn (luồng thay thế 5a)
  const handleCancel = (reservationId: string) =>
    run(async () => {
      await bookingFetch(`/api/reservations/${reservationId}/cancel`, { studentId });
      setNotice({ kind: 'success', text: 'Đã hủy đơn và hoàn trả tài nguyên đang giữ.' });
    });

  // UC5
  const handlePickup = () =>
    run(async () => {
      if (!vehicleReservation) return;
      await bookingFetch<Trip>('/api/trips/pickup', { studentId, reservationId: vehicleReservation.id });
      setActiveTab('TRIP');
      setNotice({ kind: 'success', text: 'Mở khóa thành công! Chuyến đi đã bắt đầu tính cước.' });
    });

  // UC6
  const handleReturn = (simulatePaymentFail: boolean) =>
    run(async () => {
      if (!activeTrip) return;
      const result = await bookingFetch<ReturnResult>(`/api/trips/${activeTrip.id}/return`, {
        targetHubId: returnHubId,
        slotId: returnSlotId || undefined,
        simulatePaymentFail,
        issueDesc: issueDesc.trim() || undefined,
      });
      setLastReturn(result);
      setIssueDesc('');
      setActiveTab('RESULT');
      setNotice({
        kind: 'success',
        text:
          result.invoice.paymentStatus === 'PAID'
            ? 'Trả xe và thanh toán thành công!'
            : 'Trả xe thành công, trụ đỗ đã thu hồi xe. Thanh toán lỗi → đã ghi nhận công nợ.',
      });
    }, 'parking');

  const applySuggestion = (s: HubSuggestion) => {
    if (notice?.suggestionTarget === 'vehicle') setHubId(s.hubId);
    else if (activeTrip) setReturnHubId(s.hubId);
    else setParkingHubId(s.hubId);
    setNotice(null);
  };

  // ---------- Giao diện ----------
  const card = 'bg-white border border-[#E5E7EB] rounded-lg p-5';
  const label = 'block text-[11px] font-medium text-[#6B7280] mb-1';
  const select = 'w-full h-9 border border-[#E5E7EB] rounded px-2 text-sm bg-white focus:border-brand';
  const primaryBtn =
    'h-9 px-4 bg-brand text-white hover:bg-brand-hover rounded text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
  const outlineBtn =
    'h-9 px-3 text-xs font-medium border border-[#E5E7EB] rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] transition-colors disabled:opacity-40';

  const tabs: { key: typeof activeTab; title: string }[] = [
    { key: 'RESERVE', title: '1. Đặt xe & Giữ chỗ (UC3, UC4)' },
    { key: 'TRIP', title: '2. Nhận xe & Trả xe (UC5, UC6)' },
    { key: 'RESULT', title: '3. Hóa đơn & Công nợ' },
  ];

  return (
    <div className="my-trip_01" data-component="MyTripPage">
      {/* ---------- Header + tài khoản sinh viên ---------- */}
      <header className="my-trip__header_01 flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <h1 className="text-xl font-semibold text-[#111827]">Hành trình của tôi</h1>
          <p className="text-xs text-[#6B7280]">Đặt xe, giữ chỗ đỗ, mở khóa QR, trả xe và tách biệt công nợ (UC3 – UC6)</p>
        </div>
        <div className="my-trip__account_01 flex items-center gap-4 border border-[#E5E7EB] bg-white rounded-lg px-4 py-2">
          <div>
            <span className={label}>Tài khoản demo</span>
            <select value={studentId} onChange={(e) => {
                setStudentId(e.target.value);
                setLastReturn(null);
                setNotice(null);
                setActiveTab('RESERVE');
              }} className="h-7 text-sm font-medium bg-transparent">
              {(snapshot?.students ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.studentCode})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 text-sm">
            <Wallet className="w-4 h-4 text-[#6B7280]" />
            <span className="font-mono font-mono-num">{student ? formatMoney(student.balance) : '—'}</span>
          </div>
          {student?.hasPendingDebt ? (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-red-50 text-red-700">Còn công nợ</span>
          ) : (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Không nợ</span>
          )}
        </div>
      </header>

      {/* ---------- Thông báo ---------- */}
      {notice && (
        <div
          className={`my-trip__notice_01 mb-5 rounded-lg border px-4 py-3 text-sm ${
            notice.kind === 'error' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-brand-subtle border-brand-border text-brand'
          }`}
        >
          <div className="flex items-start gap-2">
            {notice.kind === 'error' ? <AlertTriangle className="w-4 h-4 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 mt-0.5" />}
            <span className="flex-1">{notice.text}</span>
            <button onClick={() => setNotice(null)} aria-label="Đóng">
              <X className="w-4 h-4" />
            </button>
          </div>
          {notice.suggestions && notice.suggestions.length > 0 && (
            <div className="mt-2 pl-6">
              <p className="text-xs mb-1.5">Gợi ý Hub lân cận:</p>
              <div className="flex flex-wrap gap-2">
                {notice.suggestions.map((s) => (
                  <button key={s.hubId} onClick={() => applySuggestion(s)} className="text-xs px-2.5 py-1 rounded border border-red-200 bg-white hover:bg-red-50">
                    {s.name} · <span className="font-mono">{s.distanceKm} km</span> · còn {s.availableCount}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------- Tabs ---------- */}
      <nav className="my-trip__tabs_01 flex gap-1 border-b border-[#E5E7EB] mb-5">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-3 py-2 text-xs font-medium -mb-px border-b-2 transition-colors ${
              activeTab === t.key ? 'border-brand text-brand' : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {t.title}
          </button>
        ))}
      </nav>

      {/* =============== TAB 1: ĐẶT XE & GIỮ CHỖ =============== */}
      {activeTab === 'RESERVE' && (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* ---- UC3: Đặt xe ---- */}
          <section className={`${card} lg:col-span-2`} data-component="VehicleReservation">
            <h2 className="text-sm font-semibold text-[#111827] mb-4 flex items-center gap-2">
              <Bike className="w-4 h-4 text-brand" /> Đặt xe trước — giữ 15 phút (UC3)
            </h2>

            {vehicleReservation ? (
              <div className="my-trip__hold-banner_01 border border-brand-border bg-brand-subtle rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#4B5563]">Đơn đặt đang giữ</p>
                    <p className="font-mono text-sm font-semibold text-[#111827]">
                      {vehicleReservation.vehicleId} · {hubName(vehicleReservation.hubId)}
                    </p>
                    <p className="font-mono text-[11px] text-[#4B5563] mt-0.5">
                      Dock ID:{' '}
                      <span className="font-semibold text-[#111827]">
                        {snapshot?.slots.find((s) => s.currentVehicleId === vehicleReservation.vehicleId)?.slotNumber ??
                          vehicleReservation.slotId ??
                          'M-01'}
                      </span>{' '}
                      · Hạn nhận:{' '}
                      <span className="font-semibold text-[#111827]">
                        {new Date(vehicleReservation.expiresAt).toLocaleTimeString('vi-VN')}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-[#6B7280]">{vehicleReservation.id}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-[#6B7280] flex items-center gap-1 justify-end">
                      <Clock className="w-3 h-3" /> Còn lại
                    </p>
                    <p className="font-display text-3xl font-semibold text-brand font-mono-num">
                      {formatCountdown(Date.parse(vehicleReservation.expiresAt) - now)}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={handlePickup} disabled={busy} className={`${primaryBtn} flex items-center gap-1.5`}>
                    <QrCode className="w-4 h-4" /> Quét QR mở khóa nhận xe (UC5)
                  </button>
                  <button onClick={() => handleCancel(vehicleReservation.id)} disabled={busy} className={outlineBtn}>
                    Hủy đặt xe
                  </button>
                </div>
              </div>
            ) : activeTrip ? (
              <p className="text-xs text-[#6B7280]">Bạn đang có chuyến đi chưa kết thúc. Chuyển sang tab 2 để trả xe.</p>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3 mb-4">
                  <div>
                    <label htmlFor="uc3-hub-select" className={label}>Hub nhận xe</label>
                    <select id="uc3-hub-select" name="uc3Hub" value={hubId} onChange={(e) => setHubId(e.target.value)} className={select}>
                      {hubs.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} — {countReservable(h.id)} xe sẵn sàng
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className={label}>Loại xe</span>
                    <div className="flex gap-1">
                      {(['ALL', 'ELECTRIC_BICYCLE', 'ELECTRIC_MOTORCYCLE'] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setTypeFilter(t)}
                          className={`flex-1 h-9 rounded text-xs font-medium border transition-colors ${
                            typeFilter === t ? 'border-brand bg-brand-subtle text-brand' : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#FAFAFA]'
                          }`}
                        >
                          {t === 'ALL' ? 'Tất cả' : VEHICLE_TYPE_LABEL[t]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <span className={label}>Chọn xe tại {hubName(hubId)}</span>
                <div className="my-trip__vehicle-list_01 border border-[#E5E7EB] rounded divide-y divide-[#E5E7EB] mb-4">
                  {hubVehicles.length === 0 && <p className="text-xs text-[#6B7280] p-3">Hub này hiện không có xe phù hợp.</p>}
                  {hubVehicles.map((v) => {
                    const ok = isReservable(v);
                    const status = vehicleStatusOf(v);
                    const reason = status !== 'AVAILABLE' ? VEHICLE_STATUS_LABEL[status] : 'Pin dưới 20%';
                    return (
                      <label
                        key={v.id}
                        className={`flex items-center gap-3 px-3 py-2.5 text-sm ${
                          ok ? 'cursor-pointer hover:bg-[#FAFAFA]' : 'opacity-50 cursor-not-allowed'
                        } ${vehicleId === v.id ? 'bg-brand-subtle' : ''}`}
                      >
                        <input
                          type="radio"
                          name="vehicle"
                          className="accent-[#0F5B39]"
                          checked={vehicleId === v.id}
                          disabled={!ok}
                          onChange={() => setVehicleId(v.id)}
                        />
                        <div className="w-28">
                          <p className="font-mono text-xs font-semibold text-[#111827]">{v.id}</p>
                          <p className="font-mono text-[11px] text-[#6B7280]">{v.plateNumber}</p>
                        </div>
                        <span className="w-24 text-xs text-[#4B5563]">{VEHICLE_TYPE_LABEL[v.type]}</span>
                        <div className="flex-1 flex items-center gap-2">
                          <BatteryMedium className="w-4 h-4 text-[#6B7280]" />
                          <div className="w-20 h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div className={`h-full ${batteryColor(v.batteryLevel)}`} style={{ width: `${v.batteryLevel}%` }} />
                          </div>
                          <span className="font-mono font-mono-num text-xs w-9">{v.batteryLevel}%</span>
                          <span className="font-mono font-mono-num text-[11px] text-[#6B7280]">
                            ~{Math.round((v.batteryLevel / 100) * v.maxRangeKm)} km
                          </span>
                        </div>
                        {ok ? (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Sẵn sàng</span>
                        ) : (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-700">{reason}</span>
                        )}
                      </label>
                    );
                  })}
                </div>

                <button onClick={handleReserveVehicle} disabled={busy || !vehicleId} className={primaryBtn}>
                  Xác nhận đặt xe {vehicleId && <span className="font-mono">({vehicleId})</span>}
                </button>
              </>
            )}
          </section>

          {/* ---- UC4: Đặt chỗ đỗ ---- */}
          <section className={card} data-component="ParkingReservation">
            <h2 className="text-sm font-semibold text-[#111827] mb-4 flex items-center gap-2">
              <ParkingSquare className="w-4 h-4 text-brand" /> Giữ chỗ đỗ — 20 phút (UC4)
            </h2>

            {parkingReservation ? (
              <div className="border border-brand-border bg-brand-subtle rounded-lg p-4 space-y-2">
                <p className="text-xs text-[#4B5563]">Vị trí đang giữ</p>
                <p className="font-mono text-sm font-semibold">
                  {reservedSlot?.slotNumber ?? parkingReservation.slotId} · {hubName(parkingReservation.hubId)}
                </p>
                <p className="font-mono text-[11px] text-[#4B5563]">
                  Mã xác nhận: <span className="font-semibold text-[#111827]">{parkingReservation.id}</span>
                </p>
                <p className="font-mono text-[11px] text-[#4B5563]">
                  Thời gian đến (Hạn giữ):{' '}
                  <span className="font-semibold text-[#111827]">
                    {new Date(parkingReservation.expiresAt).toLocaleTimeString('vi-VN')}
                  </span>
                </p>
                <p className="font-display text-2xl font-semibold text-brand font-mono-num">
                  {formatCountdown(Date.parse(parkingReservation.expiresAt) - now)}
                </p>
                <p className="text-[11px] text-[#6B7280]">Vị trí này sẽ được dùng tự động khi bạn trả xe tại Hub trên.</p>
                <button onClick={() => handleCancel(parkingReservation.id)} disabled={busy} className={outlineBtn}>
                  Hủy giữ chỗ
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="uc4-hub-select" className={label}>Hub muốn đỗ</label>
                  <select id="uc4-hub-select" name="uc4Hub" value={parkingHubId} onChange={(e) => setParkingHubId(e.target.value)} className={select}>
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="uc4-type-select" className={label}>Loại xe</label>
                  <select id="uc4-type-select" name="uc4Type" value={parkingType} onChange={(e) => setParkingType(e.target.value as VehicleType)} className={select}>
                    <option value="ELECTRIC_BICYCLE">Xe đạp điện</option>
                    <option value="ELECTRIC_MOTORCYCLE">Xe máy điện</option>
                  </select>
                </div>
                <p className="text-xs text-[#4B5563] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Còn <span className="font-mono font-semibold">{freeSlotsAt(parkingHubId, parkingType).length}</span> vị trí trống phù hợp
                </p>
                <button onClick={handleReserveParking} disabled={busy} className={`${primaryBtn} w-full`}>
                  Giữ chỗ đỗ
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* =============== TAB 2: CHUYẾN ĐI & TRẢ XE =============== */}
      {activeTab === 'TRIP' && (
        <section className={`${card} max-w-2xl`} data-component="ActiveTrip">
          {!activeTrip ? (
            <p className="text-xs text-[#6B7280]">
              Chưa có chuyến đi đang diễn ra. Hãy đặt xe ở tab 1 rồi bấm "Quét QR mở khóa".
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[#111827]">Chuyến đi hiện tại</h2>
                <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                  {activeTrip.status} · Đang hoạt động
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border border-[#E5E7EB] rounded-lg p-4 mb-5">
                <div>
                  <span className={label}>Mã chuyến</span>
                  <p className="font-mono text-xs font-semibold">{activeTrip.id}</p>
                </div>
                <div>
                  <span className={label}>Xe</span>
                  <p className="font-mono text-xs font-semibold">
                    {activeTrip.vehicleId}
                    {tripVehicle && <span className="text-[#6B7280] font-normal"> · {tripVehicle.batteryLevel}%</span>}
                  </p>
                </div>
                <div>
                  <span className={label}>Thời gian</span>
                  <p className="font-display text-xl font-semibold font-mono-num">{elapsedMinutes} phút</p>
                </div>
                <div>
                  <span className={label}>Cước tạm tính</span>
                  <p className="font-display text-xl font-semibold text-brand font-mono-num">{formatMoney(estimatedFare)}</p>
                </div>
                <p className="col-span-full text-[11px] text-[#6B7280]">
                  Nhận xe tại {hubName(activeTrip.startHubId)} lúc{' '}
                  <span className="font-mono">{new Date(activeTrip.startTime).toLocaleTimeString('vi-VN')}</span>
                </p>
              </div>

              <h3 className="text-sm font-semibold text-[#111827] mb-3">Trả xe (UC6)</h3>
              <div className="grid sm:grid-cols-2 gap-3 mb-3">
                <div>
                  <span className={label}>Hub trả xe</span>
                  <select value={returnHubId} onChange={(e) => setReturnHubId(e.target.value)} className={select}>
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={label}>Vị trí đỗ</span>
                  <select value={returnSlotId} onChange={(e) => setReturnSlotId(e.target.value)} className={select}>
                    <option value="">Tự động chọn vị trí trống</option>
                    {returnSlotOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.slotNumber}
                        {s.id === reservedSlot?.id ? ' (đã giữ chỗ)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mb-4">
                <span className={label}>Báo hỏng xe (không bắt buộc)</span>
                <textarea
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  rows={2}
                  placeholder="VD: Phanh sau bị lỏng — xe sẽ chuyển sang bảo trì và tạo phiếu sự cố"
                  className="w-full border border-[#E5E7EB] rounded px-2 py-1.5 text-sm focus:border-brand"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => handleReturn(false)} disabled={busy} className={primaryBtn}>
                  Trả xe & thanh toán
                </button>
                <button
                  onClick={() => handleReturn(true)}
                  disabled={busy}
                  className="h-9 px-3 text-xs font-medium border border-amber-300 text-amber-700 rounded hover:bg-amber-50 disabled:opacity-40"
                >
                  Demo: trả xe khi thanh toán lỗi (ghi công nợ)
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* =============== TAB 3: HÓA ĐƠN & CÔNG NỢ =============== */}
      {activeTab === 'RESULT' && (
        <section className={`${card} max-w-2xl`} data-component="ReturnReceipt">
          {!lastReturn ? (
            <p className="text-xs text-[#6B7280]">Chưa có hóa đơn trong phiên này. Hoàn tất một chuyến đi để xem biên nhận.</p>
          ) : (
            <>
              <h2 className="text-sm font-semibold text-[#111827] mb-4">Biên nhận trả xe</h2>
              <ol className="space-y-3 text-sm">
                <li className="border border-[#E5E7EB] rounded-lg p-3">
                  <p className="text-[11px] font-medium text-[#6B7280] mb-1">Bước 1 · Thu hồi vật lý</p>
                  <p>
                    Xe <span className="font-mono">{lastReturn.trip.vehicleId}</span> đã khóa tại {hubName(lastReturn.trip.endHubId)}
                    {lastReturn.trip.endSlotId && (
                      <>
                        {' '}
                        — vị trí <span className="font-mono">{lastReturn.trip.endSlotId}</span>
                      </>
                    )}
                    . Thời gian đi: <span className="font-mono">{lastReturn.trip.durationMinutes} phút</span>.
                  </p>
                </li>
                <li className="border border-[#E5E7EB] rounded-lg p-3">
                  <p className="text-[11px] font-medium text-[#6B7280] mb-1">Bước 2 · Phân loại tình trạng xe</p>
                  <p className="flex items-center gap-2">
                    {lastReturn.vehicleStatus === 'MAINTENANCE' && <Wrench className="w-4 h-4 text-[#DC2626]" />}
                    Trạng thái xe: <strong>{VEHICLE_STATUS_LABEL[lastReturn.vehicleStatus] ?? lastReturn.vehicleStatus}</strong>
                  </p>
                  {lastReturn.incident && (
                    <p className="text-xs text-red-700 mt-1">
                      Đã tạo phiếu sự cố <span className="font-mono">{lastReturn.incident.id}</span>: {lastReturn.incident.description}
                    </p>
                  )}
                </li>
                <li
                  className={`border rounded-lg p-3 ${
                    lastReturn.invoice.paymentStatus === 'PAID' ? 'border-brand-border bg-brand-subtle' : 'border-red-200 bg-red-50'
                  }`}
                >
                  <p className="text-[11px] font-medium text-[#6B7280] mb-1">Bước 3 · Thanh toán</p>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="font-mono text-[11px] text-[#6B7280]">{lastReturn.invoice.id}</p>
                      <p className={`font-semibold ${lastReturn.invoice.paymentStatus === 'PAID' ? 'text-brand' : 'text-[#DC2626]'}`}>
                        {lastReturn.invoice.paymentStatus === 'PAID' ? 'ĐÃ THANH TOÁN' : 'CHƯA THANH TOÁN — GHI CÔNG NỢ'}
                      </p>
                    </div>
                    <p className="font-display text-2xl font-semibold font-mono-num">{formatMoney(lastReturn.invoice.amount)}</p>
                  </div>
                  {lastReturn.invoice.paymentStatus === 'UNPAID' && (
                    <p className="text-xs text-red-700 mt-2">
                      Xe không bị treo tại trụ. Tài khoản bị đánh dấu công nợ và cần thanh toán trước lượt thuê tiếp theo
                      (dùng "Reset Demo" hoặc đổi tài khoản demo để chạy lại).
                    </p>
                  )}
                </li>
              </ol>
              <button onClick={() => setActiveTab('RESERVE')} className={`${outlineBtn} mt-4`}>
                Đặt chuyến mới
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default MyTripPage;
