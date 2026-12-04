import { store } from '../../store/memoryStore';
import { AlertSeverity, AlertStatus, HubStatus, VehicleStatus, VehicleType } from '../../domain/enums';
import { SystemAlert, Vehicle } from '../../domain/models';
import { fleetService } from '../dispatch-charging/fleet.service';

export class MonitoringService {
  public simulateOverload(hubId: string, isNoise: boolean): SystemAlert {
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === hubId);

    if (hub && !isNoise) {
      /* Old status-only overload simulation (did not update vehicle counts/empty slots):
      hub.capacityRate = Math.max(92, hub.capacityRate);
      hub.status = HubStatus.OVERLOADED;
      */
      const currentOccupied = hub.availableBikes + hub.availableMotorcycles;
      const targetOccupied = Math.min(
        hub.totalSlots,
        Math.max(currentOccupied + 1, Math.ceil(hub.totalSlots * 0.92))
      );
      const addedCount = Math.max(0, targetOccupied - currentOccupied);
      const now = Date.now();

      for (let i = 0; i < addedCount; i++) {
        const isBike = i % 2 === 0;
        const type = isBike ? VehicleType.ELECTRIC_BICYCLE : VehicleType.ELECTRIC_MOTORCYCLE;
        if (isBike) {
          hub.availableBikes += 1;
        } else {
          hub.availableMotorcycles += 1;
        }
        const simVehicle: Vehicle = {
          id: `veh-sim-${now}-${i}`,
          plateNumber: `59S-${String((now + i) % 10000).padStart(4, '0')}`,
          type,
          status: VehicleStatus.AVAILABLE,
          currentHubId: hub.id,
          batteryLevel: 85,
          maxRangeKm: isBike ? 45 : 70,
          estimatedRangeKm: isBike ? 38 : 60,
          lastUpdated: new Date(now).toISOString(),
        };
        state.vehicles.push(simVehicle);
      }

      const finalOccupied = hub.availableBikes + hub.availableMotorcycles;
      hub.capacityRate =
        hub.totalSlots > 0
          ? Math.max(92, Math.round((finalOccupied / hub.totalSlots) * 1000) / 10)
          : 92;
      hub.status = HubStatus.OVERLOADED;
    }

    const metricValue = hub?.capacityRate ?? 92;
    const alert: SystemAlert = {
      id: `alert-sim-${Date.now()}`,
      hubId,
      severity: isNoise ? AlertSeverity.LOW : AlertSeverity.CRITICAL,
      status: isNoise ? AlertStatus.AUTO_MITIGATED : AlertStatus.OPEN,
      message: isNoise
        ? `Nhiễu cảm biến phần cứng tại ${hub?.name || hubId} - Đã lọc`
        : `Giả lập quá tải tại ${hub?.name || hubId} (${metricValue}%)`,
      metricValue,
      timestamp: new Date().toISOString(),
      isSimulatedNoise: isNoise,
    };

    state.alerts.push(alert);
    return alert;
  }

  public mitigateAlert(alertId: string, resolution: 'RESOLVED' | 'AUTO_MITIGATED'): SystemAlert | null {
    const state = store.getState();
    const alert = state.alerts.find((a) => a.id === alertId);
    if (!alert) return null;

    alert.status = resolution === 'RESOLVED' ? AlertStatus.RESOLVED : AlertStatus.AUTO_MITIGATED;

    const hasOtherOpenAlerts = state.alerts.some(
      (a) => a.hubId === alert.hubId && a.status === AlertStatus.OPEN
    );
    if (!hasOtherOpenAlerts) {
      const hub = state.hubs.find((h) => h.id === alert.hubId);
      if (hub) {
        /* Old mitigation only reset status & capacityRate without dispatching excess vehicles:
        hub.status = HubStatus.ACTIVE;
        hub.capacityRate = Math.min(hub.capacityRate, 75);
        */
        const currentOccupied = hub.availableBikes + hub.availableMotorcycles;
        const targetOccupied = Math.floor(hub.totalSlots * 0.75);
        let remainingToMove = Math.max(0, currentOccupied - targetOccupied);

        if (remainingToMove > 0) {
          const candidateTargets = state.hubs
            .filter(
              (h) =>
                h.id !== hub.id &&
                h.status === HubStatus.ACTIVE &&
                h.totalSlots - (h.availableBikes + h.availableMotorcycles) > 0
            )
            .sort(
              (a, b) =>
                b.totalSlots -
                (b.availableBikes + b.availableMotorcycles) -
                (a.totalSlots - (a.availableBikes + a.availableMotorcycles))
            );

          for (const targetHub of candidateTargets) {
            if (remainingToMove <= 0) break;
            const targetOccupiedNow = targetHub.availableBikes + targetHub.availableMotorcycles;
            const targetSafeMax = Math.floor(targetHub.totalSlots * 0.85);
            const targetHeadroom = Math.max(
              0,
              Math.min(targetHub.totalSlots - targetOccupiedNow, targetSafeMax - targetOccupiedNow)
            );
            if (targetHeadroom <= 0) continue;

            const eligibleVehicles = state.vehicles.filter(
              (v) =>
                v.currentHubId === hub.id &&
                v.status === VehicleStatus.AVAILABLE &&
                v.batteryLevel >= 20
            );
            const moveCount = Math.min(remainingToMove, targetHeadroom, eligibleVehicles.length);
            if (moveCount <= 0) continue;

            const vehicleIds = eligibleVehicles.slice(0, moveCount).map((v) => v.id);
            const created = fleetService.createDispatchOrder(hub.id, targetHub.id, vehicleIds);
            if (created.success && created.data) {
              fleetService.completeDispatchOrder(created.data.id);
              remainingToMove -= moveCount;
            }
          }
        }

        hub.status = HubStatus.ACTIVE;
        const occupiedAfter = hub.availableBikes + hub.availableMotorcycles;
        hub.capacityRate =
          hub.totalSlots > 0
            ? Math.min(75, Math.round((occupiedAfter / hub.totalSlots) * 1000) / 10)
            : Math.min(hub.capacityRate, 75);
      }
    }

    return alert;
  }
}

export const monitoringService = new MonitoringService();
