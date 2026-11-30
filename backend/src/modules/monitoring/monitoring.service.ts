import { store } from '../../store/memoryStore';
import { AlertSeverity, AlertStatus } from '../../domain/enums';
import { SystemAlert } from '../../domain/models';

export class MonitoringService {
  public simulateOverload(hubId: string, isNoise: boolean): SystemAlert {
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === hubId);

    const alert: SystemAlert = {
      id: `alert-sim-${Date.now()}`,
      hubId,
      severity: isNoise ? AlertSeverity.LOW : AlertSeverity.CRITICAL,
      status: isNoise ? AlertStatus.AUTO_MITIGATED : AlertStatus.OPEN,
      message: isNoise
        ? `Nhiễu cảm biến phần cứng tại ${hub?.name || hubId} - Đã lọc`
        : `Giả lập quá tải tại ${hub?.name || hubId} (${hub?.capacityRate || 90}%)`,
      metricValue: hub?.capacityRate || 90,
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
    return alert;
  }
}

export const monitoringService = new MonitoringService();
