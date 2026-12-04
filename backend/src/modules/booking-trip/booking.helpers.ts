import { store } from '../../store/memoryStore';
import { Hub, ParkingSlot, Vehicle } from '../../domain/models';
import { AlertStatus, HubStatus, ReservationStatus, SpotStatus, VehicleStatus, VehicleType } from '../../domain/enums';

// ===== Hằng số nghiệp vụ (đối chiếu Submission #3) =====
export const MIN_BATTERY_THRESHOLD = 20; // README 4.2.1: chỉ xe pin >= 20% mới được đặt / mở khóa
export const VEHICLE_HOLD_MINUTES = 15; // Bảng 19: expireAt = now + 15 phút
export const PARKING_HOLD_MINUTES = 20; // Bảng 31: expireAt = reservedAt + 20 phút

// Bảng 32 - Invoice::calculateTotal(): phí mở khóa cơ bản + biểu phí theo thời gian
export const UNLOCK_FEE = 5000;
export const PRICE_PER_MINUTE: Record<VehicleType, number> = {
  [VehicleType.ELECTRIC_BICYCLE]: 300,
  [VehicleType.ELECTRIC_MOTORCYCLE]: 500,
};

export interface HubSuggestion {
  hubId: string;
  name: string;
  distanceKm: number;
  availableCount: number;
}

/** Kết quả chuẩn của các service trong module booking-trip; `status` là HTTP status code. */
export interface ServiceResult<T> {
  success: boolean;
  status: number;
  data?: T;
  message?: string;
  suggestedHubs?: HubSuggestion[];
}

export function ok<T>(data: T, status = 200): ServiceResult<T> {
  return { success: true, status, data };
}

export function fail<T>(status: number, message: string, suggestedHubs?: HubSuggestion[]): ServiceResult<T> {
  return { success: false, status, message, suggestedHubs };
}

/** Khoảng cách đường chim bay (Haversine) giữa 2 Hub, đơn vị km. */
export function distanceKm(a: Hub, b: Hub): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.location.latitude - a.location.latitude);
  const dLng = toRad(b.location.longitude - a.location.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.location.latitude)) * Math.cos(toRad(b.location.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 100) / 100;
}

/** Vehicle::isReservable(): xe AVAILABLE và pin đạt ngưỡng tối thiểu. */
export function isReservableVehicle(vehicle: Vehicle): boolean {
  return vehicle.status === VehicleStatus.AVAILABLE && vehicle.batteryLevel >= MIN_BATTERY_THRESHOLD;
}

/** Slot còn trống và phù hợp loại xe (slot không khai báo loại xe thì nhận mọi loại). */
export function slotFits(slot: ParkingSlot, vehicleType?: VehicleType): boolean {
  if (slot.status !== SpotStatus.AVAILABLE) return false;
  if (!vehicleType || !slot.supportedVehicleType) return true;
  return slot.supportedVehicleType === vehicleType;
}

function rankHubs(originHubId: string, counter: (hub: Hub) => number): HubSuggestion[] {
  const state = store.getState();
  const origin = state.hubs.find((h) => h.id === originHubId);
  return state.hubs
    .filter((h) => h.id !== originHubId)
    .map((h) => ({
      hubId: h.id,
      name: h.name,
      distanceKm: origin ? distanceKm(origin, h) : 0,
      availableCount: counter(h),
    }))
    .filter((s) => s.availableCount > 0)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 3);
}

/** Gợi ý tối đa 3 Hub lân cận còn xe khả dụng (dùng cho 409 của UC3). */
export function suggestHubsWithVehicles(originHubId: string, vehicleType?: VehicleType): HubSuggestion[] {
  const vehicles = store.getState().vehicles;
  return rankHubs(
    originHubId,
    (hub) =>
      vehicles.filter(
        (v) => v.currentHubId === hub.id && isReservableVehicle(v) && (!vehicleType || v.type === vehicleType)
      ).length
  );
}

/** Gợi ý tối đa 3 Hub lân cận đang hoạt động (không quá tải) còn vị trí đỗ trống (dùng cho 409 của UC4 / UC6). */
export function suggestHubsWithParking(originHubId: string, vehicleType?: VehicleType): HubSuggestion[] {
  const state = store.getState();
  return rankHubs(originHubId, (hub) => {
    if (hub.status !== HubStatus.ACTIVE || hub.capacityRate > 85) return 0;
    return state.slots.filter((s) => s.hubId === hub.id && slotFits(s, vehicleType)).length;
  });
}

/** Cập nhật bộ đếm xe khả dụng của Hub (availableBikes / availableMotorcycles) và đồng bộ capacityRate. */
export function adjustHubAvailability(hubId: string, vehicleType: VehicleType, delta: number): void {
  const state = store.getState();
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return;
  if (vehicleType === VehicleType.ELECTRIC_BICYCLE) {
    hub.availableBikes = Math.max(0, hub.availableBikes + delta);
  } else {
    hub.availableMotorcycles = Math.max(0, hub.availableMotorcycles + delta);
  }
  const deltaPct = hub.totalSlots > 0 ? Math.round((delta / hub.totalSlots) * 100) : 0;
  hub.capacityRate = Math.max(0, Math.min(100, hub.capacityRate + deltaPct));

  if (hub.status !== HubStatus.OFFLINE) {
    if (hub.capacityRate > 85 || hub.capacityRate < 10) {
      hub.status = HubStatus.OVERLOADED;
    } else if (!state.alerts.some((a) => a.hubId === hub.id && a.status === AlertStatus.OPEN)) {
      hub.status = HubStatus.ACTIVE;
    }
  }
}

/**
 * Reservation::expire() / ParkingReservation::markExpired():
 * Chốt EXPIRED cho các đơn CONFIRMED đã quá hạn và hoàn trả xe / vị trí đỗ đang giữ.
 * Không có job nền nên hàm được gọi "lười" ở đầu mỗi thao tác của module.
 */
export function expireStaleReservations(now = Date.now()): void {
  const state = store.getState();
  state.reservations
    .filter((r) => r.status === ReservationStatus.CONFIRMED && Date.parse(r.expiresAt) < now)
    .forEach((r) => {
      r.status = ReservationStatus.EXPIRED;
      releaseHeldResources(r.vehicleId, r.slotId);
    });
}

/** Trả xe đang RESERVED về AVAILABLE và slot đang RESERVED về AVAILABLE. */
export function releaseHeldResources(vehicleId?: string, slotId?: string): void {
  const state = store.getState();
  if (vehicleId) {
    const vehicle = state.vehicles.find((v) => v.id === vehicleId);
    if (vehicle && vehicle.status === VehicleStatus.RESERVED) {
      vehicle.status = VehicleStatus.AVAILABLE;
      adjustHubAvailability(vehicle.currentHubId, vehicle.type, +1);
    }
  }
  if (slotId) {
    const slot = state.slots.find((s) => s.id === slotId);
    if (slot && slot.status === SpotStatus.RESERVED) {
      slot.status = SpotStatus.AVAILABLE;
    }
  }
}
