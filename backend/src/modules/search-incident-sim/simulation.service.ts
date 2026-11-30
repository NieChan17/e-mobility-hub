import { store, AppState } from '../../store/memoryStore';
import { SimulationResult } from '../../domain/models';

export class SimulationService {
  public runWhatIfSimulation(
    areaId: string,
    scenarioType: string,
    surgePercentage: number,
    durationMinutes: number
  ): SimulationResult {
    // Ràng buộc số 5 trong README.md: Sao chép sâu trạng thái bằng structuredClone để không làm hỏng dữ liệu thật
    const clonedState: AppState = structuredClone(store.getState());

    const targetHub = clonedState.hubs.find((h) => h.id === areaId) || clonedState.hubs[0];
    const projectedDemand = Math.round((targetHub.totalSlots * (surgePercentage / 100)));
    const deficitCount = Math.max(0, projectedDemand - (targetHub.availableBikes + targetHub.availableMotorcycles));

    // Tìm các Hub lân cận có thể điều phối chi viện
    const otherHubs = clonedState.hubs.filter((h) => h.id !== targetHub.id);
    const donorHub = otherHubs[0];

    return {
      scenarioType,
      areaId,
      surgePercentage,
      durationMinutes,
      projectedDeficitHubs: [
        {
          hubId: targetHub.id,
          name: targetHub.name,
          deficitCount,
        },
      ],
      projectedOverloadHubs: targetHub.capacityRate > 80 ? [
        {
          hubId: targetHub.id,
          name: targetHub.name,
          overflowCount: 5,
        },
      ] : [],
      recommendations: donorHub
        ? [
            {
              sourceHubId: donorHub.id,
              targetHubId: targetHub.id,
              vehicleCount: Math.min(donorHub.availableBikes, deficitCount || 5),
            },
          ]
        : [],
    };
  }
}

export const simulationService = new SimulationService();
