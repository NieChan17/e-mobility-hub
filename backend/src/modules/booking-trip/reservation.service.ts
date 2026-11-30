import { store } from '../../store/memoryStore';
import { ReservationStatus, VehicleStatus } from '../../domain/enums';
import { Reservation } from '../../domain/models';

export class ReservationService {
  public reserveVehicle(studentId: string, hubId: string, vehicleId: string): { success: boolean; data?: Reservation; message?: string } {
    const state = store.getState();

    // Chống xung đột đồng thời qua acquireLock
    if (!store.acquireLock(`veh_${vehicleId}`)) {
      return { success: false, message: 'Phương tiện đang được xử lý bởi người khác (409 Conflict)' };
    }

    try {
      const vehicle = state.vehicles.find((v) => v.id === vehicleId && v.currentHubId === hubId);
      if (!vehicle || vehicle.status !== VehicleStatus.AVAILABLE || vehicle.batteryLevel < 20) {
        return { success: false, message: 'Phương tiện không khả dụng hoặc pin dưới 20%' };
      }

      vehicle.status = VehicleStatus.RESERVED;

      const reservation: Reservation = {
        id: `res-${Date.now()}`,
        studentId,
        hubId,
        vehicleId,
        vehicleType: vehicle.type,
        status: ReservationStatus.CONFIRMED,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 phút
      };

      state.reservations.push(reservation);
      return { success: true, data: reservation };
    } finally {
      store.releaseLock(`veh_${vehicleId}`);
    }
  }

  public reserveParkingSlot(studentId: string, hubId: string, durationMinutes = 60): { success: boolean; data?: Reservation; message?: string } {
    const state = store.getState();
    const slot = state.slots.find((s) => s.hubId === hubId && s.status === 'AVAILABLE');

    if (!slot) {
      return { success: false, message: 'Hết vị trí đỗ tại Hub đã chọn' };
    }

    const reservation: Reservation = {
      id: `slot-res-${Date.now()}`,
      studentId,
      hubId,
      slotId: slot.id,
      status: ReservationStatus.CONFIRMED,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + durationMinutes * 60 * 1000).toISOString(),
    };

    state.reservations.push(reservation);
    return { success: true, data: reservation };
  }
}

export const reservationService = new ReservationService();
