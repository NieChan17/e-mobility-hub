import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { BatteryCharging, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Vehicle } from '../../types/domain';

export const SmartChargingPage: React.FC = () => {
  const [hubId, setHubId] = useState('hub-ktxa');
  const [prioritizedVehicles, setPrioritizedVehicles] = useState<Vehicle[]>([]);
  const [affectedBookings, setAffectedBookings] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const fetchPreview = async () => {
    try {
      const res = await api.previewSmartCharging(hubId);
      setPrioritizedVehicles(res.prioritizedVehicles || []);
      setAffectedBookings(res.affectedBookings || []);
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchPreview();
  }, [hubId]);

  // UC12: Áp dụng lịch sạc thông minh
  const handleApply = async () => {
    try {
      setMsg(null);
      const vIds = prioritizedVehicles.map((v) => v.id);
      await api.applySmartCharging(hubId, vIds);
      setMsg(`Đã áp dụng lịch sạc ưu tiên cho ${vIds.length} xe! Các xe chuyển trạng thái CHARGING.`);
      fetchPreview();
    } catch (err: any) {
      setMsg(`Lỗi áp dụng: ${err.message}`);
    }
  };

  return (
    <div className="smart-charging-container" data-component="SmartChargingPage">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Lập Lịch Sạc Thông Minh & Giải Quyết Xung Đột (UC12)</h1>
        <p className="text-sm text-gray-500">Tối ưu công suất sạc, ưu tiên xe pin &lt; 20% và đối chiếu đơn đặt sạc UC7</p>
      </header>

      {msg && (
        <div className="p-4 rounded-lg mb-6 bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          {msg}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-gray-700">Chọn Hub kiểm tra lịch sạc:</span>
          <select
            value={hubId}
            onChange={(e) => setHubId(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="hub-ktxa">KTX Khu A (Có xe pin yếu)</option>
            <option value="hub-metro">Ga Metro ĐHQG</option>
            <option value="hub-ktxb">KTX Khu B</option>
          </select>
        </div>
        <button
          onClick={handleApply}
          disabled={prioritizedVehicles.length === 0}
          className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-medium text-sm px-4 py-2 rounded-lg transition"
        >
          Áp dụng Lịch sạc Tối ưu
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hàng đợi Ưu tiên */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <BatteryCharging className="w-5 h-5 text-purple-600" />
            Hàng đợi Xe Cần Sạc (Ưu tiên theo % Pin)
          </h2>
          {prioritizedVehicles.length === 0 ? (
            <p className="text-sm text-gray-500">Hiện không có xe nào cần ưu tiên sạc tại Hub này.</p>
          ) : (
            <div className="space-y-3">
              {prioritizedVehicles.map((v, idx) => (
                <div key={v.id} className="p-3.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 text-xs font-bold flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-sm text-gray-900">{v.plateNumber} ({v.id})</p>
                      <p className="text-xs text-gray-500">{v.type}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-bold ${v.batteryLevel < 20 ? 'text-red-600' : 'text-amber-600'}`}>
                      {v.batteryLevel}% Pin
                    </span>
                    <p className="text-xs text-gray-400 capitalize">{v.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cảnh báo xung đột lịch UC7 */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Cảnh báo Xung đột với Suất Sạc Sinh viên (UC7)
          </h2>
          {affectedBookings.length === 0 ? (
            <div className="p-4 bg-green-50 rounded-lg text-green-800 text-sm">
              Không có xung đột với các lịch đăng ký sạc trước của sinh viên. Trụ sạc đáp ứng đủ công suất.
            </div>
          ) : (
            <div className="space-y-3">
              {affectedBookings.map((b) => (
                <div key={b.id} className="p-3.5 rounded-lg border border-amber-200 bg-amber-50">
                  <p className="font-semibold text-sm text-amber-900">Mã đơn đặt sạc: {b.id}</p>
                  <p className="text-xs text-amber-700">Sinh viên: {b.studentId} | Công suất: {b.requiredPowerKw} kW</p>
                  <p className="text-xs text-red-600 mt-1 font-medium">
                    * Cần điều chỉnh cổng hoặc giảm nhẹ công suất tải để bảo đảm sạc ưu tiên cho xe cứu trợ.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default SmartChargingPage;
