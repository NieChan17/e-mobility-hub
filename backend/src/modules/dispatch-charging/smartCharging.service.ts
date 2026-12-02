import { store } from '../../store/memoryStore';
import { AlertSeverity, VehicleStatus, VehicleType } from '../../domain/enums';
import { ChargingBooking, Hub, IncidentReport, Vehicle } from '../../domain/models';

export type ChargingItemState = 'CHARGING' | 'STANDBY';

export interface ChargingScheduleItem {
  vehicleId: string;
  plateNumber: string;
  type: VehicleType;
  batteryLevel: number;
  currentStatus: VehicleStatus;
  priorityRank: number;
  isCriticalBattery: boolean;
  allocatedPowerKw: number;
  recommendedState: ChargingItemState;
}

export interface ChargingSchedulePreview {
  hubId: string;
  hubName: string;
  availableChargingPorts: number;
  totalChargingPorts: number;
  prioritizedVehicles: Vehicle[];
  scheduleItems: ChargingScheduleItem[];
  affectedBookings: ChargingBooking[];
}

export interface ApplyScheduleOptions {
  confirmOverrideUC7?: boolean;
  simulateHardwareError?: boolean;
}

export interface ApplyScheduleResult {
  success: boolean;
  statusCode: number;
  updatedCount: number;
  chargingVehicleIds: string[];
  standbyVehicleIds: string[];
  affectedBookings: ChargingBooking[];
  conflictRequired?: boolean;
  message?: string;
}

export class SmartChargingService {
  private readonly excludedStatuses = new Set<VehicleStatus>([
    VehicleStatus.IN_USE,
    VehicleStatus.IN_TRANSIT,
    VehicleStatus.RESERVED_FOR_DISPATCH,
  ]);

  private acquireVehicleLocks(vehicleIds: string[]): string[] | null {
    const acquired: string[] = [];
    for (const vid of vehicleIds) {
      const key = `veh_${vid}`;
      if (!store.acquireLock(key)) {
        acquired.forEach((k) => store.releaseLock(k));
        return null;
      }
      acquired.push(key);
    }
    return acquired;
  }

  private decrementHubAvailableVehicle(hub: Hub, type: VehicleType): void {
    if (type === VehicleType.ELECTRIC_BICYCLE) {
      hub.availableBikes = Math.max(0, hub.availableBikes - 1);
    } else {
      hub.availableMotorcycles = Math.max(0, hub.availableMotorcycles - 1);
    }
  }

  private recordHardwareIncident(hubId: string): void {
    const incident: IncidentReport = {
      id: `inc-chg-${Date.now()}`,
      reporterId: 'system-smart-charging',
      hubId,
      issueType: 'CHARGING_PORT_COMMUNICATION_ERROR',
      severity: AlertSeverity.CRITICAL,
      description: 'Không thể giao tiếp với cổng sạc IoT - giữ nguyên cấu hình sạc và lịch UC7 trước đó',
      reportedAt: new Date().toISOString(),
    };
    store.getState().incidents.push(incident);
  }

  public previewSchedule(hubId: string): ChargingSchedulePreview | null {
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === hubId);
    if (!hub) return null;

    // Lọc xe tại Hub cần sạc (pin < 80% hoặc MAINTENANCE) và không đang chạy/điều phối
    const prioritizedVehicles = state.vehicles
      .filter(
        (v) =>
          v.currentHubId === hubId &&
          !this.excludedStatuses.has(v.status) &&
          (v.batteryLevel < 80 || v.status === VehicleStatus.MAINTENANCE || v.status === VehicleStatus.CHARGING)
      )
      .sort((a, b) => {
        if (a.batteryLevel !== b.batteryLevel) {
          return a.batteryLevel - b.batteryLevel;
        }
        if (a.status === VehicleStatus.CHARGING && b.status !== VehicleStatus.CHARGING) return 1;
        if (a.status !== VehicleStatus.CHARGING && b.status === VehicleStatus.CHARGING) return -1;
        return 0;
      });

    let remainingPorts = hub.availableChargingPorts;
    const scheduleItems: ChargingScheduleItem[] = prioritizedVehicles.map((v, idx) => {
      const alreadyCharging = v.status === VehicleStatus.CHARGING;
      let recommendedState: ChargingItemState = 'STANDBY';
      if (alreadyCharging) {
        recommendedState = 'CHARGING';
      } else if (remainingPorts > 0) {
        recommendedState = 'CHARGING';
        remainingPorts -= 1;
      }

      return {
        vehicleId: v.id,
        plateNumber: v.plateNumber,
        type: v.type,
        batteryLevel: v.batteryLevel,
        currentStatus: v.status,
        priorityRank: idx + 1,
        isCriticalBattery: v.batteryLevel < 20,
        allocatedPowerKw: v.type === VehicleType.ELECTRIC_MOTORCYCLE ? 7.4 : 3.3,
        recommendedState,
      };
    });

    // Kiểm tra các đơn đặt trước sạc UC7 có nguy cơ bị ảnh hưởng
    const affectedBookings = state.chargingBookings.filter(
      (b) => b.hubId === hubId && b.status === 'CONFIRMED'
    );

    return {
      hubId: hub.id,
      hubName: hub.name,
      availableChargingPorts: hub.availableChargingPorts,
      totalChargingPorts: hub.totalChargingPorts,
      prioritizedVehicles,
      scheduleItems,
      affectedBookings,
    };
  }

  public applySchedule(
    hubId: string,
    vehicleIds: string[],
    options: ApplyScheduleOptions = {}
  ): ApplyScheduleResult {
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === hubId);
    if (!hub) {
      return {
        success: false,
        statusCode: 404,
        updatedCount: 0,
        chargingVehicleIds: [],
        standbyVehicleIds: [],
        affectedBookings: [],
        message: 'Không tìm thấy Hub sạc',
      };
    }

    // Nhánh ngoại lệ mất kết nối cổng sạc IoT (Activity_UC12_after.png)
    if (options.simulateHardwareError) {
      this.recordHardwareIncident(hubId);
      return {
        success: false,
        statusCode: 503,
        updatedCount: 0,
        chargingVehicleIds: [],
        standbyVehicleIds: [],
        affectedBookings: [],
        message: 'Không thể giao tiếp với cổng sạc IoT. Đã tạo yêu cầu bảo trì và giữ nguyên cấu hình sạc trước đó.',
      };
    }

    const affectedBookings = state.chargingBookings.filter(
      (b) => b.hubId === hubId && b.status === 'CONFIRMED'
    );

    // Nếu client bật chế độ kiểm tra xác nhận xung đột UC7 nhưng chưa confirmOverrideUC7
    if (affectedBookings.length > 0 && options.confirmOverrideUC7 === false) {
      return {
        success: false,
        statusCode: 409,
        updatedCount: 0,
        chargingVehicleIds: [],
        standbyVehicleIds: [],
        affectedBookings,
        conflictRequired: true,
        message: `Phát hiện ${affectedBookings.length} lịch đặt sạc sinh viên (UC7) bị ảnh hưởng. Vui lòng xác nhận điều chỉnh.`,
      };
    }

    const uniqueIds = Array.from(new Set(vehicleIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return {
        success: false,
        statusCode: 400,
        updatedCount: 0,
        chargingVehicleIds: [],
        standbyVehicleIds: [],
        affectedBookings,
        message: 'Danh sách xe áp dụng lịch sạc không được rỗng',
      };
    }

    const locks = this.acquireVehicleLocks(uniqueIds);
    if (!locks) {
      return {
        success: false,
        statusCode: 409,
        updatedCount: 0,
        chargingVehicleIds: [],
        standbyVehicleIds: [],
        affectedBookings,
        message: 'Một số phương tiện đang được xử lý đồng thời, vui lòng thử lại',
      };
    }

    try {
      const chargingVehicleIds: string[] = [];
      const standbyVehicleIds: string[] = [];
      let updatedCount = 0;

      for (const vid of uniqueIds) {
        const vehicle = state.vehicles.find((v) => v.id === vid && v.currentHubId === hubId);
        if (!vehicle || this.excludedStatuses.has(vehicle.status)) continue;

        if (vehicle.status === VehicleStatus.CHARGING) {
          chargingVehicleIds.push(vehicle.id);
          continue;
        }

        if (hub.availableChargingPorts > 0) {
          if (vehicle.status === VehicleStatus.AVAILABLE) {
            this.decrementHubAvailableVehicle(hub, vehicle.type);
          }
          vehicle.status = VehicleStatus.CHARGING;
          hub.availableChargingPorts = Math.max(0, hub.availableChargingPorts - 1);
          chargingVehicleIds.push(vehicle.id);
          updatedCount += 1;
        } else {
          standbyVehicleIds.push(vehicle.id);
        }
      }

      return {
        success: true,
        statusCode: 200,
        updatedCount,
        chargingVehicleIds,
        standbyVehicleIds,
        affectedBookings,
        message: `Đã cấp dòng sạc cho ${chargingVehicleIds.length} xe${
          standbyVehicleIds.length > 0 ? `, ${standbyVehicleIds.length} xe ở hàng chờ STANDBY` : ''
        }.`,
      };
    } finally {
      locks.forEach((key) => store.releaseLock(key));
    }
  }
}

export const smartChargingService = new SmartChargingService();
