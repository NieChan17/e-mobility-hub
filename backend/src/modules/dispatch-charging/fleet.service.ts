import { store } from '../../store/memoryStore';
import { VehicleStatus } from '../../domain/enums';
import { DispatchOrder } from '../../domain/models';

export class FleetService {
  public createDispatchOrder(sourceHubId: string, targetHubId: string, vehicleIds: string[]): { success: boolean; data?: DispatchOrder; message?: string } {
    const state = store.getState();

    // Khóa các xe điều chuyển
    for (const vid of vehicleIds) {
      if (!store.acquireLock(`veh_${vid}`)) {
        return { success: false, message: `Phương tiện ${vid} đang bị khóa hoặc bận` };
      }
    }

    try {
      const vehicles = state.vehicles.filter((v) => vehicleIds.includes(v.id) && v.currentHubId === sourceHubId);
      if (vehicles.length !== vehicleIds.length) {
        return { success: false, message: 'Một số phương tiện không thuộc Hub xuất phát hoặc không tồn tại' };
      }

      vehicles.forEach((v) => {
        v.status = VehicleStatus.RESERVED_FOR_DISPATCH;
      });

      const order: DispatchOrder = {
        id: `disp-${Date.now()}`,
        sourceHubId,
        targetHubId,
        vehicleIds,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };

      state.dispatchOrders.push(order);
      return { success: true, data: order };
    } finally {
      vehicleIds.forEach((vid) => store.releaseLock(`veh_${vid}`));
    }
  }

  public completeDispatchOrder(orderId: string): { success: boolean; data?: DispatchOrder; message?: string } {
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);

    if (!order) {
      return { success: false, message: 'Lệnh điều phối không tồn tại' };
    }

    order.status = 'COMPLETED';
    order.completedAt = new Date().toISOString();

    state.vehicles
      .filter((v) => order.vehicleIds.includes(v.id))
      .forEach((v) => {
        v.currentHubId = order.targetHubId;
        v.status = VehicleStatus.AVAILABLE;
      });

    return { success: true, data: order };
  }
}

export const fleetService = new FleetService();
