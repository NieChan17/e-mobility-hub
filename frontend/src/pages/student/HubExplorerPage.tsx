import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, useMetricsSocket } from '../../services/api';
import { Hub, Vehicle, VehicleType } from '../../types/domain';
import {
  AlertTriangle,
  BatteryCharging,
  BatteryMedium,
  Bike,
  CheckCircle2,
  Compass,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface EnrichedHub extends Hub {
  distanceKm: number;
  walkMinutes: number;
  avgBatteryLevel: number;
  availableVehiclesCount: number;
}

interface NearbySearchResponse {
  userLocation: { latitude: number; longitude: number };
  radiusKm: number;
  hubs: EnrichedHub[];
  fallbackHubs: EnrichedHub[];
  isFallback: boolean;
  message?: string;
}

interface HubSummaryResponse {
  hub: EnrichedHub;
  route: {
    distanceKm: number;
    walkMinutes: number;
    polyline: Array<{ lat: number; lng: number }>;
    summaryText: string;
  };
  vehicles: Vehicle[];
  slots: Array<{
    id: string;
    hubId: string;
    slotNumber: string;
    status: string;
    hasChargingPort: boolean;
  }>;
}

interface VehicleTelemetryResponse {
  vehicle: Vehicle;
  slot: { id: string; slotNumber: string; status: string; hasChargingPort: boolean } | null;
  batteryVoltageV: number;
  healthStatus: 'OPTIMAL' | 'LOW_BATTERY' | 'MAINTENANCE_REQUIRED';
  lastHeartbeatSeconds: number;
  isStaleTelemetry: boolean;
  telemetryWarning: string | null;
  polledAt: string;
}

const LOCATION_PRESETS = [
  { id: 'metro', label: 'Ga Metro ĐHQG (Mặc định)', lat: 10.8754, lng: 106.8007 },
  { id: 'ktxa', label: 'Ký túc xá Khu A', lat: 10.8782, lng: 106.7972 },
  { id: 'ktxb', label: 'Ký túc xá Khu B', lat: 10.8835, lng: 106.7818 },
  { id: 'bk', label: 'ĐH Bách Khoa CS2', lat: 10.8805, lng: 106.8054 },
  { id: 'far', label: 'Khu vực rìa (Test gợi ý ngoài bán kính)', lat: 10.855, lng: 106.765 },
];

const VEHICLE_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  AVAILABLE: { label: 'Sẵn sàng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  RESERVED: { label: 'Đã giữ chỗ', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  RESERVED_FOR_DISPATCH: { label: 'Chờ điều phối', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  IN_USE: { label: 'Đang sử dụng', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  IN_TRANSIT: { label: 'Đang điều chuyển', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  CHARGING: { label: 'Đang sạc', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  MAINTENANCE: { label: 'Bảo trì', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const barColor = (pct: number, inverse = false) => {
  if (!inverse) {
    if (pct > 85 || pct < 10) return 'bg-[#DC2626]';
    if (pct >= 70) return 'bg-amber-500';
    return 'bg-brand';
  }
  if (pct < 20) return 'bg-[#DC2626]';
  if (pct < 50) return 'bg-amber-500';
  return 'bg-brand';
};

export const HubExplorerPage: React.FC = () => {
  const { latestMetrics } = useMetricsSocket();

  // UC1 state
  const [presetId, setPresetId] = useState('metro');
  const [userLat, setUserLat] = useState(10.8754);
  const [userLng, setUserLng] = useState(106.8007);
  const [radiusKm, setRadiusKm] = useState(5);
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | VehicleType>('ALL');
  const [simulateGpsError, setSimulateGpsError] = useState(false);

  const [searchResult, setSearchResult] = useState<NearbySearchResponse | null>(null);
  const [loadingHubs, setLoadingHubs] = useState(false);
  const [banner, setBanner] = useState<{ type: 'error' | 'warning' | 'info' | 'success'; text: string } | null>(null);

  // UC1 Route + UC2 Hub Vehicle List & Live Telemetry state
  const [selectedHubId, setSelectedHubId] = useState<string>('hub-metro');
  const [hubSummary, setHubSummary] = useState<HubSummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<VehicleTelemetryResponse | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [simulateStaleIoT, setSimulateStaleIoT] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [countdownSec, setCountdownSec] = useState(30);

  const fetchHubSearch = useCallback(async () => {
    setLoadingHubs(true);
    try {
      const params = new URLSearchParams({
        lat: String(userLat),
        lng: String(userLng),
        radiusKm: String(radiusKm),
      });
      if (vehicleFilter !== 'ALL') {
        params.set('vehicleType', vehicleFilter);
      }
      if (simulateGpsError) {
        params.set('simulateGpsError', 'true');
      }
      const data = await apiFetch<NearbySearchResponse>(`/api/hubs/search?${params.toString()}`);
      setSearchResult(data);
      if (data.isFallback && data.message) {
        setBanner({ type: 'warning', text: data.message });
      } else {
        setBanner((prev) => (prev?.type === 'error' || prev?.type === 'warning' ? null : prev));
      }
    } catch (err: any) {
      setSearchResult(null);
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingHubs(false);
    }
  }, [userLat, userLng, radiusKm, vehicleFilter, simulateGpsError]);

  const fetchHubDetail = useCallback(
    async (hubId: string) => {
      setSelectedHubId(hubId);
      setLoadingSummary(true);
      try {
        const params = new URLSearchParams({
          lat: String(userLat),
          lng: String(userLng),
        });
        if (vehicleFilter !== 'ALL') {
          params.set('vehicleType', vehicleFilter);
        }
        const data = await apiFetch<HubSummaryResponse>(`/api/hubs/${hubId}/summary?${params.toString()}`);
        setHubSummary(data);
        // Nếu có xe khả dụng và chưa chọn xe nào, chọn sẵn xe đầu tiên để hiển thị UC2
        if (data.vehicles.length > 0 && !data.vehicles.some((v) => v.id === selectedVehicleId)) {
          setSelectedVehicleId(data.vehicles[0].id);
        } else if (data.vehicles.length === 0) {
          setSelectedVehicleId(null);
          setTelemetry(null);
        }
      } catch (err: any) {
        setBanner({ type: 'error', text: `Không thể tải chi tiết Hub: ${err.message}` });
      } finally {
        setLoadingSummary(false);
      }
    },
    [userLat, userLng, vehicleFilter, selectedVehicleId]
  );

  const fetchVehicleTelemetry = useCallback(
    async (vehicleId: string) => {
      setLoadingTelemetry(true);
      try {
        const data = await apiFetch<VehicleTelemetryResponse>(
          `/api/vehicles/${vehicleId}/telemetry?simulateStale=${simulateStaleIoT}`
        );
        setTelemetry(data);
        setCountdownSec(30);
      } catch (err: any) {
        setTelemetry(null);
        setBanner({
          type: 'warning',
          text: `[UC2 Ngoại lệ 2a] ${err.message}`,
        });
        if (selectedHubId) {
          fetchHubDetail(selectedHubId);
        }
      } finally {
        setLoadingTelemetry(false);
      }
    },
    [simulateStaleIoT, selectedHubId, fetchHubDetail]
  );

  useEffect(() => {
    fetchHubSearch();
  }, [fetchHubSearch]);

  useEffect(() => {
    if (selectedHubId) {
      fetchHubDetail(selectedHubId);
    }
  }, [selectedHubId, userLat, userLng, vehicleFilter]);

  useEffect(() => {
    if (selectedVehicleId) {
      fetchVehicleTelemetry(selectedVehicleId);
    }
  }, [selectedVehicleId, simulateStaleIoT]);

  // Đồng bộ WebSocket 5s cho danh sách Hub
  useEffect(() => {
    if (latestMetrics?.hubs) {
      fetchHubSearch();
    }
  }, [latestMetrics, fetchHubSearch]);

  // UC2 Loop: Auto-refresh telemetry mỗi 30 giây khi sinh viên mở chi tiết xe
  useEffect(() => {
    if (!selectedVehicleId || !autoRefreshEnabled) return;
    const timer = setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          fetchVehicleTelemetry(selectedVehicleId);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [selectedVehicleId, autoRefreshEnabled, fetchVehicleTelemetry]);

  const handleSelectPreset = (id: string) => {
    setPresetId(id);
    const preset = LOCATION_PRESETS.find((p) => p.id === id);
    if (preset) {
      setUserLat(preset.lat);
      setUserLng(preset.lng);
      setSimulateGpsError(false);
    }
  };

  const handleUseBrowserGps = () => {
    setSimulateGpsError(false);
    if (!navigator.geolocation) {
      setBanner({ type: 'warning', text: 'Trình duyệt không hỗ trợ GPS, giữ nguyên tọa độ ĐHQG.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(Math.round(pos.coords.latitude * 10000) / 10000);
        setUserLng(Math.round(pos.coords.longitude * 10000) / 10000);
        setPresetId('custom');
        setBanner({ type: 'success', text: 'Đã cập nhật tọa độ GPS từ thiết bị!' });
      },
      () => {
        setBanner({
          type: 'warning',
          text: 'Không lấy được quyền GPS trình duyệt. Bạn có thể chọn nhanh mốc tọa độ ĐHQG hoặc nhập tay.',
        });
      },
      { timeout: 3000 }
    );
  };

  const displayedHubs = useMemo(() => {
    if (!searchResult) return [];
    return searchResult.isFallback ? searchResult.fallbackHubs : searchResult.hubs;
  }, [searchResult]);

  const kpiStats = useMemo(() => {
    const allHubs = displayedHubs;
    const totalVehicles = allHubs.reduce((s, h) => s + h.availableBikes + h.availableMotorcycles, 0);
    const totalPorts = allHubs.reduce((s, h) => s + h.availableChargingPorts, 0);
    const avgBat =
      allHubs.length > 0
        ? Math.round(allHubs.reduce((s, h) => s + h.avgBatteryLevel, 0) / allHubs.length)
        : 0;
    return {
      hubCount: allHubs.length,
      totalVehicles,
      totalPorts,
      avgBat,
    };
  }, [displayedHubs]);

  // Chuẩn hóa tọa độ SVG bản đồ ĐHQG-HCM (chừa lề phải cho nhãn tên Hub)
  const mapProject = (lat: number, lng: number) => {
    const minLat = 10.865;
    const maxLat = 10.888;
    const minLng = 106.778;
    const maxLng = 106.81;
    const x = Math.max(40, Math.min(355, ((lng - minLng) / (maxLng - minLng)) * 305 + 45));
    const y = Math.max(28, Math.min(200, (1 - (lat - minLat) / (maxLat - minLat)) * 165 + 26));
    return { x, y };
  };

  const userSvg = mapProject(userLat, userLng);

  return (
    <div className="hub-explorer_01 flex flex-col gap-6" data-component="HubExplorerPage">
      {/* Header & Filter Row */}
      <header className="hub-explorer__header_01 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#111827] tracking-tight">
            Tra cứu Mạng lưới Hub &amp; Trạng thái Pin Thời gian thực
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            UC1 (Tìm trạm, định vị GPS &amp; lộ trình) · UC2 (Kiểm tra mức pin, quãng đường &amp; telemetry 30s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setVehicleFilter('ALL')}
            className={`h-8 px-3 rounded text-xs font-medium border transition-colors ${
              vehicleFilter === 'ALL'
                ? 'bg-brand text-white border-brand'
                : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#FAFAFA]'
            }`}
          >
            Tất cả loại xe
          </button>
          <button
            onClick={() => setVehicleFilter('ELECTRIC_BICYCLE')}
            className={`h-8 px-3 rounded text-xs font-medium border transition-colors ${
              vehicleFilter === 'ELECTRIC_BICYCLE'
                ? 'bg-brand text-white border-brand'
                : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#FAFAFA]'
            }`}
          >
            Xe đạp điện
          </button>
          <button
            onClick={() => setVehicleFilter('ELECTRIC_MOTORCYCLE')}
            className={`h-8 px-3 rounded text-xs font-medium border transition-colors ${
              vehicleFilter === 'ELECTRIC_MOTORCYCLE'
                ? 'bg-brand text-white border-brand'
                : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#FAFAFA]'
            }`}
          >
            Xe máy điện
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
              : banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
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
          <button
            onClick={() => {
              setBanner(null);
              if (simulateGpsError) setSimulateGpsError(false);
            }}
            className="text-[11px] font-mono underline ml-4"
          >
            Đóng
          </button>
        </div>
      )}

      {/* SECTION 1: KPI Strip (DESIGN.md Space Grotesk) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-6 bg-white border border-[#E5E7EB] rounded-lg p-6">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280]">Hub khả dụng</span>
          <span className="font-display text-3xl font-semibold tracking-tight text-[#111827] mt-1">
            {kpiStats.hubCount}
          </span>
          <span className="text-[11px] font-mono font-mono-num text-[#6B7280] mt-1">
            Bán kính R = {radiusKm} km
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280]">Phương tiện sẵn sàng</span>
          <span className="font-display text-3xl font-semibold tracking-tight text-brand mt-1">
            {kpiStats.totalVehicles}
          </span>
          <span className="text-[11px] font-mono text-[#6B7280] mt-1">Pin khả dụng &ge; 20%</span>
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280]">Trụ sạc trống</span>
          <span className="font-display text-3xl font-semibold tracking-tight text-[#111827] mt-1">
            {kpiStats.totalPorts}
          </span>
          <span className="text-[11px] font-mono text-[#6B7280] mt-1">Toàn vùng tìm kiếm</span>
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#6B7280]">Pin trung bình</span>
          <span className="font-display text-3xl font-semibold tracking-tight text-[#111827] mt-1">
            {kpiStats.avgBat}%
          </span>
          <span className="text-[11px] font-mono text-[#6B7280] mt-1">Telemetry trực tuyến</span>
        </div>
      </section>

      {/* SECTION 2: Bộ điều khiển vị trí UC1 & Bản đồ Tọa độ trực quan */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Vị trí GPS / Nhập tay & Tham số tìm kiếm */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-brand" />
                <h2 className="text-sm font-semibold text-[#111827]">Định vị &amp; Bộ lọc Không gian (UC1)</h2>
              </div>
              <button
                onClick={handleUseBrowserGps}
                className="h-7 px-2.5 text-[11px] font-medium border border-[#E5E7EB] rounded text-[#4B5563] hover:text-[#111827] hover:bg-[#FAFAFA] flex items-center gap-1"
              >
                <Navigation className="w-3 h-3 text-brand" />
                Lấy GPS thiết bị
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                Chọn điểm xuất phát tại ĐHQG-HCM
              </label>
              <select
                value={presetId}
                onChange={(e) => handleSelectPreset(e.target.value)}
                className="w-full h-9 px-3 border border-[#E5E7EB] rounded text-xs bg-white text-[#111827]"
              >
                {LOCATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {presetId === 'custom' && <option value="custom">Tọa độ tùy chỉnh / GPS</option>}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Vĩ độ (Lat)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={userLat}
                  onChange={(e) => {
                    setPresetId('custom');
                    setUserLat(Number(e.target.value));
                  }}
                  className="w-full h-8 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Kinh độ (Lng)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={userLng}
                  onChange={(e) => {
                    setPresetId('custom');
                    setUserLng(Number(e.target.value));
                  }}
                  className="w-full h-8 px-2.5 border border-[#E5E7EB] rounded text-xs font-mono font-mono-num"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[#4B5563]">Bán kính tìm kiếm (km)</span>
                <span className="font-mono font-mono-num font-semibold text-brand">{radiusKm} km</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.5}
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="w-full accent-[#0F5B39]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={simulateGpsError}
                onChange={(e) => setSimulateGpsError(e.target.checked)}
                className="rounded border-[#E5E7EB]"
              />
              <span>Giả lập lỗi GPS / Mất mạng (Ngoại lệ 1a)</span>
            </label>
            <button
              onClick={fetchHubSearch}
              className="h-8 px-3 bg-brand hover:bg-brand-hover text-white rounded text-xs font-medium transition-colors"
            >
              Tìm Hub
            </button>
          </div>
        </div>

        {/* Cột phải: Bản đồ Tọa độ Trực quan ĐHQG-HCM */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">
                Bản đồ Tọa độ Mạng lưới Hub ĐHQG-HCM
              </h2>
              <p className="text-[11px] text-[#6B7280]">
                Nhấp trực tiếp vào từng Hub để xem lộ trình ngắn nhất &amp; xe khả dụng
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#6B7280] bg-[#FAFAFA] border border-[#E5E7EB] px-2 py-0.5 rounded">
              GIS · PostGIS Sim
            </span>
          </div>

          <div className="relative flex-1 bg-[#FAFAFA] border border-[#E5E7EB] rounded overflow-hidden min-h-[220px]">
            <svg viewBox="0 0 520 230" className="w-full h-full">
              {/* Grid lines */}
              <defs>
                <pattern id="scadaGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                  <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#E5E7EB" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect width="520" height="230" fill="url(#scadaGrid)" />

              {/* Vòng bán kính tìm kiếm quanh sinh viên */}
              <circle
                cx={userSvg.x}
                cy={userSvg.y}
                r={Math.min(115, radiusKm * 17)}
                fill="#0F5B39"
                fillOpacity={0.06}
                stroke="#0F5B39"
                strokeDasharray="4 3"
                strokeWidth="1"
              />

              {/* Đường lộ trình ngắn nhất tới Hub đang chọn */}
              {hubSummary &&
                (() => {
                  const pts = hubSummary.route.polyline.map((p) => mapProject(p.lat, p.lng));
                  const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                  return (
                    <path
                      d={d}
                      fill="none"
                      stroke="#0F5B39"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  );
                })()}

              {/* Các Hub */}
              {displayedHubs.map((hub) => {
                const pos = mapProject(hub.location.latitude, hub.location.longitude);
                const isSelected = hub.id === selectedHubId;
                const isOverloaded = hub.capacityRate > 85;
                return (
                  <g
                    key={hub.id}
                    className="cursor-pointer"
                    onClick={() => fetchHubDetail(hub.id)}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isSelected ? 11 : 8}
                      fill={isOverloaded ? '#DC2626' : isSelected ? '#0F5B39' : '#10B981'}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 3}
                      textAnchor="middle"
                      fontSize="8"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {hub.availableBikes + hub.availableMotorcycles}
                    </text>
                    <text
                      x={pos.x + 13}
                      y={pos.y + 3}
                      fontSize="9.5"
                      fontFamily="Inter, sans-serif"
                      fontWeight={isSelected ? '700' : '500'}
                      fill="#111827"
                    >
                      {hub.name.replace(' ĐHQG', '')} ({hub.distanceKm}km)
                    </text>
                  </g>
                );
              })}

              {/* Điểm vị trí Sinh viên (vẽ sau cùng, đặt nhãn bên trái để không đè tên Hub) */}
              <g>
                <circle cx={userSvg.x} cy={userSvg.y} r="5.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
                <text
                  x={userSvg.x - 10}
                  y={userSvg.y + 15}
                  textAnchor="end"
                  fontSize="9"
                  fontFamily="Inter, sans-serif"
                  fontWeight="600"
                  fill="#1D4ED8"
                >
                  Vị trí của bạn
                </text>
              </g>
            </svg>
          </div>
        </div>
      </section>

      {/* SECTION 3: Danh sách Hub & Chi tiết Xe / Telemetry Pin (UC1 & UC2) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Danh sách Hub khả dụng */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">
              {searchResult?.isFallback
                ? 'Hub Gợi ý Ngoài bán kính (Ngoại lệ 2a)'
                : `Danh sách Hub Khả dụng (${displayedHubs.length})`}
            </h2>
            <button
              onClick={fetchHubSearch}
              className="text-xs text-[#6B7280] hover:text-brand flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHubs ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>

          {loadingHubs && displayedHubs.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center text-xs text-[#6B7280]">
              Đang quét mạng lưới Hub...
            </div>
          ) : displayedHubs.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center text-xs text-[#6B7280]">
              Không có Hub khả dụng để hiển thị.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {displayedHubs.map((hub) => {
                const active = hub.id === selectedHubId;
                return (
                  <div
                    key={hub.id}
                    onClick={() => fetchHubDetail(hub.id)}
                    className={`hub-card_01 cursor-pointer rounded-lg border p-4 transition-colors flex flex-col justify-between gap-3 ${
                      active
                        ? 'bg-brand-subtle border-brand'
                        : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] text-[#6B7280] uppercase">
                            {hub.id}
                          </span>
                          <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-brand flex-shrink-0" />
                            {hub.name}
                          </h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                            hub.capacityRate > 85
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : hub.capacityRate >= 70
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {hub.capacityRate}%
                        </span>
                      </div>

                      <p className="text-[11px] text-[#6B7280] mt-1 line-clamp-1">
                        {hub.location.address}
                      </p>

                      {/* Tổng chỗ đỗ & Micro progress bar */}
                      <div className="flex items-center justify-between text-[11px] font-mono font-mono-num text-[#6B7280] mt-2.5">
                        <span>
                          Tổng chỗ đỗ: <strong className="text-[#111827]">{hub.totalSlots}</strong>
                        </span>
                        <span>
                          {Math.max(0, hub.totalSlots - (hub.availableBikes + hub.availableMotorcycles))} trống
                        </span>
                      </div>
                      <div className="w-full h-1 bg-[#F3F4F6] rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full transition-all duration-500 ${barColor(hub.capacityRate)}`}
                          style={{ width: `${hub.capacityRate}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                        <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded p-2">
                          <span className="text-[10px] text-[#6B7280] flex items-center gap-1 whitespace-nowrap">
                            <Bike className="w-3 h-3 text-brand flex-shrink-0" /> Xe đạp / Xe máy
                          </span>
                          <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                            {hub.availableBikes} / {hub.availableMotorcycles} xe
                          </p>
                        </div>
                        <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded p-2">
                          <span className="text-[10px] text-[#6B7280] flex items-center gap-1 whitespace-nowrap">
                            <BatteryCharging className="w-3 h-3 text-brand flex-shrink-0" /> Trụ sạc · Pin TB
                          </span>
                          <p className="font-mono font-mono-num font-semibold text-[#111827] mt-0.5">
                            {hub.availableChargingPorts}/{hub.totalChargingPorts} · {hub.avgBatteryLevel}%
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px]">
                      <span className="font-mono font-mono-num text-[#4B5563]">
                        {hub.distanceKm} km · ~{hub.walkMinutes} phút
                      </span>
                      <span className="font-medium text-brand">
                        {active ? 'Đang xem chi tiết' : 'Xem xe & pin →'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cột phải: UC1 Route Summary & UC2 Danh sách xe + Telemetry 30s */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-5">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#111827]">
                  Chi tiết Trạm &amp; Danh sách Xe Khả dụng (UC1 → UC2)
                </h2>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  {hubSummary ? hubSummary.hub.name : 'Chọn một Hub bên trái để xem'}
                </p>
              </div>
              {hubSummary && (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-brand bg-brand-subtle border border-brand-border px-2.5 py-1 rounded">
                  <Route className="w-3.5 h-3.5" />
                  {hubSummary.route.distanceKm} km (~{hubSummary.route.walkMinutes}p)
                </span>
              )}
            </div>

            {loadingSummary ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">Đang tải chi tiết Hub...</div>
            ) : !hubSummary ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">
                Chọn một Hub để xem lộ trình và danh sách phương tiện.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded text-xs text-[#4B5563] flex items-center justify-between">
                  <span>{hubSummary.route.summaryText}</span>
                  <span className="font-mono text-[11px] text-[#6B7280]">
                    Slot dữ liệu: {hubSummary.slots.length} trụ
                  </span>
                </div>

                {/* Danh sách xe chi tiết tại Hub */}
                <div>
                  <h3 className="text-xs font-semibold text-[#111827] mb-2">
                    Danh sách Xe Ghi nhận tại Hub ({hubSummary.vehicles.length} xe cụ thể)
                  </h3>
                  {hubSummary.vehicles.length === 0 ? (
                    <div className="p-4 bg-[#FAFAFA] border border-[#E5E7EB] rounded text-xs text-[#6B7280]">
                      Hub này hiện quản lý theo tổng bộ đếm ({hubSummary.hub.availableVehiclesCount} xe sẵn sàng), chưa có mã xe chi tiết trong seed hiện tại.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {hubSummary.vehicles.map((v) => {
                        const badge = VEHICLE_STATUS_BADGE[v.status] || {
                          label: v.status,
                          cls: 'bg-gray-50 text-gray-700 border-gray-200',
                        };
                        const isPicked = selectedVehicleId === v.id;
                        return (
                          <div
                            key={v.id}
                            className={`p-3 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isPicked
                                ? 'bg-brand-subtle border-brand'
                                : 'bg-white border-[#E5E7EB]'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-center">
                                <Bike className="w-4 h-4 text-brand" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-[#111827]">
                                    {v.plateNumber}
                                  </span>
                                  <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#6B7280] mt-0.5">
                                  {v.type === 'ELECTRIC_BICYCLE' ? 'Xe đạp điện' : 'Xe máy điện'} ·{' '}
                                  <span className="font-mono font-mono-num">
                                    Pin {v.batteryLevel}% (~{v.estimatedRangeKm} km)
                                  </span>
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => {
                                setSelectedVehicleId(v.id);
                                fetchVehicleTelemetry(v.id);
                              }}
                              className="h-7 px-3 bg-white border border-[#E5E7EB] hover:border-brand text-xs font-medium text-brand rounded transition-colors"
                            >
                              Kiểm tra Pin (UC2)
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* UC2 Live Telemetry Panel */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <BatteryMedium className="w-4 h-4 text-brand" />
                <h2 className="text-sm font-semibold text-[#111827]">
                  Telemetry Trạng thái Xe &amp; Pin (UC2)
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <label className="flex items-center gap-1.5 text-[#4B5563] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateStaleIoT}
                    onChange={(e) => setSimulateStaleIoT(e.target.checked)}
                  />
                  <span>Mất tín hiệu IoT &gt;60s (2b)</span>
                </label>
                {selectedVehicleId && (
                  <button
                    onClick={() => setAutoRefreshEnabled((v) => !v)}
                    className="h-6 px-2 border border-[#E5E7EB] rounded font-mono text-[#4B5563] hover:bg-[#FAFAFA]"
                  >
                    {autoRefreshEnabled ? `Auto ${countdownSec}s` : 'Paused'}
                  </button>
                )}
              </div>
            </div>

            {loadingTelemetry && !telemetry ? (
              <div className="py-6 text-center text-xs text-[#6B7280]">Đang đọc Redis Telemetry Cache...</div>
            ) : !telemetry ? (
              <div className="py-6 text-center text-xs text-[#6B7280]">
                Chọn nút &ldquo;Kiểm tra Pin (UC2)&rdquo; trên một xe khả dụng để theo dõi thông số pin thời gian thực.
              </div>
            ) : (
              <div className="space-y-4">
                {telemetry.isStaleTelemetry && telemetry.telemetryWarning && (
                  <div className="p-3 rounded border bg-amber-50 border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                    <WifiOff className="w-4 h-4 flex-shrink-0" />
                    <span>{telemetry.telemetryWarning}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-4">
                  <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded">
                    <span className="text-[11px] text-[#6B7280]">Mức pin hiện tại</span>
                    <div className="font-display text-2xl font-semibold text-[#111827] mt-1">
                      {telemetry.vehicle.batteryLevel}%
                    </div>
                    <div className="w-full h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full ${barColor(telemetry.vehicle.batteryLevel, true)}`}
                        style={{ width: `${telemetry.vehicle.batteryLevel}%` }}
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded">
                    <span className="text-[11px] text-[#6B7280]">Quãng đường ước tính</span>
                    <div className="font-display text-2xl font-semibold text-brand mt-1">
                      {telemetry.vehicle.estimatedRangeKm} km
                    </div>
                    <span className="text-[10px] font-mono text-[#6B7280]">
                      Max {telemetry.vehicle.maxRangeKm} km
                    </span>
                  </div>

                  <div className="p-3 bg-[#FAFAFA] border border-[#E5E7EB] rounded">
                    <span className="text-[11px] text-[#6B7280]">Điện áp BMS &amp; Trụ đỗ</span>
                    <div className="font-display text-2xl font-semibold text-[#111827] mt-1">
                      {telemetry.batteryVoltageV}V
                    </div>
                    <span className="text-[10px] font-mono text-[#6B7280]">
                      {telemetry.slot ? `Trụ ${telemetry.slot.slotNumber}` : 'Bãi trung tâm'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#6B7280] pt-2 border-t border-[#E5E7EB]">
                  <span className="flex items-center gap-1.5 font-mono">
                    {telemetry.isStaleTelemetry ? (
                      <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    Heartbeat: {telemetry.lastHeartbeatSeconds}s trước · Poll lúc{' '}
                    {new Date(telemetry.polledAt).toLocaleTimeString('vi-VN')}
                  </span>
                  <button
                    onClick={() => fetchVehicleTelemetry(telemetry.vehicle.id)}
                    className="font-medium text-brand hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingTelemetry ? 'animate-spin' : ''}`} />
                    Cập nhật ngay
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default HubExplorerPage;
