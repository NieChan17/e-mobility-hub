import React, { useState } from 'react';
import { api } from '../../services/api';
import { BatteryCharging, AlertOctagon, CheckCircle2 } from 'lucide-react';

export const ChargingIncident: React.FC = () => {
  const [hubId, setHubId] = useState('hub-metro');
  const [powerKw, setPowerKw] = useState(3.3);
  const [durationMin, setDurationMin] = useState(60);
  const [issueType, setIssueType] = useState('BROKEN_LOCK');
  const [severity, setSeverity] = useState('WARNING');
  const [desc, setDesc] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  // UC7: Đăng ký sạc
  const handleBookCharging = async () => {
    try {
      setMsg(null);
      await apiFetchWrapper('/api/charging-bookings', {
        studentId: 'student-01',
        hubId,
        startTime: new Date().toISOString(),
        durationMin,
        requiredPowerKw: powerKw,
      });
      setMsg('Đăng ký suất sạc thành công!');
    } catch (err: any) {
      setMsg(`Lỗi đặt sạc: ${err.message}`);
    }
  };

  // UC11: Báo cáo sự cố
  const handleReportIncident = async () => {
    try {
      setMsg(null);
      await api.reportIncident({
        reporterId: 'student-01',
        hubId,
        issueType,
        severity,
        desc,
      });
      setMsg('Gửi báo cáo sự cố thành công! Thiết bị liên quan đã chuyển sang MAINTENANCE.');
      setDesc('');
    } catch (err: any) {
      setMsg(`Lỗi gửi sự cố: ${err.message}`);
    }
  };

  const apiFetchWrapper = async (url: string, data: any) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  };

  return (
    <div className="charging-incident-container" data-component="ChargingIncident">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Đăng ký Sạc & Báo cáo Sự cố</h1>
        <p className="text-sm text-gray-500">Dịch vụ bổ trợ dành cho sinh viên (UC7, UC11)</p>
      </header>

      {msg && (
        <div className="p-4 rounded-lg mb-6 bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* UC7: Đăng ký suất sạc */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4">
            <BatteryCharging className="w-5 h-5 text-blue-600" />
            Đăng ký Suất Sạc Xe Cá Nhân (UC7)
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hub sạc</label>
              <select
                value={hubId}
                onChange={(e) => setHubId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="hub-metro">Ga Metro ĐHQG</option>
                <option value="hub-ktxa">KTX Khu A ĐHQG</option>
                <option value="hub-ktxb">KTX Khu B ĐHQG</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Công suất yêu cầu (kW)</label>
              <input
                type="number"
                step="0.1"
                value={powerKw}
                onChange={(e) => setPowerKw(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Thời lượng sạc (Phút)</label>
              <input
                type="number"
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <button
              onClick={handleBookCharging}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition"
            >
              Xác nhận Đăng ký Sạc
            </button>
          </div>
        </div>

        {/* UC11: Báo cáo sự cố */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4">
            <AlertOctagon className="w-5 h-5 text-amber-600" />
            Báo cáo Sự cố Hạ tầng / Phương tiện (UC11)
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Loại sự cố</label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="BROKEN_LOCK">Hỏng khóa điện tử / Trụ đỗ</option>
                <option value="FLAT_TIRE">Thủng lốp / Xịt lốp</option>
                <option value="BATTERY_FAULT">Lỗi pin / Sạc không vào điện</option>
                <option value="BRAKE_FAILURE">Hỏng phanh / Thắng xe</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mức độ nghiêm trọng</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="LOW">Thấp (Chưa ảnh hưởng trực tiếp)</option>
                <option value="WARNING">Cảnh báo (Cần bảo trì sớm)</option>
                <option value="CRITICAL">Khẩn cấp (Nguy hiểm an toàn)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả chi tiết</label>
              <textarea
                rows={3}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Mô tả cụ thể vị trí, tình trạng..."
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <button
              onClick={handleReportIncident}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium py-2.5 rounded-lg transition"
            >
              Gửi Báo cáo Sự cố
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
export default ChargingIncident;
