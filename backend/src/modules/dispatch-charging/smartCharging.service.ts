import { store } from '../../store/memoryStore';
import { VehicleStatus } from '../../domain/enums';
import { Vehicle, ChargingBooking } from '../../domain/models';

export interface ChargingSchedulePreview {
  hubId: string;
  prioritizedVehicles: Vehicle[];
  affectedBookings: ChargingBooking[];
}

export class SmartChargingService {
  public previewSchedule(hubId: string): ChargingSchedulePreview {
    const state = store.getState();

    // Lọc xe tại Hub cần sạc và ưu tiên pin thấp nhất lên đầu
    const prioritizedVehicles = state.vehicles
      .filter((v) => v.currentHubId === hubId && (v.batteryLevel < 80 || v.status === VehicleStatus.MAINTENANCE))
      .sort((a, b) => a.batteryLevel - b.batteryLevel);

    // Kiểm tra các đơn đặt trước sạc UC7 có nguy cơ bị ảnh hưởng
    const affectedBookings = state.chargingBookings.filter(
      (b) => b.hubId === hubId && b.status === 'CONFIRMED'
    );

    return {
      hubId,
      prioritizedVehicles,
      affectedBookings,
    };
  }

  public applySchedule(hubId: string, vehicleIds: string[]): { success: boolean; updatedCount: number } {
    const state = store.getState();
    let count = 0;

    state.vehicles.forEach((v) => {
      if (v.currentHubId === hubId && vehicleIds.includes(v.id)) {
        v.status = VehicleStatus.CHARGING;
        count++;
      }
    });

    return { success: true, updatedCount: count };
  }
}

export const smartChargingService = new SmartChargingService();
