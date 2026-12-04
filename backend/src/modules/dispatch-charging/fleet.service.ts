import { store } from '../../store/memoryStore';
import { AlertSeverity, AlertStatus, HubStatus, VehicleStatus, VehicleType } from '../../domain/enums';
import { DispatchOrder, Hub, IncidentReport, Vehicle } from '../../domain/models';

export type DispatchItemStatus = 'RESERVED' | 'IN_TRANSIT' | 'ARRIVED' | 'FAILED';

export interface DispatchItemRecord {
  vehicleId: string;
  plateNumber: string;
  type: VehicleType;
  status: DispatchItemStatus;
  failureReason?: string;
}

export interface EnrichedDispatchOrder extends DispatchOrder {
  items: DispatchItemRecord[];
}

export interface FleetServiceResult<T = unknown> {
  success: boolean;
  statusCode: number;
  data?: T;
  message?: string;
  suggestions?: Hub[];
}

export class FleetService {
  private orderItems: Map<string, DispatchItemRecord[]> = new Map();
  private reservedIncomingByHub: Map<string, number> = new Map();

  /** Đồng bộ metadata nội bộ nếu MemoryStore vừa được reset qua /api/demo/reset. */
  private syncMetadataWithStore(): void {
    if (store.getState().dispatchOrders.length === 0) {
      this.orderItems.clear();
      this.reservedIncomingByHub.clear();
    }
  }

  private getReservedIncoming(hubId: string): number {
    return this.reservedIncomingByHub.get(hubId) ?? 0;
  }

  private addReservedIncoming(hubId: string, delta: number): void {
    const next = Math.max(0, this.getReservedIncoming(hubId) + delta);
    this.reservedIncomingByHub.set(hubId, next);
  }

  /** Tính sức chứa còn trống thực tế tại Hub đích (trả về 0 nếu Hub đang quá tải hoặc ngừng hoạt động). */
  public getAvailableTargetCapacity(hub: Hub): number {
    if (hub.status === HubStatus.OVERLOADED || hub.status === HubStatus.OFFLINE || hub.capacityRate > 85) {
      return 0;
    }
    const occupied = hub.availableBikes + hub.availableMotorcycles;
    const reservedIncoming = this.getReservedIncoming(hub.id);
    return Math.max(0, hub.totalSlots - occupied - reservedIncoming);
  }

  private adjustHubAvailability(hub: Hub, vehicleType: VehicleType, delta: number): void {
    if (vehicleType === VehicleType.ELECTRIC_BICYCLE) {
      hub.availableBikes = Math.max(0, hub.availableBikes + delta);
    } else {
      hub.availableMotorcycles = Math.max(0, hub.availableMotorcycles + delta);
    }
    const deltaPct = hub.totalSlots > 0 ? Math.round((delta / hub.totalSlots) * 100) : 0;
    hub.capacityRate = Math.max(0, Math.min(100, hub.capacityRate + deltaPct));

    if (hub.status !== HubStatus.OFFLINE) {
      if (hub.capacityRate > 85 || hub.capacityRate < 10) {
        hub.status = HubStatus.OVERLOADED;
      } else {
        const hasOpenAlert = store
          .getState()
          .alerts.some((a) => a.hubId === hub.id && a.status === AlertStatus.OPEN);
        if (!hasOpenAlert) {
          hub.status = HubStatus.ACTIVE;
        }
      }
    }
  }

  private suggestAlternativeHubs(excludeHubId: string): Hub[] {
    return store
      .getState()
      .hubs.filter(
        (h) =>
          h.id !== excludeHubId &&
          h.status === HubStatus.ACTIVE &&
          h.capacityRate <= 85 &&
          h.availableBikes + h.availableMotorcycles > 0
      );
  }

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

  private buildDefaultItems(order: DispatchOrder): DispatchItemRecord[] {
    const vehicles = store.getState().vehicles;
    return order.vehicleIds.map((vid) => {
      const v = vehicles.find((item) => item.id === vid);
      return {
        vehicleId: vid,
        plateNumber: v?.plateNumber ?? vid,
        type: v?.type ?? VehicleType.ELECTRIC_BICYCLE,
        status: order.status === 'COMPLETED' ? 'ARRIVED' : order.status === 'IN_TRANSIT' ? 'IN_TRANSIT' : 'RESERVED',
      };
    });
  }

  private getOrInitItems(order: DispatchOrder): DispatchItemRecord[] {
    const existing = this.orderItems.get(order.id);
    if (existing) return existing;
    const created = this.buildDefaultItems(order);
    this.orderItems.set(order.id, created);
    return created;
  }

  private recordIncident(hubId: string, vehicleId: string, description: string): void {
    const incident: IncidentReport = {
      id: `inc-disp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      reporterId: 'operator-dispatch',
      hubId,
      vehicleId,
      issueType: 'DISPATCH_TRANSIT_FAILURE',
      severity: AlertSeverity.WARNING,
      description,
      reportedAt: new Date().toISOString(),
    };
    store.getState().incidents.push(incident);
  }

  private finalizeIfAllResolved(order: DispatchOrder, items: DispatchItemRecord[]): void {
    const allResolved = items.every((item) => item.status === 'ARRIVED' || item.status === 'FAILED');
    if (allResolved) {
      /* Old status always COMPLETED:
      order.status = 'COMPLETED';
      */
      const hasArrived = items.some((item) => item.status === 'ARRIVED');
      const hasFailed = items.some((item) => item.status === 'FAILED');
      order.status = hasArrived && hasFailed ? 'PARTIALLY_COMPLETED' : 'COMPLETED';
      order.completedAt = new Date().toISOString();
    }
  }

  public getDispatchOrders(): { orders: EnrichedDispatchOrder[]; reservedIncomingByHub: Record<string, number> } {
    this.syncMetadataWithStore();
    const state = store.getState();
    const orders = state.dispatchOrders.map((order) => ({
      ...order,
      items: this.getOrInitItems(order),
    }));
    return {
      orders,
      reservedIncomingByHub: Object.fromEntries(this.reservedIncomingByHub.entries()),
    };
  }

  public validateDispatchRequest(
    sourceHubId: string,
    targetHubId: string,
    vehicleIds: string[],
    ignoreLockCheck = false
  ): FleetServiceResult<{
    sourceHub: Hub;
    targetHub: Hub;
    vehicles: Vehicle[];
    remainingTargetCapacity: number;
  }> {
    this.syncMetadataWithStore();
    const state = store.getState();

    if (!sourceHubId || !targetHubId || sourceHubId === targetHubId) {
      return {
        success: false,
        statusCode: 400,
        message: 'Hub xuất phát và Hub tiếp nhận phải hợp lệ và khác nhau',
      };
    }

    const uniqueIds = Array.from(new Set(vehicleIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { success: false, statusCode: 400, message: 'Danh sách phương tiện điều phối không được rỗng' };
    }

    const sourceHub = state.hubs.find((h) => h.id === sourceHubId);
    const targetHub = state.hubs.find((h) => h.id === targetHubId);
    if (!sourceHub || !targetHub) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy Hub xuất phát hoặc Hub tiếp nhận' };
    }

    const selectedVehicles: Vehicle[] = [];
    for (const vid of uniqueIds) {
      const vehicle = state.vehicles.find((v) => v.id === vid && v.currentHubId === sourceHubId);
      if (!vehicle) {
        return {
          success: false,
          statusCode: 409,
          message: `Phương tiện ${vid} không thuộc Hub xuất phát hoặc không tồn tại`,
          suggestions: this.suggestAlternativeHubs(sourceHubId),
        };
      }
      if (vehicle.status !== VehicleStatus.AVAILABLE || (!ignoreLockCheck && store.isLocked(`veh_${vid}`))) {
        return {
          success: false,
          statusCode: 409,
          message: `Phương tiện ${vehicle.plateNumber} (${vid}) đang ở trạng thái ${vehicle.status}, không thể điều phối`,
          suggestions: this.suggestAlternativeHubs(sourceHubId),
        };
      }
      selectedVehicles.push(vehicle);
    }

    const availableCapacity = this.getAvailableTargetCapacity(targetHub);
    if (availableCapacity < uniqueIds.length) {
      return {
        success: false,
        statusCode: 409,
        message: `Hub đích ${targetHub.name} chỉ còn ${availableCapacity} chỗ trống, không đủ tiếp nhận ${uniqueIds.length} xe`,
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        sourceHub,
        targetHub,
        vehicles: selectedVehicles,
        remainingTargetCapacity: availableCapacity - uniqueIds.length,
      },
    };
  }

  public createDispatchOrder(
    sourceHubId: string,
    targetHubId: string,
    vehicleIds: string[]
  ): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const uniqueIds = Array.from(new Set(vehicleIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { success: false, statusCode: 400, message: 'Danh sách phương tiện điều phối không được rỗng' };
    }

    const locks = this.acquireVehicleLocks(uniqueIds);
    if (!locks) {
      return {
        success: false,
        statusCode: 409,
        message: 'Một hoặc nhiều phương tiện đang được thao tác đồng thời, vui lòng thử lại',
        suggestions: this.suggestAlternativeHubs(sourceHubId),
      };
    }

    try {
      const validation = this.validateDispatchRequest(sourceHubId, targetHubId, uniqueIds, true);
      if (!validation.success || !validation.data) {
        return {
          success: false,
          statusCode: validation.statusCode,
          message: validation.message,
          suggestions: validation.suggestions,
        };
      }

      // Lưu ý: bỏ qua check isLocked vì chính hàm này đang giữ lock trong block try
      const { vehicles } = validation.data;
      const items: DispatchItemRecord[] = vehicles.map((v) => {
        v.status = VehicleStatus.RESERVED_FOR_DISPATCH;
        return {
          vehicleId: v.id,
          plateNumber: v.plateNumber,
          type: v.type,
          status: 'RESERVED',
        };
      });

      this.addReservedIncoming(targetHubId, vehicles.length);

      const order: DispatchOrder = {
        id: `disp-${Date.now()}`,
        sourceHubId,
        targetHubId,
        vehicleIds: uniqueIds,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };

      store.getState().dispatchOrders.push(order);
      this.orderItems.set(order.id, items);

      return { success: true, statusCode: 201, data: { ...order, items } };
    } finally {
      locks.forEach((key) => store.releaseLock(key));
    }
  }

  public cancelDispatchOrder(orderId: string): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);
    if (!order) {
      return { success: false, statusCode: 404, message: 'Lệnh điều phối không tồn tại' };
    }
    if (order.status !== 'PENDING') {
      return { success: false, statusCode: 409, message: 'Chỉ có thể hủy lệnh khi chưa rời Hub xuất phát' };
    }

    const items = this.getOrInitItems(order);
    items.forEach((item) => {
      const vehicle = state.vehicles.find((v) => v.id === item.vehicleId);
      if (vehicle && vehicle.status === VehicleStatus.RESERVED_FOR_DISPATCH) {
        vehicle.status = VehicleStatus.AVAILABLE;
      }
      item.status = 'FAILED';
      item.failureReason = 'Đã hủy lệnh điều phối';
    });

    this.addReservedIncoming(order.targetHubId, -order.vehicleIds.length);
    order.status = 'CANCELLED';
    order.completedAt = new Date().toISOString();

    return { success: true, statusCode: 200, data: { ...order, items } };
  }

  public startDispatchTransit(
    orderId: string,
    departedIds?: string[],
    failedAtSourceIds: string[] = []
  ): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);
    if (!order) {
      return { success: false, statusCode: 404, message: 'Lệnh điều phối không tồn tại' };
    }
    if (order.status !== 'PENDING') {
      return { success: false, statusCode: 409, message: `Lệnh đang ở trạng thái ${order.status}, không thể xuất phát` };
    }

    const sourceHub = state.hubs.find((h) => h.id === order.sourceHubId);
    const items = this.getOrInitItems(order);
    const failedSet = new Set(failedAtSourceIds);
    const departedSet = departedIds
      ? new Set(departedIds)
      : new Set(order.vehicleIds.filter((id) => !failedSet.has(id)));

    if (departedIds) {
      const missingIds = order.vehicleIds.filter((id) => !departedSet.has(id) && !failedSet.has(id));
      if (missingIds.length > 0) {
        return {
          success: false,
          statusCode: 400,
          message: `Danh sách xuất phát/lỗi còn thiếu phương tiện: ${missingIds.join(', ')}`,
        };
      }
    }

    items.forEach((item) => {
      const vehicle = state.vehicles.find((v) => v.id === item.vehicleId);
      if (!vehicle) return;

      if (failedSet.has(item.vehicleId)) {
        vehicle.status = VehicleStatus.MAINTENANCE;
        if (sourceHub) this.adjustHubAvailability(sourceHub, vehicle.type, -1);
        this.addReservedIncoming(order.targetHubId, -1);
        this.recordIncident(order.sourceHubId, vehicle.id, `Xe ${vehicle.plateNumber} gặp lỗi tại Hub nguồn khi xuất phát`);
        item.status = 'FAILED';
        item.failureReason = 'Lỗi kỹ thuật tại Hub xuất phát';
      } else if (departedSet.has(item.vehicleId)) {
        vehicle.status = VehicleStatus.IN_TRANSIT;
        if (sourceHub) this.adjustHubAvailability(sourceHub, vehicle.type, -1);
        item.status = 'IN_TRANSIT';
      }
    });

    order.status = 'IN_TRANSIT';
    this.finalizeIfAllResolved(order, items);

    return { success: true, statusCode: 200, data: { ...order, items } };
  }

  public processVehicleArrival(orderId: string, vehicleId: string): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);
    if (!order) {
      return { success: false, statusCode: 404, message: 'Lệnh điều phối không tồn tại' };
    }
    if (order.status === 'COMPLETED' || order.status === 'PARTIALLY_COMPLETED' || order.status === 'CANCELLED') {
      return { success: false, statusCode: 409, message: `Lệnh điều phối đã kết thúc (${order.status})` };
    }

    const items = this.getOrInitItems(order);
    const item = items.find((i) => i.vehicleId === vehicleId);
    const vehicle = state.vehicles.find((v) => v.id === vehicleId);
    if (!item || !vehicle) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy phương tiện trong lệnh điều phối' };
    }
    if (item.status === 'ARRIVED' || item.status === 'FAILED') {
      return { success: false, statusCode: 409, message: 'Phương tiện này đã được xác nhận trước đó' };
    }

    if (order.status === 'PENDING') {
      const sourceHub = state.hubs.find((h) => h.id === order.sourceHubId);
      if (sourceHub) this.adjustHubAvailability(sourceHub, vehicle.type, -1);
    }

    vehicle.currentHubId = order.targetHubId;
    vehicle.status = VehicleStatus.AVAILABLE;
    this.addReservedIncoming(order.targetHubId, -1);

    const targetHub = state.hubs.find((h) => h.id === order.targetHubId);
    if (targetHub) this.adjustHubAvailability(targetHub, vehicle.type, 1);

    item.status = 'ARRIVED';
    this.finalizeIfAllResolved(order, items);

    return { success: true, statusCode: 200, data: { ...order, items } };
  }

  public handleTransitFailure(
    orderId: string,
    vehicleId: string,
    reason = 'Sự cố trên đường điều phối'
  ): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);
    if (!order) {
      return { success: false, statusCode: 404, message: 'Lệnh điều phối không tồn tại' };
    }
    if (order.status === 'COMPLETED' || order.status === 'PARTIALLY_COMPLETED' || order.status === 'CANCELLED') {
      return { success: false, statusCode: 409, message: `Lệnh điều phối đã kết thúc (${order.status})` };
    }

    const items = this.getOrInitItems(order);
    const item = items.find((i) => i.vehicleId === vehicleId);
    const vehicle = state.vehicles.find((v) => v.id === vehicleId);
    if (!item || !vehicle) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy phương tiện trong lệnh điều phối' };
    }
    if (item.status === 'ARRIVED' || item.status === 'FAILED') {
      return { success: false, statusCode: 409, message: 'Phương tiện này đã được xác nhận trước đó' };
    }

    if (order.status === 'PENDING') {
      const sourceHub = state.hubs.find((h) => h.id === order.sourceHubId);
      if (sourceHub) this.adjustHubAvailability(sourceHub, vehicle.type, -1);
    }

    vehicle.status = VehicleStatus.MAINTENANCE;
    this.addReservedIncoming(order.targetHubId, -1);
    this.recordIncident(order.targetHubId, vehicle.id, `${vehicle.plateNumber}: ${reason}`);

    item.status = 'FAILED';
    item.failureReason = reason;
    this.finalizeIfAllResolved(order, items);

    return { success: true, statusCode: 200, data: { ...order, items } };
  }

  public completeDispatchOrder(orderId: string): FleetServiceResult<EnrichedDispatchOrder> {
    this.syncMetadataWithStore();
    const state = store.getState();
    const order = state.dispatchOrders.find((o) => o.id === orderId);

    if (!order) {
      return { success: false, statusCode: 404, message: 'Lệnh điều phối không tồn tại' };
    }
    if (order.status === 'COMPLETED' || order.status === 'PARTIALLY_COMPLETED' || order.status === 'CANCELLED') {
      return { success: false, statusCode: 409, message: `Lệnh điều phối đã ở trạng thái ${order.status}` };
    }

    const sourceHub = state.hubs.find((h) => h.id === order.sourceHubId);
    const targetHub = state.hubs.find((h) => h.id === order.targetHubId);
    const items = this.getOrInitItems(order);

    items.forEach((item) => {
      if (item.status === 'ARRIVED' || item.status === 'FAILED') return;
      const vehicle = state.vehicles.find((v) => v.id === item.vehicleId);
      if (!vehicle) return;

      if (item.status === 'RESERVED' && sourceHub) {
        this.adjustHubAvailability(sourceHub, vehicle.type, -1);
      }

      vehicle.currentHubId = order.targetHubId;
      vehicle.status = VehicleStatus.AVAILABLE;
      this.addReservedIncoming(order.targetHubId, -1);
      if (targetHub) {
        this.adjustHubAvailability(targetHub, vehicle.type, 1);
      }
      item.status = 'ARRIVED';
    });

    order.status = 'COMPLETED';
    order.completedAt = new Date().toISOString();

    return { success: true, statusCode: 200, data: { ...order, items } };
  }
}

export const fleetService = new FleetService();
