import React, { useState } from 'react';
import { api } from '../../services/api';
import { PlayCircle, ArrowRight, CheckCircle2, TrendingUp } from 'lucide-react';
import { SimulationResult } from '../../types/domain';

export const WhatIfSimPage: React.FC = () => {
  const [areaId, setAreaId] = useState('hub-metro');
  const [scenarioType, setScenarioType] = useState('RUSH_HOUR_SURGE');
  const [surgePercentage, setSurgePercentage] = useState(150);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // UC13: Chạy mô phỏng What-if
  const handleRunSim = async () => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await api.runWhatIfSim(areaId, scenarioType, surgePercentage, durationMinutes);
      setResult(res);
      setMsg('Chạy mô phỏng thành công trên bản sao dữ liệu (structuredClone)! Dữ liệu vận hành thật không bị ảnh hưởng.');
    } catch (err: any) {
      setMsg(`Lỗi mô phỏng: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Áp dụng khuyến nghị điều phối -> Gọi sang UC10 tạo lệnh thật
  const handleApplyRecommendation = async (rec: { sourceHubId: string; targetHubId: string; vehicleCount: number }) => {
    try {
      setMsg(null);
      // Tạo lệnh điều phối xe
      await api.createDispatch(rec.sourceHubId, rec.targetHubId, ['veh-01', 'veh-02']);
      setMsg(`Đã chuyển khuyến nghị thành lệnh điều phối thật: Chi viện từ ${rec.sourceHubId} sang ${rec.targetHubId}!`);
    } catch (err: any) {
      setMsg(`Lỗi áp dụng khuyến nghị: ${err.message}`);
    }
  };

  return (
    <div className="what-if-container" data-component="WhatIfSimPage">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Mô phỏng Kịch bản What-if (UC13)</h1>
        <p className="text-sm text-gray-500">
          Giả lập tăng đột biến nhu cầu trên bản sao dữ liệu (`deep clone`) và đề xuất phương án điều phối
        </p>
      </header>

      {msg && (
        <div className="p-4 rounded-lg mb-6 bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bảng Tham Số Kịch Bản */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            Thiết lập Kịch bản Giả lập
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Khu vực / Hub mục tiêu</label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="hub-metro">Ga Metro ĐHQG (Giờ cao điểm)</option>
                <option value="hub-ktxa">KTX Khu A</option>
                <option value="hub-ktxb">KTX Khu B</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Loại kịch bản</label>
              <select
                value={scenarioType}
                onChange={(e) => setScenarioType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="RUSH_HOUR_SURGE">Tăng đột biến giờ cao điểm</option>
                <option value="WEATHER_RAIN">Mưa lớn diện rộng</option>
                <option value="POWER_OUTAGE">Mất điện lưới cục bộ</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tỷ lệ nhu cầu tăng thêm (%)</label>
              <input
                type="number"
                value={surgePercentage}
                onChange={(e) => setSurgePercentage(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Thời lượng mô phỏng (Phút)</label>
              <input
                type="number"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <button
              onClick={handleRunSim}
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg transition flex items-center justify-center gap-2"
            >
              <PlayCircle className="w-5 h-5" />
              {loading ? 'Đang tính toán...' : 'Chạy Mô phỏng (What-if)'}
            </button>
          </div>
        </div>

        {/* Kết Quả Mô Phỏng & Khuyến Nghị */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Kết quả Dự phóng & Khuyến nghị Khắc phục</h2>
          {!result ? (
            <div className="text-center py-12 text-gray-400">
              Chưa có dữ liệu mô phỏng. Hãy chọn tham số và nhấn "Chạy Mô phỏng".
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Dự phóng Nguy cơ Thiếu xe:</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.projectedDeficitHubs.map((d) => (
                    <div key={d.hubId} className="p-3.5 bg-red-50 border border-red-200 rounded-lg">
                      <p className="font-semibold text-red-900 text-sm">{d.name}</p>
                      <p className="text-xs text-red-700 mt-1">
                        Dự báo thiếu hụt: <span className="font-bold text-base">{d.deficitCount}</span> xe
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Khuyến nghị Điều phối Tối ưu:</h3>
                {result.recommendations.length === 0 ? (
                  <p className="text-sm text-gray-500">Không cần điều phối bổ sung.</p>
                ) : (
                  <div className="space-y-3">
                    {result.recommendations.map((rec, i) => (
                      <div key={i} className="p-4 bg-indigo-50 border border-indigo-200 rounded-lg flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
                            <span>Chi viện từ: {rec.sourceHubId}</span>
                            <ArrowRight className="w-4 h-4 text-indigo-500" />
                            <span>Tới: {rec.targetHubId}</span>
                          </div>
                          <p className="text-xs text-indigo-700 mt-1">Số lượng đề xuất: {rec.vehicleCount} phương tiện</p>
                        </div>
                        <button
                          onClick={() => handleApplyRecommendation(rec)}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition"
                        >
                          Áp dụng Khuyến nghị (Tạo UC10)
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default WhatIfSimPage;
