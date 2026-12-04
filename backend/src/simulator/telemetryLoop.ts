import { WebSocketServer, WebSocket } from 'ws';
import { store } from '../store/memoryStore';
import { AlertSeverity, AlertStatus, HubStatus } from '../domain/enums';

let timer: NodeJS.Timeout | null = null;

export function startTelemetryLoop(wss: WebSocketServer): void {
  if (timer) return;

  timer = setInterval(() => {
    const state = store.getState();

    // Đồng bộ tỷ lệ lấp đầy theo số xe thực tế tại Hub (giữ nguyên khi đang giả lập OVERLOADED)
    state.hubs.forEach((hub) => {
      if (hub.status === HubStatus.OFFLINE) return;

      if (hub.status === HubStatus.OVERLOADED) {
        hub.capacityRate = Math.max(88, Math.min(95, hub.capacityRate));
      } else if (hub.totalSlots > 0) {
        const occupied = hub.availableBikes + hub.availableMotorcycles;
        /* Old integer rounding:
        hub.capacityRate = Math.max(0, Math.min(100, Math.round((occupied / hub.totalSlots) * 100)));
        */
        hub.capacityRate = Math.max(0, Math.min(100, Math.round((occupied / hub.totalSlots) * 1000) / 10));
      }

      // Kiểm tra ngưỡng an toàn [10%, 85%]
      if (hub.capacityRate > 85 || hub.capacityRate < 10) {
        hub.status = HubStatus.OVERLOADED;

        const existingAlert = state.alerts.find(
          (a) => a.hubId === hub.id && a.status === AlertStatus.OPEN
        );

        if (!existingAlert) {
          const alert = {
            id: `alert-${Date.now()}`,
            hubId: hub.id,
            severity: hub.capacityRate > 90 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
            status: AlertStatus.OPEN,
            message: `Hub ${hub.name} vượt ngưỡng an toàn (${hub.capacityRate}%)`,
            metricValue: hub.capacityRate,
            timestamp: new Date().toISOString(),
          };
          state.alerts.push(alert);

          // Phát cảnh báo quá tải tức thời
          broadcast(wss, {
            type: 'OVERLOAD_ALERT',
            payload: alert,
          });
        }
      } else {
        const hasOpenAlert = state.alerts.some(
          (a) => a.hubId === hub.id && a.status === AlertStatus.OPEN
        );
        if (!hasOpenAlert) {
          hub.status = HubStatus.ACTIVE;
        }
      }
    });

    // Phát nhịp telemetry định kỳ 5s
    broadcast(wss, {
      type: 'METRICS_UPDATE',
      payload: {
        timestamp: new Date().toISOString(),
        hubs: state.hubs,
        alerts: state.alerts,
      },
    });
  }, 5000);
}

export function stopTelemetryLoop(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function broadcast(wss: WebSocketServer, data: unknown): void {
  const message = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
