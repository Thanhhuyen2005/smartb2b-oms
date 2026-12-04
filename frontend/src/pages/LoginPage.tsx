import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAuth, type UserRole } from '@/contexts/AuthContext';

function homeForRole(role: UserRole) {
  if (role === 'DEALER') return '/dealer';
  if (role === 'STAFF') return '/staff';
  return '/admin';
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await login(email.trim(), password);
      navigate(homeForRole(loggedInUser.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FF]">
      {/* Left Brand & Role Overview Panel */}
      <aside className="relative hidden lg:flex lg:w-[46%] xl:w-[48%] flex-col justify-between overflow-hidden bg-[#0B1C30] p-10 xl:p-14 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#2563EB]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#004AC6]/25 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/logo.png"
            alt="SmartB2B OMS"
            className="h-10 w-10 rounded-[10px] bg-white object-contain p-1"
          />
          <div>
            <div className="text-[18px] font-bold tracking-tight text-white">SmartB2B OMS</div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.8px] text-[#93C5FD]">
              Enterprise B2B Portal
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <div className="space-y-3">
            <h1 className="text-[28px] xl:text-[32px] font-bold leading-[1.25] tracking-tight text-white">
              Giải pháp Số hóa Chuỗi cung ứng &amp; Giao dịch Sỉ B2B Toàn diện
            </h1>
            <p className="text-[14px] leading-relaxed text-slate-300">
              SmartB2B OMS kết nối trực tiếp nhà phân phối và hệ thống đại lý trên một nền tảng
              duy nhất — tối ưu quy trình đặt hàng, kiểm soát công nợ và điều phối kho vận theo
              thời gian thực.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3.5 rounded-[12px] border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#2563EB]/25 text-[#93C5FD]">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-white">
                  Chính sách giá sỉ linh hoạt theo sản lượng
                </div>
                <div className="mt-0.5 text-[12px] text-slate-300">
                  Tự động tính chiết khấu bậc thang theo giỏ hàng, chốt giá minh bạch tại thời điểm
                  tạo đơn.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-[12px] border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-emerald-500/20 text-emerald-300">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-white">
                  Kiểm soát tồn kho &amp; hạn mức tín dụng tức thời
                </div>
                <div className="mt-0.5 text-[12px] text-slate-300">
                  Giữ chỗ tồn kho chính xác, đối chiếu dư nợ tự động và cảnh báo vượt hạn mức ngay
                  khi đặt hàng.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-[12px] border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-amber-500/20 text-amber-300">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-white">
                  Quy trình xử lý &amp; xuất kho khép kín
                </div>
                <div className="mt-0.5 text-[12px] text-slate-300">
                  Đồng bộ xuyên suốt từ khâu xác nhận thanh toán, lập phiếu xuất kho đến bàn giao
                  vận chuyển.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[12px] text-slate-400">
          © {new Date().getFullYear()} SmartB2B OMS · Bảo mật phân quyền theo phiên đăng nhập
        </div>
      </aside>

      {/* Right Login Form Panel */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[440px] space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex flex-col items-center text-center lg:hidden">
            <img
              src="/logo.png"
              alt="SmartB2B OMS"
              className="mb-3 h-12 w-12 rounded-[12px] border border-[#E2E8F0] bg-white object-contain p-1.5 shadow-xs"
            />
            <h1 className="text-[22px] font-bold text-[#0B1C30]">SmartB2B OMS</h1>
            <p className="mt-1 text-[13px] text-[#434655]">
              Hệ thống Thương mại điện tử B2B & Quản lý Đơn hàng - Kho vận
            </p>
          </div>

          <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-7 sm:p-8 shadow-[0px_4px_20px_rgba(11,28,48,0.06)]">
            <div className="mb-6">
              <h2 className="text-[20px] font-bold tracking-tight text-[#0B1C30]">
                Đăng nhập hệ thống
              </h2>
              <p className="mt-1 text-[13px] text-[#434655]">
                Nhập email và mật khẩu để truy cập đúng phân hệ của bạn.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] font-medium text-[#BA1A1A]">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#0B1C30]">
                  Email đăng nhập
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#434655]" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vd: admin@smartb2b.vn"
                    required
                    className="h-10 w-full rounded-[8px] border border-[#E2E8F0] bg-[#EFF4FF]/60 pl-10 pr-3.5 text-[13px] text-[#0B1C30] placeholder:text-[#6B7280] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#0B1C30]">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#434655]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    required
                    className="h-10 w-full rounded-[8px] border border-[#E2E8F0] bg-[#EFF4FF]/60 pl-10 pr-10 text-[13px] text-[#0B1C30] placeholder:text-[#6B7280] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-3 top-2.5 text-[#434655] hover:text-[#0B1C30] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[#2563EB] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <span>{submitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
