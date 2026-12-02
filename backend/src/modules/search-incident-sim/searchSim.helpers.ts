import { Hub, Vehicle } from '../../domain/models';
import { VehicleStatus } from '../../domain/enums';

export const MIN_RESERVABLE_BATTERY = 20;

export const DEFAULT_USER_LOCATION = {
  latitude: 10.8754,
  longitude: 106.8007,
  address: 'Ga Metro ĐHQG-HCM, TP. Thủ Đức',
};

/** Tính khoảng cách Haversine (km) làm tròn 2 chữ số thập phân. */
export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(a));
  return Math.round(km * 100) / 100;
}

/** Tính quãng đường ước tính còn lại theo README 4.2.1. */
export function computeEstimatedRangeKm(vehicle: Vehicle): number {
  return Math.round((vehicle.batteryLevel / 100) * vehicle.maxRangeKm);
}

/** Kiểm tra xe đủ điều kiện hiển thị sẵn sàng đặt (UC1, UC2, UC3). */
export function isVehicleReadyForStudent(vehicle: Vehicle): boolean {
  return (
    vehicle.status === VehicleStatus.AVAILABLE &&
    vehicle.batteryLevel >= MIN_RESERVABLE_BATTERY
  );
}

/** Tạo polyline lộ trình mô phỏng từ tọa độ sinh viên tới Hub (UC1). */
export function buildRoutePolyline(
  fromLat: number,
  fromLng: number,
  hub: Hub
): Array<{ lat: number; lng: number }> {
  const midLat = Math.round(((fromLat + hub.location.latitude) / 2 + 0.0006) * 100000) / 100000;
  const midLng = Math.round(((fromLng + hub.location.longitude) / 2 - 0.0004) * 100000) / 100000;
  return [
    { lat: fromLat, lng: fromLng },
    { lat: midLat, lng: midLng },
    { lat: hub.location.latitude, lng: hub.location.longitude },
  ];
}
