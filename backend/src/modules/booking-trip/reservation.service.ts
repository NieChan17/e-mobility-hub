import { store } from '../../store/memoryStore';
import { HubStatus, ReservationStatus, SpotStatus, TripStatus, VehicleStatus, VehicleType } from '../../domain/enums';
import { Reservation, Student } from '../../domain/models';
import {
  PARKING_HOLD_MINUTES,
  ServiceResult,
  VEHICLE_HOLD_MINUTES,
  adjustHubAvailability,
  expireStaleReservations,
  fail,
  isReservableVehicle,
  ok,
  releaseHeldResources,
  slotFits,
  suggestHubsWithParking,
  suggestHubsWithVehicles,
} from './booking.helpers';

export class ReservationService {
  /**
   * ReservationService::validateStudentEligibility() (Bảng 19) + tiền điều kiện hasPendingDebt == false (Bảng 29).
   * Trả về Student nếu hợp lệ, ngược lại trả về ServiceResult lỗi.
   */
  private validateStudentEligibility(studentId: string): Student | ServiceResult<never> {
    const student = store.getState().students.find((s) => s.id === studentId);
    if (!student) {
      return fail(404, 'Không tìm thấy tài khoản sinh viên');
    }
    if (student.hasPendingDebt) {
      return fail(403, 'Tài khoản còn công nợ chưa thanh toán. Vui lòng thanh toán nợ trước lượt thuê tiếp theo');
    }
    return student;
  }

  /** UC3 - Đặt xe: giữ xe 15 phút. 201 | 403 | 404 | 409 (kèm gợi ý Hub lân cận). */
  public reserveVehicle(studentId: string, hubId: string, vehicleId: string): ServiceResult<Reservation> {
    expireStaleReservations();
    const state = store.getState();

    const eligibility = this.validateStudentEligibility(studentId);
    if ('status' in eligibility) return eligibility;

    const hasOpenBooking =
      state.reservations.some(
        (r) => r.studentId === studentId && r.vehicleId && r.status === ReservationStatus.CONFIRMED
      ) || state.trips.some((t) => t.studentId === studentId && t.status === TripStatus.IN_PROGRESS);
    if (hasOpenBooking) {
      return fail(409, 'Bạn đang có một đơn đặt xe hoặc chuyến đi chưa kết thúc');
    }

    if (!state.hubs.some((h) => h.id === hubId)) {
      return fail(404, 'Không tìm thấy Hub');
    }

    // Chống xung đột đồng thời qua acquireLock (README 4.2.2)
    const lockKey = `veh_${vehicleId}`;
    if (!store.acquireLock(lockKey)) {
      return fail(409, 'Phương tiện đang được người khác xử lý, vui lòng chọn xe khác', suggestHubsWithVehicles(hubId));
    }

    try {
      const vehicle = state.vehicles.find((v) => v.id === vehicleId && v.currentHubId === hubId);
      if (!vehicle) {
        return fail(404, 'Không tìm thấy phương tiện tại Hub đã chọn');
      }
      if (!isReservableVehicle(vehicle)) {
        // Ngoại lệ 7a: xe vừa bị đặt / không đủ pin
        return fail(
          409,
          'Phương tiện không còn khả dụng hoặc pin dưới 20%',
          suggestHubsWithVehicles(hubId, vehicle.type)
        );
      }

      vehicle.status = VehicleStatus.RESERVED;
      adjustHubAvailability(hubId, vehicle.type, -1);

      const now = Date.now();
      const reservation: Reservation = {
        id: `res-${now}`,
        studentId,
        hubId,
        vehicleId,
        vehicleType: vehicle.type,
        status: ReservationStatus.CONFIRMED,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + VEHICLE_HOLD_MINUTES * 60 * 1000).toISOString(),
      };

      state.reservations.push(reservation);
      return ok(reservation, 201);
    } finally {
      store.releaseLock(lockKey);
    }
  }

  /**
   * UC4 - Đặt chỗ đỗ cá nhân (ReservationService::holdParkingCapacity(), Bảng 29).
   * Giữ một vị trí đỗ phù hợp loại xe trong 20 phút. 201 | 400 | 403 | 404 | 409 (kèm gợi ý Hub lân cận).
   */
  public reserveParkingSlot(
    studentId: string,
    hubId: string,
    vehicleType?: VehicleType,
    holdMinutes = PARKING_HOLD_MINUTES
  ): ServiceResult<Reservation> {
    expireStaleReservations();
    const state = store.getState();

    if (vehicleType && !Object.values(VehicleType).includes(vehicleType)) {
      return fail(400, 'vehicleType không hợp lệ');
    }

    const eligibility = this.validateStudentEligibility(studentId);
    if ('status' in eligibility) return eligibility;

    const targetHub = state.hubs.find((h) => h.id === hubId);
    if (!targetHub) {
      return fail(404, 'Không tìm thấy Hub');
    }
    if (targetHub.status === HubStatus.OVERLOADED || targetHub.status === HubStatus.OFFLINE || targetHub.capacityRate > 85) {
      return fail(
        409,
        `Hub ${targetHub.name} đang quá tải (${targetHub.capacityRate}%), không thể giữ thêm chỗ đỗ`,
        suggestHubsWithParking(hubId, vehicleType)
      );
    }

    const hasOpenParking = state.reservations.some(
      (r) => r.studentId === studentId && r.slotId && r.status === ReservationStatus.CONFIRMED
    );
    if (hasOpenParking) {
      return fail(409, 'Bạn đang giữ một vị trí đỗ khác chưa sử dụng');
    }

    // Khóa theo Hub: lockManager.acquireLock(hubId) (Bảng 29)
    const lockKey = `parking_${hubId}`;
    if (!store.acquireLock(lockKey)) {
      return fail(409, 'Hub đang xử lý yêu cầu giữ chỗ khác, vui lòng thử lại', suggestHubsWithParking(hubId, vehicleType));
    }

    try {
      const slot = state.slots.find((s) => s.hubId === hubId && slotFits(s, vehicleType));
      if (!slot) {
        // Ngoại lệ 5b: hết chỗ -> CapacityConflict + gợi ý Hub lân cận
        return fail(409, 'Hub đã hết vị trí đỗ phù hợp', suggestHubsWithParking(hubId, vehicleType));
      }

      slot.status = SpotStatus.RESERVED;

      const minutes = Number.isFinite(holdMinutes) && holdMinutes > 0 ? holdMinutes : PARKING_HOLD_MINUTES;
      const now = Date.now();
      const reservation: Reservation = {
        id: `slot-res-${now}`,
        studentId,
        hubId,
        slotId: slot.id,
        vehicleType,
        status: ReservationStatus.CONFIRMED,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + minutes * 60 * 1000).toISOString(),
        qrCode: `QR-PARK-${now}`,
      };

      state.reservations.push(reservation);
      return ok(reservation, 201);
    } finally {
      store.releaseLock(lockKey);
    }
  }

  /** Hủy đơn đặt xe / giữ chỗ (luồng thay thế 5a): chốt CANCELLED và hoàn trả xe / vị trí đỗ. */
  public cancelReservation(studentId: string, reservationId: string): ServiceResult<Reservation> {
    expireStaleReservations();
    const reservation = store.getState().reservations.find((r) => r.id === reservationId);

    if (!reservation || reservation.studentId !== studentId) {
      return fail(404, 'Không tìm thấy đơn đặt của sinh viên');
    }
    if (reservation.status !== ReservationStatus.CONFIRMED) {
      return fail(409, `Không thể hủy đơn ở trạng thái ${reservation.status}`);
    }

    reservation.status = ReservationStatus.CANCELLED;
    releaseHeldResources(reservation.vehicleId, reservation.slotId);
    return ok(reservation);
  }
}

export const reservationService = new ReservationService();
