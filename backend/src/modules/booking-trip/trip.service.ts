import { store } from '../../store/memoryStore';
import { TripStatus, VehicleStatus, PaymentStatus, AlertSeverity } from '../../domain/enums';
import { Trip, Invoice, IncidentReport } from '../../domain/models';

export class TripService {
  public pickupVehicle(studentId: string, reservationId: string): { success: boolean; data?: Trip; message?: string } {
    const state = store.getState();
    const reservation = state.reservations.find((r) => r.id === reservationId && r.studentId === studentId);

    if (!reservation || !reservation.vehicleId) {
      return { success: false, message: 'Đơn đặt xe không tồn tại hoặc không hợp lệ' };
    }

    const vehicle = state.vehicles.find((v) => v.id === reservation.vehicleId);
    if (!vehicle) {
      return { success: false, message: 'Không tìm thấy thông tin xe' };
    }

    vehicle.status = VehicleStatus.IN_USE;

    const trip: Trip = {
      id: `trip-${Date.now()}`,
      studentId,
      vehicleId: vehicle.id,
      startHubId: reservation.hubId,
      startTime: new Date().toISOString(),
      status: TripStatus.IN_PROGRESS,
    };

    state.trips.push(trip);
    return { success: true, data: trip };
  }

  public returnVehicle(
    tripId: string,
    targetHubId: string,
    slotId?: string,
    simulatePaymentFail?: boolean,
    issueDesc?: string
  ): { success: boolean; invoice?: Invoice; trip?: Trip; message?: string } {
    const state = store.getState();
    const trip = state.trips.find((t) => t.id === tripId && t.status === TripStatus.IN_PROGRESS);

    if (!trip) {
      return { success: false, message: 'Chuyến đi không tồn tại hoặc đã hoàn tất' };
    }

    const vehicle = state.vehicles.find((v) => v.id === trip.vehicleId);
    const student = state.students.find((s) => s.id === trip.studentId);

    // Bước 1: Thu hồi vật lý & cập nhật vị trí
    trip.status = TripStatus.COMPLETED;
    trip.endHubId = targetHubId;
    trip.endSlotId = slotId;
    trip.endTime = new Date().toISOString();

    if (vehicle) {
      vehicle.currentHubId = targetHubId;

      // Bước 2: Triage tình trạng xe
      if (issueDesc || vehicle.batteryLevel < 20) {
        vehicle.status = VehicleStatus.MAINTENANCE;
        const incident: IncidentReport = {
          id: `inc-${Date.now()}`,
          reporterId: trip.studentId,
          hubId: targetHubId,
          vehicleId: vehicle.id,
          issueType: issueDesc ? 'DAMAGE_REPORT' : 'LOW_BATTERY',
          severity: AlertSeverity.WARNING,
          description: issueDesc || 'Pin dưới ngưỡng khả dụng 20% khi trả xe',
          reportedAt: new Date().toISOString(),
        };
        state.incidents.push(incident);
      } else {
        vehicle.status = VehicleStatus.AVAILABLE;
      }
    }

    // Bước 3: Tách biệt công nợ & lập Invoice
    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      tripId: trip.id,
      studentId: trip.studentId,
      amount: 15000,
      paymentStatus: simulatePaymentFail ? PaymentStatus.UNPAID : PaymentStatus.PAID,
      createdAt: new Date().toISOString(),
      paidAt: simulatePaymentFail ? undefined : new Date().toISOString(),
    };

    if (simulatePaymentFail && student) {
      student.hasPendingDebt = true;
    }

    state.invoices.push(invoice);
    return { success: true, invoice, trip };
  }
}

export const tripService = new TripService();
