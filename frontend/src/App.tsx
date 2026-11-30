import React, { useState } from 'react';
import { api, useMetricsSocket } from './services/api';
import { RotateCcw } from 'lucide-react';

import HubExplorerPage from './pages/student/HubExplorerPage';
import MyTripPage from './pages/student/MyTripPage';
import ChargingIncident from './pages/student/ChargingIncident';

import LiveNetworkPage from './pages/operator/LiveNetworkPage';
import DispatchPage from './pages/operator/DispatchPage';
import SmartChargingPage from './pages/operator/SmartChargingPage';
import WhatIfSimPage from './pages/operator/WhatIfSimPage';

export const App: React.FC = () => {
  const [role, setRole] = useState<'STUDENT' | 'OPERATOR'>('OPERATOR');
  const [studentTab, setStudentTab] = useState<'EXPLORE' | 'TRIP' | 'CHARGE_INCIDENT'>('EXPLORE');
  const [operatorTab, setOperatorTab] = useState<'MONITOR' | 'DISPATCH' | 'CHARGING' | 'WHATIF'>('MONITOR');
  const [resetting, setResetting] = useState(false);
  const { isConnected } = useMetricsSocket();

  const handleReset = async () => {
    if (!window.confirm('Khôi phục toàn bộ trạng thái dữ liệu mẫu ĐHQG-HCM ban đầu?')) return;
    setResetting(true);
    try {
      await api.resetDemo();
      alert('Đã khôi phục dữ liệu mẫu ĐHQG-HCM thành công!');
      window.location.reload();
    } catch (e: any) {
      alert(`Lỗi reset dữ liệu: ${e.message}`);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col font-sans text-[#111827]" data-component="App">
      {/* 1. Header: Minimalist Top Bar (Linear / Stitch SCADA style) */}
      <header className="navbar_01 sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between">
          {/* Brand & Status */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-md bg-brand text-white flex items-center justify-center font-bold text-xs tracking-tighter">
                EM
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-semibold tracking-tight text-[#111827] leading-none">
                  Smart E-Mobility Hub
                </span>
                <span className="text-[10px] text-[#6B7280] font-medium tracking-wide uppercase mt-0.5">
                  VNU-HCM · CO3001
                </span>
              </div>
            </div>

            <div className="h-3.5 w-px bg-[#E5E7EB] hidden sm:block"></div>

            {/* Live WebSocket Telemetry Dot */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#4B5563]">
              <span className="relative flex h-2 w-2">
                {isConnected && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    isConnected ? 'bg-emerald-600' : 'bg-red-500'
                  }`}
                ></span>
              </span>
              <span className="font-mono text-[11px] text-[#6B7280]">
                {isConnected ? 'Telemetry Live 5s' : 'Offline'}
              </span>
            </div>
          </div>

          {/* Right Controls: Role Switcher & Reset Button */}
          <div className="flex items-center gap-4 text-xs">
            {/* Minimalist Tab Switcher */}
            <div className="flex items-center bg-[#F3F4F6] p-1 rounded-md">
              <button
                onClick={() => setRole('STUDENT')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  role === 'STUDENT'
                    ? 'bg-white text-brand font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Cổng Sinh Viên
              </button>
              <button
                onClick={() => setRole('OPERATOR')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  role === 'OPERATOR'
                    ? 'bg-white text-brand font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Bảng Vận Hành
              </button>
            </div>

            <div className="h-3.5 w-px bg-[#E5E7EB]"></div>

            {/* Reset Demo Data Button */}
            <button
              onClick={handleReset}
              disabled={resetting}
              className="h-8 px-2.5 border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#DC2626] rounded text-xs font-medium transition-colors flex items-center gap-1.5"
              title="Khôi phục trạng thái ban đầu để demo lại từ đầu"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">{resetting ? 'Đang reset...' : 'Reset Demo'}</span>
            </button>
          </div>
        </div>

        {/* Sub-navbar điều hướng theo Role (Flat Minimal Links) */}
        <div className="bg-[#FAFAFA] border-t border-[#E5E7EB]">
          <div className="max-w-[1440px] mx-auto px-6 flex gap-6 text-xs font-medium text-[#6B7280] overflow-x-auto">
            {role === 'STUDENT' ? (
              <>
                <button
                  onClick={() => setStudentTab('EXPLORE')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    studentTab === 'EXPLORE'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Trạm & Phương tiện (UC1, UC2)
                </button>
                <button
                  onClick={() => setStudentTab('TRIP')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    studentTab === 'TRIP'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Đặt xe & Chuyến đi (UC3, UC4, UC5, UC6)
                </button>
                <button
                  onClick={() => setStudentTab('CHARGE_INCIDENT')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    studentTab === 'CHARGE_INCIDENT'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Sạc cá nhân & Báo sự cố (UC7, UC11)
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setOperatorTab('MONITOR')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    operatorTab === 'MONITOR'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Tổng quan SCADA & Cảnh báo (UC8, UC9)
                </button>
                <button
                  onClick={() => setOperatorTab('DISPATCH')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    operatorTab === 'DISPATCH'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Điều phối liên trạm (UC10)
                </button>
                <button
                  onClick={() => setOperatorTab('CHARGING')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    operatorTab === 'CHARGING'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Lưới điện & Sạc thông minh (UC12)
                </button>
                <button
                  onClick={() => setOperatorTab('WHATIF')}
                  className={`py-2.5 transition-colors border-b-2 ${
                    operatorTab === 'WHATIF'
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  Mô phỏng What-if (UC13)
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-8">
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

      {/* Minimal Footer */}
      <footer className="w-full border-t border-[#E5E7EB] bg-white py-4 mt-auto">
        <div className="max-w-[1440px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9CA3AF]">
          <span>© 2026 Trung tâm Quản lý Vận tải ĐHQG-HCM · Hệ thống SCADA E-Mobility</span>
          <div className="flex items-center gap-4">
            <span>Hotline SOS: 1900 6868</span>
            <span>·</span>
            <span className="font-mono">CO3001 - HK26</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
