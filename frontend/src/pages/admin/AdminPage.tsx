import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Check,
  Clock,
  Info,
  Lock,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatVnd } from '@/lib/utils';
import { Layout } from '@/components/Layout';
import { Badge, Button, Input, Modal } from '@/components/ui';

interface AdminProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  basePrice: number;
  imageUrl?: string | null;
  stockReal: number;
  stockReserved: number;
  stockAvailable: number;
  isHidden: boolean;
  hasOrders: boolean;
}

interface Tier {
  minQty: number;
  maxQty: number | null;
  discountPercent: number;
}

interface AdminUser {
  id: number;
  username: string;
  email: string | null;
  fullName: string;
  role: 'DEALER' | 'STAFF' | 'ADMIN';
  isLocked: boolean;
  daiLy: {
    id: number;
    companyName: string;
    phone: string;
    address: string;
    creditLimit: number;
    currentDebt: number;
  } | null;
}

export function AdminPage() {
  const [searchParams] = useSearchParams();
  const sidebarTab = (searchParams.get('tab') || 'config') as 'config' | 'products' | 'users';
  const [configSubTab, setConfigSubTab] = useState<'tiers' | 'credit' | 'autoCancel'>('autoCancel');
  const [search, setSearch] = useState('');
  const [sidebarTabSearch, setSidebarTabSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'HIDDEN' | 'LOW'>('ALL');
  const [productPage, setProductPage] = useState(1);
  const PRODUCTS_PER_PAGE = 10;

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'DEALER' | 'STAFF' | 'ADMIN'>('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [editUserModal, setEditUserModal] = useState<{
    id: number;
    username: string;
    fullName: string;
    email: string;
    role: 'DEALER' | 'STAFF' | 'ADMIN';
  } | null>(null);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [autoCancelHours, setAutoCancelHours] = useState('24');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [notice, setNotice] = useState('');

  const [productModal, setProductModal] = useState<{
    mode: 'create' | 'edit';
    id?: number;
    sku: string;
    name: string;
    category: string;
    basePrice: string;
    stockReal: string;
    imageUrl: string;
  } | null>(null);

  const [stockModal, setStockModal] = useState<{
    id: number;
    name: string;
    stockReserved: number;
    stockReal: string;
  } | null>(null);

  const [userModal, setUserModal] = useState<{
    email: string;
    password: string;
    fullName: string;
    role: 'DEALER' | 'STAFF' | 'ADMIN';
    companyName: string;
    phone: string;
    address: string;
    creditLimit: string;
  } | null>(null);

  const [tierModal, setTierModal] = useState<{
    mode: 'create' | 'edit';
    index?: number;
    minQty: string;
    maxQty: string;
    discountPercent: string;
  } | null>(null);

  const [creditModal, setCreditModal] = useState<{
    dealerId: number;
    companyName: string;
    currentDebt: number;
    creditLimit: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    const [pRes, tRes, sRes, uRes] = await Promise.all([
      apiFetch<{ products: AdminProduct[] }>('/api/admin/products'),
      apiFetch<{ tiers: Tier[] }>('/api/admin/pricing-tiers'),
      apiFetch<{ settings: Array<{ settingKey: string; settingValue: string }> }>(
        '/api/admin/settings',
      ),
      apiFetch<{ users: AdminUser[] }>('/api/admin/users'),
    ]);
    setProducts(pRes.products);
    setTiers(
      tRes.tiers.map((t) => ({
        minQty: t.minQty,
        maxQty: t.maxQty,
        discountPercent: t.discountPercent,
      })),
    );
    const ac = sRes.settings.find((s) => s.settingKey === 'AUTO_CANCEL_HOURS');
    if (ac) setAutoCancelHours(ac.settingValue);
    setUsers(uRes.users);
  }, []);

  const loadProductsOnly = useCallback(async () => {
    const pRes = await apiFetch<{ products: AdminProduct[] }>('/api/admin/products');
    setProducts(pRes.products);
  }, []);

  const loadUsersOnly = useCallback(async () => {
    const uRes = await apiFetch<{ users: AdminUser[] }>('/api/admin/users');
    setUsers(uRes.users);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showSuccess = (msg: string) => {
    setError('');
    setNotice(msg);
  };

  const productCategories = useMemo(
    () => ['ALL', ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );

  const productKpi = useMemo(() => {
    const total = products.length;
    const active = products.filter((p) => !p.isHidden).length;
    const totalAvailable = products.reduce((s, p) => s + p.stockAvailable, 0);
    const totalReal = products.reduce((s, p) => s + p.stockReal, 0);
    const totalReserved = products.reduce((s, p) => s + p.stockReserved, 0);
    const lowOrHidden = products.filter((p) => p.isHidden || p.stockAvailable <= 5).length;
    const availPct = totalReal > 0 ? Math.round((totalAvailable / totalReal) * 100) : 100;
    return { total, active, totalAvailable, totalReserved, lowOrHidden, availPct };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = (sidebarTabSearch || search).trim().toLowerCase();
    return products.filter((p) => {
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchCat = categoryFilter === 'ALL' || p.category === categoryFilter;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && !p.isHidden) ||
        (statusFilter === 'HIDDEN' && p.isHidden) ||
        (statusFilter === 'LOW' && p.stockAvailable <= 5);
      return matchSearch && matchCat && matchStatus;
    });
  }, [products, search, sidebarTabSearch, categoryFilter, statusFilter]);

  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const safeProductPage = Math.min(productPage, totalProductPages);
  const paginatedProducts = useMemo(() => {
    const start = (safeProductPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [filteredProducts, safeProductPage]);

  useEffect(() => {
    setProductPage(1);
  }, [sidebarTabSearch, search, categoryFilter, statusFilter]);

  const userKpi = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => !u.isLocked).length;
    const locked = users.filter((u) => u.isLocked).length;
    const dealers = users.filter((u) => u.role === 'DEALER').length;
    const staff = users.filter((u) => u.role === 'STAFF').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    const activePct = total > 0 ? Math.round((active / total) * 100) : 100;
    return { total, active, locked, dealers, staff, admins, activePct };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = (userSearch || search).trim().toLowerCase();
    return users.filter((u) => {
      const matchQ =
        !q ||
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        (u.daiLy?.companyName.toLowerCase().includes(q) ?? false);
      const matchRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
      const matchStatus =
        userStatusFilter === 'ALL' ||
        (userStatusFilter === 'ACTIVE' && !u.isLocked) ||
        (userStatusFilter === 'LOCKED' && u.isLocked);
      return matchQ && matchRole && matchStatus;
    });
  }, [users, search, userSearch, userRoleFilter, userStatusFilter]);

  const handleSaveProduct = async () => {
    if (!productModal) return;
    setModalError('');
    if (!productModal.sku.trim()) {
      setModalError('Vui lòng nhập Mã SKU');
      return;
    }
    if (!productModal.name.trim()) {
      setModalError('Vui lòng nhập Tên sản phẩm');
      return;
    }
    if (!productModal.category.trim()) {
      setModalError('Vui lòng nhập Nhóm hàng');
      return;
    }
    if (productModal.basePrice.trim() === '' || Number(productModal.basePrice) < 0 || Number.isNaN(Number(productModal.basePrice))) {
      setModalError('Vui lòng nhập Giá gốc hợp lệ (≥ 0)');
      return;
    }
    if (
      productModal.mode === 'create' &&
      (productModal.stockReal.trim() === '' || Number(productModal.stockReal) < 0 || Number.isNaN(Number(productModal.stockReal)))
    ) {
      setModalError('Vui lòng nhập Tồn kho thực tế ban đầu hợp lệ (≥ 0)');
      return;
    }
    try {
      if (productModal.mode === 'create') {
        const res = await apiFetch<{ product: AdminProduct }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            sku: productModal.sku.trim(),
            name: productModal.name.trim(),
            category: productModal.category.trim(),
            basePrice: Number(productModal.basePrice),
            stockReal: Number(productModal.stockReal),
            imageUrl: productModal.imageUrl.trim() || null,
          }),
        });
        if (res.product) {
          setProducts((prev) => [res.product, ...prev]);
        }
        showSuccess('Đã thêm sản phẩm mới');
      } else {
        const res = await apiFetch<{ product: AdminProduct }>(`/api/admin/products/${productModal.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            sku: productModal.sku.trim(),
            name: productModal.name.trim(),
            category: productModal.category.trim(),
            basePrice: Number(productModal.basePrice),
            imageUrl: productModal.imageUrl.trim() || null,
          }),
        });
        if (res.product) {
          setProducts((prev) =>
            prev.map((p) => (p.id === res.product.id ? { ...p, ...res.product } : p)),
          );
        }
        showSuccess('Đã cập nhật thông tin sản phẩm');
      }
      setProductModal(null);
      setModalError('');
      void loadProductsOnly();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Lưu sản phẩm thất bại');
    }
  };

  const handleSaveStock = async () => {
    if (!stockModal) return;
    setModalError('');
    const nextStock = Number(stockModal.stockReal);
    if (stockModal.stockReal.trim() === '' || Number.isNaN(nextStock) || nextStock < stockModal.stockReserved) {
      setModalError(`Tồn kho thực tế mới phải là số ≥ ${stockModal.stockReserved}`);
      return;
    }
    try {
      await apiFetch(`/api/admin/products/${stockModal.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stockReal: nextStock }),
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === stockModal.id
            ? { ...p, stockReal: nextStock, stockAvailable: nextStock - p.stockReserved }
            : p,
        ),
      );
      setStockModal(null);
      setModalError('');
      showSuccess('Đã cập nhật tồn kho thực tế');
      void loadProductsOnly();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Cập nhật tồn kho thất bại');
    }
  };

  const saveTiersList = async (nextTiers: Tier[]) => {
    setError('');
    try {
      await apiFetch('/api/admin/pricing-tiers', {
        method: 'PUT',
        body: JSON.stringify({ tiers: nextTiers }),
      });
      setTiers(nextTiers);
      showSuccess('Đã lưu cấu hình mốc giá bậc');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu mốc giá bậc thất bại');
      throw err;
    }
  };

  const handleSaveTierModal = async () => {
    if (!tierModal) return;
    setModalError('');
    const minQty = Number(tierModal.minQty);
    const maxQty = tierModal.maxQty.trim() === '' ? null : Number(tierModal.maxQty);
    const discountPercent = Number(tierModal.discountPercent);
    if (tierModal.minQty.trim() === '' || Number.isNaN(minQty) || minQty < 1) {
      setModalError('Số lượng tối thiểu phải ≥ 1');
      return;
    }
    if (maxQty !== null && (Number.isNaN(maxQty) || maxQty < minQty)) {
      setModalError('Số lượng tối đa phải ≥ Số lượng tối thiểu');
      return;
    }
    if (tierModal.discountPercent.trim() === '' || Number.isNaN(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      setModalError('Mức giảm giá phải từ 0% đến 100%');
      return;
    }
    const newTier: Tier = { minQty, maxQty, discountPercent };
    const nextTiers =
      tierModal.mode === 'create'
        ? [...tiers, newTier]
        : tiers.map((t, idx) => (idx === tierModal.index ? newTier : t));
    try {
      await saveTiersList(nextTiers);
      setTierModal(null);
      setModalError('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Lưu mốc giá bậc thất bại');
    }
  };

  const handleSaveAutoCancel = async () => {
    setError('');
    try {
      await apiFetch('/api/admin/settings/auto-cancel-hours', {
        method: 'PUT',
        body: JSON.stringify({ hours: Number(autoCancelHours) }),
      });
      showSuccess('Đã lưu cấu hình thời hạn tự hủy đơn');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu cấu hình thất bại');
    }
  };

  const handleCreateUser = async () => {
    if (!userModal) return;
    setModalError('');
    if (!userModal.email.trim()) {
      setModalError('Vui lòng nhập Email đăng nhập');
      return;
    }
    if (userModal.password.length < 6) {
      setModalError('Mật khẩu phải có tối thiểu 6 ký tự');
      return;
    }
    if (!userModal.fullName.trim()) {
      setModalError('Vui lòng nhập Họ và tên');
      return;
    }
    if (userModal.role === 'DEALER') {
      if (!userModal.companyName.trim()) {
        setModalError('Vui lòng nhập Tên công ty đại lý');
        return;
      }
      if (!userModal.phone.trim()) {
        setModalError('Vui lòng nhập Số điện thoại đại lý');
        return;
      }
      if (!userModal.address.trim()) {
        setModalError('Vui lòng nhập Địa chỉ đại lý');
        return;
      }
      if (userModal.creditLimit.trim() === '' || Number(userModal.creditLimit) < 0 || Number.isNaN(Number(userModal.creditLimit))) {
        setModalError('Hạn mức công nợ phải là số ≥ 0');
        return;
      }
    }
    try {
      const res = await apiFetch<{ user: AdminUser }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: userModal.email.trim(),
          password: userModal.password,
          fullName: userModal.fullName.trim(),
          role: userModal.role,
          dealerInfo:
            userModal.role === 'DEALER'
              ? {
                  companyName: userModal.companyName.trim(),
                  phone: userModal.phone.trim(),
                  address: userModal.address.trim(),
                  creditLimit: Number(userModal.creditLimit),
                }
              : undefined,
        }),
      });
      if (res.user) {
        setUsers((prev) => [res.user, ...prev]);
      }
      setUserModal(null);
      setModalError('');
      showSuccess('Đã tạo tài khoản mới');
      void loadUsersOnly();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Tạo tài khoản thất bại');
    }
  };

  return (
    <Layout globalSearch={search} onGlobalSearchChange={setSearch}>
      <div className="space-y-6">
        {error && (
          <div className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#ba1a1a]">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2.5 text-[13px] text-[#007230]">
            {notice}
          </div>
        )}

        {/* TAB 1: CẤU HÌNH HỆ THỐNG (Figma 2:2, 4:758, 4:926) */}
        {sidebarTab === 'config' && (
          <>
            <div className="rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)] space-y-4">
              <div className="pt-1 space-y-1">
                <h1 className="text-[22px] font-semibold leading-[28px] tracking-[-0.33px] text-[#0B1C30]">
                  Cấu hình hệ thống
                </h1>
                <p className="text-[13px] font-normal leading-[18px] text-[#434655]">
                  Quản lý chính sách giá bậc thang, hạn mức công nợ đại lý và quy tắc tự động hủy
                  đơn hàng.
                </p>
              </div>

              <div className="flex items-center gap-1 border-b border-[rgba(195,198,215,0.4)] pt-1 overflow-x-auto">
                {[
                  { key: 'tiers', label: 'Mốc giá bậc', icon: TrendingUp },
                  { key: 'credit', label: 'Hạn mức công nợ đại lý', icon: Wallet },
                  { key: 'autoCancel', label: 'Thời hạn tự hủy đơn', icon: Clock },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = configSubTab === t.key;
                  return (
                    <button
                      key={t.key}
                      onClick={() => {
                        setConfigSubTab(t.key as typeof configSubTab);
                        setError('');
                        setNotice('');
                      }}
                      className={`inline-flex h-[38px] items-center gap-2 border-b-2 px-4 py-2 text-[14px] font-semibold leading-[20px] whitespace-nowrap cursor-pointer ${
                        active
                          ? 'border-[#004AC6] text-[#004AC6]'
                          : 'border-transparent text-[#434655] hover:text-[#0B1C30]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {configSubTab === 'autoCancel' && (
              <div className="rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)] space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(195,198,215,0.3)] pb-4">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#DBE1FF] text-[#00174B]">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.18px] text-[#0B1C30]">
                          Thời hạn tự hủy đơn chuyển khoản
                        </h2>
                        <span className="inline-flex items-center rounded-[12px] bg-[#7CF994] px-2 py-1 text-[11px] font-semibold leading-[14px] tracking-[0.44px] text-[#007230]">
                          Đang áp dụng
                        </span>
                      </div>
                      <p className="text-[13px] font-normal leading-[18px] text-[#434655] max-w-[530px]">
                        Hệ thống sẽ tự động chuyển trạng thái đơn hàng sang{' '}
                        <strong className="font-semibold text-[#0B1C30]">Đã hủy</strong> và hoàn trả
                        toàn bộ tồn kho giữ chỗ nếu đại lý không hoàn tất thanh toán chuyển khoản
                        sau thời hạn quy định.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAutoCancelHours('24')}
                      className="inline-flex h-[34px] items-center justify-center rounded-[4px] bg-[#E5EEFF] px-4 py-2 text-[13px] font-medium leading-[18px] text-[#0B1C30] hover:bg-[#DBE1FF] cursor-pointer"
                    >
                      Khôi phục mặc định
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAutoCancel}
                      className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[4px] bg-[#004AC6] px-6 py-2 text-[13px] font-medium leading-[18px] text-white hover:bg-[#003EA8] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Lưu cấu hình
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-[8px] border border-[rgba(195,198,215,0.4)] bg-[#EFF4FF] p-6 space-y-4">
                    <div className="flex items-center gap-2 border-b border-[rgba(195,198,215,0.3)] pb-2 text-[16px] font-semibold leading-[24px] text-[#0B1C30]">
                      <Clock className="h-4 w-4 text-[#004AC6]" />
                      Quy tắc thời gian chờ thanh toán
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-1">
                      <div>
                        <div className="text-[14px] font-semibold leading-[20px] text-[#0B1C30]">
                          Thời gian hết hạn đơn hàng
                        </div>
                        <div className="text-[13px] font-normal leading-[18px] text-[#434655]">
                          Áp dụng tự động cho mọi đơn đặt hàng chọn hình thức chuyển khoản ngân hàng
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={1}
                          value={autoCancelHours}
                          onChange={(e) => setAutoCancelHours(e.target.value)}
                          className="h-[40px] w-[96px] rounded-[4px] border border-[rgba(195,198,215,0.5)] bg-white px-3 text-right text-[14px] font-semibold text-[#0B1C30] focus:outline-none focus:border-[#004AC6]"
                        />
                        <span className="text-[14px] font-semibold leading-[20px] text-[#0B1C30]">
                          giờ
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[4px] border border-[rgba(195,198,215,0.3)] bg-[rgba(255,255,255,0.8)] p-2 text-[13px] font-normal leading-[18px] text-[#434655]">
                      <Info className="h-4 w-4 shrink-0 text-[#004AC6]" />
                      <span>
                        Sau khi hết hạn, đơn chuyển sang trạng thái &quot;Đã hủy&quot; và thông báo
                        tới đại lý.
                      </span>
                    </div>
                  </div>

                  <div className="rounded-[8px] border border-[rgba(195,198,215,0.4)] bg-[#EFF4FF] p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-[rgba(195,198,215,0.3)] pb-2">
                      <div className="flex items-center gap-2 text-[16px] font-semibold leading-[24px] text-[#0B1C30]">
                        <Bell className="h-4 w-4 text-[#004AC6]" />
                        Cảnh báo & Thông báo nhắc nhở
                      </div>
                      <span className="inline-flex items-center rounded-[12px] bg-[#7CF994] px-2 py-1 text-[11px] font-semibold leading-[14px] tracking-[0.44px] text-[#007230]">
                        Đang kích hoạt
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-1">
                      <div>
                        <div className="text-[14px] font-semibold leading-[20px] text-[#0B1C30]">
                          Nhắc nhở tự động trước khi hủy
                        </div>
                        <div className="text-[13px] font-normal leading-[18px] text-[#434655]">
                          Gửi email & thông báo đẩy qua ứng dụng đến người phụ trách đại lý
                        </div>
                      </div>
                      <span className="inline-flex h-[34px] shrink-0 items-center rounded-[4px] border border-[rgba(195,198,215,0.4)] bg-white px-3 py-1.5 text-[14px] font-semibold leading-[20px] text-[#0B1C30]">
                        Trước 4 giờ
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[4px] border border-[rgba(195,198,215,0.3)] bg-[rgba(255,255,255,0.8)] p-2 text-[13px] font-normal leading-[18px] text-[#434655]">
                      <Check className="h-4 w-4 shrink-0 text-[#006E2D]" />
                      <span>
                        Tự động đính kèm liên kết thanh toán nhanh và mã QR ngân hàng trong email
                        nhắc nhở.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {configSubTab === 'tiers' && (
              <div className="rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#DBE1FF] text-[#00174B]">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.18px] text-[#0B1C30]">
                        Bảng cấu hình mốc giá bậc
                      </h2>
                      <p className="text-[13px] font-normal leading-[18px] text-[#434655]">
                        Thiết lập mức chiết khấu tự động theo tổng số lượng sản phẩm trong mỗi đơn
                        hàng.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setTierModal({
                        mode: 'create',
                        minQty: String((tiers[tiers.length - 1]?.maxQty ?? 50) + 1),
                        maxQty: '',
                        discountPercent: '0',
                      })
                    }
                    className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[4px] bg-[#004AC6] px-4 py-2 text-[13px] font-medium leading-[18px] text-white hover:bg-[#003EA8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm mốc giá
                  </button>
                </div>

                {/* Validation Alert Banner (#FFDCC3) */}
                <div className="flex items-start gap-2 rounded-[8px] bg-[#FFDCC3] p-4">
                  <AlertTriangle className="h-[18px] w-[18px] shrink-0 text-[#2F1500] mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold leading-[20px] text-[#2F1500]">
                      Quy tắc ràng buộc khoảng số lượng
                    </div>
                    <div className="text-[13px] font-normal leading-[18px] text-[#2F1500]/90">
                      Các khoảng số lượng phải bắt đầu từ 1, liền kề nhau và không được chồng lấn
                      lên nhau.
                    </div>
                  </div>
                </div>

                {/* Tiered Pricing Table */}
                <div className="overflow-x-auto rounded-[8px] bg-[#EFF4FF]">
                  <table className="w-full text-center">
                    <thead>
                      <tr className="h-[46px] bg-[#E5EEFF] text-[11px] font-bold uppercase tracking-[0.44px] text-[#434655]">
                        <th className="px-4 py-3">Bậc</th>
                        <th className="px-4 py-3">Số lượng tối thiểu</th>
                        <th className="px-4 py-3">Số lượng tối đa</th>
                        <th className="px-4 py-3">Giảm giá</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(195,198,215,0.3)]">
                      {tiers.map((tier, idx) => (
                        <tr key={idx} className="h-[65px] bg-white">
                          <td className="px-4 py-4 text-[14px] font-semibold text-[#0B1C30]">
                            Bậc {idx + 1}
                          </td>
                          <td className="px-4 py-4 text-[14px] font-semibold text-[#0B1C30]">
                            {tier.minQty}
                          </td>
                          <td className="px-4 py-4 text-[14px] font-semibold">
                            {tier.maxQty === null ? (
                              <span className="italic text-[#434655]">Không giới hạn</span>
                            ) : (
                              <span className="text-[#0B1C30]">{tier.maxQty}</span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-[14px] font-semibold text-[#004AC6]">
                            {tier.discountPercent}%
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center gap-1 rounded-[12px] bg-[#7CF994] px-2 py-1 text-[11px] font-semibold leading-[14px] tracking-[0.44px] text-[#007230]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#006E2D]" />
                              Áp dụng
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                title="Sửa mốc giá"
                                onClick={() =>
                                  setTierModal({
                                    mode: 'edit',
                                    index: idx,
                                    minQty: String(tier.minQty),
                                    maxQty: tier.maxQty === null ? '' : String(tier.maxQty),
                                    discountPercent: String(tier.discountPercent),
                                  })
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#E5EEFF] text-[#004AC6] hover:bg-[#DBE1FF] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {tiers.length > 1 && (
                                <button
                                  type="button"
                                  title="Xóa mốc giá"
                                  onClick={() =>
                                    saveTiersList(tiers.filter((_, i) => i !== idx))
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[rgba(255,218,214,0.6)] text-[#BA1A1A] hover:bg-[#FFDAD6] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {configSubTab === 'credit' && (
              <div className="rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#DBE1FF] text-[#00174B]">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.18px] text-[#0B1C30]">
                        Hạn mức công nợ đại lý
                      </h2>
                      <p className="text-[13px] font-normal leading-[18px] text-[#434655]">
                        Thiết lập hạn mức tín dụng tối đa cho từng đại lý; đơn vượt hạn mức sẽ chờ
                        Nhân viên duyệt.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-[8px] bg-[#FFDCC3] p-4">
                  <AlertTriangle className="h-[18px] w-[18px] shrink-0 text-[#2F1500] mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold leading-[20px] text-[#2F1500]">
                      Quy tắc kiểm tra hạn mức công nợ
                    </div>
                    <div className="text-[13px] font-normal leading-[18px] text-[#2F1500]/90">
                      Khi thay đổi hạn mức, các đơn chốt sau thời điểm lưu sẽ áp dụng ngay hạn mức
                      mới.
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-[8px] bg-[#EFF4FF]">
                  <table className="w-full text-center">
                    <thead>
                      <tr className="h-[46px] bg-[#E5EEFF] text-[11px] font-bold uppercase tracking-[0.44px] text-[#434655]">
                        <th className="px-4 py-3">Đại lý</th>
                        <th className="px-4 py-3">Số điện thoại</th>
                        <th className="px-4 py-3">Nợ hiện tại</th>
                        <th className="px-4 py-3">Hạn mức công nợ</th>
                        <th className="px-4 py-3">Hạn mức còn lại</th>
                        <th className="px-4 py-3">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(195,198,215,0.3)]">
                      {users
                        .filter((u) => u.daiLy)
                        .map((u) => {
                          const d = u.daiLy!;
                          const remaining = Math.max(0, d.creditLimit - d.currentDebt);
                          return (
                            <tr key={u.id} className="h-[65px] bg-white">
                              <td className="px-4 py-3.5">
                                <div className="text-[14px] font-semibold text-[#0B1C30]">
                                  {d.companyName}
                                </div>
                                <div className="text-[12px] text-[#434655]">{d.address}</div>
                              </td>
                              <td className="px-4 py-3.5 text-[13px] text-[#434655]">{d.phone}</td>
                              <td className="px-4 py-3.5 text-[14px] font-semibold text-[#824500] whitespace-nowrap">
                                {formatVnd(d.currentDebt)}
                              </td>
                              <td className="px-4 py-3.5 text-[14px] font-semibold text-[#004AC6] whitespace-nowrap">
                                {formatVnd(d.creditLimit)}
                              </td>
                              <td className="px-4 py-3.5 text-[14px] font-semibold text-[#007230] whitespace-nowrap">
                                {formatVnd(remaining)}
                              </td>
                              <td className="px-4 py-3.5">
                                <button
                                  type="button"
                                  title="Sửa hạn mức công nợ"
                                  onClick={() =>
                                    setCreditModal({
                                      dealerId: d.id,
                                      companyName: d.companyName,
                                      currentDebt: d.currentDebt,
                                      creditLimit: String(d.creditLimit),
                                    })
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#E5EEFF] text-[#004AC6] hover:bg-[#DBE1FF] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: QUẢN LÝ SẢN PHẨM & TỒN KHO (Figma 9:1094) */}
        {sidebarTab === 'products' && (
          <div className="space-y-6">
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex h-[114px] items-center justify-between rounded-[8px] bg-white px-6 py-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    TỔNG SẢN PHẨM
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#0B1C30]">
                      {productKpi.total}
                    </span>
                    <span className="text-[12px] font-medium text-[#006E2D]">
                      Đang bán: {productKpi.active}
                    </span>
                  </div>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#DBE1FF] text-[#004AC6]">
                  <Package className="h-5 w-5" />
                </div>
              </div>

              <div className="flex h-[114px] items-center justify-between rounded-[8px] bg-white px-6 py-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    TỒN KHẢ DỤNG
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#0B1C30]">
                      {productKpi.totalAvailable}
                    </span>
                    <span className="text-[12px] font-medium text-[#434655]">sản phẩm</span>
                  </div>
                </div>
                <svg className="h-12 w-12 -rotate-90 shrink-0" viewBox="0 0 48 48">
                  <circle
                    cx="24"
                    cy="24"
                    r="18"
                    fill="none"
                    stroke="rgba(0, 110, 45, 0.18)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r="18"
                    fill="none"
                    stroke="#006E2D"
                    strokeWidth="5"
                    strokeDasharray={`${Math.round((productKpi.availPct / 100) * 113)} 113`}
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="flex h-[114px] items-center justify-between rounded-[8px] bg-white px-6 py-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    ĐANG GIỮ CHỖ
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#0B1C30]">
                      {productKpi.totalReserved}
                    </span>
                    <span className="text-[12px] font-medium text-[#824500]">Chờ xuất kho</span>
                  </div>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#FFDCC3] text-[#824500]">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </div>

              <div className="flex h-[114px] items-center justify-between rounded-[8px] bg-white px-6 py-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    SẮP HẾT / ĐANG ẨN
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#BA1A1A]">
                      {productKpi.lowOrHidden}
                    </span>
                    <span className="text-[12px] font-medium text-[#434655]">Cần chú ý</span>
                  </div>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#FFDAD6] text-[#93000A]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>
            </div>

            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[240px] flex-1 max-w-[420px]">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#434655]" />
                  <input
                    type="text"
                    value={sidebarTabSearch}
                    onChange={(e) => setSidebarTabSearch(e.target.value)}
                    placeholder="Tìm theo tên sản phẩm, nhóm hàng..."
                    className="h-9 w-full rounded-[4px] bg-[#EFF4FF] pl-9 pr-3 text-[13px] text-[#0B1C30] placeholder:text-[#434655] focus:outline-none"
                  />
                </div>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 rounded-[4px] bg-[#EFF4FF] px-3.5 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  {productCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'ALL' ? 'Tất cả nhóm hàng' : cat}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="h-9 rounded-[4px] bg-[#EFF4FF] px-3.5 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang mở bán</option>
                  <option value="HIDDEN">Đang ẩn</option>
                  <option value="LOW">Tồn thấp (≤ 5)</option>
                </select>
              </div>

              <button
                onClick={() =>
                  setProductModal({
                    mode: 'create',
                    sku: '',
                    name: '',
                    category: '',
                    basePrice: '0',
                    stockReal: '0',
                    imageUrl: '',
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#2563EB] px-4 text-[13px] font-medium text-[#EEEFFF] shadow-[0px_1px_2px_rgba(0,0,0,0.05)] hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm sản phẩm
              </button>
            </div>

            {/* Data Table Container */}
            <div className="overflow-hidden rounded-[8px] bg-white shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
              <div className="flex items-center gap-2 bg-[#EFF4FF] px-6 py-4">
                <span className="text-[14px] font-semibold text-[#0B1C30]">
                  Danh sách sản phẩm & Tồn kho
                </span>
                <span className="rounded-[12px] bg-[#DBE1FF] px-2 py-0.5 text-[11px] font-semibold tracking-[0.44px] text-[#00174B]">
                  {filteredProducts.length} sản phẩm
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center">
                  <thead>
                    <tr className="h-[39px] border-b border-[rgba(195,198,215,0.4)] bg-[rgba(239,244,255,0.7)] text-[11px] font-bold uppercase tracking-[0.44px] text-[#434655]">
                      <th className="px-4 py-2.5 text-left">Sản phẩm</th>
                      <th className="px-4 py-2.5">Nhóm hàng</th>
                      <th className="px-4 py-2.5">Giá gốc</th>
                      <th className="px-4 py-2.5">Tồn thực tế</th>
                      <th className="px-4 py-2.5">Đang giữ</th>
                      <th className="px-4 py-2.5">Tồn khả dụng</th>
                      <th className="px-4 py-2.5">Hiển thị</th>
                      <th className="px-4 py-2.5">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedProducts.map((p, idx) => (
                      <tr
                        key={p.id}
                        className={`h-[65px] border-t border-[rgba(195,198,215,0.2)] ${
                          idx % 2 === 1 ? 'bg-[rgba(239,244,255,0.3)]' : 'bg-white'
                        }`}
                      >
                        <td className="px-4 py-2.5 text-left">
                          <div className="flex items-center gap-2.5">
                            {p.imageUrl ? (
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                className="h-10 w-10 shrink-0 rounded-[4px] border border-[rgba(195,198,215,0.3)] bg-[#E5EEFF] object-contain p-0.5"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] border border-[rgba(195,198,215,0.3)] bg-[#E5EEFF] text-[#434655]">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-[14px] font-semibold leading-[20px] text-[#0B1C30] truncate max-w-[240px]">
                                {p.name}
                              </div>
                              <div className="text-[11px] font-semibold tracking-[0.44px] text-[#434655]">
                                SKU: {p.sku}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-[13px] text-[#434655]">{p.category}</td>
                        <td className="px-4 py-2.5 text-[13px] font-medium text-[#0B1C30] whitespace-nowrap">
                          {formatVnd(p.basePrice)}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            title="Bấm để điều chỉnh tồn kho thực tế"
                            onClick={() =>
                              setStockModal({
                                id: p.id,
                                name: p.name,
                                stockReserved: p.stockReserved,
                                stockReal: String(p.stockReal),
                              })
                            }
                            className="rounded px-2 py-1 text-[13px] font-medium text-[#0B1C30] hover:bg-[#E5EEFF] cursor-pointer"
                          >
                            {p.stockReal}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-[13px] font-medium text-[#824500]">
                          {p.stockReserved}
                        </td>
                        <td className="px-4 py-2.5 text-[14px] font-semibold text-[#004AC6]">
                          {p.stockAvailable}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            title={p.isHidden ? 'Bấm để hiện sản phẩm' : 'Bấm để ẩn sản phẩm'}
                            onClick={async () => {
                              setProducts((prev) =>
                                prev.map((item) =>
                                  item.id === p.id ? { ...item, isHidden: !item.isHidden } : item,
                                ),
                              );
                              await apiFetch(`/api/admin/products/${p.id}/toggle-hide`, {
                                method: 'PATCH',
                              });
                              void loadProductsOnly();
                            }}
                            className={`mx-auto flex h-5 w-9 items-center rounded-[12px] p-0.5 transition-colors cursor-pointer ${
                              !p.isHidden
                                ? 'justify-end bg-[#004AC6]'
                                : 'justify-start bg-[#C3C6D7]'
                            }`}
                          >
                            <span className="h-3.5 w-3.5 rounded-full bg-white shadow-xs" />
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              title="Sửa thông tin sản phẩm"
                              onClick={() =>
                                setProductModal({
                                  mode: 'edit',
                                  id: p.id,
                                  sku: p.sku,
                                  name: p.name,
                                  category: p.category,
                                  basePrice: String(p.basePrice),
                                  stockReal: String(p.stockReal),
                                  imageUrl: p.imageUrl || '',
                                })
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#EFF4FF] text-[#434655] hover:bg-[#DBE1FF] hover:text-[#004AC6] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Xóa sản phẩm"
                              onClick={async () => {
                                setError('');
                                try {
                                  await apiFetch(`/api/admin/products/${p.id}`, {
                                    method: 'DELETE',
                                  });
                                  setProducts((prev) => prev.filter((item) => item.id !== p.id));
                                  showSuccess('Đã xóa sản phẩm');
                                  void loadProductsOnly();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Không thể xóa');
                                }
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#FFDAD6] text-[#93000A] hover:bg-[#fecaca] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredProducts.length > PRODUCTS_PER_PAGE && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(195,198,215,0.4)] bg-[#F8F9FF] px-6 py-3">
                  <div className="text-[12px] text-[#434655]">
                    Hiển thị {(safeProductPage - 1) * PRODUCTS_PER_PAGE + 1}–
                    {Math.min(safeProductPage * PRODUCTS_PER_PAGE, filteredProducts.length)} trên{' '}
                    <strong>{filteredProducts.length}</strong> sản phẩm (Trang {safeProductPage}/
                    {totalProductPages})
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Trang trước"
                      disabled={safeProductPage <= 1}
                      onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[rgba(195,198,215,0.6)] bg-white text-[13px] font-semibold text-[#0B1C30] hover:bg-[#EFF4FF] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: totalProductPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setProductPage(pageNum)}
                        className={`h-8 min-w-8 rounded-[4px] px-2.5 text-[12px] font-semibold cursor-pointer ${
                          pageNum === safeProductPage
                            ? 'bg-[#004AC6] text-white'
                            : 'border border-[rgba(195,198,215,0.6)] bg-white text-[#0B1C30] hover:bg-[#EFF4FF]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="Trang sau"
                      disabled={safeProductPage >= totalProductPages}
                      onClick={() => setProductPage((p) => Math.min(totalProductPages, p + 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[rgba(195,198,215,0.6)] bg-white text-[13px] font-semibold text-[#0B1C30] hover:bg-[#EFF4FF] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      &gt;
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: QUẢN LÝ TÀI KHOẢN (Figma 11:1345) */}
        {sidebarTab === 'users' && (
          <div className="space-y-6">
            {/* Top Summary & Operational Pulse (3 Cards) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="flex h-[124px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    TỔNG TÀI KHOẢN
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#0B1C30]">
                      {userKpi.total}
                    </span>
                    <span className="rounded-[12px] bg-[#7CF994] px-2 py-0.5 text-[11px] font-semibold tracking-[0.44px] text-[#007230]">
                      Hệ thống
                    </span>
                  </div>
                  <div className="text-[13px] text-[#434655]">
                    {userKpi.dealers} Đại lý · {userKpi.staff} NV · {userKpi.admins} Admin
                  </div>
                </div>
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[8px] bg-[#EFF4FF]">
                  <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48">
                    <circle
                      cx="24"
                      cy="24"
                      r="18"
                      fill="none"
                      stroke="rgba(0, 74, 198, 0.15)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="18"
                      fill="none"
                      stroke="#004AC6"
                      strokeWidth="5"
                      strokeDasharray={`${Math.round((userKpi.activePct / 100) * 113)} 113`}
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              <div className="flex h-[124px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    ĐANG HOẠT ĐỘNG
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#006E2D]">
                      {userKpi.active}
                    </span>
                    <span className="text-[12px] font-medium text-[#434655]">
                      {userKpi.activePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-36 overflow-hidden rounded-[12px] bg-[#E5EEFF]">
                    <div
                      className="h-full rounded-[12px] bg-[#006E2D]"
                      style={{ width: `${userKpi.activePct}%` }}
                    />
                  </div>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[rgba(124,249,148,0.4)] text-[#007230]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>

              <div className="flex h-[124px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    TÀI KHOẢN BỊ KHÓA
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#BA1A1A]">
                      {userKpi.locked}
                    </span>
                    <span className="text-[12px] font-medium text-[#434655]">Tài khoản</span>
                  </div>
                  <div className="text-[13px] text-[#434655]">
                    Chặn đăng nhập & phiên hiện tại
                  </div>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#FFDAD6] text-[#93000A]">
                  <Lock className="h-5 w-5" />
                </div>
              </div>
            </div>

            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[240px] flex-1 max-w-[448px]">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#434655]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Tìm theo tên đăng nhập, email..."
                    className="h-9 w-full rounded-[4px] bg-[#EFF4FF] pl-9 pr-3 text-[13px] text-[#0B1C30] placeholder:text-[#434655] focus:outline-none"
                  />
                </div>

                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as typeof userRoleFilter)}
                  className="h-9 rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  <option value="ALL">Tất cả vai trò</option>
                  <option value="DEALER">Đại lý</option>
                  <option value="STAFF">Nhân viên</option>
                  <option value="ADMIN">Admin</option>
                </select>

                <select
                  value={userStatusFilter}
                  onChange={(e) => setUserStatusFilter(e.target.value as typeof userStatusFilter)}
                  className="h-9 rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Hoạt động</option>
                  <option value="LOCKED">Đã khóa</option>
                </select>
              </div>

              <button
                onClick={() =>
                  setUserModal({
                    email: '',
                    password: '',
                    fullName: '',
                    role: 'DEALER',
                    companyName: '',
                    phone: '',
                    address: '',
                    creditLimit: '20000000',
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#2563EB] px-4 text-[13px] font-medium text-white shadow-[0px_1px_2px_rgba(0,0,0,0.05)] hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo tài khoản
              </button>
            </div>

            {/* Data Table */}
            <div className="overflow-hidden rounded-[8px] bg-white shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
              <div className="overflow-x-auto">
                <table className="w-full text-center">
                  <thead>
                    <tr className="h-[38px] bg-[#EFF4FF] text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                      <th className="px-4 py-2.5">Mã TK</th>
                      <th className="px-4 py-2.5">Họ và tên</th>
                      <th className="px-4 py-2.5">Tài khoản đăng nhập</th>
                      <th className="px-4 py-2.5">Vai trò</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(195,198,215,0.4)]">
                    {filteredUsers.map((u, idx) => {
                      const initials = u.fullName
                        .split(' ')
                        .slice(-2)
                        .map((w) => w[0])
                        .join('')
                        .toUpperCase();
                      const roleBadge =
                        u.role === 'ADMIN'
                          ? { label: 'Admin', cls: 'bg-[#213145] text-[#EAF1FF]', av: 'bg-[#213145] text-[#EAF1FF]' }
                          : u.role === 'STAFF'
                            ? { label: 'Nhân viên', cls: 'bg-[#D3E4FE] text-[#434655]', av: 'bg-[#D3E4FE] text-[#0B1C30]' }
                            : { label: 'Đại lý', cls: 'bg-[#DBE1FF] text-[#003EA8]', av: 'bg-[#DBE1FF] text-[#003EA8]' };

                      return (
                        <tr
                          key={u.id}
                          className={`h-[66px] ${idx % 2 === 1 ? 'bg-[rgba(239,244,255,0.3)]' : 'bg-white'}`}
                        >
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-[4px] bg-[#E5EEFF] px-2 py-0.5 text-[12px] font-semibold text-[#004AC6]">
                              TK-{String(u.id).padStart(3, '0')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="mx-auto flex w-[230px] items-center gap-2.5 text-left">
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] text-[12px] font-semibold ${roleBadge.av}`}
                              >
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-[#0B1C30] truncate">
                                  {u.fullName}
                                </div>
                                {u.daiLy && (
                                  <div className="text-[12px] text-[#434655] truncate">
                                    {u.daiLy.companyName}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-[14px] text-[#0B1C30]">
                              {u.email || u.username}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-[12px] px-2.5 py-0.5 text-[12px] font-medium ${roleBadge.cls}`}
                            >
                              {roleBadge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={async () => {
                                setError('');
                                try {
                                  setUsers((prev) =>
                                    prev.map((item) =>
                                      item.id === u.id ? { ...item, isLocked: !item.isLocked } : item,
                                    ),
                                  );
                                  await apiFetch(`/api/admin/users/${u.id}/lock`, {
                                    method: 'PATCH',
                                  });
                                  void loadUsersOnly();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Thao tác thất bại');
                                }
                              }}
                              className="inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <span
                                className={`flex h-5 w-9 items-center rounded-[12px] p-0.5 transition-colors ${
                                  !u.isLocked
                                    ? 'justify-end bg-[#006E2D]'
                                    : 'justify-start bg-[#D3E4FE]'
                                }`}
                              >
                                <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                              </span>
                              <span
                                className={`text-[12px] font-medium ${
                                  !u.isLocked ? 'text-[#006E2D]' : 'text-[#BA1A1A]'
                                }`}
                              >
                                {!u.isLocked ? 'Hoạt động' : 'Đã khóa'}
                              </span>
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="inline-flex items-center justify-center gap-2">
                              <button
                                type="button"
                                title="Sửa thông tin tài khoản"
                                onClick={() =>
                                  setEditUserModal({
                                    id: u.id,
                                    username: u.username,
                                    fullName: u.fullName,
                                    email: u.email || '',
                                    role: u.role,
                                  })
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#EFF4FF] text-[#004AC6] hover:bg-[#DBE1FF] cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Xóa tài khoản"
                                onClick={async () => {
                                  setError('');
                                  try {
                                    await apiFetch(`/api/admin/users/${u.id}`, {
                                      method: 'DELETE',
                                    });
                                    setUsers((prev) => prev.filter((item) => item.id !== u.id));
                                    showSuccess('Đã xóa tài khoản');
                                    void loadUsersOnly();
                                  } catch (err) {
                                    setError(
                                      err instanceof Error ? err.message : 'Không thể xóa tài khoản',
                                    );
                                  }
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#FFDAD6] text-[#BA1A1A] hover:bg-[#fecaca] cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal sửa hạn mức công nợ đại lý */}
      <Modal
        open={!!creditModal}
        onClose={() => {
          setCreditModal(null);
          setModalError('');
        }}
        title={`Cập nhật hạn mức: ${creditModal?.companyName || ''}`}
      >
        {creditModal && (
          <div className="space-y-3 text-sm">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div className="rounded-lg bg-[#f8f9ff] p-3 text-xs text-[#434655]">
              Nợ hiện tại của đại lý:{' '}
              <strong className="text-[#824500]">{formatVnd(creditModal.currentDebt)}</strong>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Hạn mức công nợ mới (VNĐ)
              </label>
              <Input
                type="number"
                min={0}
                value={creditModal.creditLimit}
                onChange={(e) =>
                  setCreditModal({ ...creditModal, creditLimit: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setCreditModal(null);
                  setModalError('');
                }}
              >
                Hủy
              </Button>
              <Button
                onClick={async () => {
                  setModalError('');
                  const nextLimit = Number(creditModal.creditLimit);
                  if (creditModal.creditLimit.trim() === '' || Number.isNaN(nextLimit) || nextLimit < 0) {
                    setModalError('Hạn mức công nợ mới phải là số ≥ 0');
                    return;
                  }
                  try {
                    await apiFetch(`/api/admin/dealers/${creditModal.dealerId}/credit-limit`, {
                      method: 'PATCH',
                      body: JSON.stringify({ creditLimit: nextLimit }),
                    });
                    setUsers((prev) =>
                      prev.map((u) =>
                        u.daiLy?.id === creditModal.dealerId
                          ? { ...u, daiLy: { ...u.daiLy, creditLimit: nextLimit } }
                          : u,
                      ),
                    );
                    setCreditModal(null);
                    setModalError('');
                    showSuccess(`Đã cập nhật hạn mức cho ${creditModal.companyName}`);
                    void loadUsersOnly();
                  } catch (err) {
                    setModalError(err instanceof Error ? err.message : 'Cập nhật hạn mức thất bại');
                  }
                }}
              >
                Lưu hạn mức
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal thêm/sửa mốc giá bậc */}
      <Modal
        open={!!tierModal}
        onClose={() => {
          setTierModal(null);
          setModalError('');
        }}
        title={tierModal?.mode === 'create' ? 'Thêm mốc giá bậc mới' : 'Chỉnh sửa mốc giá bậc'}
      >
        {tierModal && (
          <div className="space-y-3 text-sm">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Số lượng tối thiểu
                </label>
                <Input
                  type="number"
                  min={1}
                  value={tierModal.minQty}
                  onChange={(e) => setTierModal({ ...tierModal, minQty: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Số lượng tối đa (để trống = không giới hạn)
                </label>
                <Input
                  type="number"
                  min={1}
                  placeholder="Không giới hạn"
                  value={tierModal.maxQty}
                  onChange={(e) => setTierModal({ ...tierModal, maxQty: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mức giảm giá (%)
              </label>
              <Input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={tierModal.discountPercent}
                onChange={(e) => setTierModal({ ...tierModal, discountPercent: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setTierModal(null)}>
                Hủy
              </Button>
              <Button onClick={handleSaveTierModal}>Lưu mốc giá</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal thêm/sửa sản phẩm */}
      <Modal
        open={!!productModal}
        onClose={() => {
          setProductModal(null);
          setModalError('');
        }}
        title={productModal?.mode === 'create' ? 'Thêm sản phẩm mới' : 'Cập nhật sản phẩm'}
      >
        {productModal && (
          <div className="space-y-3">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mã SKU <span className="text-red-500">*</span>
              </label>
              <Input
                value={productModal.sku}
                onChange={(e) => setProductModal({ ...productModal, sku: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tên sản phẩm</label>
              <Input
                value={productModal.name}
                onChange={(e) => setProductModal({ ...productModal, name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nhóm hàng</label>
              <Input
                value={productModal.category}
                onChange={(e) => setProductModal({ ...productModal, category: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Giá gốc (VNĐ)</label>
              <Input
                type="number"
                value={productModal.basePrice}
                onChange={(e) => setProductModal({ ...productModal, basePrice: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Hình ảnh sản phẩm (URL hoặc chọn từ máy)
              </label>
              <div className="flex items-center gap-2">
                <Input
                  value={productModal.imageUrl}
                  onChange={(e) => setProductModal({ ...productModal, imageUrl: e.target.value })}
                  placeholder="https://... hoặc chọn ảnh từ máy"
                />
                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  Chọn ảnh
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setProductModal((prev) =>
                            prev ? { ...prev, imageUrl: reader.result as string } : prev,
                          );
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
              {productModal.imageUrl && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={productModal.imageUrl}
                    alt="Preview"
                    className="h-14 w-14 rounded-lg border border-slate-200 bg-slate-50 object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={() => setProductModal({ ...productModal, imageUrl: '' })}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Xóa ảnh
                  </button>
                </div>
              )}
            </div>
            {productModal.mode === 'create' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tồn kho thực tế ban đầu
                </label>
                <Input
                  type="number"
                  value={productModal.stockReal}
                  onChange={(e) =>
                    setProductModal({ ...productModal, stockReal: e.target.value })
                  }
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setProductModal(null)}>
                Hủy
              </Button>
              <Button onClick={handleSaveProduct}>Lưu</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal cập nhật tồn kho */}
      <Modal
        open={!!stockModal}
        onClose={() => {
          setStockModal(null);
          setModalError('');
        }}
        title={`Cập nhật tồn kho: ${stockModal?.name || ''}`}
      >
        {stockModal && (
          <div className="space-y-3">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div className="text-xs text-slate-600">
              Số lượng đang giữ cho các đơn chưa xuất kho:{' '}
              <strong>{stockModal.stockReserved}</strong>. Tồn kho thực tế mới phải ≥{' '}
              {stockModal.stockReserved}.
            </div>
            <Input
              type="number"
              value={stockModal.stockReal}
              onChange={(e) => setStockModal({ ...stockModal, stockReal: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setStockModal(null)}>
                Đóng
              </Button>
              <Button onClick={handleSaveStock}>Cập nhật</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal chỉnh sửa tài khoản */}
      <Modal
        open={!!editUserModal}
        onClose={() => {
          setEditUserModal(null);
          setModalError('');
        }}
        title={`Cập nhật tài khoản: @${editUserModal?.username || ''}`}
      >
        {editUserModal && (
          <div className="space-y-3 text-sm">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Họ tên</label>
              <Input
                value={editUserModal.fullName}
                onChange={(e) =>
                  setEditUserModal({ ...editUserModal, fullName: e.target.value })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <Input
                value={editUserModal.email}
                onChange={(e) => setEditUserModal({ ...editUserModal, email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Vai trò</label>
              <select
                value={editUserModal.role}
                onChange={(e) =>
                  setEditUserModal({
                    ...editUserModal,
                    role: e.target.value as 'DEALER' | 'STAFF' | 'ADMIN',
                  })
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="DEALER">Đại lý (DEALER)</option>
                <option value="STAFF">Nhân viên (STAFF)</option>
                <option value="ADMIN">Admin (ADMIN)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditUserModal(null)}>
                Hủy
              </Button>
              <Button
                onClick={async () => {
                  setModalError('');
                  if (!editUserModal.fullName.trim()) {
                    setModalError('Vui lòng nhập Họ và tên');
                    return;
                  }
                  try {
                    await apiFetch(`/api/admin/users/${editUserModal.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({
                        fullName: editUserModal.fullName.trim(),
                        email: editUserModal.email.trim() || null,
                        role: editUserModal.role,
                      }),
                    });
                    setUsers((prev) =>
                      prev.map((u) =>
                        u.id === editUserModal.id
                          ? {
                              ...u,
                              fullName: editUserModal.fullName.trim(),
                              email: editUserModal.email.trim() || null,
                              role: editUserModal.role,
                            }
                          : u,
                      ),
                    );
                    setEditUserModal(null);
                    setModalError('');
                    showSuccess('Đã cập nhật thông tin tài khoản');
                    void loadUsersOnly();
                  } catch (err) {
                    setModalError(err instanceof Error ? err.message : 'Cập nhật thất bại');
                  }
                }}
              >
                Lưu thay đổi
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal tạo tài khoản */}
      <Modal
        open={!!userModal}
        onClose={() => {
          setUserModal(null);
          setModalError('');
        }}
        title="Tạo tài khoản mới"
      >
        {userModal && (
          <div className="space-y-3 text-sm">
            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Email đăng nhập</label>
                <Input
                  type="email"
                  value={userModal.email}
                  onChange={(e) => setUserModal({ ...userModal, email: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Mật khẩu</label>
                <Input
                  type="password"
                  value={userModal.password}
                  onChange={(e) => setUserModal({ ...userModal, password: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Họ tên</label>
                <Input
                  value={userModal.fullName}
                  onChange={(e) => setUserModal({ ...userModal, fullName: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Vai trò</label>
                <select
                  value={userModal.role}
                  onChange={(e) =>
                    setUserModal({
                      ...userModal,
                      role: e.target.value as 'DEALER' | 'STAFF' | 'ADMIN',
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="DEALER">Đại lý (DEALER)</option>
                  <option value="STAFF">Nhân viên (STAFF)</option>
                  <option value="ADMIN">Admin (ADMIN)</option>
                </select>
              </div>
            </div>

            {userModal.role === 'DEALER' && (
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Tên công ty đại lý</label>
                  <Input
                    value={userModal.companyName}
                    onChange={(e) => setUserModal({ ...userModal, companyName: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Số điện thoại</label>
                    <Input
                      value={userModal.phone}
                      onChange={(e) => setUserModal({ ...userModal, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Hạn mức công nợ (VNĐ)</label>
                    <Input
                      type="number"
                      value={userModal.creditLimit}
                      onChange={(e) => setUserModal({ ...userModal, creditLimit: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Địa chỉ</label>
                  <Input
                    value={userModal.address}
                    onChange={(e) => setUserModal({ ...userModal, address: e.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setUserModal(null)}>
                Hủy
              </Button>
              <Button onClick={handleCreateUser}>Tạo tài khoản</Button>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
