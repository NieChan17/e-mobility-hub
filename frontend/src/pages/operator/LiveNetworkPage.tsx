import React, { useState, useEffect } from 'react';
import { api, useMetricsSocket } from '../../services/api';
import { Activity, AlertTriangle, ShieldCheck, Zap } from 'lucide-react';
import { SystemAlert } from '../../types/domain';

export const LiveNetworkPage: React.FC = () => {
  const { isConnected, latestMetrics, latestAlert } = useMetricsSocket();
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [selectedHub, setSelectedHub] = useState('hub-metro');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (latestAlert) {
      setAlerts((prev) => [latestAlert, ...prev.filter((a) => a.id !== latestAlert.id)]);
    }
  }, [latestAlert]);

  useEffect(() => {
    if (latestMetrics?.alerts) {
      setAlerts(latestMetrics.alerts);
    }
  }, [latestMetrics]);

  // Giả lập kích hoạt quá tải (UC9)
  const handleSimulate = async (isNoise: boolean) => {
    try {
      setMsg(null);
      const alert = await api.simulateAlert(selectedHub, isNoise);
      setAlerts((prev) => [alert, ...prev]);
      setMsg(
        isNoise
          ? 'Đã phát tín hiệu nhiễu cảm biến! Hệ thống đối chiếu và tự động lọc thành công.'
          : 'Đã kích hoạt quá tải thực tế! Cảnh báo phát thời gian thực tới Operator.'
      );
    } catch (err: any) {
      setMsg(`Lỗi kích hoạt: ${err.message}`);
    }
  };

  // Giảm tải / Khắc phục cảnh báo
  const handleMitigate = async (alertId: string, auto = false) => {
    try {
      await api.mitigateAlert(alertId, auto ? 'AUTO_MITIGATED' : 'RESOLVED');
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: auto ? 'AUTO_MITIGATED' : 'RESOLVED' } : a))
      );
    } catch (err: any) {
      console.error(err);
    }
  };

  const hubs = latestMetrics?.hubs || [];

  return (
    <div className="live-network" data-component="LiveNetworkPage">
      <header className="mb-6 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Giám sát Mạng lưới Thời gian thực</h1>
          <p className="text-sm text-gray-500">WebSocket 5s Telemetry Stream & Cảnh báo quá tải (UC8, UC9)</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-block w-3 h-3 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
          <span className="text-xs font-semibold text-gray-600">
            {isConnected ? 'LIVE WEBSOCKET' : 'DISCONNECTED'}
          </span>
        </div>
      </header>

      {msg && (
        <div className="p-4 rounded-lg mb-6 bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-2 text-sm">
          <Activity className="w-5 h-5 flex-shrink-0" />
          {msg}
        </div>
      )}

      {/* Điều khiển Giả lập Kịch bản Demo UC9 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-gray-700">Công cụ Thuyết trình Demo (UC9):</span>
          <select
            value={selectedHub}
            onChange={(e) => setSelectedHub(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="hub-metro">Ga Metro ĐHQG</option>
            <option value="hub-ktxa">KTX Khu A</option>
            <option value="hub-ktxb">KTX Khu B</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSimulate(false)}
            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
          >
            <AlertTriangle className="w-4 h-4" /> Giả lập Quá tải thật (85%+)
          </button>
          <button
            onClick={() => handleSimulate(true)}
            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-800 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
          >
            <ShieldCheck className="w-4 h-4" /> Giả lập Nhiễu cảm biến
          </button>
        </div>
      </div>

      {/* Grid KPI Hub */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
        {hubs.map((hub) => (
          <div key={hub.id} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <h3 className="font-semibold text-sm text-gray-800 truncate">{hub.name}</h3>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-gray-900">{hub.capacityRate}%</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                hub.capacityRate > 85 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
              }`}>
                {hub.capacityRate > 85 ? 'QUÁ TẢI' : 'BÌNH THƯỜNG'}
              </span>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-gray-100 h-2 rounded-full mt-3 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  hub.capacityRate > 85 ? 'bg-red-500' : hub.capacityRate > 70 ? 'bg-amber-500' : 'bg-blue-500'
                }`}
                style={{ width: `${Math.min(100, hub.capacityRate)}%` }}
              />
            </div>
            <div className="mt-3 text-xs text-gray-500 flex justify-between">
              <span>Xe: {hub.availableBikes + hub.availableMotorcycles}</span>
              <span>Trụ: {hub.availableChargingPorts}/{hub.totalChargingPorts}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Bảng Danh sách Cảnh báo */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-500" />
          Nhật ký Cảnh báo Quá tải & Lọc Nhiễu (UC9)
        </h2>
        {alerts.length === 0 ? (
          <p className="text-sm text-gray-500">Chưa ghi nhận sự cố hay cảnh báo quá tải nào.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {alerts.map((alert) => (
              <div key={alert.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                      alert.severity === 'CRITICAL' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      {alert.severity}
                    </span>
                    <span className="font-semibold text-sm text-gray-800">{alert.message}</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{new Date(alert.timestamp).toLocaleTimeString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    alert.status === 'OPEN' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {alert.status}
                  </span>
                  {alert.status === 'OPEN' && (
                    <button
                      onClick={() => handleMitigate(alert.id, false)}
                      className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium px-3 py-1.5 rounded-md transition"
                    >
                      Xử lý giảm tải
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default LiveNetworkPage;
