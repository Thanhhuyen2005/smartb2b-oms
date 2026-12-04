import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Lock,
  Package,
  RefreshCw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  ACTION_LABEL,
  formatDateTime,
  formatVnd,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
} from '@/lib/utils';
import { Layout } from '@/components/Layout';
import { Badge, Button, Input, Modal } from '@/components/ui';

interface StaffOrder {
  id: number;
  orderCode: string;
  paymentMethod: string;
  status: string;
  discountPercent: number;
  totalAmount: number;
  createdAt: string;
  paidAt: string | null;
  daiLy: {
    id: number;
    companyName: string;
    phone: string;
    creditLimit: number;
    currentDebt: number;
  };
  chiTiet: Array<{
    id: number;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    sanPham: { sku: string; name: string };
  }>;
  phieuXuatKho: {
    id: number;
    slipCode: string;
    createdAt: string;
    shippedAt: string | null;
    nguoiLapPhieu?: { fullName: string } | null;
    nguoiGiaoHang?: { fullName: string } | null;
  } | null;
  lichSuDuyet: Array<{
    id: number;
    action: string;
    reason: string | null;
    createdAt: string;
    nguoiDung: { fullName: string } | null;
  }>;
}

export function StaffDashboardPage() {
  const [searchParams] = useSearchParams();
  const sidebarTab = searchParams.get('tab') || 'approval';

  const [allOrders, setAllOrders] = useState<StaffOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dealerFilter, setDealerFilter] = useState('ALL');
  const [slipFilter, setSlipFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<StaffOrder | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    orderId: number;
    orderCode: string;
    mode: 'reject' | 'cancel';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    setDealerFilter('ALL');
    setSlipFilter('ALL');
    if (sidebarTab === 'payment') setStatusFilter('PENDING_PAYMENT');
    else if (sidebarTab === 'warehouse') setStatusFilter('ALL');
    else setStatusFilter('PENDING_APPROVAL');
  }, [sidebarTab]);

  const loadOrders = useCallback(async () => {
    const res = await apiFetch<{ orders: StaffOrder[] }>('/api/staff/orders');
    setAllOrders(res.orders);
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const kpi = useMemo(() => {
    const pendingApproval = allOrders.filter((o) => o.status === 'PENDING_APPROVAL').length;
    const pendingPayment = allOrders.filter((o) => o.status === 'PENDING_PAYMENT').length;
    const approved = allOrders.filter((o) => o.status === 'APPROVED');
    const withSlip = approved.filter((o) => o.phieuXuatKho).length;
    const shipped = allOrders.filter((o) => o.status === 'SHIPPED').length;
    return { pendingApproval, pendingPayment, approvedCount: approved.length, withSlip, shipped };
  }, [allOrders]);

  const dealerOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of allOrders) {
      map.set(o.daiLy.id, o.daiLy.companyName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id: String(id), name }));
  }, [allOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((o) => {
      if (sidebarTab === 'approval' && o.paymentMethod !== 'CREDIT') return false;
      if (sidebarTab === 'payment' && o.paymentMethod !== 'TRANSFER') return false;
      if (sidebarTab === 'warehouse' && !['APPROVED', 'SHIPPED'].includes(o.status)) return false;

      const matchStatus = statusFilter === 'ALL' || o.status === statusFilter;
      const matchDealer = dealerFilter === 'ALL' || String(o.daiLy.id) === dealerFilter;
      const matchSlip =
        sidebarTab !== 'warehouse' ||
        slipFilter === 'ALL' ||
        (slipFilter === 'NO_SLIP' && o.status === 'APPROVED' && !o.phieuXuatKho) ||
        (slipFilter === 'HAS_SLIP' && o.status === 'APPROVED' && !!o.phieuXuatKho) ||
        (slipFilter === 'SHIPPED' && o.status === 'SHIPPED');
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.daiLy.companyName.toLowerCase().includes(q) ||
        (o.phieuXuatKho?.slipCode.toLowerCase().includes(q) ?? false);
      return matchStatus && matchDealer && matchSlip && matchSearch;
    });
  }, [allOrders, sidebarTab, statusFilter, dealerFilter, slipFilter, search]);

  const runAction = async (url: string, body?: unknown) => {
    if (actionLoading) return;
    setError('');
    setModalError('');
    setActionLoading(true);
    try {
      const res = await apiFetch<{
        order?: StaffOrder;
        phieuXuatKho?: StaffOrder['phieuXuatKho'];
      }>(url, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });

      if (res.order) {
        setAllOrders((prev) =>
          prev.map((o) => (o.id === res.order!.id ? res.order! : o)),
        );
      } else if (res.phieuXuatKho) {
        const match = url.match(/\/orders\/(\d+)\//);
        const orderId = match ? Number(match[1]) : null;
        if (orderId) {
          setAllOrders((prev) =>
            prev.map((o) =>
              o.id === orderId ? { ...o, phieuXuatKho: res.phieuXuatKho! } : o,
            ),
          );
        }
      }

      setSelected(null);
      setReasonModal(null);
      setReason('');
      setModalError('');
      void loadOrders();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác thất bại';
      setError(msg);
      setModalError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const renderNote = (ord: StaffOrder) => {
    if (ord.status === 'PENDING_APPROVAL') {
      const over = ord.daiLy.currentDebt + ord.totalAmount - ord.daiLy.creditLimit;
      return (
        <span className="font-medium text-[#ba1a1a]">
          Vượt hạn mức {over > 0 ? `+${formatVnd(over)}` : ''}
        </span>
      );
    }
    if (ord.status === 'PENDING_PAYMENT') {
      const ageHours = (Date.now() - new Date(ord.createdAt).getTime()) / (1000 * 60 * 60);
      const isUrgent = ageHours >= 12;
      return (
        <span
          className={`inline-flex items-center rounded-[4px] px-2.5 py-1 text-[12px] ${
            isUrgent
              ? 'bg-[#FFDAD6]/50 font-semibold text-[#93000A]'
              : 'bg-[#FFDCC3]/50 font-medium text-[#824500]'
          }`}
        >
          {isUrgent ? 'Sắp hết hạn 24h' : 'Chờ xác nhận CK'}
        </span>
      );
    }
    if (ord.status === 'APPROVED') {
      return ord.phieuXuatKho ? (
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[12px] font-semibold text-[#006E2D]">
            Đã lập {ord.phieuXuatKho.slipCode}
          </span>
          <span className="text-[11px] font-semibold tracking-[0.44px] text-[#434655]">
            {formatDateTime(ord.phieuXuatKho.createdAt)}
          </span>
        </div>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#FFDCC3]/60 px-2.5 py-1.5 text-[12px] font-medium text-[#824500]">
          <Clock className="h-[15px] w-[15px] shrink-0 text-[#824500]" />
          Chưa lập phiếu xuất kho
        </span>
      );
    }
    if (ord.status === 'SHIPPED') {
      return (
        <span className="text-[#006e2d]">
          Đã giao ({ord.phieuXuatKho?.slipCode || '—'})
        </span>
      );
    }
    const lastLog = ord.lichSuDuyet[0];
    return <span className="text-[#434655]">{lastLog?.reason || 'Đã hủy'}</span>;
  };

  const STATUS_PILL: Record<string, { label: string; cls: string }> = {
    PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-[#FFDCC3] text-[#824500]' },
    PENDING_PAYMENT: { label: 'Chờ thanh toán', cls: 'bg-[#DBE1FF] text-[#004AC6]' },
    APPROVED: { label: 'Đã duyệt', cls: 'bg-[#7CF994] text-[#005320]' },
    SHIPPED: { label: 'Đã giao', cls: 'bg-[#004AC6] text-white' },
    CANCELLED: { label: 'Đã hủy', cls: 'bg-[#FFDAD6] text-[#93000A]' },
  };

  return (
    <Layout globalSearch={search} onGlobalSearchChange={setSearch}>
      <div className="space-y-6">
        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex min-h-[114px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                ĐƠN CHỜ DUYỆT
              </div>
              <div className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#824500]">
                {kpi.pendingApproval}
              </div>
              <div className="text-[13px] text-[#434655]">Vượt hạn mức công nợ</div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#FFDCC3] text-[#824500]">
              <Clock className="h-6 w-6" />
            </div>
          </div>

          <div className="flex min-h-[114px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                CHỜ THANH TOÁN
              </div>
              <div className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#004AC6]">
                {kpi.pendingPayment}
              </div>
              <div className="text-[13px] text-[#BA1A1A]">Đơn chuyển khoản 24h</div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#DBE1FF] text-[#004AC6]">
              <CreditCard className="h-6 w-6" />
            </div>
          </div>

          <div className="flex min-h-[114px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                CHỜ XUẤT KHO
              </div>
              <div className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#006E2D]">
                {kpi.approvedCount}
              </div>
              <div className="text-[13px] text-[#434655]">
                {kpi.withSlip} đơn đã lập phiếu
              </div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#7CF994]/50 text-[#006E2D]">
              <Package className="h-6 w-6" />
            </div>
          </div>

          <div className="flex min-h-[114px] items-center justify-between rounded-[8px] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                ĐÃ GIAO HÀNG
              </div>
              <div className="text-[28px] font-semibold leading-[36px] tracking-[-0.56px] text-[#0B1C30]">
                {kpi.shipped}
              </div>
              <div className="text-[13px] text-[#006E2D]">Hoàn tất xuất kho</div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[#EFF4FF] text-[#0B1C30]">
              <Truck className="h-6 w-6" />
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section
          className={`flex min-h-[68px] flex-wrap items-center rounded-[8px] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.05)] ${
            sidebarTab === 'warehouse' ? 'justify-between gap-4' : 'gap-2'
          }`}
        >
          <div
            className={`flex flex-wrap items-center gap-2 ${
              sidebarTab === 'warehouse' ? 'flex-1' : 'contents'
            }`}
          >
            <div className="relative min-w-[220px] max-w-[384px] flex-1">
              <Search className="absolute left-3 top-2.5 h-[18px] w-[18px] text-[#434655]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã đơn, tên đại lý..."
                className="h-9 w-full rounded-[4px] bg-[#EFF4FF] pl-9 pr-3 text-[13px] text-[#0B1C30] placeholder:text-[#434655] focus:outline-none"
              />
            </div>

            {sidebarTab === 'payment' && (
              <select
                value={dealerFilter}
                onChange={(e) => setDealerFilter(e.target.value)}
                className="h-9 w-[176px] rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
              >
                <option value="ALL">Lọc theo đại lý</option>
                {dealerOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}

            {sidebarTab === 'warehouse' && (
              <>
                <select
                  value={dealerFilter}
                  onChange={(e) => setDealerFilter(e.target.value)}
                  className="h-9 w-[226px] rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  <option value="ALL">Lọc theo đại lý</option>
                  {dealerOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={slipFilter}
                  onChange={(e) => setSlipFilter(e.target.value)}
                  className="h-9 w-[180px] rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
                >
                  <option value="ALL">Trạng thái phiếu xuất kho</option>
                  <option value="NO_SLIP">Chưa lập phiếu xuất kho</option>
                  <option value="HAS_SLIP">Đã lập phiếu xuất kho</option>
                  <option value="SHIPPED">Đã giao hàng</option>
                </select>
              </>
            )}

            {sidebarTab === 'approval' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#0B1C30] focus:outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING_APPROVAL">Chờ duyệt công nợ</option>
                <option value="PENDING_PAYMENT">Chờ thanh toán</option>
                <option value="APPROVED">Đã duyệt / Chờ xuất kho</option>
                <option value="SHIPPED">Đã giao vận chuyển</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            )}
          </div>

          <button
            onClick={loadOrders}
            className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#EFF4FF] px-3 text-[13px] font-medium text-[#434655] hover:bg-[#DBE1FF] cursor-pointer"
          >
            <RefreshCw className="h-[18px] w-[18px]" />
            Làm mới
          </button>
        </section>

        {error && (
          <div className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#BA1A1A]">
            {error}
          </div>
        )}

        {/* Order List Table */}
        <section className="overflow-hidden rounded-[8px] bg-white shadow-[0px_1px_2px_rgba(0,0,0,0.05)]">
          <div className="flex h-[52px] items-center border-b border-[rgba(195,198,215,0.4)] bg-[#EFF4FF] px-6">
            <h2 className="text-[16px] font-semibold text-[#0B1C30]">
              {sidebarTab === 'payment'
                ? 'Danh sách đơn hàng chờ thanh toán'
                : sidebarTab === 'warehouse'
                  ? 'Danh sách đơn hàng xuất kho & giao hàng'
                  : 'Danh sách đơn hàng'}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-center text-[13px]">
              <thead className="border-b border-[rgba(195,198,215,0.5)] bg-[#EFF4FF] text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                <tr className="h-[39px]">
                  <th className="px-4 py-2.5">Mã đơn</th>
                  <th className="px-4 py-2.5">Đại lý</th>
                  <th className="px-4 py-2.5">Tổng tiền</th>
                  <th className="px-4 py-2.5">Ghi chú xử lý</th>
                  <th className="px-4 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(195,198,215,0.4)]">
                {filteredOrders.map((ord, idx) => {
                  const pill = STATUS_PILL[ord.status] || {
                    label: ord.status,
                    cls: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr
                      key={ord.id}
                      className={`h-[66px] ${idx % 2 === 1 ? 'bg-[rgba(239,244,255,0.3)]' : 'bg-white'}`}
                    >
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setSelected(ord)}
                          className="font-mono text-[14px] font-semibold text-[#004AC6] hover:underline cursor-pointer"
                        >
                          {ord.orderCode}
                        </button>
                        <div className="text-[11px] text-[#434655]">
                          {PAYMENT_METHOD_LABEL[ord.paymentMethod]} · {formatDateTime(ord.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[14px] font-semibold text-[#0B1C30]">
                          {ord.daiLy.companyName}
                        </div>
                        <div className="text-[11px] text-[#434655]">
                          Nợ: {formatVnd(ord.daiLy.currentDebt)} / HM:{' '}
                          {formatVnd(ord.daiLy.creditLimit)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[14px] font-bold text-[#0B1C30] whitespace-nowrap">
                        {formatVnd(ord.totalAmount)}
                      </td>
                      <td className="px-4 py-3">{renderNote(ord)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center justify-center rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.44px] ${pill.cls}`}
                        >
                          {pill.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-2">
                          <button
                            onClick={() => setSelected(ord)}
                            title="Xem chi tiết"
                            className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#EFF4FF] text-[#434655] hover:bg-[#DBE1FF] cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {ord.status === 'PENDING_APPROVAL' && (
                            <>
                              <button
                                onClick={() => runAction(`/api/staff/orders/${ord.id}/approve`)}
                                title="Duyệt đơn"
                                className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#DBE1FF] text-[#004AC6] hover:bg-[#c7d2fe] cursor-pointer"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() =>
                                  setReasonModal({
                                    orderId: ord.id,
                                    orderCode: ord.orderCode,
                                    mode: 'reject',
                                  })
                                }
                                title="Từ chối đơn"
                                className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#FFDAD6] text-[#BA1A1A] hover:bg-[#fecaca] cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          )}

                          {ord.status === 'PENDING_PAYMENT' && (
                            <button
                              onClick={() =>
                                runAction(`/api/staff/orders/${ord.id}/confirm-payment`)
                              }
                              title="Xác nhận đã thanh toán"
                              className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#DBE1FF] text-[#004AC6] hover:bg-[#c7d2fe] cursor-pointer"
                            >
                              <Check className="h-[18px] w-[18px]" />
                            </button>
                          )}

                          {ord.status === 'APPROVED' && (
                            <>
                              {!ord.phieuXuatKho ? (
                                <button
                                  onClick={() =>
                                    runAction(`/api/staff/orders/${ord.id}/export-slip`)
                                  }
                                  title="Lập phiếu xuất kho"
                                  className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#DBE1FF] text-[#004AC6] hover:bg-[#c7d2fe] cursor-pointer"
                                >
                                  <FileText className="h-[18px] w-[18px]" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => runAction(`/api/staff/orders/${ord.id}/ship`)}
                                  title="Xác nhận giao hàng"
                                  className="inline-flex h-9 w-[34px] items-center justify-center rounded-[4px] bg-[#7CF994] text-[#005320] hover:bg-[#65e880] cursor-pointer"
                                >
                                  <Truck className="h-[18px] w-[18px]" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-[#434655]">
                      Không có đơn hàng nào phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal chi tiết duyệt đơn & đối chiếu công nợ (Figma 28:255) */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(11,28,48,0.45)] backdrop-blur-[2px] p-6">
          <div className="flex w-full max-w-[768px] max-h-[90vh] flex-col overflow-hidden rounded-[8px] bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[rgba(195,198,215,0.5)] bg-[#EFF4FF] px-6 py-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <FileText className="h-5 w-5 text-[#004AC6] shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.18px] text-[#0B1C30]">
                      Chi tiết đơn hàng #{selected.orderCode}
                    </h3>
                    <span
                      className={`inline-flex items-center rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.44px] ${
                        STATUS_PILL[selected.status]?.cls || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {STATUS_PILL[selected.status]?.label || selected.status}
                    </span>
                  </div>
                  <div className="text-[12px] font-medium text-[#434655]">
                    Kiểm tra sản phẩm & đối chiếu công nợ đại lý
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#434655] hover:bg-[#DBE1FF] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Dealer & Order Info */}
              <div className="grid grid-cols-1 gap-4 rounded-[8px] border border-[rgba(195,198,215,0.4)] bg-[rgba(239,244,255,0.6)] p-4 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    ĐẠI LÝ ĐẶT HÀNG
                  </div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[#0B1C30]">
                    {selected.daiLy.companyName}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    THỜI GIAN TẠO
                  </div>
                  <div className="mt-0.5 text-[14px] text-[#0B1C30]">
                    {formatDateTime(selected.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                    PHƯƠNG THỨC THANH TOÁN
                  </div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[#004AC6]">
                    {PAYMENT_METHOD_LABEL[selected.paymentMethod]}
                  </div>
                </div>
              </div>

              {/* Product List (Locked Unit Prices) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[14px] font-semibold text-[#0B1C30]">
                    Danh sách sản phẩm trong đơn
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#006E2D]">
                    <Lock className="h-3.5 w-3.5" />
                    Giá đã chốt
                  </span>
                </div>
                <div className="overflow-hidden rounded-[8px] border border-[rgba(195,198,215,0.5)]">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[#EFF4FF] text-[11px] font-semibold uppercase tracking-[0.44px] text-[#434655]">
                      <tr>
                        <th className="px-4 py-2.5">Sản phẩm</th>
                        <th className="px-4 py-2.5 text-center">SL</th>
                        <th className="px-4 py-2.5 text-right">Đơn giá chốt</th>
                        <th className="px-4 py-2.5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(195,198,215,0.3)]">
                      {selected.chiTiet.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2.5 text-[#0B1C30]">{item.sanPham.name}</td>
                          <td className="px-4 py-2.5 text-center text-[#0B1C30]">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-2.5 text-right text-[#0B1C30]">
                            {formatVnd(item.unitPrice)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#0B1C30]">
                            {formatVnd(item.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Credit Limit Comparison Table */}
              <div className="space-y-1.5">
                <h4 className="text-[14px] font-semibold text-[#0B1C30]">
                  Bảng đối chiếu Công nợ đại lý
                </h4>
                <div className="overflow-hidden rounded-[8px] border border-[rgba(195,198,215,0.5)] text-[13px]">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-[#434655]">Hạn mức công nợ</span>
                    <span className="font-semibold text-[#0B1C30]">
                      {formatVnd(selected.daiLy.creditLimit)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[rgba(195,198,215,0.3)] px-4 py-2.5">
                    <span className="text-[#434655]">Dư nợ hiện tại</span>
                    <span className="font-semibold text-[#004AC6]">
                      {formatVnd(selected.daiLy.currentDebt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[rgba(195,198,215,0.3)] bg-[rgba(239,244,255,0.5)] px-4 py-2.5">
                    <span className="text-[14px] font-semibold text-[#0B1C30]">
                      Hạn mức khả dụng
                    </span>
                    <span className="text-[14px] font-semibold text-[#006E2D]">
                      {formatVnd(Math.max(0, selected.daiLy.creditLimit - selected.daiLy.currentDebt))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[rgba(195,198,215,0.3)] px-4 py-2.5">
                    <span className="text-[#434655]">Giá trị đơn hàng này</span>
                    <span className="text-[14px] font-semibold text-[#0B1C30]">
                      {formatVnd(selected.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {selected.lichSuDuyet.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-[14px] font-semibold text-[#0B1C30]">Lịch sử xử lý</h4>
                  <div className="space-y-1.5">
                    {selected.lichSuDuyet.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-[6px] border border-[rgba(195,198,215,0.4)] px-3 py-2 text-xs"
                      >
                        <div className="flex justify-between font-medium text-[#0B1C30]">
                          <span>{ACTION_LABEL[log.action] || log.action}</span>
                          <span className="text-[#434655]">{formatDateTime(log.createdAt)}</span>
                        </div>
                        <div className="text-[#434655]">
                          Người thực hiện: {log.nguoiDung ? log.nguoiDung.fullName : 'Hệ thống'}
                        </div>
                        {log.reason && <div className="text-[#BA1A1A]">Lý do: {log.reason}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            {modalError && (
              <div className="mx-6 mb-3 rounded-[6px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-[13px] font-medium text-[#BA1A1A]">
                {modalError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 border-t border-[rgba(195,198,215,0.5)] bg-[#EFF4FF] px-6 py-4 shrink-0">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="h-9 rounded-[4px] border border-[#C3C6D7] bg-white px-4 text-[13px] font-medium text-[#0B1C30] hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>

              {selected.status === 'PENDING_APPROVAL' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setReasonModal({
                        orderId: selected.id,
                        orderCode: selected.orderCode,
                        mode: 'reject',
                      })
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#BA1A1A] px-4 text-[13px] font-medium text-white hover:bg-[#93000A] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(`/api/staff/orders/${selected.id}/approve`)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#004AC6] px-4 text-[13px] font-medium text-white hover:bg-[#003EA8] cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    Duyệt đơn
                  </button>
                </>
              )}

              {selected.status === 'APPROVED' && (
                <button
                  type="button"
                  onClick={() =>
                    setReasonModal({
                      orderId: selected.id,
                      orderCode: selected.orderCode,
                      mode: 'cancel',
                    })
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#BA1A1A] px-4 text-[13px] font-medium text-white hover:bg-[#93000A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  Hủy đơn
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal nhập lý do từ chối / hủy */}
      <Modal
        open={!!reasonModal}
        onClose={() => {
          setReasonModal(null);
          setReason('');
        }}
        title={
          reasonModal?.mode === 'reject'
            ? `Từ chối đơn ${reasonModal.orderCode}`
            : `Hủy đơn ${reasonModal?.orderCode || ''}`
        }
      >
        {reasonModal && (
          <div className="space-y-4">
            {modalError && (
              <div className="rounded-[6px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[13px] font-medium text-[#BA1A1A]">
                {modalError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium text-[#0b1c30]">
                Lý do bắt buộc
              </label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do chi tiết..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setReasonModal(null);
                  setModalError('');
                }}
              >
                Đóng
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (!reason.trim()) {
                    setModalError('Vui lòng nhập lý do trước khi xác nhận');
                    return;
                  }
                  runAction(`/api/staff/orders/${reasonModal.orderId}/${reasonModal.mode}`, {
                    reason: reason.trim(),
                  });
                }}
              >
                Xác nhận
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
