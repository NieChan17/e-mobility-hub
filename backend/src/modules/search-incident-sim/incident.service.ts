import { store } from '../../store/memoryStore';
import { AlertSeverity, VehicleStatus } from '../../domain/enums';
import { IncidentReport } from '../../domain/models';

export class IncidentService {
  public reportIncident(
    reporterId: string,
    hubId: string,
    issueType: string,
    severity: AlertSeverity,
    description: string,
    vehicleId?: string,
    portId?: string
  ): IncidentReport {
    const state = store.getState();

    const report: IncidentReport = {
      id: `inc-${Date.now()}`,
      reporterId,
      hubId,
      vehicleId,
      portId,
      issueType,
      severity,
      description,
      reportedAt: new Date().toISOString(),
    };

    if (vehicleId) {
      const vehicle = state.vehicles.find((v) => v.id === vehicleId);
      if (vehicle) {
        vehicle.status = VehicleStatus.MAINTENANCE;
      }
    }

    state.incidents.push(report);
    return report;
  }
}

export const incidentService = new IncidentService();
