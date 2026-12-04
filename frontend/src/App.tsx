import React, { useEffect, useState } from 'react';
import { api, useMetricsSocket } from './services/api';
import { LogOut, RotateCcw } from 'lucide-react';

import AuthPage, { AuthUser } from './pages/auth/AuthPage';
import HubExplorerPage from './pages/student/HubExplorerPage';
import MyTripPage from './pages/student/MyTripPage';
import ChargingIncident from './pages/student/ChargingIncident';

import LiveNetworkPage from './pages/operator/LiveNetworkPage';
import DispatchPage from './pages/operator/DispatchPage';
import SmartChargingPage from './pages/operator/SmartChargingPage';
import WhatIfSimPage from './pages/operator/WhatIfSimPage';

const TOKEN_STORAGE_KEY = 'emobility_auth_token';
const USER_STORAGE_KEY = 'emobility_auth_user';

export const App: React.FC = () => {
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  });
  const [checkingSession, setCheckingSession] = useState(Boolean(authToken));

  const [studentTab, setStudentTab] = useState<'EXPLORE' | 'TRIP' | 'CHARGE_INCIDENT'>('EXPLORE');
  const [operatorTab, setOperatorTab] = useState<'MONITOR' | 'DISPATCH' | 'CHARGING' | 'WHATIF'>('MONITOR');
  const [dispatchPreset, setDispatchPreset] = useState<{ sourceHubId?: string; targetHubId?: string } | null>(null);
  const [resetting, setResetting] = useState(false);
  const { isConnected } = useMetricsSocket();

  useEffect(() => {
    if (!authToken) {
      setCheckingSession(false);
      return;
    }

    let cancelled = false;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Session expired');
        return res.json();
      })
      .then((data) => {
        if (!cancelled && data.user) {
          setAuthUser(data.user);
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
        }
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          localStorage.removeItem(USER_STORAGE_KEY);
          setAuthToken(null);
          setAuthUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    setAuthToken(token);
    setAuthUser(user);
    setStudentTab('EXPLORE');
    setOperatorTab('MONITOR');
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setAuthToken(null);
    setAuthUser(null);
  };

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

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center text-xs font-mono text-[#6B7280]">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  if (!authUser) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const isStudentPortal = authUser.role === 'STUDENT';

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
                  {isStudentPortal ? 'Cổng Sinh Viên · VNU-HCM' : 'Bảng Vận Hành SCADA · VNU-HCM'}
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

          {/* Right Controls: User Profile, Reset (Operator) & Logout */}
          <div className="flex items-center gap-3 text-xs">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded border border-[#E5E7EB] bg-[#FAFAFA]">
              <span className="px-1.5 py-0.5 rounded bg-brand-subtle text-brand font-mono text-[10px] font-semibold">
                {authUser.role}
              </span>
              <span className="font-medium text-[#111827]">{authUser.fullName}</span>
              <span className="font-mono text-[11px] text-[#6B7280]">({authUser.code})</span>
            </div>

            {!isStudentPortal && (
              <>
                <button
                  onClick={handleReset}
                  disabled={resetting}
                  className="h-8 px-2.5 border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#DC2626] rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                  title="Khôi phục trạng thái ban đầu để demo lại từ đầu"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">{resetting ? 'Đang reset...' : 'Reset Demo'}</span>
                </button>
              </>
            )}

            <button
              onClick={handleLogout}
              className="h-8 px-2.5 border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] rounded text-xs font-medium transition-colors flex items-center gap-1.5"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>

        {/* Sub-navbar điều hướng theo Portal (Student / Operator) */}
        <div className="bg-[#FAFAFA] border-t border-[#E5E7EB]">
          <div className="max-w-[1440px] mx-auto px-6 flex gap-6 text-xs font-medium text-[#6B7280] overflow-x-auto">
            {isStudentPortal ? (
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
        {isStudentPortal ? (
          <>
            {studentTab === 'EXPLORE' && <HubExplorerPage />}
            {studentTab === 'TRIP' && <MyTripPage currentStudentId={authUser.studentId} />}
            {studentTab === 'CHARGE_INCIDENT' && <ChargingIncident currentStudentId={authUser.studentId} />}
          </>
        ) : (
          <>
            {operatorTab === 'MONITOR' && (
              <LiveNetworkPage
                onNavigateToDispatch={(preset) => {
                  setDispatchPreset(preset);
                  setOperatorTab('DISPATCH');
                }}
              />
            )}
            {operatorTab === 'DISPATCH' && <DispatchPage initialPreset={dispatchPreset} />}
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
