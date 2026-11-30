import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Truck, CheckCircle2, ArrowRight } from 'lucide-react';
import { DispatchOrder } from '../../types/domain';

export const DispatchPage: React.FC = () => {
  const [sourceHub, setSourceHub] = useState('hub-ktxb');
  const [targetHub, setTargetHub] = useState('hub-metro');
  const [vehicleIds, setVehicleIds] = useState('veh-01, veh-02');
  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      const state = await api.getState();
      setOrders(state.dispatchOrders || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // UC10: Tạo lệnh điều phối
  const handleCreateDispatch = async () => {
    try {
      setMsg(null);
      const vIds = vehicleIds.split(',').map((s) => s.trim()).filter(Boolean);
      await api.createDispatch(sourceHub, targetHub, vIds);
      setMsg('Tạo lệnh điều phối xe thành công! Các xe đã khóa RESERVED_FOR_DISPATCH.');
      fetchOrders();
    } catch (err: any) {
      setMsg(`Lỗi tạo lệnh: ${err.message}`);
    }
  };

  // Xác nhận hoàn tất lệnh điều phối
  const handleCompleteDispatch = async (id: string) => {
    try {
      await api.completeDispatch(id);
      setMsg('Đã xác nhận xe tới Hub đích, chuyển sang AVAILABLE!');
      fetchOrders();
    } catch (err: any) {
      setMsg(`Lỗi: ${err.message}`);
    }
  };

  return (
    <div className="dispatch-container" data-component="DispatchPage">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Điều phối Đội xe Giữa các Hub (UC10)</h1>
        <p className="text-sm text-gray-500">Cân bằng cung - cầu phương tiện, giải quyết tình trạng thiếu xe giờ cao điểm</p>
      </header>

      {msg && (
        <div className="p-4 rounded-lg mb-6 bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Tạo Lệnh Điều Phối */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 lg:col-span-1">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" />
            Tạo Lệnh Điều Phối Mới
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hub Xuất phát (Nguồn)</label>
              <select
                value={sourceHub}
                onChange={(e) => setSourceHub(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="hub-ktxb">KTX Khu B (Dư thừa xe)</option>
                <option value="hub-lib">Thư viện Trung tâm</option>
                <option value="hub-ktxa">KTX Khu A</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hub Tiếp nhận (Đích)</label>
              <select
                value={targetHub}
                onChange={(e) => setTargetHub(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              >
                <option value="hub-metro">Ga Metro ĐHQG (Thiếu xe)</option>
                <option value="hub-bk">ĐH Bách Khoa Cơ sở 2</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Danh sách Mã xe (phân tách dấu phẩy)</label>
              <input
                type="text"
                value={vehicleIds}
                onChange={(e) => setVehicleIds(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <button
              onClick={handleCreateDispatch}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition"
            >
              Phát Lệnh Điều Phối
            </button>
          </div>
        </div>

        {/* Danh Sách Lệnh Đang Xử Lý */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Lịch sử & Trạng thái Lệnh Điều Phối</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-gray-500">Chưa có lệnh điều phối nào được khởi tạo.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div key={ord.id} className="p-4 rounded-lg border border-gray-200 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                      <span>{ord.sourceHubId}</span>
                      <ArrowRight className="w-4 h-4 text-gray-400" />
                      <span>{ord.targetHubId}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Xe: {ord.vehicleIds.join(', ')}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(ord.createdAt).toLocaleTimeString()}</p>
                  </div>
                  <div>
                    {ord.status === 'PENDING' ? (
                      <button
                        onClick={() => handleCompleteDispatch(ord.id)}
                        className="bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
                      >
                        Xác nhận đã đến đích
                      </button>
                    ) : (
                      <span className="text-xs bg-gray-100 text-gray-600 font-semibold px-2.5 py-1 rounded-full">
                        HOÀN TẤT
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default DispatchPage;
