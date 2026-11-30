import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Hub } from '../../types/domain';
import { MapPin, BatteryCharging, Bike, Navigation } from 'lucide-react';

export const HubExplorerPage: React.FC = () => {
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | 'ELECTRIC_BICYCLE' | 'ELECTRIC_MOTORCYCLE'>('ALL');
  const [loading, setLoading] = useState(false);

  const fetchHubs = async () => {
    setLoading(true);
    try {
      const type = vehicleFilter === 'ALL' ? undefined : vehicleFilter;
      const data = await api.getNearbyHubs(undefined, undefined, 5, type);
      setHubs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHubs();
  }, [vehicleFilter]);

  return (
    <div className="hub-explorer" data-component="HubExplorerPage">
      <header className="hub-explorer__header_01 flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Tra cứu Mạng lưới Hub & Xe Khả dụng</h1>
          <p className="text-sm text-gray-500">Khu đô thị Đại học Quốc gia TP.HCM (UC1, UC2)</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setVehicleFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              vehicleFilter === 'ALL' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Tất cả
          </button>
          <button
            onClick={() => setVehicleFilter('ELECTRIC_BICYCLE')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              vehicleFilter === 'ELECTRIC_BICYCLE' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Xe đạp điện
          </button>
          <button
            onClick={() => setVehicleFilter('ELECTRIC_MOTORCYCLE')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              vehicleFilter === 'ELECTRIC_MOTORCYCLE' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Xe máy điện
          </button>
        </div>
      </header>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Đang tải danh sách Hub...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {hubs.map((hub) => (
            <div key={hub.id} className="hub-card_01 bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <h3 className="font-semibold text-lg text-gray-800 flex items-center gap-1.5">
                    <MapPin className="w-5 h-5 text-blue-600" />
                    {hub.name}
                  </h3>
                  <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                    hub.capacityRate > 85 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                  }`}>
                    {hub.capacityRate}% lấp đầy
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                  <Navigation className="w-3.5 h-3.5" /> {hub.location.address}
                </p>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="bg-blue-50 rounded-lg p-2.5">
                    <span className="text-xs text-blue-600 font-medium flex items-center gap-1">
                      <Bike className="w-4 h-4" /> Xe đạp điện
                    </span>
                    <p className="text-lg font-bold text-blue-900 mt-1">{hub.availableBikes} xe</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-2.5">
                    <span className="text-xs text-purple-600 font-medium flex items-center gap-1">
                      <BatteryCharging className="w-4 h-4" /> Trụ sạc trống
                    </span>
                    <p className="text-lg font-bold text-purple-900 mt-1">{hub.availableChargingPorts}/{hub.totalChargingPorts}</p>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-gray-100 flex justify-end">
                <button className="text-sm font-medium text-blue-600 hover:text-blue-800">
                  Xem chi tiết xe khả dụng &rarr;
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default HubExplorerPage;
