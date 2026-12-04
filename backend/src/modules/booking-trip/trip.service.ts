import { store } from '../../store/memoryStore';
import {
  AlertSeverity,
  HubStatus,
  PaymentStatus,
  ReservationStatus,
  SpotStatus,
  TripStatus,
  VehicleStatus,
  VehicleType,
} from '../../domain/enums';
import { IncidentReport, Invoice, ParkingSlot, Trip } from '../../domain/models';
import {
  MIN_BATTERY_THRESHOLD,
  PRICE_PER_MINUTE,
  ServiceResult,
  UNLOCK_FEE,
  adjustHubAvailability,
  expireStaleReservations,
  fail,
  ok,
  slotFits,
  suggestHubsWithParking,
} from './booking.helpers';

export interface ReturnResult {
  trip: Trip;
  invoice: Invoice;
  vehicleStatus: VehicleStatus;
  incident?: IncidentReport;
}

export class TripService {
  /** Invoice::calculateTotal() (Bảng 32): phí mở khóa + biểu phí theo phút. */
  public calculateFare(vehicleType: VehicleType, durationMinutes: number): number {
    return UNLOCK_FEE + PRICE_PER_MINUTE[vehicleType] * durationMinutes;
  }

  /**
   * Mô phỏng IoTGatewayAdapter::sendUnlockCommand(). MVP không có phần cứng thật nên luôn thành công;
   * giữ hàm riêng để thể hiện điểm tích hợp và nhánh ngoại lệ 7a/7b trong thiết kế.
   */
  private sendUnlockCommand(_vehicleId: string): boolean {
    return true;
  }

  /**
   * UC5 - Nhận & mở khóa xe (PickUpService::preparePickUp() + executePickUp(), Bảng 19).
   * 201 | 400 | 404 | 409 | 410 (đơn hết hạn) | 502 (mở khóa lỗi).
   */
  public pickupVehicle(studentId: string, reservationId: string): ServiceResult<Trip> {
    expireStaleReservations();
    const state = store.getState();
    const reservation = state.reservations.find((r) => r.id === reservationId);

    // --- preparePickUp(): kiểm tra tiền điều kiện ---
    if (!reservation || reservation.studentId !== studentId) {
      return fail(404, 'Đơn đặt xe không tồn tại hoặc không thuộc về sinh viên');
    }
    if (!reservation.vehicleId) {
      return fail(400, 'Đây là đơn giữ chỗ đỗ, không dùng để nhận xe');
    }
    if (reservation.status === ReservationStatus.EXPIRED) {
      return fail(410, 'Đơn đặt xe đã hết hạn giữ 15 phút, vui lòng đặt lại');
    }
    if (reservation.status !== ReservationStatus.CONFIRMED) {
      return fail(409, `Đơn đặt xe đang ở trạng thái ${reservation.status}, không thể nhận xe`);
    }

    const vehicle = state.vehicles.find((v) => v.id === reservation.vehicleId);
    if (!vehicle || vehicle.currentHubId !== reservation.hubId) {
      return fail(409, 'Phương tiện không còn ở Hub đã đặt');
    }
    if (vehicle.batteryLevel < MIN_BATTERY_THRESHOLD) {
      // vehicle.isServiceable() thất bại: hủy đơn, đưa xe đi sạc
      reservation.status = ReservationStatus.CANCELLED;
      vehicle.status = VehicleStatus.CHARGING;
      return fail(409, 'Pin phương tiện dưới 20%, đơn đặt đã được hủy. Vui lòng chọn xe khác');
    }

    // Chống nhận trùng cùng một đơn
    const lockKey = `res_${reservation.id}`;
    if (!store.acquireLock(lockKey)) {
      return fail(409, 'Đơn đặt đang được xử lý mở khóa');
    }

    try {
      // --- executePickUp() ---
      reservation.status = ReservationStatus.HANDING_OVER;

      if (!this.sendUnlockCommand(vehicle.id)) {
        // Ngoại lệ 7a/7b: hoàn tác trạng thái đơn đặt
        reservation.status = ReservationStatus.CONFIRMED;
        return fail(502, 'Mở khóa thất bại, vui lòng thử lại');
      }

      const now = new Date().toISOString();
      vehicle.status = VehicleStatus.IN_USE;
      reservation.status = ReservationStatus.COMPLETED;
      reservation.pickupTime = now;

      // spotRepository.releaseSpot(): giải phóng trụ đỗ xe vừa rời khỏi
      const startSlot = state.slots.find((s) => s.currentVehicleId === vehicle.id);
      if (startSlot) {
        startSlot.status = SpotStatus.AVAILABLE;
        startSlot.currentVehicleId = undefined;
      }

      const trip: Trip = {
        id: `trip-${Date.now()}`,
        studentId,
        vehicleId: vehicle.id,
        startHubId: reservation.hubId,
        startSlotId: startSlot?.id,
        startTime: now,
        status: TripStatus.IN_PROGRESS,
      };

      state.trips.push(trip);
      return ok(trip, 201);
    } finally {
      store.releaseLock(lockKey);
    }
  }

  /**
   * UC6 - Trả xe & xử lý công nợ (TripService, Bảng 30).
   * Bước 1 thu hồi vật lý -> Bước 2 triage tình trạng xe -> Bước 3 thanh toán / ghi nhận công nợ.
   * Thanh toán lỗi KHÔNG làm treo xe tại trụ. 200 | 400 | 404 | 409.
   */
  public returnVehicle(
    tripId: string,
    targetHubId: string,
    slotId?: string,
    simulatePaymentFail?: boolean,
    issueDesc?: string
  ): ServiceResult<ReturnResult> {
    expireStaleReservations();
    const state = store.getState();

    const trip = state.trips.find((t) => t.id === tripId);
    if (!trip) {
      return fail(404, 'Chuyến đi không tồn tại');
    }
    if (trip.status !== TripStatus.IN_PROGRESS) {
      return fail(409, 'Chuyến đi đã hoàn tất trước đó');
    }
    const targetHub = state.hubs.find((h) => h.id === targetHubId);
    if (!targetHub) {
      return fail(404, 'Không tìm thấy Hub trả xe');
    }

    const vehicle = state.vehicles.find((v) => v.id === trip.vehicleId);
    if (!vehicle) {
      return fail(404, 'Không tìm thấy thông tin phương tiện của chuyến đi');
    }
    const student = state.students.find((s) => s.id === trip.studentId);

    // --- Xác định vị trí đỗ đích ---
    // Ưu tiên: slotId truyền lên > vị trí đã giữ chỗ ở UC4 > tự chọn slot trống phù hợp
    const parkingReservation = state.reservations.find(
      (r) =>
        r.studentId === trip.studentId &&
        r.slotId &&
        r.hubId === targetHubId &&
        r.status === ReservationStatus.CONFIRMED
    );

    // Slot đã giữ ở UC4 chỉ được dùng khi khớp loại xe đang trả
    const typeMatches = (slot: ParkingSlot) =>
      !slot.supportedVehicleType || slot.supportedVehicleType === vehicle.type;
    const heldSlot = parkingReservation
      ? state.slots.find((s) => s.id === parkingReservation.slotId && typeMatches(s))
      : undefined;

    if (!heldSlot && (targetHub.status === HubStatus.OVERLOADED || targetHub.status === HubStatus.OFFLINE || targetHub.capacityRate > 85)) {
      return fail(
        409,
        `Hub trả xe ${targetHub.name} đang quá tải (${targetHub.capacityRate}%), vui lòng trả xe tại Hub lân cận`,
        suggestHubsWithParking(targetHubId, vehicle.type)
      );
    }

    let targetSlot: ParkingSlot | undefined;
    if (slotId) {
      targetSlot = state.slots.find((s) => s.id === slotId);
      if (!targetSlot || targetSlot.hubId !== targetHubId) {
        return fail(400, 'Vị trí đỗ không thuộc Hub trả xe');
      }
      const heldByThisStudent = targetSlot.status === SpotStatus.RESERVED && heldSlot?.id === targetSlot.id;
      if (!slotFits(targetSlot, vehicle.type) && !heldByThisStudent) {
        return fail(409, 'Vị trí đỗ đã có xe hoặc không phù hợp loại xe', suggestHubsWithParking(targetHubId, vehicle.type));
      }
    } else if (heldSlot) {
      targetSlot = heldSlot;
    } else {
      targetSlot = state.slots.find((s) => s.hubId === targetHubId && slotFits(s, vehicle.type));
      const hubHasSlotData = state.slots.some((s) => s.hubId === targetHubId);
      if (!targetSlot && hubHasSlotData) {
        return fail(409, 'Hub trả xe đã hết vị trí đỗ phù hợp', suggestHubsWithParking(targetHubId, vehicle.type));
      }
      // Hub chưa khai báo slot trong seed data: vẫn cho trả xe theo sức chứa chung của Hub
    }

    // --- Bước 1: Thu hồi vật lý (Trip::stopMetering()) ---
    const endTime = new Date();
    const durationMinutes = Math.max(1, Math.ceil((endTime.getTime() - Date.parse(trip.startTime)) / 60000));
    /* Old status assignment before TC-10 debt-pending state:
    trip.status = TripStatus.COMPLETED;
    */
    trip.endHubId = targetHubId;
    trip.endSlotId = targetSlot?.id;
    trip.endTime = endTime.toISOString();
    trip.durationMinutes = durationMinutes;

    if (targetSlot) {
      targetSlot.status = SpotStatus.OCCUPIED;
      targetSlot.currentVehicleId = vehicle.id;
      if (parkingReservation && parkingReservation.slotId === targetSlot.id) {
        parkingReservation.status = ReservationStatus.COMPLETED;
      }
    }
    vehicle.currentHubId = targetHubId;

    // --- Bước 2: Triage tình trạng xe (TripService::triageVehicleAfterReturn()) ---
    let incident: IncidentReport | undefined;
    if (issueDesc && issueDesc.trim()) {
      vehicle.status = VehicleStatus.MAINTENANCE;
      incident = {
        id: `inc-${Date.now()}`,
        reporterId: trip.studentId,
        hubId: targetHubId,
        vehicleId: vehicle.id,
        issueType: 'DAMAGE_REPORT',
        // Thiết kế (Submission #3, Bảng IncidentReport) dùng SeverityLevel.HIGH; domain hiện chỉ có AlertSeverity.
        // TODO: đổi sang SeverityLevel.HIGH khi Tech Lead bổ sung enum SeverityLevel.
        severity: AlertSeverity.WARNING,
        description: issueDesc.trim(),
        reportedAt: endTime.toISOString(),
      };
      state.incidents.push(incident);
    } else if (vehicle.batteryLevel < MIN_BATTERY_THRESHOLD) {
      vehicle.status = VehicleStatus.CHARGING;
    } else {
      vehicle.status = VehicleStatus.AVAILABLE;
      adjustHubAvailability(targetHubId, vehicle.type, +1);
    }

    // --- Bước 3: Thanh toán & ghi nhận công nợ (TripService::processTripPayment()) ---
    const amount = this.calculateFare(vehicle.type, durationMinutes);
    trip.cost = amount;

    const canPay = !simulatePaymentFail && !!student && student.balance >= amount;
    trip.status = canPay ? TripStatus.COMPLETED : TripStatus.RETURNED_PENDING_PAYMENT;
    if (canPay && student) {
      student.balance -= amount;
    } else if (student) {
      // Ngoại lệ 6a: Invoice::recordDebt()
      student.hasPendingDebt = true;
    }

    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      tripId: trip.id,
      studentId: trip.studentId,
      amount,
      paymentStatus: canPay ? PaymentStatus.PAID : PaymentStatus.UNPAID,
      createdAt: endTime.toISOString(),
      paidAt: canPay ? endTime.toISOString() : undefined,
    };
    state.invoices.push(invoice);

    return ok({ trip, invoice, vehicleStatus: vehicle.status, incident });
  }
}

export const tripService = new TripService();
