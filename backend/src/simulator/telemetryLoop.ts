import { WebSocketServer, WebSocket } from 'ws';
import { store } from '../store/memoryStore';
import { AlertSeverity, AlertStatus } from '../domain/enums';

let timer: NodeJS.Timeout | null = null;

export function startTelemetryLoop(wss: WebSocketServer): void {
  if (timer) return;

  timer = setInterval(() => {
    const state = store.getState();

    // Giả lập cập nhật nhẹ tỷ lệ lấp đầy ngẫu nhiên và pin xe
    state.hubs.forEach((hub) => {
      const delta = (Math.random() - 0.5) * 4;
      hub.capacityRate = Math.max(5, Math.min(95, Math.round(hub.capacityRate + delta)));

      // Kiểm tra ngưỡng an toàn [10%, 85%]
      if (hub.capacityRate > 85 || hub.capacityRate < 10) {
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
