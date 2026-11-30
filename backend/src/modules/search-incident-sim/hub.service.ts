import { store } from '../../store/memoryStore';
import { Hub, ChargingBooking } from '../../domain/models';
import { VehicleType } from '../../domain/enums';

export class HubService {
  public getNearbyHubs(_lat?: number, _lng?: number, _radiusKm = 5, vehicleType?: VehicleType): Hub[] {
    const state = store.getState();
    return state.hubs.filter((hub) => {
      if (vehicleType === VehicleType.ELECTRIC_BICYCLE) {
        return hub.availableBikes > 0;
      }
      if (vehicleType === VehicleType.ELECTRIC_MOTORCYCLE) {
        return hub.availableMotorcycles > 0;
      }
      return true;
    });
  }

  public bookCharging(
    studentId: string,
    hubId: string,
    startTime: string,
    durationMin: number,
    requiredPowerKw: number
  ): ChargingBooking {
    const state = store.getState();
    const booking: ChargingBooking = {
      id: `chg-${Date.now()}`,
      studentId,
      hubId,
      startTime,
      durationMin,
      requiredPowerKw,
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };
    state.chargingBookings.push(booking);
    return booking;
  }
}

export const hubService = new HubService();
