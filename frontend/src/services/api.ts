import { useState, useEffect } from 'react';
import { Hub, SystemAlert } from '../types/domain';

export async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(endpoint, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export const api = {
  // Core & Demo
  getState: () => apiFetch<any>('/api/state'),
  resetDemo: () => apiFetch<{ success: boolean; message: string }>('/api/demo/reset', { method: 'POST' }),

  // Monitoring
  simulateAlert: (hubId: string, isNoise: boolean) =>
    apiFetch<SystemAlert>('/api/alerts/simulate', {
      method: 'POST',
      body: JSON.stringify({ hubId, isNoise }),
    }),
  mitigateAlert: (id: string, resolution: 'RESOLVED' | 'AUTO_MITIGATED') =>
    apiFetch<SystemAlert>(`/api/alerts/${id}/mitigate`, {
      method: 'POST',
      body: JSON.stringify({ resolution }),
    }),

  // Booking & Trip
  reserveVehicle: (studentId: string, hubId: string, vehicleId: string) =>
    apiFetch<any>('/api/reservations/vehicle', {
      method: 'POST',
      body: JSON.stringify({ studentId, hubId, vehicleId }),
    }),
  reserveParking: (studentId: string, hubId: string, vehicleType: string, durationMinutes = 60) =>
    apiFetch<any>('/api/reservations/parking', {
      method: 'POST',
      body: JSON.stringify({ studentId, hubId, vehicleType, durationMinutes }),
    }),
  pickupTrip: (studentId: string, reservationId: string) =>
    apiFetch<any>('/api/trips/pickup', {
      method: 'POST',
      body: JSON.stringify({ studentId, reservationId }),
    }),
  returnTrip: (id: string, targetHubId: string, slotId?: string, simulatePaymentFail?: boolean, issueDesc?: string) =>
    apiFetch<any>(`/api/trips/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ targetHubId, slotId, simulatePaymentFail, issueDesc }),
    }),

  // Dispatch & Smart Charging
  createDispatch: (sourceHubId: string, targetHubId: string, vehicleIds: string[]) =>
    apiFetch<any>('/api/dispatch', {
      method: 'POST',
      body: JSON.stringify({ sourceHubId, targetHubId, vehicleIds }),
    }),
  completeDispatch: (id: string) =>
    apiFetch<any>(`/api/dispatch/${id}/complete`, { method: 'PATCH' }),
  previewSmartCharging: (hubId: string) =>
    apiFetch<any>('/api/smart-charging/preview', {
      method: 'POST',
      body: JSON.stringify({ hubId }),
    }),
  applySmartCharging: (hubId: string, vehicleIds: string[]) =>
    apiFetch<any>('/api/smart-charging/apply', {
      method: 'POST',
      body: JSON.stringify({ hubId, vehicleIds }),
    }),

  // Search, Sim & Incident
  getNearbyHubs: (lat?: number, lng?: number, radiusKm?: number, vehicleType?: string) => {
    const params = new URLSearchParams();
    if (lat) params.append('lat', lat.toString());
    if (lng) params.append('lng', lng.toString());
    if (radiusKm) params.append('radiusKm', radiusKm.toString());
    if (vehicleType) params.append('vehicleType', vehicleType);
    return apiFetch<Hub[]>(`/api/hubs/nearby?${params.toString()}`);
  },
  reportIncident: (payload: { reporterId: string; hubId: string; issueType: string; severity: string; desc?: string; vehicleId?: string; portId?: string }) =>
    apiFetch<any>('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runWhatIfSim: (areaId: string, scenarioType: string, surgePercentage: number, durationMinutes: number) =>
    apiFetch<any>('/api/simulations/what-if', {
      method: 'POST',
      body: JSON.stringify({ areaId, scenarioType, surgePercentage, durationMinutes }),
    }),
};

export function useMetricsSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const [latestMetrics, setLatestMetrics] = useState<{ hubs: Hub[]; alerts: SystemAlert[] } | null>(null);
  const [latestAlert, setLatestAlert] = useState<SystemAlert | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('emobility_auth_token');
    if (!token) {
      setIsConnected(false);
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/metrics?token=${encodeURIComponent(token)}`;
    let socket: WebSocket | null = null;
    let isDisposed = false;

    // Hoãn nhẹ khởi tạo socket để tránh React StrictMode đóng kết nối trước khi handshake xong
    const connectTimer = window.setTimeout(() => {
      if (isDisposed) return;
      try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => setIsConnected(true);
        socket.onclose = () => setIsConnected(false);
        socket.onerror = () => setIsConnected(false);

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'METRICS_UPDATE') {
              setLatestMetrics(data.payload);
            } else if (data.type === 'OVERLOAD_ALERT') {
              setLatestAlert(data.payload);
            }
          } catch (e) {
            console.error('[WebSocket] Lỗi parse dữ liệu:', e);
          }
        };
      } catch (e) {
        console.error('[WebSocket] Lỗi kết nối:', e);
      }
    }, 50);

    return () => {
      isDisposed = true;
      window.clearTimeout(connectTimer);
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, []);

  return { isConnected, latestMetrics, latestAlert };
}
