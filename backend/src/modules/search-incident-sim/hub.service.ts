import { store } from '../../store/memoryStore';
import { ChargingBooking, Hub, ParkingSlot, Vehicle } from '../../domain/models';
import { HubStatus, SpotStatus, VehicleStatus, VehicleType } from '../../domain/enums';
import {
  buildRoutePolyline,
  calculateHaversineKm,
  computeEstimatedRangeKm,
  DEFAULT_USER_LOCATION,
  isVehicleReadyForStudent,
} from './searchSim.helpers';

export interface EnrichedHub extends Hub {
  distanceKm: number;
  walkMinutes: number;
  avgBatteryLevel: number;
  availableVehiclesCount: number;
}

export interface NearbySearchResponse {
  userLocation: { latitude: number; longitude: number };
  radiusKm: number;
  hubs: EnrichedHub[];
  fallbackHubs: EnrichedHub[];
  isFallback: boolean;
  message?: string;
}

export interface HubSummaryResponse {
  hub: EnrichedHub;
  route: {
    distanceKm: number;
    walkMinutes: number;
    polyline: Array<{ lat: number; lng: number }>;
    summaryText: string;
  };
  vehicles: Vehicle[];
  slots: ParkingSlot[];
}

export interface VehicleTelemetryResponse {
  vehicle: Vehicle;
  slot: ParkingSlot | null;
  batteryVoltageV: number;
  healthStatus: 'OPTIMAL' | 'LOW_BATTERY' | 'MAINTENANCE_REQUIRED';
  lastHeartbeatSeconds: number;
  isStaleTelemetry: boolean;
  telemetryWarning: string | null;
  polledAt: string;
}

export interface ChargingSlotSuggestion {
  startTime: string;
  endTime: string;
  portId: string;
  recommendedPowerKw: number;
}

export interface NearestChargingHubSuggestion {
  hubId: string;
  name: string;
  distanceKm: number;
  availableChargingPorts: number;
  totalChargingPorts: number;
}

export interface ChargingBookingResult {
  success: boolean;
  statusCode: number;
  booking?: ChargingBooking & { estimatedCostVnd: number; hubName: string };
  message?: string;
  suggestedSlots?: ChargingSlotSuggestion[];
  nearestHubs?: NearestChargingHubSuggestion[];
}

export class HubService {
  private readonly portConsumedBookingIds: Set<string> = new Set();

  private syncBookingCache(): void {
    if (store.getState().chargingBookings.length === 0) {
      this.portConsumedBookingIds.clear();
    }
  }

  private enrichHub(hub: Hub, userLat: number, userLng: number): EnrichedHub {
    const state = store.getState();
    const hubVehicles = state.vehicles.filter((v) => v.currentHubId === hub.id);
    const availableConcrete = hubVehicles.filter((v) => v.status === VehicleStatus.AVAILABLE);
    const avgBatteryLevel =
      availableConcrete.length > 0
        ? Math.round(
            availableConcrete.reduce((sum, v) => sum + v.batteryLevel, 0) / availableConcrete.length
          )
        : 82;

    const distanceKm = calculateHaversineKm(
      userLat,
      userLng,
      hub.location.latitude,
      hub.location.longitude
    );
    const walkMinutes = Math.max(1, Math.round(distanceKm * 12));

    return {
      ...hub,
      distanceKm,
      walkMinutes,
      avgBatteryLevel,
      availableVehiclesCount: hub.availableBikes + hub.availableMotorcycles,
    };
  }

  private matchesVehicleType(hub: Hub, vehicleType?: VehicleType): boolean {
    if (vehicleType === VehicleType.ELECTRIC_BICYCLE) {
      return hub.availableBikes > 0;
    }
    if (vehicleType === VehicleType.ELECTRIC_MOTORCYCLE) {
      return hub.availableMotorcycles > 0;
    }
    return hub.availableBikes + hub.availableMotorcycles > 0;
  }

  /** Endpoint tương thích ngược GET /api/hubs/nearby trả về mảng EnrichedHub[]. */
  public getNearbyHubs(
    lat?: number,
    lng?: number,
    radiusKm = 5,
    vehicleType?: VehicleType
  ): EnrichedHub[] {
    const userLat = lat !== undefined && !Number.isNaN(lat) ? lat : DEFAULT_USER_LOCATION.latitude;
    const userLng = lng !== undefined && !Number.isNaN(lng) ? lng : DEFAULT_USER_LOCATION.longitude;

    const state = store.getState();
    return state.hubs
      .filter((hub) => hub.status !== HubStatus.OFFLINE)
      .map((hub) => this.enrichHub(hub, userLat, userLng))
      .filter((hub) => hub.distanceKm <= radiusKm && this.matchesVehicleType(hub, vehicleType))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  /** UC1 đầy đủ: hỗ trợ mô phỏng lỗi GPS/mạng (1a) và gợi ý Hub dự phòng ngoài bán kính (2a). */
  public searchNearbyWithFallback(params: {
    lat?: number;
    lng?: number;
    radiusKm?: number;
    vehicleType?: VehicleType;
    simulateGpsError?: boolean;
  }): { success: boolean; statusCode: number; data?: NearbySearchResponse; error?: string; code?: string } {
    if (params.simulateGpsError) {
      return {
        success: false,
        statusCode: 400,
        code: 'GPS_OR_NETWORK_ERROR',
        error:
          'Mất kết nối Internet hoặc chưa bật GPS thiết bị. Vui lòng bật GPS hoặc nhập tọa độ/địa điểm thủ công.',
      };
    }

    const userLat =
      params.lat !== undefined && !Number.isNaN(params.lat)
        ? params.lat
        : DEFAULT_USER_LOCATION.latitude;
    const userLng =
      params.lng !== undefined && !Number.isNaN(params.lng)
        ? params.lng
        : DEFAULT_USER_LOCATION.longitude;
    const radiusKm = params.radiusKm && params.radiusKm > 0 ? params.radiusKm : 5;

    if (userLat < -90 || userLat > 90 || userLng < -180 || userLng > 180) {
      return {
        success: false,
        statusCode: 400,
        code: 'INVALID_COORDINATES',
        error: 'Tọa độ không hợp lệ (lat ∈ [-90, 90], lng ∈ [-180, 180]).',
      };
    }

    const state = store.getState();
    const allActive = state.hubs
      .filter((hub) => hub.status !== HubStatus.OFFLINE)
      .map((hub) => this.enrichHub(hub, userLat, userLng))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const inRadius = allActive.filter(
      (hub) => hub.distanceKm <= radiusKm && this.matchesVehicleType(hub, params.vehicleType)
    );

    if (inRadius.length > 0) {
      return {
        success: true,
        statusCode: 200,
        data: {
          userLocation: { latitude: userLat, longitude: userLng },
          radiusKm,
          hubs: inRadius,
          fallbackHubs: [],
          isFallback: false,
        },
      };
    }

    // Exception 2a: Mở rộng bán kính R' để gợi ý Hub lân cận khả dụng gần nhất
    const expandedRadius = Math.max(radiusKm * 3, 15);
    const fallbackHubs = allActive
      .filter(
        (hub) =>
          hub.distanceKm <= expandedRadius && this.matchesVehicleType(hub, params.vehicleType)
      )
      .slice(0, 3);

    return {
      success: true,
      statusCode: 200,
      data: {
        userLocation: { latitude: userLat, longitude: userLng },
        radiusKm,
        hubs: [],
        fallbackHubs,
        isFallback: true,
        message:
          fallbackHubs.length > 0
            ? `Không có Hub khả dụng trong bán kính ${radiusKm} km. Đã mở rộng bán kính gợi ý ${fallbackHubs.length} Hub lân cận gần nhất.`
            : 'Hiện tại không có Hub nào có loại phương tiện phù hợp.',
      },
    };
  }

  /** UC1 (Bước 20-28): Tính lộ trình ngắn nhất & danh sách xe chi tiết tại Hub. */
  public getHubSummary(
    hubId: string,
    userLat?: number,
    userLng?: number,
    vehicleType?: VehicleType
  ): HubSummaryResponse | null {
    const state = store.getState();
    const rawHub = state.hubs.find((h) => h.id === hubId);
    if (!rawHub) return null;

    const fromLat =
      userLat !== undefined && !Number.isNaN(userLat) ? userLat : DEFAULT_USER_LOCATION.latitude;
    const fromLng =
      userLng !== undefined && !Number.isNaN(userLng) ? userLng : DEFAULT_USER_LOCATION.longitude;

    const hub = this.enrichHub(rawHub, fromLat, fromLng);
    const vehicles = state.vehicles
      .filter((v) => v.currentHubId === hubId && (!vehicleType || v.type === vehicleType))
      .map((v) => ({
        ...v,
        estimatedRangeKm: computeEstimatedRangeKm(v),
      }))
      .sort((a, b) => {
        const aReady = isVehicleReadyForStudent(a) ? 0 : 1;
        const bReady = isVehicleReadyForStudent(b) ? 0 : 1;
        if (aReady !== bReady) return aReady - bReady;
        return b.batteryLevel - a.batteryLevel;
      });

    const slots = state.slots.filter((s) => s.hubId === hubId);
    const polyline = buildRoutePolyline(fromLat, fromLng, rawHub);

    return {
      hub,
      route: {
        distanceKm: hub.distanceKm,
        walkMinutes: hub.walkMinutes,
        polyline,
        summaryText: `Cách vị trí hiện tại ${hub.distanceKm} km (~${hub.walkMinutes} phút đi bộ)`,
      },
      vehicles,
      slots,
    };
  }

  public getHubVehicles(hubId: string): Vehicle[] {
    return store
      .getState()
      .vehicles.filter((v) => v.currentHubId === hubId)
      .map((v) => ({
        ...v,
        estimatedRangeKm: computeEstimatedRangeKm(v),
      }));
  }

  /** UC2: Kiểm tra trạng thái & Telemetry mức pin chi tiết theo thời gian thực. */
  public getVehicleTelemetry(
    vehicleId: string,
    simulateStaleHeartbeat = false
  ): {
    success: boolean;
    statusCode: number;
    data?: VehicleTelemetryResponse;
    error?: string;
    vehicleStatus?: VehicleStatus;
    shouldRefreshList?: boolean;
  } {
    const state = store.getState();
    const vehicle = state.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      return {
        success: false,
        statusCode: 404,
        error: `Không tìm thấy phương tiện ${vehicleId}`,
      };
    }

    // Exception 2a: Xe vừa chuyển trạng thái không khả dụng
    if (vehicle.status !== VehicleStatus.AVAILABLE) {
      return {
        success: false,
        statusCode: 409,
        vehicleStatus: vehicle.status,
        shouldRefreshList: true,
        error: `Xe ${vehicle.plateNumber} không khả dụng (trạng thái hiện tại: ${vehicle.status}). Vui lòng chọn xe khác.`,
      };
    }

    const estimatedRangeKm = computeEstimatedRangeKm(vehicle);
    const updatedVehicle: Vehicle = {
      ...vehicle,
      estimatedRangeKm,
    };

    const slot =
      state.slots.find((s) => s.currentVehicleId === vehicleId) || null;

    // Exception 2b: Mất kết nối IoT quá 60s -> cảnh báo dữ liệu đồng bộ cũ
    /* Old random-only heartbeat:
    const lastHeartbeatSeconds = simulateStaleHeartbeat ? 78 : Math.floor(Math.random() * 12) + 2;
    */
    const parsedLastUpdated = vehicle.lastUpdated ? Date.parse(vehicle.lastUpdated) : NaN;
    const realElapsedSec = Number.isFinite(parsedLastUpdated)
      ? Math.max(0, Math.round((Date.now() - parsedLastUpdated) / 1000))
      : Math.floor(Math.random() * 12) + 2;
    const lastHeartbeatSeconds = simulateStaleHeartbeat ? 78 : realElapsedSec;
    const isStaleTelemetry = lastHeartbeatSeconds > 60;
    const telemetryWarning = isStaleTelemetry
      ? `Cảnh báo mất tín hiệu cảm biến ${lastHeartbeatSeconds}s (> 60s) — Dữ liệu pin đang đồng bộ lại.`
      : null;

    const baseVoltage = vehicle.type === VehicleType.ELECTRIC_MOTORCYCLE ? 60 : 48;
    const batteryVoltageV =
      Math.round((baseVoltage * (0.88 + (vehicle.batteryLevel / 100) * 0.16)) * 10) / 10;

    const healthStatus: VehicleTelemetryResponse['healthStatus'] =
      vehicle.batteryLevel < 20 ? 'LOW_BATTERY' : 'OPTIMAL';

    return {
      success: true,
      statusCode: 200,
      data: {
        vehicle: updatedVehicle,
        slot,
        batteryVoltageV,
        healthStatus,
        lastHeartbeatSeconds,
        isStaleTelemetry,
        telemetryWarning,
        polledAt: new Date().toISOString(),
      },
    };
  }

  /** Giữ tương thích ngược cho POST /api/charging-bookings cũ. */
  public bookCharging(
    studentId: string,
    hubId: string,
    startTime: string,
    durationMin: number,
    requiredPowerKw: number
  ): ChargingBooking {
    const res = this.createChargingBookingWithValidation({
      studentId,
      hubId,
      startTime,
      durationMin,
      requiredPowerKw,
    });
    if (res.booking) {
      return res.booking;
    }
    const state = store.getState();
    const fallbackBooking: ChargingBooking = {
      id: `chg-${Date.now()}`,
      studentId,
      hubId,
      startTime,
      durationMin,
      requiredPowerKw,
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };
    state.chargingBookings.push(fallbackBooking);
    return fallbackBooking;
  }

  /** UC7 đầy đủ: Khóa đồng thời, kiểm tra công suất & cổng sạc trống, gợi ý khung giờ / Hub thay thế. */
  public createChargingBookingWithValidation(input: {
    studentId: string;
    hubId: string;
    startTime: string;
    durationMin: number;
    requiredPowerKw: number;
    simulateOverload?: boolean;
  }): ChargingBookingResult {
    this.syncBookingCache();
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === input.hubId);
    if (!hub) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy Hub sạc được chọn.' };
    }
    if (hub.status === HubStatus.OFFLINE) {
      return { success: false, statusCode: 409, message: `Hub ${hub.name} đang ngoại tuyến.` };
    }

    if (input.durationMin < 15 || input.durationMin > 240) {
      return {
        success: false,
        statusCode: 400,
        message: 'Thời lượng sạc phải nằm trong khoảng 15 đến 240 phút.',
      };
    }
    if (input.requiredPowerKw <= 0 || input.requiredPowerKw > 22) {
      return {
        success: false,
        statusCode: 400,
        message: 'Công suất sạc yêu cầu phải từ 0.5 kW đến 22 kW.',
      };
    }

    const lockKey = `chg_hub_${input.hubId}`;
    if (!store.acquireLock(lockKey)) {
      return {
        success: false,
        statusCode: 409,
        message: 'Hệ thống đang xử lý giao dịch đặt cổng sạc tại Hub này. Vui lòng thử lại.',
        nearestHubs: this.findNearestChargingHubs(hub),
      };
    }

    try {
      const startMs = Date.parse(input.startTime) || Date.now();
      const endMs = startMs + input.durationMin * 60 * 1000;

      const overlappingBookings = state.chargingBookings.filter((b) => {
        if (b.hubId !== hub.id) return false;
        if (b.status !== 'CONFIRMED' && b.status !== 'CHARGING') return false;
        const bStart = Date.parse(b.startTime) || 0;
        const bEnd = bStart + b.durationMin * 60 * 1000;
        return bStart < endMs && startMs < bEnd;
      });

      const maxGridPowerKw = hub.totalPowerKw ?? hub.totalChargingPorts * 7.4;
      const availPowerKw = hub.availablePowerKw ?? maxGridPowerKw;
      const usedGridPowerKw = overlappingBookings.reduce((sum, b) => sum + b.requiredPowerKw, 0);
      const isPowerExceeded =
        input.requiredPowerKw > availPowerKw ||
        usedGridPowerKw + input.requiredPowerKw > maxGridPowerKw;
      const isPortExhausted =
        hub.availableChargingPorts <= 0 || overlappingBookings.length >= hub.availableChargingPorts;

      // Exception 4a: Hết cổng sạc trống hoặc quá tải công suất -> gợi ý khung giờ + Hub gần nhất
      if (input.simulateOverload || isPortExhausted || isPowerExceeded) {
        const baseSlotMs = startMs + 60 * 60 * 1000;
        const suggestedSlots: ChargingSlotSuggestion[] = [
          {
            startTime: new Date(baseSlotMs).toISOString(),
            endTime: new Date(baseSlotMs + input.durationMin * 60 * 1000).toISOString(),
            portId: `PORT-${hub.id.replace('hub-', '').toUpperCase()}-OPT1`,
            recommendedPowerKw: Math.min(input.requiredPowerKw, 3.3),
          },
          {
            startTime: new Date(baseSlotMs + 60 * 60 * 1000).toISOString(),
            endTime: new Date(baseSlotMs + (60 + input.durationMin) * 60 * 1000).toISOString(),
            portId: `PORT-${hub.id.replace('hub-', '').toUpperCase()}-OPT2`,
            recommendedPowerKw: input.requiredPowerKw,
          },
        ];

        return {
          success: false,
          statusCode: 409,
          message: input.simulateOverload
            ? `[Mô phỏng quá tải] Trạm ${hub.name} hiện không đủ công suất/cổng sạc trống trong khung giờ này.`
            : `Trạm ${hub.name} đã hết cổng sạc trống hoặc vượt ngưỡng công suất (${Math.round(usedGridPowerKw + input.requiredPowerKw)}/${Math.round(maxGridPowerKw)} kW).`,
          suggestedSlots,
          nearestHubs: this.findNearestChargingHubs(hub),
        };
      }

      // Gán cổng sạc khi check-in / đặt ngay; nếu đặt trước cho khung giờ tương lai (>15 phút) -> portId = null (UC7)
      const isFutureSlot = startMs - Date.now() > 15 * 60 * 1000;
      const freePortSlot = state.slots.find(
        (s) =>
          s.hubId === hub.id &&
          s.hasChargingPort &&
          s.status !== SpotStatus.OUT_OF_SERVICE &&
          s.status !== SpotStatus.ERROR
      );
      const portIndex = overlappingBookings.length + 1;
      const resolvedPortId =
        freePortSlot?.id ||
        `PORT-${hub.id.replace('hub-', '').toUpperCase()}-${String(portIndex).padStart(2, '0')}`;
      const portId = isFutureSlot ? null : resolvedPortId;

      const booking: ChargingBooking = {
        id: `chg-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        studentId: input.studentId,
        hubId: hub.id,
        portId,
        startTime: new Date(startMs).toISOString(),
        durationMin: input.durationMin,
        requiredPowerKw: input.requiredPowerKw,
        status: 'CONFIRMED',
        createdAt: new Date().toISOString(),
      };

      state.chargingBookings.push(booking);

      // Giữ năng lực công suất kW theo khung giờ & đồng bộ counter cổng sạc
      if (hub.availablePowerKw !== undefined) {
        hub.availablePowerKw = Math.max(0, hub.availablePowerKw - input.requiredPowerKw);
      } else {
        hub.availablePowerKw = Math.max(0, maxGridPowerKw - input.requiredPowerKw);
      }
      if (hub.availableChargingPorts > 0) {
        hub.availableChargingPorts -= 1;
        this.portConsumedBookingIds.add(booking.id);
      }

      const energyKwh = (input.requiredPowerKw * input.durationMin) / 60;
      const estimatedCostVnd = Math.max(2000, Math.round(energyKwh * 3500));

      return {
        success: true,
        statusCode: 201,
        booking: {
          ...booking,
          estimatedCostVnd,
          hubName: hub.name,
        },
        message: `Đã giữ cổng ${portId} tại ${hub.name} thành công.`,
      };
    } finally {
      store.releaseLock(lockKey);
    }
  }

  private findNearestChargingHubs(originHub: Hub): NearestChargingHubSuggestion[] {
    return store
      .getState()
      .hubs.filter(
        (h) => h.id !== originHub.id && h.status !== HubStatus.OFFLINE && h.availableChargingPorts > 0
      )
      .map((h) => ({
        hubId: h.id,
        name: h.name,
        distanceKm: calculateHaversineKm(
          originHub.location.latitude,
          originHub.location.longitude,
          h.location.latitude,
          h.location.longitude
        ),
        availableChargingPorts: h.availableChargingPorts,
        totalChargingPorts: h.totalChargingPorts,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);
  }

  public listChargingBookings(hubId?: string, studentId?: string): Array<ChargingBooking & { hubName: string }> {
    const state = store.getState();
    return state.chargingBookings
      .filter((b) => (!hubId || b.hubId === hubId) && (!studentId || b.studentId === studentId))
      .map((b) => {
        const hub = state.hubs.find((h) => h.id === b.hubId);
        return {
          ...b,
          hubName: hub?.name || b.hubId,
        };
      })
      .reverse();
  }

  public cancelChargingBooking(bookingId: string): {
    success: boolean;
    statusCode: number;
    booking?: ChargingBooking;
    message?: string;
  } {
    this.syncBookingCache();
    const state = store.getState();
    const booking = state.chargingBookings.find((b) => b.id === bookingId);
    if (!booking) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy lịch sạc cần hủy.' };
    }
    if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
      return {
        success: false,
        statusCode: 409,
        message: `Lịch sạc đang ở trạng thái ${booking.status}, không thể hủy.`,
      };
    }

    booking.status = 'CANCELLED';
    if (this.portConsumedBookingIds.has(booking.id)) {
      const hub = state.hubs.find((h) => h.id === booking.hubId);
      if (hub && hub.availableChargingPorts < hub.totalChargingPorts) {
        hub.availableChargingPorts += 1;
      }
      this.portConsumedBookingIds.delete(booking.id);
    }

    return {
      success: true,
      statusCode: 200,
      booking,
      message: 'Đã hủy lịch sạc và giải phóng cổng sạc thành công.',
    };
  }
}

export const hubService = new HubService();
