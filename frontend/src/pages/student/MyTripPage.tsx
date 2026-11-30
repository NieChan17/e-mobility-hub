import React, { useState } from 'react';
import { api } from '../../services/api';
import { QrCode, CheckCircle2, AlertTriangle } from 'lucide-react';

export const MyTripPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'RESERVE' | 'ACTIVE_TRIP' | 'RETURN'>('RESERVE');
  const [studentId] = useState('student-01');
  const [hubId, setHubId] = useState('hub-metro');
  const [vehicleId, setVehicleId] = useState('veh-01');
  const [reservation, setReservation] = useState<any>(null);
  const [trip, setTrip] = useState<any>(null);
  const [invoice, setInvoice] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // UC3: Đặt xe
  const handleReserve = async () => {
    try {
      setMsg(null);
      const res = await api.reserveVehicle(studentId, hubId, vehicleId);
      setReservation(res);
      setMsg('Đặt xe thành công! Xe được giữ trong 15 phút.');
    } catch (err: any) {
      setMsg(`Lỗi đặt xe: ${err.message}`);
    }
  };

  // UC5: Mở khóa nhận xe
  const handlePickup = async () => {
    if (!reservation) return;
    try {
      setMsg(null);
      const res = await api.pickupTrip(studentId, reservation.id);
      setTrip(res);
      setActiveTab('ACTIVE_TRIP');
      setMsg('Đã mở khóa thành công! Bắt đầu chuyến đi.');
    } catch (err: any) {
      setMsg(`Lỗi mở khóa: ${err.message}`);
    }
  };

  // UC6: Trả xe & lập hóa đơn
  const handleReturn = async (simulateFail = false) => {
    if (!trip) return;
    try {
      setMsg(null);
      const res = await api.returnTrip(trip.id, 'hub-ktxa', undefined, simulateFail);
      setInvoice(res.invoice);
      setActiveTab('RETURN');
      setMsg(
        simulateFail
          ? 'Trả xe thành công, giải phóng trụ! Thanh toán lỗi -> Đã ghi nhận công nợ (không giữ xe).'
          : 'Trả xe và thanh toán thành công!'
      );
    } catch (err: any) {
      setMsg(`Lỗi trả xe: ${err.message}`);
    }
  };

  return (
    <div className="trip-container" data-component="MyTripPage">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Hành trình Của Tôi & Đặt xe</h1>
        <p className="text-sm text-gray-500">Quy trình đặt xe, mở khóa QR, trả xe và công nợ (UC3, UC4, UC5, UC6)</p>
      </header>

      {msg && (
        <div className={`p-4 rounded-lg mb-6 flex items-center gap-2 text-sm ${
          msg.includes('Lỗi') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'
        }`}>
          {msg.includes('Lỗi') ? <AlertTriangle className="w-5 h-5 flex-shrink-0" /> : <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
          {msg}
        </div>
      )}

      <div className="flex gap-2 border-b border-gray-200 pb-2 mb-6">
        <button
          onClick={() => setActiveTab('RESERVE')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg ${activeTab === 'RESERVE' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          1. Đặt xe & Giữ chỗ (UC3, UC4)
        </button>
        <button
          onClick={() => setActiveTab('ACTIVE_TRIP')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg ${activeTab === 'ACTIVE_TRIP' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          2. Mở khóa QR & Đi xe (UC5)
        </button>
        <button
          onClick={() => setActiveTab('RETURN')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg ${activeTab === 'RETURN' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          3. Trả xe & Thanh toán (UC6)
        </button>
      </div>

      {activeTab === 'RESERVE' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-w-xl">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Đặt xe trước (Giữ xe 15 phút)</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hub nhận xe</label>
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Mã xe</label>
              <input
                type="text"
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm"
              />
            </div>
            <button
              onClick={handleReserve}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition"
            >
              Xác nhận Đặt xe (UC3)
            </button>

            {reservation && (
              <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-100 text-sm">
                <p className="font-semibold text-blue-900">Mã đơn đặt: {reservation.id}</p>
                <p className="text-blue-700">Hết hạn giữ xe: {new Date(reservation.expiresAt).toLocaleTimeString()}</p>
                <button
                  onClick={handlePickup}
                  className="mt-3 flex items-center gap-1.5 bg-blue-600 text-white px-3.5 py-1.5 rounded-md text-sm font-medium"
                >
                  <QrCode className="w-4 h-4" /> Quét mã QR nhận xe ngay (UC5)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'ACTIVE_TRIP' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-w-xl">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Chuyến đi đang diễn ra</h2>
          {trip ? (
            <div className="space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-600">Mã chuyến: <span className="font-semibold text-gray-900">{trip.id}</span></p>
                <p className="text-sm text-gray-600">Xe: <span className="font-semibold text-gray-900">{trip.vehicleId}</span></p>
                <p className="text-sm text-gray-600">Bắt đầu từ: <span className="font-semibold text-gray-900">{trip.startHubId}</span></p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  onClick={() => handleReturn(false)}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 rounded-lg transition"
                >
                  Trả xe tại KTX Khu A (Thanh toán bình thường)
                </button>
                <button
                  onClick={() => handleReturn(true)}
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium py-2.5 rounded-lg transition"
                >
                  Demo Trả xe: Giả lập lỗi thanh toán (Tách biệt công nợ)
                </button>
              </div>
            </div>
          ) : (
            <p className="text-gray-500 text-sm">Chưa có chuyến đi nào đang hoạt động. Vui lòng đặt xe và nhận xe trước.</p>
          )}
        </div>
      )}

      {activeTab === 'RETURN' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-w-xl">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Hóa đơn & Biên nhận Trả xe</h2>
          {invoice ? (
            <div className="space-y-3">
              <div className="p-4 bg-gray-50 rounded-lg space-y-1.5 text-sm">
                <p className="flex justify-between">
                  <span className="text-gray-500">Mã hóa đơn:</span>
                  <span className="font-medium text-gray-900">{invoice.id}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-gray-500">Số tiền:</span>
                  <span className="font-bold text-blue-600">{invoice.amount.toLocaleString()} VND</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-gray-500">Trạng thái thanh toán:</span>
                  <span className={`font-semibold ${invoice.paymentStatus === 'PAID' ? 'text-green-600' : 'text-red-600'}`}>
                    {invoice.paymentStatus === 'PAID' ? 'ĐÃ THANH TOÁN' : 'CHƯA THANH TOÁN (GHI NỢ)'}
                  </span>
                </p>
              </div>
              <p className="text-xs text-gray-500 italic">
                * Trụ đỗ và phương tiện đã được giải phóng vật lý thành công, sẵn sàng phục vụ sinh viên tiếp theo.
              </p>
            </div>
          ) : (
            <p className="text-gray-500 text-sm">Chưa có thông tin hóa đơn hoàn tất.</p>
          )}
        </div>
      )}
    </div>
  );
};
export default MyTripPage;
