import React, { useState } from 'react';
import { api, useMetricsSocket } from './services/api';
import {
  RotateCcw,
  Zap,
  User,
  Shield,
  MapPin,
  Bike,
  BatteryCharging,
  Activity,
  Truck,
  TrendingUp,
} from 'lucide-react';

import HubExplorerPage from './pages/student/HubExplorerPage';
import MyTripPage from './pages/student/MyTripPage';
import ChargingIncident from './pages/student/ChargingIncident';

import LiveNetworkPage from './pages/operator/LiveNetworkPage';
import DispatchPage from './pages/operator/DispatchPage';
import SmartChargingPage from './pages/operator/SmartChargingPage';
import WhatIfSimPage from './pages/operator/WhatIfSimPage';

export const App: React.FC = () => {
  const [role, setRole] = useState<'STUDENT' | 'OPERATOR'>('STUDENT');
  const [studentTab, setStudentTab] = useState<'EXPLORE' | 'TRIP' | 'CHARGE_INCIDENT'>('EXPLORE');
  const [operatorTab, setOperatorTab] = useState<'MONITOR' | 'DISPATCH' | 'CHARGING' | 'WHATIF'>('MONITOR');
  const [resetting, setResetting] = useState(false);
  const { isConnected } = useMetricsSocket();

  const handleReset = async () => {
    if (!window.confirm('Khôi phục toàn bộ trạng thái dữ liệu mẫu ĐHQG-HCM ban đầu?')) return;
    setResetting(true);
    try {
      await api.resetDemo();
      alert('Đã khôi phục dữ liệu mẫu thành công!');
      window.location.reload();
    } catch (e: any) {
      alert(`Lỗi reset dữ liệu: ${e.message}`);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans" data-component="App">
      {/* Top Navbar */}
      <header className="navbar_01 bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight text-slate-900 block leading-tight">
                SMART E-MOBILITY HUB
              </span>
              <span className="text-xs text-slate-500 font-medium">Khu đô thị ĐHQG-HCM (CO3001 - HK26)</span>
            </div>
          </div>

          {/* Switcher & Actions */}
          <div className="flex items-center gap-4">
            {/* Trạng thái WebSocket */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{isConnected ? 'Telemetry: Live 5s' : 'Telemetry: Offline'}</span>
            </div>

            {/* Role Switcher */}
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setRole('STUDENT')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  role === 'STUDENT' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-4 h-4" />
                Student Portal
              </button>
              <button
                onClick={() => setRole('OPERATOR')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  role === 'OPERATOR' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shield className="w-4 h-4" />
                Operator Dashboard
              </button>
            </div>

            {/* Nút Reset Demo Data */}
            <button
              onClick={handleReset}
              disabled={resetting}
              className="flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-rose-200 transition"
              title="Khôi phục trạng thái ban đầu để demo lại từ đầu"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span>{resetting ? 'Đang reset...' : 'Reset Demo'}</span>
            </button>
          </div>
        </div>

        {/* Sub-navbar điều hướng theo Role */}
        <div className="bg-slate-50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-4 overflow-x-auto">
            {role === 'STUDENT' ? (
              <>
                <button
                  onClick={() => setStudentTab('EXPLORE')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    studentTab === 'EXPLORE' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapPin className="w-4 h-4" />
                  Tra cứu Hub (UC1, UC2)
                </button>
                <button
                  onClick={() => setStudentTab('TRIP')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    studentTab === 'TRIP' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Bike className="w-4 h-4" />
                  Đặt xe & Trả xe (UC3, UC4, UC5, UC6)
                </button>
                <button
                  onClick={() => setStudentTab('CHARGE_INCIDENT')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    studentTab === 'CHARGE_INCIDENT' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BatteryCharging className="w-4 h-4" />
                  Đăng ký sạc & Báo sự cố (UC7, UC11)
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setOperatorTab('MONITOR')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    operatorTab === 'MONITOR' ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-4 h-4" />
                  Giám sát Live & Cảnh báo (UC8, UC9)
                </button>
                <button
                  onClick={() => setOperatorTab('DISPATCH')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    operatorTab === 'DISPATCH' ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Truck className="w-4 h-4" />
                  Điều phối Xe (UC10)
                </button>
                <button
                  onClick={() => setOperatorTab('CHARGING')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    operatorTab === 'CHARGING' ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BatteryCharging className="w-4 h-4" />
                  Lịch Sạc Thông Minh (UC12)
                </button>
                <button
                  onClick={() => setOperatorTab('WHATIF')}
                  className={`flex items-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
                    operatorTab === 'WHATIF' ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  Mô phỏng What-if (UC13)
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full">
        {role === 'STUDENT' ? (
          <>
            {studentTab === 'EXPLORE' && <HubExplorerPage />}
            {studentTab === 'TRIP' && <MyTripPage />}
            {studentTab === 'CHARGE_INCIDENT' && <ChargingIncident />}
          </>
        ) : (
          <>
            {operatorTab === 'MONITOR' && <LiveNetworkPage />}
            {operatorTab === 'DISPATCH' && <DispatchPage />}
            {operatorTab === 'CHARGING' && <SmartChargingPage />}
            {operatorTab === 'WHATIF' && <WhatIfSimPage />}
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        Smart E-Mobility Hub MVP Demo — Nhóm CO3001 HK26 — ĐHQG-HCM
      </footer>
    </div>
  );
};
export default App;
