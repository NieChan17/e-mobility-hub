import React, { useState } from 'react';
import { apiFetch } from '../../services/api';
import { AlertTriangle, LogIn, ShieldCheck, UserPlus, GraduationCap, Settings2 } from 'lucide-react';

export type AuthRole = 'STUDENT' | 'OPERATOR';

export interface AuthUser {
  id: string;
  role: AuthRole;
  fullName: string;
  email: string;
  code: string;
  phone?: string;
  studentId?: string;
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface AuthPageProps {
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regRole, setRegRole] = useState<AuthRole>('STUDENT');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password: loginPassword }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (demoIdentifier: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: demoIdentifier, password: '123456' }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (regPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          role: regRole,
          fullName,
          code,
          email,
          phone,
          password: regPassword,
        }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="auth-page_01 min-h-screen bg-[#FAFAFA] flex flex-col justify-between font-sans text-[#111827]"
      data-component="AuthPage"
    >
      {/* Top Minimal Brand Bar */}
      <header className="auth-page__header_01 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between">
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
          <span className="text-[11px] font-mono text-[#6B7280]">PORTAL ACCESS GATEWAY</span>
        </div>
      </header>

      {/* Center Auth Card */}
      <main className="auth-page__main_01 flex-1 flex items-center justify-center px-4 py-10">
        <div className="auth-card_01 w-full max-w-md bg-white border border-[#E5E7EB] rounded-lg p-6 space-y-6">
          <div className="space-y-1">
            <h1 className="auth-card__title_01 text-lg font-semibold text-[#111827] tracking-tight">
              {mode === 'LOGIN' ? 'Đăng nhập Hệ thống' : 'Đăng ký Tài khoản Mới'}
            </h1>
            <p className="auth-card__subtitle_01 text-xs text-[#4B5563]">
              {mode === 'LOGIN'
                ? 'Truy cập Cổng Sinh viên hoặc Bảng Điều hành SCADA ĐHQG-HCM'
                : 'Tạo tài khoản mới để sử dụng dịch vụ xe điện và trụ sạc thông minh'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="auth-card__tabs_01 grid grid-cols-2 bg-[#F3F4F6] p-1 rounded-md text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('LOGIN');
                setError(null);
              }}
              className={`py-1.5 rounded transition-colors ${
                mode === 'LOGIN' ? 'bg-white text-brand font-semibold' : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('REGISTER');
                setError(null);
              }}
              className={`py-1.5 rounded transition-colors ${
                mode === 'REGISTER' ? 'bg-white text-brand font-semibold' : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {error && (
            <div className="auth-card__error_01 p-3 rounded border border-red-200 bg-red-50 text-[#DC2626] text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'LOGIN' ? (
            <form onSubmit={handleLogin} className="auth-form_01 space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Email hoặc MSSV / Mã nhân viên
                </label>
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="vd: 2412332 hoặc operator@vnuhcm.edu.vn"
                  className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs text-[#111827] focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Mật khẩu
                </label>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Nhập mật khẩu (demo: 123456)"
                  className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs text-[#111827] focus:border-brand"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="auth-form__submit_01 w-full h-9 px-4 bg-brand text-white hover:bg-brand-hover disabled:opacity-50 rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                {loading ? 'Đang xác thực...' : 'Đăng nhập'}
              </button>

              {/* Quick Demo Login */}
              <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand" />
                  <span>Đăng nhập nhanh phục vụ Demo MVP (Mật khẩu: 123456)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('2412332')}
                    className="h-9 px-3 border border-[#E5E7EB] hover:border-brand hover:bg-brand-subtle rounded text-xs font-medium text-[#111827] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-brand" />
                    <span>Sinh viên (2412332)</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('OP-2026')}
                    className="h-9 px-3 border border-[#E5E7EB] hover:border-brand hover:bg-brand-subtle rounded text-xs font-medium text-[#111827] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Settings2 className="w-3.5 h-3.5 text-brand" />
                    <span>Vận hành (OP-2026)</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="auth-form_02 space-y-3.5">
              <div>
                <span className="block text-xs font-medium text-[#4B5563] mb-1.5">Đối tượng sử dụng</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegRole('STUDENT')}
                    className={`h-9 px-3 rounded border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      regRole === 'STUDENT'
                        ? 'border-brand bg-brand-subtle text-brand font-semibold'
                        : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    Sinh viên
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegRole('OPERATOR')}
                    className={`h-9 px-3 rounded border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      regRole === 'OPERATOR'
                        ? 'border-brand bg-brand-subtle text-brand font-semibold'
                        : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Vận hành
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-fullname" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Họ và tên
                  </label>
                  <input
                    id="reg-fullname"
                    name="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="reg-code" className="block text-xs font-medium text-[#4B5563] mb-1">
                    {regRole === 'STUDENT' ? 'MSSV' : 'Mã nhân viên'}
                  </label>
                  <input
                    id="reg-code"
                    name="code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder={regRole === 'STUDENT' ? '2412570' : 'OP-2027'}
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs font-mono focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten@hcmut.edu.vn"
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Số điện thoại
                  </label>
                  <input
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs font-mono focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-password" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Mật khẩu (&ge; 6 ký tự)
                  </label>
                  <input
                    id="reg-password"
                    name="password"
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="reg-confirm-password"
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full h-9 px-3 bg-white border border-[#E5E7EB] rounded text-xs focus:border-brand"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="auth-form__submit_02 w-full h-9 px-4 bg-brand text-white hover:bg-brand-hover disabled:opacity-50 rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 mt-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {loading ? 'Đang tạo tài khoản...' : 'Đăng ký & Vào Portal'}
              </button>
            </form>
          )}
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full border-t border-[#E5E7EB] bg-white py-4">
        <div className="max-w-[1440px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9CA3AF]">
          <span>© 2026 Trung tâm Quản lý Vận tải ĐHQG-HCM · Hệ thống SCADA E-Mobility</span>
          <span className="font-mono">CO3001 - HK26</span>
        </div>
      </footer>
    </div>
  );
};

export default AuthPage;
