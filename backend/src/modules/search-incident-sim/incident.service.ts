import { store } from '../../store/memoryStore';
import {
  AlertSeverity,
  ReservationStatus,
  SpotStatus,
  VehicleStatus,
  VehicleType,
} from '../../domain/enums';
import { Hub, IncidentReport, StudentNotification } from '../../domain/models';

export type IncidentWorkflowStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface IncidentWorkflowMeta {
  status: IncidentWorkflowStatus;
  hardwareLocked: boolean;
  lockedPortOnHub: boolean;
  technicianName?: string;
  fixPlan?: string;
  affectedBookingsCount: number;
  affectedStudentsNotified: string[];
  iotLog: string[];
  resolutionNote?: string;
}

export interface EnrichedIncidentReport extends IncidentReport {
  hubName: string;
  vehiclePlate?: string;
  workflowStatus: IncidentWorkflowStatus;
  hardwareLocked: boolean;
  technicianName?: string;
  fixPlan?: string;
  affectedBookingsCount: number;
  affectedStudentsNotified: string[];
  iotLog: string[];
  resolutionNote?: string;
}

export class IncidentService {
  private readonly workflowMetaMap: Map<string, IncidentWorkflowMeta> = new Map();

  private syncMetaWithStore(): void {
    if (store.getState().incidents.length === 0) {
      this.workflowMetaMap.clear();
    }
  }

  private adjustHubVehicleCount(hub: Hub, type: VehicleType, delta: number): void {
    if (type === VehicleType.ELECTRIC_BICYCLE) {
      hub.availableBikes = Math.max(0, hub.availableBikes + delta);
    } else {
      hub.availableMotorcycles = Math.max(0, hub.availableMotorcycles + delta);
    }
    const total = hub.availableBikes + hub.availableMotorcycles;
    if (hub.totalSlots > 0) {
      hub.capacityRate = Math.max(0, Math.min(100, Math.round((total / hub.totalSlots) * 100)));
    }
  }

  private findAffectedStudents(hubId: string, vehicleId?: string, portId?: string): string[] {
    const state = store.getState();
    const affected = new Set<string>();

    state.reservations.forEach((r) => {
      const isActive =
        r.status === ReservationStatus.PENDING ||
        r.status === ReservationStatus.ACTIVE ||
        r.status === ReservationStatus.CONFIRMED;
      if (!isActive) return;
      if (vehicleId && r.vehicleId === vehicleId) {
        affected.add(r.studentId);
      } else if (!vehicleId && r.hubId === hubId) {
        affected.add(r.studentId);
      }
    });

    state.chargingBookings.forEach((b) => {
      if (b.status !== 'PENDING' && b.status !== 'CONFIRMED') return;
      if ((portId && b.portId === portId) || b.hubId === hubId) {
        affected.add(b.studentId);
      }
    });

    return Array.from(affected);
  }

  private getOrInitMeta(incident: IncidentReport): IncidentWorkflowMeta {
    const existing = this.workflowMetaMap.get(incident.id);
    if (existing) return existing;

    const status: IncidentWorkflowStatus = incident.resolvedAt ? 'RESOLVED' : 'OPEN';
    const meta: IncidentWorkflowMeta = {
      status,
      hardwareLocked: Boolean(incident.vehicleId || incident.portId),
      lockedPortOnHub: false,
      affectedBookingsCount: 0,
      affectedStudentsNotified: [],
      iotLog: [
        `[${incident.reportedAt}] Ghi nhận ticket sự cố ${incident.issueType} (${incident.severity})`,
      ],
    };
    this.workflowMetaMap.set(incident.id, meta);
    return meta;
  }

  private enrich(incident: IncidentReport): EnrichedIncidentReport {
    const state = store.getState();
    const hub = state.hubs.find((h) => h.id === incident.hubId);
    const vehicle = incident.vehicleId
      ? state.vehicles.find((v) => v.id === incident.vehicleId)
      : undefined;
    const meta = this.getOrInitMeta(incident);

    return {
      ...incident,
      hubName: hub?.name || incident.hubId,
      vehiclePlate: vehicle?.plateNumber,
      workflowStatus: incident.resolvedAt ? 'RESOLVED' : meta.status,
      hardwareLocked: meta.hardwareLocked,
      technicianName: meta.technicianName,
      fixPlan: meta.fixPlan,
      affectedBookingsCount: meta.affectedBookingsCount,
      affectedStudentsNotified: meta.affectedStudentsNotified,
      iotLog: meta.iotLog,
      resolutionNote: meta.resolutionNote,
    };
  }

  /** UC11: Tiếp nhận báo cáo sự cố (từ Sinh viên hoặc Hệ thống/Operator). */
  public reportIncident(
    reporterId: string,
    hubId: string,
    issueType: string,
    severity: AlertSeverity,
    description: string,
    vehicleId?: string,
    portId?: string
  ): EnrichedIncidentReport {
    this.syncMetaWithStore();
    const state = store.getState();
    const now = new Date().toISOString();

    const report: IncidentReport = {
      id: `inc-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      reporterId,
      hubId,
      vehicleId: vehicleId || undefined,
      portId: portId || undefined,
      issueType,
      severity,
      description,
      reportedAt: now,
    };

    const iotLog: string[] = [
      `[${now}] Tiếp nhận báo cáo ${issueType} mức ${severity} tại ${hubId}`,
    ];
    let hardwareLocked = false;
    let lockedPortOnHub = false;

    const hub = state.hubs.find((h) => h.id === hubId);

    if (vehicleId) {
      const vehicle = state.vehicles.find((v) => v.id === vehicleId);
      if (vehicle) {
        const wasAvailable = vehicle.status === VehicleStatus.AVAILABLE;
        vehicle.status = VehicleStatus.MAINTENANCE;
        if (wasAvailable && hub) {
          this.adjustHubVehicleCount(hub, vehicle.type, -1);
        }
        hardwareLocked = true;
        iotLog.push(
          `[${now}] IoT Gateway: Đã khóa xe ${vehicle.plateNumber} -> MAINTENANCE`
        );
      }
    }

    if (portId || issueType === 'CHARGING_PORT_ERROR' || issueType === 'BROKEN_LOCK') {
      const slot = portId ? state.slots.find((s) => s.id === portId) : undefined;
      if (slot && slot.status !== SpotStatus.OUT_OF_SERVICE) {
        slot.status = SpotStatus.OUT_OF_SERVICE;
        hardwareLocked = true;
        iotLog.push(`[${now}] IoT Gateway: Khóa trụ/cổng ${slot.slotNumber} -> OUT_OF_SERVICE`);
      }
      if (hub && hub.availableChargingPorts > 0 && (portId || issueType === 'CHARGING_PORT_ERROR')) {
        hub.availableChargingPorts -= 1;
        lockedPortOnHub = true;
        hardwareLocked = true;
        iotLog.push(
          `[${now}] Cập nhật trạm ${hub.name}: availableChargingPorts = ${hub.availableChargingPorts}`
        );
      }
    }

    const affectedStudents = this.findAffectedStudents(hubId, vehicleId, portId);
    if (affectedStudents.length > 0) {
      iotLog.push(
        `[${now}] Cảnh báo ${affectedStudents.length} sinh viên bị ảnh hưởng (${affectedStudents.join(', ')}) và gửi lịch dự phòng`
      );
    }

    state.incidents.push(report);
    this.workflowMetaMap.set(report.id, {
      status: 'OPEN',
      hardwareLocked,
      lockedPortOnHub,
      affectedBookingsCount: affectedStudents.length,
      affectedStudentsNotified: affectedStudents,
      iotLog,
    });

    return this.enrich(report);
  }

  public listIncidents(filters?: { hubId?: string; status?: string }): EnrichedIncidentReport[] {
    this.syncMetaWithStore();
    const state = store.getState();
    return state.incidents
      .map((inc) => this.enrich(inc))
      .filter((item) => {
        if (filters?.hubId && item.hubId !== filters.hubId) return false;
        if (filters?.status && filters.status !== 'ALL' && item.workflowStatus !== filters.status) {
          return false;
        }
        return true;
      })
      .reverse();
  }

  /** UC11 (Bước 9-17): Operator chuyển trạng thái MAINTENANCE, khóa phần cứng & cảnh báo SV. */
  public lockHardwareForIncident(incidentId: string): {
    success: boolean;
    statusCode: number;
    data?: EnrichedIncidentReport;
    message?: string;
  } {
    this.syncMetaWithStore();
    const state = store.getState();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy sự cố.' };
    }
    if (incident.resolvedAt) {
      return { success: false, statusCode: 409, message: 'Sự cố này đã được đóng trước đó.' };
    }

    const meta = this.getOrInitMeta(incident);
    const now = new Date().toISOString();
    const hub = state.hubs.find((h) => h.id === incident.hubId);

    if (incident.vehicleId) {
      const vehicle = state.vehicles.find((v) => v.id === incident.vehicleId);
      if (vehicle && vehicle.status !== VehicleStatus.MAINTENANCE) {
        const wasAvailable = vehicle.status === VehicleStatus.AVAILABLE;
        vehicle.status = VehicleStatus.MAINTENANCE;
        if (wasAvailable && hub) {
          this.adjustHubVehicleCount(hub, vehicle.type, -1);
        }
      }
    }

    if (incident.portId) {
      const slot = state.slots.find((s) => s.id === incident.portId);
      if (slot) slot.status = SpotStatus.ERROR;

      // Chuyển lịch các đơn UC7 đang gán cổng lỗi sang cổng dự phòng & gửi thông báo sinh viên
      const affectedBookings = state.chargingBookings.filter(
        (b) => b.hubId === incident.hubId && b.portId === incident.portId && b.status === 'CONFIRMED'
      );
      const backupPorts = state.slots.filter(
        (s) =>
          s.hubId === incident.hubId &&
          s.hasChargingPort &&
          s.id !== incident.portId &&
          s.status !== SpotStatus.ERROR &&
          s.status !== SpotStatus.OUT_OF_SERVICE
      );
      affectedBookings.forEach((booking, idx) => {
        const backup = backupPorts[idx] || backupPorts[0];
        const newPortId =
          backup?.id ||
          `PORT-${incident.hubId.replace('hub-', '').toUpperCase()}-BK${idx + 1}`;
        booking.portId = newPortId;
        const notif: StudentNotification = {
          id: `notif-inc-${Date.now()}-${idx}`,
          userId: booking.studentId,
          title: 'Cổng sạc gặp sự cố — Đã chuyển cổng dự phòng',
          message: `Đơn sạc ${booking.id} tại ${hub?.name || incident.hubId} đã được chuyển từ ${incident.portId} sang cổng dự phòng ${newPortId}.`,
          type: 'INCIDENT_PORT_REASSIGNED',
          relatedId: booking.id,
          createdAt: now,
          read: false,
        };
        state.notifications.push(notif);
      });
    }

    if (!meta.lockedPortOnHub && hub && hub.availableChargingPorts > 0 && incident.portId) {
      hub.availableChargingPorts -= 1;
      meta.lockedPortOnHub = true;
    }

    meta.hardwareLocked = true;
    meta.status = 'IN_PROGRESS';

    const affected = this.findAffectedStudents(incident.hubId, incident.vehicleId, incident.portId);
    meta.affectedBookingsCount = affected.length;
    meta.affectedStudentsNotified = affected;

    meta.iotLog.push(
      `[${now}] Operator xác nhận khóa thiết bị qua IoT Gateway -> MAINTENANCE.${
        affected.length > 0
          ? ` Đã gửi thông báo chuyển lịch dự phòng cho: ${affected.join(', ')}.`
          : ' Không có lịch đặt trước bị ảnh hưởng.'
      }`
    );

    return {
      success: true,
      statusCode: 200,
      data: this.enrich(incident),
      message: 'Đã khóa thiết bị qua IoT Gateway và kiểm tra danh sách sinh viên bị ảnh hưởng.',
    };
  }

  /** UC11 (Bước 18-20): Phân công kỹ thuật viên & ghi nhận phương án khắc phục. */
  public assignTechnicianPlan(
    incidentId: string,
    technicianName: string,
    fixPlan: string
  ): {
    success: boolean;
    statusCode: number;
    data?: EnrichedIncidentReport;
    message?: string;
  } {
    this.syncMetaWithStore();
    const state = store.getState();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy sự cố.' };
    }
    if (incident.resolvedAt) {
      return { success: false, statusCode: 409, message: 'Sự cố đã hoàn tất trước đó.' };
    }

    const meta = this.getOrInitMeta(incident);
    const now = new Date().toISOString();
    meta.technicianName = technicianName;
    meta.fixPlan = fixPlan;
    meta.status = 'IN_PROGRESS';
    meta.iotLog.push(`[${now}] Phân công KTV "${technicianName}" — Phương án: ${fixPlan}`);

    return {
      success: true,
      statusCode: 200,
      data: this.enrich(incident),
      message: `Đã phân công kỹ thuật viên ${technicianName} xử lý sự cố.`,
    };
  }

  /** UC11 (Bước 21-27): Hoàn tất sửa chữa, mở khóa thiết bị về ACTIVE/AVAILABLE. */
  public resolveIncident(
    incidentId: string,
    resolutionNote = 'Đã kiểm tra kỹ thuật và khắc phục hoàn toàn'
  ): {
    success: boolean;
    statusCode: number;
    data?: EnrichedIncidentReport;
    message?: string;
  } {
    this.syncMetaWithStore();
    const state = store.getState();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      return { success: false, statusCode: 404, message: 'Không tìm thấy sự cố.' };
    }
    if (incident.resolvedAt) {
      return { success: false, statusCode: 409, message: 'Sự cố đã được giải quyết trước đó.' };
    }

    const meta = this.getOrInitMeta(incident);
    const now = new Date().toISOString();
    const hub = state.hubs.find((h) => h.id === incident.hubId);

    if (incident.vehicleId) {
      const vehicle = state.vehicles.find((v) => v.id === incident.vehicleId);
      if (vehicle && vehicle.status === VehicleStatus.MAINTENANCE) {
        vehicle.status = VehicleStatus.AVAILABLE;
        vehicle.lastMaintainedAt = now;
        if (hub) {
          this.adjustHubVehicleCount(hub, vehicle.type, +1);
        }
        meta.iotLog.push(
          `[${now}] IoT Gateway: Mở lại xe ${vehicle.plateNumber} -> AVAILABLE`
        );
      }
    }

    if (incident.portId) {
      const slot = state.slots.find((s) => s.id === incident.portId);
      if (slot && slot.status === SpotStatus.OUT_OF_SERVICE) {
        slot.status = SpotStatus.AVAILABLE;
        meta.iotLog.push(`[${now}] IoT Gateway: Mở lại trụ ${slot.slotNumber} -> AVAILABLE`);
      }
    }

    if (meta.lockedPortOnHub && hub && hub.availableChargingPorts < hub.totalChargingPorts) {
      hub.availableChargingPorts += 1;
      meta.lockedPortOnHub = false;
    }

    incident.resolvedAt = now;
    meta.hardwareLocked = false;
    meta.status = 'RESOLVED';
    meta.resolutionNote = resolutionNote;
    meta.iotLog.push(`[${now}] Đóng sự cố (RESOLVED): ${resolutionNote}`);

    return {
      success: true,
      statusCode: 200,
      data: this.enrich(incident),
      message: 'Xử lý sự cố hoàn tất! Thiết bị đã trở về trạng thái hoạt động bình thường.',
    };
  }
}

export const incidentService = new IncidentService();
