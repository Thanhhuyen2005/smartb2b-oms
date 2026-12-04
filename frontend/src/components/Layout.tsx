import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  ChevronDown,
  CreditCard,
  LogOut,
  Package,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { formatVnd } from '@/lib/utils';
import { Badge, Modal } from './ui';

export function getCartCount(): number {
  try {
    const saved = localStorage.getItem('smartb2b_cart');
    if (!saved) return 0;
    const items = JSON.parse(saved) as Array<{ quantity: number }>;
    return items.length;
  } catch {
    return 0;
  }
}

const ROLE_DISPLAY: Record<string, string> = {
  DEALER: 'Đại lý',
  STAFF: 'Nhân viên',
  ADMIN: 'Admin',
};

function UserMenuDropdown() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!user) return null;

  const isDealer = user.role === 'DEALER';
  const displayName = isDealer ? user.daiLy?.companyName || user.fullName : user.fullName;

  return (
    <>
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-[#eff4ff] cursor-pointer"
        >
          {isDealer ? (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff6ff] text-[#2563eb] shrink-0">
              <Store className="h-4 w-4" />
            </div>
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-[#004ac6] text-white shrink-0">
              <User className="h-4 w-4" />
            </div>
          )}

          <div className="hidden sm:block text-center max-w-[190px]">
            <div className="text-[13px] font-medium leading-[18px] text-[#0b1c30] truncate">
              {displayName}
            </div>
            <div className="text-[11px] font-medium leading-[15px] text-[#434655]">
              {ROLE_DISPLAY[user.role] || user.role}
            </div>
          </div>

          <ChevronDown
            className={`h-4 w-4 text-[#434655] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#e2e8f0] bg-white py-1.5 shadow-lg z-50">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setProfileOpen(true);
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] font-medium text-[#0f172a] hover:bg-[#eff4ff] cursor-pointer"
            >
              <User className="h-4 w-4 text-[#004ac6]" />
              <span>Thông tin cá nhân</span>
            </button>

            <div className="my-1 border-t border-[#e2e8f0]" />

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] font-medium text-[#ba1a1a] hover:bg-[#fef2f2] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        )}
      </div>

      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Thông tin cá nhân"
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between rounded-lg bg-[#f8f9ff] p-3.5">
            <div>
              <div className="text-base font-semibold text-[#0b1c30]">{user.fullName}</div>
              <div className="text-xs text-[#434655]">@{user.username}</div>
            </div>
            <Badge variant="info">{ROLE_DISPLAY[user.role] || user.role}</Badge>
          </div>

          <div className="grid grid-cols-1 gap-2.5 text-[13px]">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-[#434655]">Tên đăng nhập</span>
              <span className="font-medium text-[#0b1c30]">{user.username}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-[#434655]">Email</span>
              <span className="font-medium text-[#0b1c30]">{user.email || '—'}</span>
            </div>

            {user.daiLy && (
              <>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-[#434655]">Công ty / Đại lý</span>
                  <span className="font-medium text-[#0b1c30] text-right">
                    {user.daiLy.companyName}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-[#434655]">Số điện thoại</span>
                  <span className="font-medium text-[#0b1c30]">{user.daiLy.phone}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-[#434655]">Địa chỉ</span>
                  <span className="font-medium text-[#0b1c30] text-right max-w-[260px]">
                    {user.daiLy.address}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-[#434655]">Hạn mức công nợ</span>
                  <span className="font-semibold text-[#004ac6]">
                    {formatVnd(user.daiLy.creditLimit)}
                  </span>
                </div>
                <div className="flex justify-between pb-1">
                  <span className="text-[#434655]">Dư nợ hiện tại</span>
                  <span className="font-semibold text-[#824500]">
                    {formatVnd(user.daiLy.currentDebt)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}

export function Layout({
  children,
  cartCount,
  globalSearch,
  onGlobalSearchChange,
}: {
  children: React.ReactNode;
  cartCount?: number;
  globalSearch?: string;
  onGlobalSearchChange?: (val: string) => void;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // --- DEALER LAYOUT (Top Header Bar, #f8fafc) ---
  if (user?.role === 'DEALER') {
    const count = cartCount ?? getCartCount();
    const dealerLinks = [
      { to: '/dealer', label: 'Danh mục sản phẩm' },
      { to: '/dealer/orders', label: 'Đơn hàng của tôi' },
      { to: '/dealer/debt', label: 'Công nợ & Hạn mức' },
    ];

    return (
      <div className="min-h-screen flex flex-col bg-[#f8fafc] text-[#0f172a]">
        <header className="sticky top-0 z-30 h-16 border-b border-[#e2e8f0] bg-white">
          <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-6">
            <div className="flex items-center gap-8 h-full">
              <Link to="/dealer" className="flex items-center gap-2.5 shrink-0">
                <img src="/logo.png" alt="SmartB2B OMS" className="h-8 w-8 object-contain" />
                <span className="text-[16px] font-bold tracking-tight text-[#0f172a]">
                  SmartB2B OMS
                </span>
              </Link>

              <nav className="hidden md:flex items-center gap-6 h-full">
                {dealerLinks.map((item) => {
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`inline-flex h-full items-center border-b-2 text-[14px] transition-colors ${
                        active
                          ? 'border-[#2563eb] font-semibold text-[#2563eb]'
                          : 'border-transparent font-medium text-[#475569] hover:text-[#0f172a]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/dealer/cart"
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                  location.pathname === '/dealer/cart'
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-[#f1f5f9] text-[#0f172a] hover:bg-[#e2e8f0]'
                }`}
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Giỏ hàng</span>
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                    location.pathname === '/dealer/cart'
                      ? 'bg-white text-[#2563eb]'
                      : 'bg-[#2563eb] text-white'
                  }`}
                >
                  {count}
                </span>
              </Link>

              <div className="border-l border-[#e2e8f0] pl-2">
                <UserMenuDropdown />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-6">{children}</main>
      </div>
    );
  }

  // --- STAFF & ADMIN LAYOUT (Fixed Left Sidebar 260px + Top Header 64px, #f8f9ff) ---
  const isStaff = user?.role === 'STAFF';
  const currentTab = searchParams.get('tab') || (isStaff ? 'approval' : 'config');

  const staffNav = [
    { to: '/staff?tab=approval', tab: 'approval', label: 'Duyệt đơn công nợ', icon: CheckSquare },
    { to: '/staff?tab=payment', tab: 'payment', label: 'Xác nhận thanh toán', icon: CreditCard },
    { to: '/staff?tab=warehouse', tab: 'warehouse', label: 'Xuất kho & Giao hàng', icon: Truck },
  ];

  const adminNav = [
    { to: '/admin?tab=config', tab: 'config', label: 'Cấu hình hệ thống', icon: Settings },
    {
      to: '/admin?tab=products',
      tab: 'products',
      label: 'Quản lý sản phẩm & Tồn kho',
      icon: Package,
    },
    { to: '/admin?tab=users', tab: 'users', label: 'Quản lý tài khoản', icon: Users },
  ];

  const sidebarItems = isStaff ? staffNav : adminNav;

  return (
    <div className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] pl-0 md:pl-[260px]">
      {/* Fixed Left Sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-[260px] flex-col border-r border-[rgba(195,198,215,0.5)] bg-white">
        <div className="flex h-[88px] items-center gap-3 border-b border-[#e8edf3] px-5 shrink-0">
          <img src="/logo.png" alt="SmartB2B OMS" className="h-10 w-10 object-contain shrink-0" />
          <div className="min-w-0">
            <div className="text-[16px] font-semibold leading-[22px] text-[#0b1c30] truncate">
              SmartB2B OMS
            </div>
            <div className="text-[11px] font-semibold tracking-[0.44px] text-[#64748b] leading-[16px]">
              {isStaff ? 'Phân hệ vận hành' : 'Hệ thống quản trị'}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-4 py-6">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.tab;
            return (
              <Link
                key={item.tab}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-[8px] px-4 py-2.5 text-[13px] transition-colors ${
                  active
                    ? 'bg-[#2563eb] font-semibold text-[#eeefff]'
                    : 'font-medium text-[#434655] hover:bg-[#eff4ff] hover:text-[#0b1c30]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="leading-[18px]">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Top Header */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[rgba(195,198,215,0.5)] bg-white px-6">
        <div className="relative w-full max-w-[420px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#434655]" />
          <input
            type="text"
            value={globalSearch ?? ''}
            onChange={(e) => onGlobalSearchChange?.(e.target.value)}
            placeholder={
              isStaff
                ? 'Tìm theo mã đơn hàng, tên đại lý, mã phiếu xuất...'
                : 'Tìm kiếm tính năng, mã đơn hàng, sản phẩm, đại lý...'
            }
            className="h-9 w-full rounded-[4px] bg-[#eff4ff] pl-9 pr-3 text-[13px] text-[#0b1c30] placeholder:text-[#434655] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/20"
          />
        </div>

        <div className="ml-4">
          <UserMenuDropdown />
        </div>
      </header>

      <main className="p-6">{children}</main>
    </div>
  );
}
