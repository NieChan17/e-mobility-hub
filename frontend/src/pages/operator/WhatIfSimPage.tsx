import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, apiFetch } from '../../services/api';
import { Hub, SimulationResult, Vehicle } from '../../types/domain';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Lock,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Unlock,
  Wrench,
} from 'lucide-react';

interface DetailedDispatchRecommendation {
  sourceHubId: string;
  sourceHubName: string;
  targetHubId: string;
  targetHubName: string;
  vehicleCount: number;
  recommendedVehicleIds: string[];
  distanceKm: number;
  rationale: string;
}

interface HubBeforeAfterMetric {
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

interface EnhancedSimulationResult extends SimulationResult {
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

interface EnrichedIncident {
  id: string;
  reporterId: string;
  hubId: string;
  hubName: string;
  vehicleId?: string;
  vehiclePlate?: string;
  portId?: string;
  issueType: string;
  severity: string;
  description: string;
  reportedAt: string;
  resolvedAt?: string;
  workflowStatus: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  hardwareLocked: boolean;
  technicianName?: string;
  fixPlan?: string;
  affectedBookingsCount: number;
  affectedStudentsNotified: string[];
  iotLog: string[];
  resolutionNote?: string;
}

const SCENARIO_LABELS: Record<string, string> = {
  RUSH_HOUR_SURGE: 'Tăng đột biến giờ cao điểm (Ga Metro / Giờ tan học)',
  CHARGING_PORT_OUTAGE: 'Hỏng nhiều cổng sạc tại trạm (Mất tải sạc)',
  WEATHER_RAIN: 'Mưa lớn diện rộng (Dồn nhu cầu về trạm có mái che)',
  POWER_OUTAGE: 'Mất điện lưới cục bộ tại khu vực Hub',
};

const WORKFLOW_BADGE: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'MỚI TIẾP NHẬN', cls: 'bg-red-50 text-red-700 border-red-200' },
  IN_PROGRESS: { label: 'ĐANG BẢO TRÌ', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  RESOLVED: { label: 'ĐÃ KHẮC PHỤC', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const barColor = (pct: number) => {
  if (pct > 85 || pct < 10) return 'bg-[#DC2626]';
  if (pct >= 70) return 'bg-amber-500';
  return 'bg-brand';
};

export const WhatIfSimPage: React.FC = () => {
  const [activeMode, setActiveMode] = useState<'WHATIF' | 'INCIDENTS'>('WHATIF');
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  // UC13 State
  const [areaId, setAreaId] = useState('hub-metro');
  const [scenarioType, setScenarioType] = useState('RUSH_HOUR_SURGE');
  const [surgePercentage, setSurgePercentage] = useState(150);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [faultyPortsCount, setFaultyPortsCount] = useState(3);
  const [simulateInsufficientData, setSimulateInsufficientData] = useState(false);
  const [simulateTimeout, setSimulateTimeout] = useState(false);

  const [result, setResult] = useState<EnhancedSimulationResult | null>(null);
  const [history, setHistory] = useState<EnhancedSimulationResult[]>([]);
  const [simLoading, setSimLoading] = useState(false);

  // UC11 Operator State
  const [incidents, setIncidents] = useState<EnrichedIncident[]>([]);
  const [incFilter, setIncFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [selectedIncId, setSelectedIncId] = useState<string | null>(null);
  const [techName, setTechName] = useState('KTV Nguyễn Văn An');
  const [fixPlan, setFixPlan] = useState('Kiểm tra rơ-le cổng sạc, thay thế cầu chì & test IoT');
  const [resolutionNote, setResolutionNote] = useState('Đã thay linh kiện và kiểm tra tải ổn định');
  const [incBusy, setIncBusy] = useState(false);

  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'error' | 'info';
    text: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [state, simHist, incList] = await Promise.all([
        api.getState(),
        apiFetch<EnhancedSimulationResult[]>('/api/simulations/history'),
        apiFetch<EnrichedIncident[]>('/api/incidents'),
      ]);
      setHubs(state.hubs || []);
      setVehicles(state.vehicles || []);
      setHistory(simHist || []);
      setIncidents(incList || []);
      if (incList && incList.length > 0 && !selectedIncId) {
        setSelectedIncId(incList[0].id);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: `Không thể tải dữ liệu: ${err.message}` });
    }
  }, [selectedIncId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // UC13: Chạy mô phỏng What-if
  const handleRunSim = async () => {
    setSimLoading(true);
    setBanner(null);
    try {
      const res = await apiFetch<EnhancedSimulationResult>('/api/simulations/what-if', {
        method: 'POST',
        body: JSON.stringify({
          areaId,
          scenarioType,
          surgePercentage,
          durationMinutes,
          faultyPortsCount,
          simulateInsufficientData,
          simulateTimeout,
        }),
      });
      setResult(res);
      setHistory((prev) => [res, ...prev].slice(0, 10));
      setBanner({
        type: 'success',
        text: 'Đã chạy mô phỏng thành công trên bản sao dữ liệu (structuredClone). Dữ liệu vận hành thật được bảo toàn nguyên vẹn.',
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSimLoading(false);
    }
  };

  // UC13 -> UC10: Áp dụng khuyến nghị điều phối thành lệnh thật
  const handleApplyRecommendation = async (rec: DetailedDispatchRecommendation) => {
    setBanner(null);
    try {
      // Tìm xe AVAILABLE thực tế thuộc sourceHubId từ MemoryStore
      const state = await api.getState();
      const availableAtSource: Vehicle[] = (state.vehicles || []).filter(
        (v: Vehicle) => v.currentHubId === rec.sourceHubId && v.status === 'AVAILABLE'
      );

      const vehicleIdsToDispatch =
        rec.recommendedVehicleIds.length > 0 &&
        rec.recommendedVehicleIds.every((id) =>
          availableAtSource.some((v) => v.id === id)
        )
          ? rec.recommendedVehicleIds
          : availableAtSource.slice(0, rec.vehicleCount).map((v) => v.id);

      if (vehicleIdsToDispatch.length === 0) {
        setBanner({
          type: 'warning',
          text: `Hub nguồn ${rec.sourceHubName} hiện không có mã xe cụ thể nào ở trạng thái AVAILABLE để tạo lệnh UC10 tự động. Vui lòng tạo lệnh thủ công ở tab Điều phối (UC10).`,
        });
        return;
      }

      const order = await api.createDispatch(
        rec.sourceHubId,
        rec.targetHubId,
        vehicleIdsToDispatch
      );
      setBanner({
        type: 'success',
        text: `Đã tạo lệnh điều phối UC10 (${order.id}) chuyển ${vehicleIdsToDispatch.join(
          ', '
        )} từ ${rec.sourceHubName} sang ${rec.targetHubName}.`,
      });
      await loadAll();
    } catch (err: any) {
      setBanner({ type: 'error', text: `Lỗi áp dụng khuyến nghị UC10: ${err.message}` });
    }
  };

  const handleExportSimulation = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `whatif-${result.areaId}-${result.scenarioType}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBanner({ type: 'info', text: 'Đã xuất file báo cáo kịch bản What-if (.json).' });
  };

  // UC11 Operator Actions
  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => incFilter === 'ALL' || inc.workflowStatus === incFilter);
  }, [incidents, incFilter]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncId) || filteredIncidents[0] || null,
    [incidents, selectedIncId, filteredIncidents]
  );

  const handleCreateSampleIncident = async () => {
    setIncBusy(true);
    try {
      const targetVeh = vehicles.find((v) => v.status === 'AVAILABLE');
      const created = await api.reportIncident({
        reporterId: 'operator-scada',
        hubId: targetVeh?.currentHubId || 'hub-metro',
        vehicleId: targetVeh?.id,
        issueType: 'BATTERY_FAULT',
        severity: 'CRITICAL',
        desc: 'Cảnh báo nhiệt độ pin cao bất thường từ cảm biến IoT khi kiểm tra định kỳ.',
      });
      setSelectedIncId(created.id);
      setBanner({ type: 'warning', text: `Đã tạo sự cố mẫu ${created.id} để thử nghiệm quy trình UC11.` });
      await loadAll();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setIncBusy(false);
    }
  };

  const handleLockHardware = async (incidentId: string) => {
    setIncBusy(true);
    try {
      const res = await apiFetch<{ message: string; incident: EnrichedIncident }>(
        `/api/incidents/${incidentId}/lock-hardware`,
        { method: 'POST' }
      );
      setBanner({ type: 'info', text: res.message });
      await loadAll();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setIncBusy(false);
    }
  };

  const handleAssignTechnician = async (incidentId: string) => {
    setIncBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/incidents/${incidentId}/assign`,
        {
          method: 'POST',
          body: JSON.stringify({ technicianName: techName, fixPlan }),
        }
      );
      setBanner({ type: 'success', text: res.message });
      await loadAll();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setIncBusy(false);
    }
  };

  const handleResolveIncident = async (incidentId: string) => {
    setIncBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/incidents/${incidentId}/resolve`,
        {
          method: 'PATCH',
          body: JSON.stringify({ resolutionNote }),
        }
      );
      setBanner({ type: 'success', text: res.message });
      await loadAll();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setIncBusy(false);
    }
  };

  const openIncidentCount = incidents.filter((i) => i.workflowStatus !== 'RESOLVED').length;

  return (
    <div className="whatif-sim_01 flex flex-col gap-6" data-component="WhatIfSimPage">
      {/* Header & Mode Switcher */}
      <header className="whatif-sim__header_01 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#111827] tracking-tight">
            Mô phỏng Kịch bản What-if &amp; Xử lý Sự cố Vận hành
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            UC13 (Dự phóng nhu cầu trên bản sao deep clone) · UC11 (Điều hành khắc phục xe hỏng / lỗi sạc)
          </p>
        </div>

        <div className="flex items-center bg-[#F3F4F6] p-1 rounded-md border border-[#E5E7EB]">
          <button
            onClick={() => setActiveMode('WHATIF')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeMode === 'WHATIF'
                ? 'bg-white text-brand font-semibold'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Mô phỏng What-if (UC13)
          </button>
          <button
            onClick={() => setActiveMode('INCIDENTS')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeMode === 'INCIDENTS'
                ? 'bg-white text-brand font-semibold'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Xử lý Sự cố (UC11)
            {openIncidentCount > 0 && (
              <span className="px-1.5 py-0.2 bg-red-50 text-[#DC2626] border border-red-200 rounded font-mono text-[10px]">
                {openIncidentCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Banner thông báo */}
      {banner && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : banner.type === 'info'
              ? 'bg-blue-50 border-blue-200 text-blue-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' || banner.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="font-mono text-[11px] underline ml-4">
            Đóng
          </button>
        </div>
      )}

      {/* ==================== TAB 1: MÔ PHỎNG WHAT-IF (UC13) ==================== */}
      {activeMode === 'WHATIF' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Cột trái: Cấu hình tham số kịch bản */}
          <section className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                <h2 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand" />
                  Cấu hình Kịch bản Giả lập
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-brand-subtle text-brand border border-brand-border">
                  Deep Clone Safe
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  Khu vực / Hub mục tiêu
                </label>
                <select
                  value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}
                  className="w-full h-9 px-3 border border-[#E5E7EB] rounded text-xs bg-white text-[#111827]"
                >
                  {hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} (Hiện tải {h.capacityRate}%)
                    </option>
                  ))}
                  <option value="ALL">Toàn mạng lưới (5 Hub ĐHQG-HCM)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  Loại kịch bản giả lập
                </label>
                <select
                  value={scenarioType}
                  onChange={(e) => setScenarioType(e.target.value)}
                  className="w-full h-9 px-3 border border-[#E5E7EB] rounded text-xs bg-white text-[#111827]"
                >
                  {Object.entries(SCENARIO_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[#4B5563]">Mức tăng nhu cầu (%)</span>
                  <span className="font-mono font-mono-num font-semibold text-brand">
                    +{surgePercentage}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={300}
                  step={10}
                  value={surgePercentage}
                  onChange={(e) => setSurgePercentage(Number(e.target.value))}
                  className="w-full accent-[#0F5B39]"
                />
                <input
                  type="number"
                  value={surgePercentage}
                  onChange={(e) => setSurgePercentage(Number(e.target.value))}
                  className="w-full h-8 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    Thời lượng (phút)
                  </label>
                  <input
                    type="number"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full h-8 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    Số cổng sạc lỗi
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    disabled={scenarioType !== 'CHARGING_PORT_OUTAGE'}
                    value={faultyPortsCount}
                    onChange={(e) => setFaultyPortsCount(Number(e.target.value))}
                    className="w-full h-8 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num disabled:bg-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#E5E7EB] space-y-2 text-xs text-[#4B5563]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateInsufficientData}
                    onChange={(e) => setSimulateInsufficientData(e.target.checked)}
                  />
                  <span>Giả lập thiếu dữ liệu lịch sử (Ngoại lệ)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateTimeout}
                    onChange={(e) => setSimulateTimeout(e.target.checked)}
                  />
                  <span>Giả lập vượt ngưỡng thời gian tính (&gt;240p)</span>
                </label>
              </div>
            </div>

            <button
              onClick={handleRunSim}
              disabled={simLoading}
              className="w-full h-9 bg-brand hover:bg-brand-hover text-white rounded text-xs font-medium transition-colors flex items-center justify-center gap-2"
            >
              <PlayCircle className="w-4 h-4" />
              {simLoading ? 'Đang chạy trên bản sao...' : 'Chạy Mô phỏng What-if'}
            </button>
          </section>

          {/* Cột phải: Kết quả dự phóng & Khuyến nghị */}
          <section className="lg:col-span-8 flex flex-col gap-5">
            {!result ? (
              <div className="bg-white border border-[#E5E7EB] rounded-lg p-12 text-center text-xs text-[#6B7280]">
                Chưa có kết quả mô phỏng. Hãy thiết lập tham số bên trái và nhấn &ldquo;Chạy Mô phỏng What-if&rdquo;.
              </div>
            ) : (
              <>
                {/* 4 KPI Tổng hợp sau mô phỏng */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-white border border-[#E5E7EB] rounded-lg p-5">
                  <div>
                    <span className="text-[11px] text-[#6B7280]">Tổng xe thiếu dự kiến</span>
                    <div className="font-display text-2xl font-semibold text-[#DC2626] mt-1">
                      {result.summary.totalProjectedDeficit} xe
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#6B7280]">Lấp đầy tối đa dự phóng</span>
                    <div className="font-display text-2xl font-semibold text-[#111827] mt-1">
                      {result.summary.maxProjectedCapacityRate}%
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#6B7280]">Chờ sạc TB dự kiến</span>
                    <div className="font-display text-2xl font-semibold text-amber-600 mt-1">
                      {result.summary.avgEstimatedWaitMin} phút
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#6B7280]">Xe pin yếu (&lt;30%)</span>
                    <div className="font-display text-2xl font-semibold text-brand mt-1">
                      {result.summary.lowBatteryVehiclesCount} xe
                    </div>
                  </div>
                </div>

                {/* Bảng So sánh Trước vs Sau */}
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 mb-3">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      So sánh Hiện trạng vs Dự phóng Sau kịch bản
                    </h3>
                    <button
                      onClick={handleExportSimulation}
                      className="h-7 px-2.5 border border-[#E5E7EB] rounded text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Xuất báo cáo JSON
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] text-[11px] text-[#6B7280]">
                          <th className="py-2 pr-3 font-medium">Hub</th>
                          <th className="py-2 pr-3 font-medium">Cung / Cầu</th>
                          <th className="py-2 pr-3 font-medium">Lấp đầy (Trước → Sau)</th>
                          <th className="py-2 pr-3 font-medium">Cổng sạc &amp; Chờ</th>
                          <th className="py-2 font-medium text-right">Đánh giá</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {result.beforeAfterComparison.map((row) => (
                          <tr key={row.hubId}>
                            <td className="py-3 pr-3">
                              <div className="font-medium text-[#111827]">{row.name}</div>
                              <div className="font-mono text-[10px] text-[#6B7280]">
                                Pin TB {row.avgBatteryPct}%
                              </div>
                            </td>
                            <td className="py-3 pr-3 font-mono font-mono-num">
                              <span>{row.currentAvailableVehicles}</span>
                              <span className="text-[#9CA3AF]"> / </span>
                              <span className="font-semibold text-[#111827]">{row.projectedDemand} xe</span>
                              {row.deficitCount > 0 && (
                                <div className="text-[10px] text-[#DC2626]">
                                  Thiếu {row.deficitCount} xe
                                </div>
                              )}
                            </td>
                            <td className="py-3 pr-3">
                              <div className="flex items-center gap-1.5 font-mono font-mono-num text-[11px]">
                                <span>{row.currentCapacityRate}%</span>
                                <ArrowRight className="w-3 h-3 text-[#9CA3AF]" />
                                <span
                                  className={`font-semibold ${
                                    row.projectedCapacityRate > 85 ? 'text-[#DC2626]' : 'text-[#111827]'
                                  }`}
                                >
                                  {row.projectedCapacityRate}%
                                </span>
                              </div>
                              <div className="w-28 h-1 bg-[#F3F4F6] rounded-full overflow-hidden mt-1">
                                <div
                                  className={`h-full ${barColor(row.projectedCapacityRate)}`}
                                  style={{ width: `${row.projectedCapacityRate}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-3 pr-3 font-mono font-mono-num text-[11px] text-[#4B5563]">
                              <div>
                                {row.availablePortsBefore} → {row.availablePortsAfter} cổng
                              </div>
                              <div className="text-[10px] text-[#6B7280]">
                                Chờ ~{row.estimatedChargeWaitMin} phút
                              </div>
                            </td>
                            <td className="py-3 text-right">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-mono rounded border ${
                                  row.riskLevel === 'CRITICAL'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : row.riskLevel === 'WARNING'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {row.riskLevel}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Khuyến nghị Điều phối (UC10) & Sạc (UC12) */}
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-[#111827]">
                    Khuyến nghị Hành động (Chuyển sang UC10 / UC12)
                  </h3>

                  <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
                    {result.chargingAdvisory}
                  </div>

                  {result.detailedRecommendations.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">
                      Mạng lưới hiện cân bằng, không phát sinh yêu cầu điều phối xe bổ sung.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {result.detailedRecommendations.map((rec, idx) => (
                        <div
                          key={idx}
                          className="p-4 border border-brand-border bg-brand-subtle rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                              <span>{rec.sourceHubName}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-brand" />
                              <span>{rec.targetHubName}</span>
                              <span className="font-mono text-[11px] text-brand">
                                ({rec.vehicleCount} xe · {rec.distanceKm} km)
                              </span>
                            </div>
                            <p className="text-[11px] text-[#4B5563]">{rec.rationale}</p>
                          </div>
                          <button
                            onClick={() => handleApplyRecommendation(rec)}
                            className="h-8 px-3 bg-brand hover:bg-brand-hover text-white rounded text-xs font-medium whitespace-nowrap transition-colors"
                          >
                            Áp dụng Khuyến nghị (Tạo UC10)
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Lịch sử chạy mô phỏng trong phiên */}
            {history.length > 0 && (
              <div className="bg-white border border-[#E5E7EB] rounded-lg p-4">
                <div className="text-xs font-semibold text-[#111827] mb-2">
                  Lịch sử Phiên Mô phỏng ({history.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {history.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setResult(item)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-mono ${
                        result?.id === item.id
                          ? 'bg-brand-subtle border-brand text-brand font-semibold'
                          : 'bg-[#FAFAFA] border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {item.areaId} · {item.scenarioType} (+{item.surgePercentage}%)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: XỬ LÝ SỰ CỐ VẬN HÀNH (UC11 OPERATOR) ==================== */}
      {activeMode === 'INCIDENTS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Cột trái: Danh sách sự cố */}
          <section className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-[#DC2626]" />
                Hàng đợi Sự cố Vận hành ({filteredIncidents.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCreateSampleIncident}
                  disabled={incBusy}
                  className="h-7 px-2.5 border border-[#E5E7EB] rounded text-[11px] font-medium text-[#4B5563] hover:bg-[#FAFAFA]"
                >
                  + Tạo sự cố mẫu
                </button>
                <button
                  onClick={loadAll}
                  className="h-7 w-7 border border-[#E5E7EB] rounded flex items-center justify-center text-[#6B7280] hover:text-brand"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex gap-1.5 text-[11px]">
              {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setIncFilter(st)}
                  className={`px-2.5 py-1 rounded border font-medium ${
                    incFilter === st
                      ? 'bg-brand text-white border-brand'
                      : 'bg-[#FAFAFA] text-[#4B5563] border-[#E5E7EB]'
                  }`}
                >
                  {st === 'ALL' ? 'Tất cả' : WORKFLOW_BADGE[st].label}
                </button>
              ))}
            </div>

            {filteredIncidents.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280]">
                Không có sự cố nào khớp bộ lọc. Bạn có thể báo sự cố từ Cổng Sinh Viên hoặc bấm &ldquo;+ Tạo sự cố mẫu&rdquo;.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {filteredIncidents.map((inc) => {
                  const wf = WORKFLOW_BADGE[inc.workflowStatus] || WORKFLOW_BADGE.OPEN;
                  const active = selectedIncident?.id === inc.id;
                  return (
                    <div
                      key={inc.id}
                      onClick={() => setSelectedIncId(inc.id)}
                      className={`p-3.5 rounded-lg border cursor-pointer transition-colors space-y-1.5 ${
                        active
                          ? 'bg-brand-subtle border-brand'
                          : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#111827]">
                          {inc.issueType}
                        </span>
                        <span className={`px-2 py-0.5 text-[10px] font-mono rounded border ${wf.cls}`}>
                          {wf.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#4B5563] line-clamp-2">{inc.description}</p>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
                        <span>
                          {inc.hubName}
                          {inc.vehiclePlate ? ` · ${inc.vehiclePlate}` : ''}
                        </span>
                        <span>{inc.severity}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Cột phải: Quy trình xử lý chi tiết UC11 */}
          <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-5">
            {!selectedIncident ? (
              <div className="py-16 text-center text-xs text-[#6B7280]">
                Chọn một sự cố bên trái để xem chi tiết &amp; thực hiện quy trình xử lý UC11.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#6B7280]">{selectedIncident.id}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono rounded border ${
                          (WORKFLOW_BADGE[selectedIncident.workflowStatus] || WORKFLOW_BADGE.OPEN).cls
                        }`}
                      >
                        {(WORKFLOW_BADGE[selectedIncident.workflowStatus] || WORKFLOW_BADGE.OPEN).label}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#111827] mt-1">
                      {selectedIncident.issueType} — {selectedIncident.hubName}
                    </h3>
                    <p className="text-xs text-[#4B5563] mt-1">{selectedIncident.description}</p>
                  </div>

                  <div className="text-right font-mono text-[11px] text-[#6B7280]">
                    <div>Mức độ: {selectedIncident.severity}</div>
                    <div>
                      Thiết bị:{' '}
                      {selectedIncident.vehiclePlate || selectedIncident.portId || 'Hạ tầng chung'}
                    </div>
                    <div>
                      Khóa IoT:{' '}
                      <span className={selectedIncident.hardwareLocked ? 'text-[#DC2626] font-semibold' : 'text-emerald-700'}>
                        {selectedIncident.hardwareLocked ? 'LOCKED (MAINTENANCE)' : 'NORMAL'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sinh viên bị ảnh hưởng */}
                <div className="p-3 rounded border border-[#E5E7EB] bg-[#FAFAFA] text-xs">
                  <span className="font-semibold text-[#111827]">
                    Đơn đặt trước bị ảnh hưởng ({selectedIncident.affectedStudentsNotified.length}):
                  </span>{' '}
                  <span className="text-[#4B5563]">
                    {selectedIncident.affectedStudentsNotified.length > 0
                      ? `Đã cảnh báo & gửi lịch dự phòng cho ${selectedIncident.affectedStudentsNotified.join(', ')}`
                      : 'Không có đơn đặt trước nào bị ảnh hưởng.'}
                  </span>
                </div>

                {/* Các bước xử lý Operator UC11 */}
                {selectedIncident.workflowStatus !== 'RESOLVED' ? (
                  <div className="space-y-4">
                    {/* Bước 1: Khóa thiết bị & Kiểm tra lịch đặt */}
                    <div className="p-4 border border-[#E5E7EB] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#111827]">
                          Bước 1: Chuyển MAINTENANCE &amp; Khóa thiết bị qua IoT Gateway
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          Khóa xe/cổng sạc để ngăn sinh viên mới đặt, đồng thời quét đơn bị ảnh hưởng.
                        </p>
                      </div>
                      <button
                        onClick={() => handleLockHardware(selectedIncident.id)}
                        disabled={incBusy}
                        className="h-8 px-3 bg-[#111827] hover:bg-[#1F2937] text-white rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Khóa IoT &amp; Kiểm tra đơn
                      </button>
                    </div>

                    {/* Bước 2: Phân công KTV & Phương án */}
                    <div className="p-4 border border-[#E5E7EB] rounded-lg space-y-3">
                      <div className="text-xs font-semibold text-[#111827]">
                        Bước 2: Phân công Kỹ thuật viên &amp; Phương án khắc phục
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={techName}
                          onChange={(e) => setTechName(e.target.value)}
                          placeholder="Tên kỹ thuật viên"
                          className="h-8 px-2.5 border border-[#E5E7EB] rounded text-xs"
                        />
                        <input
                          type="text"
                          value={fixPlan}
                          onChange={(e) => setFixPlan(e.target.value)}
                          placeholder="Phương án xử lý kỹ thuật"
                          className="h-8 px-2.5 border border-[#E5E7EB] rounded text-xs"
                        />
                      </div>
                      <button
                        onClick={() => handleAssignTechnician(selectedIncident.id)}
                        disabled={incBusy}
                        className="h-8 px-3 border border-[#E5E7EB] hover:border-brand text-brand rounded text-xs font-medium"
                      >
                        Lưu Phân công &amp; Phương án
                      </button>
                    </div>

                    {/* Bước 3: Xác nhận hoàn tất & Mở khóa */}
                    <div className="p-4 border border-brand-border bg-brand-subtle rounded-lg space-y-3">
                      <div className="text-xs font-semibold text-[#111827]">
                        Bước 3: Hoàn tất sửa chữa &amp; Mở lại trạng thái AVAILABLE
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="Ghi chú nghiệm thu sau sửa chữa"
                          className="flex-1 h-8 px-2.5 border border-[#E5E7EB] rounded text-xs bg-white"
                        />
                        <button
                          onClick={() => handleResolveIncident(selectedIncident.id)}
                          disabled={incBusy}
                          className="h-8 px-4 bg-brand hover:bg-brand-hover text-white rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Xác nhận Hoàn tất &amp; Mở khóa
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 border border-emerald-200 bg-emerald-50 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Sự cố đã được khắc phục lúc{' '}
                      {selectedIncident.resolvedAt
                        ? new Date(selectedIncident.resolvedAt).toLocaleString('vi-VN')
                        : ''}
                      . {selectedIncident.resolutionNote || ''}
                    </span>
                  </div>
                )}

                {/* IoT & Audit Log */}
                <div>
                  <h4 className="text-xs font-semibold text-[#111827] mb-2">
                    Nhật ký IoT Gateway &amp; Xử lý Sự cố
                  </h4>
                  <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded p-3 space-y-1 font-mono text-[11px] text-[#4B5563] max-h-40 overflow-y-auto">
                    {selectedIncident.iotLog.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default WhatIfSimPage;
