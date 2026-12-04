import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  ACTION_LABEL,
  formatDateTime,
  formatVnd,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
} from '@/lib/utils';
import { Layout } from '@/components/Layout';
import { Badge, Button, Modal } from '@/components/ui';

interface Order {
  id: number;
  orderCode: string;
  paymentMethod: string;
  status: string;
  subtotalAmount: number;
  discountPercent: number;
  totalAmount: number;
  createdAt: string;
  paidAt: string | null;
  chiTiet: Array<{
    id: number;
    quantity: number;
    basePrice: number;
    unitPrice: number;
    lineTotal: number;
    sanPham: { sku: string; name: string };
  }>;
  lichSuDuyet: Array<{
    id: number;
    action: string;
    reason: string | null;
    createdAt: string;
    nguoiDung: { fullName: string; role: string } | null;
  }>;
  phieuXuatKho: {
    slipCode: string;
    createdAt: string;
    shippedAt: string | null;
  } | null;
}

const STATUS_PILLS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING_APPROVAL', label: 'Chờ duyệt' },
  { key: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { key: 'APPROVED', label: 'Đã duyệt' },
  { key: 'SHIPPED', label: 'Đã giao' },
  { key: 'CANCELLED', label: 'Đã hủy' },
] as const;

const DEALER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-[#FFEDD5] text-[#C2410C]' },
  PENDING_PAYMENT: { label: 'Chờ thanh toán', cls: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-[#DCFCE7] text-[#166534]' },
  SHIPPED: { label: 'Đã giao', cls: 'bg-[#2563EB] text-white' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-[#FEE2E2] text-[#B91C1C]' },
};

export function DealerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'total_desc' | 'total_asc'>('newest');
  const [selected, setSelected] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const loadOrders = useCallback(async () => {
    const res = await apiFetch<{ orders: Order[] }>('/api/dealer/orders');
    setOrders(res.orders);
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleCancel = async (orderId: number) => {
    setError('');
    setModalError('');
    try {
      await apiFetch(`/api/dealer/orders/${orderId}/cancel`, { method: 'POST' });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'CANCELLED' } : o)),
      );
      setSelected(null);
      setModalError('');
      void loadOrders();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Hủy đơn thất bại';
      setError(msg);
      setModalError(msg);
    }
  };

  const summary = useMemo(() => {
    const waiting = orders.filter(
      (o) => o.status === 'PENDING_APPROVAL' || o.status === 'PENDING_PAYMENT',
    ).length;
    const processing = orders.filter((o) => o.status === 'APPROVED').length;
    const completed = orders.filter((o) => o.status === 'SHIPPED').length;
    return { waiting, processing, completed };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      const matchStatus = statusFilter === 'ALL' || o.status === statusFilter;
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.chiTiet.some(
          (i) =>
            i.sanPham.name.toLowerCase().includes(q) || i.sanPham.sku.toLowerCase().includes(q),
        );
      return matchStatus && matchSearch;
    });

    if (sortBy === 'oldest') {
      return [...list].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    }
    if (sortBy === 'total_desc') {
      return [...list].sort((a, b) => b.totalAmount - a.totalAmount);
    }
    if (sortBy === 'total_asc') {
      return [...list].sort((a, b) => a.totalAmount - b.totalAmount);
    }
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [orders, search, statusFilter, sortBy]);

  return (
    <Layout>
      <div className="space-y-5">
        {/* Section - Tổng quan đơn hàng đại lý */}
        <section className="flex flex-col gap-4 rounded-[14px] border border-[#E2E8F0] bg-gradient-to-r from-white to-[#F0F7FF] px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[18px] font-bold leading-[24px] text-[#0F172A]">
              Đơn hàng của tôi
            </h1>
            <p className="mt-1 text-[13px] leading-[18px] text-[#475569]">
              Theo dõi trạng thái xử lý, lịch sử duyệt và hủy đơn chưa được duyệt.
            </p>
          </div>

          <div className="flex items-center divide-x divide-[#E2E8F0]">
            <div className="pr-5">
              <div className="text-[12px] font-medium text-[#475569]">Chờ duyệt / TT</div>
              <div className="text-[16px] font-bold leading-[22px] text-[#C2410C]">
                {summary.waiting} đơn
              </div>
            </div>
            <div className="px-5">
              <div className="text-[12px] font-medium text-[#475569]">Đang xử lý</div>
              <div className="text-[16px] font-bold leading-[22px] text-[#2563EB]">
                {summary.processing} đơn
              </div>
            </div>
            <div className="pl-5">
              <div className="text-[12px] font-medium text-[#475569]">Hoàn tất (Đã giao)</div>
              <div className="text-[16px] font-bold leading-[22px] text-[#15803D]">
                {summary.completed} đơn
              </div>
            </div>
          </div>
        </section>

        {/* Section - Tìm kiếm và lọc đơn hàng */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[260px]">
            <Search className="absolute left-3.5 top-2.5 h-[18px] w-[18px] text-[#475569]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, tên sản phẩm..."
              className="h-9 w-full rounded-full border border-[#E2E8F0] bg-white pl-10 pr-4 text-[13px] text-[#0F172A] placeholder:text-[#475569] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_PILLS.map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  onClick={() => setStatusFilter(pill.key)}
                  className={`h-9 rounded-full px-3.5 text-[13px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                      : 'border border-[#E2E8F0] bg-white font-medium text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 w-[177px] rounded-full border border-[#E2E8F0] bg-white px-3.5 text-[13px] font-medium text-[#0F172A] focus:border-[#2563eb] focus:outline-none"
          >
            <option value="newest">Mới nhất trước</option>
            <option value="oldest">Cũ nhất trước</option>
            <option value="total_desc">Giá trị: Cao → Thấp</option>
            <option value="total_asc">Giá trị: Thấp → Cao</option>
          </select>
        </section>

        {error && (
          <div className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#b91c1c]">
            {error}
          </div>
        )}

        {/* Section - Danh sách đơn hàng */}
        <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-center text-[13px]">
              <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase text-[#475569]">
                <tr className="h-[39px]">
                  <th className="px-4 py-2.5">Mã đơn</th>
                  <th className="px-4 py-2.5">Ngày đặt</th>
                  <th className="px-4 py-2.5">Sản phẩm tóm tắt</th>
                  <th className="px-4 py-2.5">Tổng tiền</th>
                  <th className="px-4 py-2.5">Thanh toán</th>
                  <th className="px-4 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord, idx) => {
                  const badge = DEALER_STATUS_BADGE[ord.status] || {
                    label: ord.status,
                    cls: 'bg-slate-100 text-slate-700',
                  };
                  const itemsSummary = ord.chiTiet
                    .map((i) => `${i.sanPham.name} (×${i.quantity})`)
                    .join(', ');
                  return (
                    <tr
                      key={ord.id}
                      className={`h-[61px] ${
                        idx % 2 === 1
                          ? 'border-t border-[rgba(226,232,240,0.6)] bg-[rgba(241,245,249,0.4)]'
                          : 'border-t border-[rgba(226,232,240,0.6)] bg-white'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          onClick={() => setSelected(ord)}
                          className="font-mono text-[14px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          {ord.orderCode}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-[#475569] whitespace-nowrap">
                        {formatDateTime(ord.createdAt)}
                      </td>
                      <td className="max-w-[320px] px-4 py-3 text-[13px] text-[#0F172A]">
                        <span className="line-clamp-1" title={itemsSummary}>
                          {itemsSummary}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[14px] font-bold text-[#0F172A] whitespace-nowrap">
                        {formatVnd(ord.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-[12px] font-medium text-[#475569] whitespace-nowrap">
                        {PAYMENT_METHOD_LABEL[ord.paymentMethod]}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          onClick={() => setSelected(ord)}
                          className="inline-flex h-8 items-center justify-center rounded-[10px] bg-[#EFF6FF] px-3 text-[12px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#475569]">
                      Không tìm thấy đơn hàng nào phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={`Chi tiết đơn ${selected?.orderCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
              <div>
                <span className="text-slate-500">Trạng thái: </span>
                <Badge variant={ORDER_STATUS_META[selected.status]?.variant || 'neutral'}>
                  {ORDER_STATUS_META[selected.status]?.label || selected.status}
                </Badge>
              </div>
              <div>
                <span className="text-slate-500">Thanh toán: </span>
                <span className="font-medium">{PAYMENT_METHOD_LABEL[selected.paymentMethod]}</span>
              </div>
              <div>
                <span className="text-slate-500">Giảm giá bậc: </span>
                <span className="font-medium">{selected.discountPercent}%</span>
              </div>
              <div>
                <span className="text-slate-500">Tổng thanh toán: </span>
                <span className="font-bold text-blue-700">{formatVnd(selected.totalAmount)}</span>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Sản phẩm trong đơn</h4>
              <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Sản phẩm</th>
                    <th className="px-3 py-2 text-right">SL</th>
                    <th className="px-3 py-2 text-right">Đơn giá chốt</th>
                    <th className="px-3 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.chiTiet.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{item.sanPham.name}</div>
                        <div className="text-slate-400">{item.sanPham.sku}</div>
                      </td>
                      <td className="px-3 py-2 text-right">{item.quantity}</td>
                      <td className="px-3 py-2 text-right">{formatVnd(item.unitPrice)}</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatVnd(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected.phieuXuatKho && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <div>
                  <strong>Phiếu xuất kho:</strong> {selected.phieuXuatKho.slipCode} (Lập lúc:{' '}
                  {formatDateTime(selected.phieuXuatKho.createdAt)})
                </div>
                {selected.phieuXuatKho.shippedAt && (
                  <div>
                    <strong>Đã giao hàng lúc:</strong>{' '}
                    {formatDateTime(selected.phieuXuatKho.shippedAt)}
                  </div>
                )}
              </div>
            )}

            {selected.lichSuDuyet.length > 0 && (
              <div>
                <h4 className="mb-2 font-semibold text-slate-900">Lịch sử xử lý</h4>
                <div className="space-y-2">
                  {selected.lichSuDuyet.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-900">
                          {ACTION_LABEL[log.action] || log.action}
                        </span>
                        <span className="text-slate-500">{formatDateTime(log.createdAt)}</span>
                      </div>
                      <div className="text-slate-600">
                        Thực hiện: {log.nguoiDung ? log.nguoiDung.fullName : 'Hệ thống tự động'}
                      </div>
                      {log.reason && (
                        <div className="mt-1 text-red-700">Lý do: {log.reason}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(selected.status === 'PENDING_PAYMENT' || selected.status === 'PENDING_APPROVAL') && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                {modalError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end">
                  <Button variant="danger" onClick={() => handleCancel(selected.id)}>
                    Hủy đơn này
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </Layout>
  );
}
