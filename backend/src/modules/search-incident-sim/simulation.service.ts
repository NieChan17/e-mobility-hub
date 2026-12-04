import { store, AppState } from '../../store/memoryStore';
import { SimulationResult, Vehicle } from '../../domain/models';
import { VehicleStatus } from '../../domain/enums';
import { calculateHaversineKm } from './searchSim.helpers';

export interface DetailedDispatchRecommendation {
  sourceHubId: string;
  sourceHubName: string;
  targetHubId: string;
  targetHubName: string;
  vehicleCount: number;
  recommendedVehicleIds: string[];
  distanceKm: number;
  rationale: string;
}

export interface HubBeforeAfterMetric {
  hubId: string;
  name: string;
  currentAvailableVehicles: number;
  projectedDemand: number;
  currentCapacityRate: number;
  projectedCapacityRate: number;
  deficitCount: number;
  overflowCount: number;
  availablePortsBefore: number;
  availablePortsAfter: number;
  estimatedChargeWaitMin: number;
  avgBatteryPct: number;
  riskLevel: 'NORMAL' | 'WARNING' | 'CRITICAL';
}

export interface EnhancedSimulationResult extends SimulationResult {
  id: string;
  executedAt: string;
  stateMutated: false;
  faultyPortsCount: number;
  summary: {
    totalProjectedDeficit: number;
    totalProjectedOverflow: number;
    maxProjectedCapacityRate: number;
    avgEstimatedWaitMin: number;
    lowBatteryVehiclesCount: number;
  };
  beforeAfterComparison: HubBeforeAfterMetric[];
  detailedRecommendations: DetailedDispatchRecommendation[];
  chargingAdvisory: string;
}

export interface RunSimulationInput {
  areaId: string;
  scenarioType: string;
  surgePercentage: number;
  durationMinutes: number;
  faultyPortsCount?: number;
  simulateInsufficientData?: boolean;
  simulateTimeout?: boolean;
}

export class SimulationService {
  private readonly history: EnhancedSimulationResult[] = [];

  private syncHistoryWithStore(): void {
    if (
      store.getState().dispatchOrders.length === 0 &&
      store.getState().alerts.length === 0 &&
      store.getState().incidents.length === 0 &&
      this.history.length > 20
    ) {
      this.history.length = 0;
    }
  }

  /** Tương thích ngược với POST /api/simulations/what-if cũ. */
  public runWhatIfSimulation(
    areaId: string,
    scenarioType: string,
    surgePercentage: number,
    durationMinutes: number
  ): EnhancedSimulationResult {
    const res = this.executeWhatIf({
      areaId,
      scenarioType,
      surgePercentage,
      durationMinutes,
    });
    if (!res.data) {
      throw new Error(res.error || 'Simulation failed');
    }
    return res.data;
  }

  /** UC13 đầy đủ: Kiểm tra tham số, deep clone trạng thái, dự phóng trước/sau & sinh khuyến nghị UC10/UC12. */
  public executeWhatIf(input: RunSimulationInput): {
    success: boolean;
    statusCode: number;
    data?: EnhancedSimulationResult;
    error?: string;
    code?: string;
  } {
    this.syncHistoryWithStore();

    // Exception 1: Tham số không hợp lệ
    if (
      !input.areaId ||
      !input.scenarioType ||
      Number.isNaN(input.surgePercentage) ||
      Number.isNaN(input.durationMinutes) ||
      input.surgePercentage <= 0 ||
      input.surgePercentage > 500 ||
      input.durationMinutes < 10 ||
      input.durationMinutes > 360
    ) {
      return {
        success: false,
        statusCode: 400,
        code: 'INVALID_PARAMS',
        error:
          'Thông số mô phỏng không hợp lệ: tỷ lệ biến động phải thuộc (0%, 500%] và thời lượng từ 10 đến 360 phút.',
      };
    }

    // Exception 2: Không đủ dữ liệu telemetry/lịch sử
    if (input.simulateInsufficientData) {
      return {
        success: false,
        statusCode: 422,
        code: 'INSUFFICIENT_DATA',
        error:
          'Không đủ dữ liệu cảm biến pin hoặc lịch sử chuyến đi để tính toán mô phỏng. Đã hủy phiên chạy.',
      };
    }

    // Exception 3: Vượt ngưỡng thời gian tính toán (Activity diagram: >240 phút hoặc timeout)
    if (input.simulateTimeout || input.durationMinutes > 240) {
      return {
        success: false,
        statusCode: 422,
        code: 'SIMULATION_OVERLOAD',
        /* Old timeout message:
        error:
          'Mô phỏng vượt ngưỡng thời gian tính toán (> 240 phút). Vui lòng thu hẹp phạm vi khu vực hoặc thời lượng.',
        */
        error: 'Mô phỏng quá tải, vui lòng thu hẹp phạm vi',
      };
    }

    // Ràng buộc số 5 trong README.md: Bắt buộc sao chép sâu trạng thái hiện tại
    const clonedState: AppState = structuredClone(store.getState());

    const targetHubs =
      input.areaId === 'ALL'
        ? clonedState.hubs
        : clonedState.hubs.filter((h) => h.id === input.areaId);

    if (targetHubs.length === 0) {
      return {
        success: false,
        statusCode: 404,
        code: 'HUB_NOT_FOUND',
        error: `Không tìm thấy khu vực / Hub "${input.areaId}" để mô phỏng.`,
      };
    }

    const durationFactor = Math.max(0.5, Math.min(2.0, input.durationMinutes / 60));
    const faultyPortsInput = Math.max(0, Number(input.faultyPortsCount) || 2);

    const beforeAfterComparison: HubBeforeAfterMetric[] = [];
    const projectedDeficitHubs: SimulationResult['projectedDeficitHubs'] = [];
    const projectedOverloadHubs: SimulationResult['projectedOverloadHubs'] = [];
    const detailedRecommendations: DetailedDispatchRecommendation[] = [];

    for (const targetHub of targetHubs) {
      const currentSupply = targetHub.availableBikes + targetHub.availableMotorcycles;
      const hubVehicles = clonedState.vehicles.filter((v) => v.currentHubId === targetHub.id);
      const avgBatteryPct =
        hubVehicles.length > 0
          ? Math.round(hubVehicles.reduce((s, v) => s + v.batteryLevel, 0) / hubVehicles.length)
          : 78;

      const upcomingChargingCount = clonedState.chargingBookings.filter(
        (b) => b.hubId === targetHub.id && b.status === 'CONFIRMED'
      ).length;

      // Hệ số tác động theo kịch bản
      let demandMultiplier = input.surgePercentage / 100;
      let portsLost = 0;

      if (input.scenarioType === 'CHARGING_PORT_OUTAGE') {
        portsLost = Math.min(targetHub.availableChargingPorts, faultyPortsInput);
        demandMultiplier = Math.max(0.8, input.surgePercentage / 100);
      } else if (input.scenarioType === 'POWER_OUTAGE') {
        portsLost = targetHub.availableChargingPorts;
        demandMultiplier = Math.max(1.0, input.surgePercentage / 100);
      } else if (input.scenarioType === 'WEATHER_RAIN') {
        demandMultiplier = (input.surgePercentage / 100) * 1.15;
      }

      /* Old baselineDemand undercounted currentSupply on STUDENT_SURGE:
      const baselineDemand = Math.max(6, Math.round(targetHub.totalSlots * 0.48));
      const projectedDemand = Math.round(baselineDemand * (1 + demandMultiplier * 0.75) * durationFactor);
      */
      const baselineDemand = Math.max(currentSupply, Math.round(targetHub.totalSlots * 0.6));
      const projectedDemand = Math.round(baselineDemand * (1 + demandMultiplier) * durationFactor);
      const deficitCount = Math.max(0, projectedDemand - currentSupply);

      const availablePortsAfter = Math.max(0, targetHub.availableChargingPorts - portsLost);
      const chargingDemand = upcomingChargingCount + Math.ceil(projectedDemand * 0.3);
      const estimatedChargeWaitMin =
        availablePortsAfter === 0
          ? 45 + chargingDemand * 8
          : Math.max(0, Math.round(((chargingDemand - availablePortsAfter) / availablePortsAfter) * 20));

      const projectedCapacityRate = Math.min(
        100,
        Math.max(
          5,
          Math.round(
            targetHub.capacityRate +
              (input.surgePercentage / 100) * 28 * durationFactor +
              portsLost * 4
          )
        )
      );
      const overflowCount =
        projectedCapacityRate > 85
          ? Math.max(1, Math.round(((projectedCapacityRate - 85) / 100) * targetHub.totalSlots))
          : 0;

      const riskLevel: HubBeforeAfterMetric['riskLevel'] =
        projectedCapacityRate > 85 || deficitCount >= 5 || availablePortsAfter === 0
          ? 'CRITICAL'
          : projectedCapacityRate >= 70 || deficitCount > 0
          ? 'WARNING'
          : 'NORMAL';

      beforeAfterComparison.push({
        hubId: targetHub.id,
        name: targetHub.name,
        currentAvailableVehicles: currentSupply,
        projectedDemand,
        currentCapacityRate: targetHub.capacityRate,
        projectedCapacityRate,
        deficitCount,
        overflowCount,
        availablePortsBefore: targetHub.availableChargingPorts,
        availablePortsAfter,
        estimatedChargeWaitMin,
        avgBatteryPct,
        riskLevel,
      });

      if (deficitCount > 0) {
        projectedDeficitHubs.push({
          hubId: targetHub.id,
          name: targetHub.name,
          deficitCount,
        });
      }

      if (projectedCapacityRate > 85) {
        projectedOverloadHubs.push({
          hubId: targetHub.id,
          name: targetHub.name,
          overflowCount,
        });
      }

      // Tìm Hub chi viện tối ưu (ưu tiên Hub còn xe AVAILABLE thật trong store để UC10 thực thi được ngay)
      if (deficitCount > 0 || overflowCount > 0) {
        const candidateDonors = clonedState.hubs
          .filter((h) => h.id !== targetHub.id && h.availableBikes + h.availableMotorcycles > 4)
          .map((h) => {
            const concreteVehicles: Vehicle[] = clonedState.vehicles.filter(
              (v) => v.currentHubId === h.id && v.status === VehicleStatus.AVAILABLE
            );
            const dist = calculateHaversineKm(
              h.location.latitude,
              h.location.longitude,
              targetHub.location.latitude,
              targetHub.location.longitude
            );
            return { hub: h, concreteVehicles, dist };
          })
          .sort((a, b) => {
            // Ưu tiên Hub có xe concrete trong store để nút Áp dụng UC10 chạy thành công ngay
            if (b.concreteVehicles.length !== a.concreteVehicles.length) {
              return b.concreteVehicles.length - a.concreteVehicles.length;
            }
            return a.dist - b.dist;
          });

        const bestDonor = candidateDonors[0];
        if (bestDonor) {
          const donorSupply = bestDonor.hub.availableBikes + bestDonor.hub.availableMotorcycles;
          const desiredCount = Math.min(Math.max(1, deficitCount || 2), Math.max(1, Math.floor(donorSupply / 2)));
          const concreteIds = bestDonor.concreteVehicles.slice(0, desiredCount).map((v) => v.id);
          const actualCount = concreteIds.length > 0 ? concreteIds.length : desiredCount;

          detailedRecommendations.push({
            sourceHubId: bestDonor.hub.id,
            sourceHubName: bestDonor.hub.name,
            targetHubId: targetHub.id,
            targetHubName: targetHub.name,
            vehicleCount: actualCount,
            recommendedVehicleIds: concreteIds,
            distanceKm: bestDonor.dist,
            rationale:
              concreteIds.length > 0
                ? `Chi viện ${actualCount} xe sẵn sàng (${concreteIds.join(', ')}) từ ${bestDonor.hub.name} (cách ${bestDonor.dist} km) để bù thiếu hụt tại ${targetHub.name}.`
                : `Đề xuất điều phối ${actualCount} xe từ ${bestDonor.hub.name} (cách ${bestDonor.dist} km) sang ${targetHub.name}.`,
          });
        }
      }
    }

    const lowBatteryVehiclesCount = clonedState.vehicles.filter(
      (v) =>
        (input.areaId === 'ALL' || v.currentHubId === input.areaId) && v.batteryLevel < 30
    ).length;

    const chargingAdvisory =
      input.scenarioType === 'POWER_OUTAGE' || input.scenarioType === 'CHARGING_PORT_OUTAGE'
        ? `Cảnh báo tải sạc: Cần chuyển hướng sang UC12 (Lập lịch sạc thông minh) để ưu tiên ${Math.max(1, lowBatteryVehiclesCount)} xe pin yếu và giãn lịch UC7.`
        : lowBatteryVehiclesCount > 0
        ? `Phát hiện ${lowBatteryVehiclesCount} xe có mức pin < 30% trong khu vực mô phỏng — khuyến nghị kích hoạt sạc ưu tiên UC12 trước giờ cao điểm.`
        : 'Công suất trạm sạc đáp ứng đủ nhu cầu trong kịch bản giả lập.';

    const result: EnhancedSimulationResult = {
      id: `sim-${Date.now()}`,
      executedAt: new Date().toISOString(),
      stateMutated: false,
      scenarioType: input.scenarioType,
      areaId: input.areaId,
      surgePercentage: input.surgePercentage,
      durationMinutes: input.durationMinutes,
      faultyPortsCount: faultyPortsInput,
      projectedDeficitHubs,
      projectedOverloadHubs,
      recommendations: detailedRecommendations.map((r) => ({
        sourceHubId: r.sourceHubId,
        targetHubId: r.targetHubId,
        vehicleCount: r.vehicleCount,
      })),
      detailedRecommendations,
      beforeAfterComparison,
      chargingAdvisory,
      summary: {
        totalProjectedDeficit: beforeAfterComparison.reduce((s, m) => s + m.deficitCount, 0),
        totalProjectedOverflow: beforeAfterComparison.reduce((s, m) => s + m.overflowCount, 0),
        maxProjectedCapacityRate: Math.max(
          ...beforeAfterComparison.map((m) => m.projectedCapacityRate),
          0
        ),
        avgEstimatedWaitMin:
          beforeAfterComparison.length > 0
            ? Math.round(
                beforeAfterComparison.reduce((s, m) => s + m.estimatedChargeWaitMin, 0) /
                  beforeAfterComparison.length
              )
            : 0,
        lowBatteryVehiclesCount,
      },
    };

    this.history.unshift(result);
    if (this.history.length > 10) {
      this.history.pop();
    }

    return {
      success: true,
      statusCode: 200,
      data: result,
    };
  }

  public getHistory(): EnhancedSimulationResult[] {
    this.syncHistoryWithStore();
    return this.history;
  }
}

export const simulationService = new SimulationService();
