import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Lock, Minus, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatVnd } from '@/lib/utils';
import { Layout } from '@/components/Layout';

interface CartEntry {
  productId: number;
  quantity: number;
}

interface PreviewResponse {
  items: Array<{
    productId: number;
    sku: string;
    name: string;
    imageUrl?: string | null;
    quantity: number;
    exists: boolean;
    isHidden: boolean;
    stockAvailable: number;
    insufficientStock: boolean;
    basePrice: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  totalQuantity: number;
  discountPercent: number;
  subtotalAmount: number;
  totalAmount: number;
  willRequireApproval: boolean;
  hasIssues: boolean;
  dealer: {
    creditLimit: number;
    currentDebt: number;
    remainingLimit: number;
  };
}

const CART_STORAGE_KEY = 'smartb2b_cart';

export function DealerCartPage() {
  const navigate = useNavigate();
  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [paymentMethod, setPaymentMethod] = useState<'CREDIT' | 'TRANSFER'>('CREDIT');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    if (cart.length === 0) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      apiFetch<PreviewResponse>('/api/dealer/cart/preview', {
        method: 'POST',
        body: JSON.stringify({ items: cart, paymentMethod }),
      })
        .then((res) => {
          if (!cancelled) setPreview(res);
        })
        .catch(() => {});
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cart, paymentMethod]);

  const updateQty = (productId: number, qty: number) => {
    if (qty <= 0 || Number.isNaN(qty)) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: qty } : i)),
    );
  };

  const handleCheckout = async () => {
    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/api/dealer/orders', {
        method: 'POST',
        body: JSON.stringify({ items: cart, paymentMethod }),
      });
      setCart([]);
      localStorage.setItem(CART_STORAGE_KEY, '[]');
      navigate('/dealer/orders');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chốt đơn thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const remaining = preview?.dealer.remainingLimit ?? 0;
  const totalAmount = preview?.totalAmount ?? 0;
  const overAmount = Math.max(0, totalAmount - remaining);
  const limitPct = remaining > 0 ? Math.min(100, Math.round((totalAmount / remaining) * 100)) : 100;

  return (
    <Layout cartCount={cart.length}>
      <div className="space-y-5">
        {/* Page Header (Figma 35:2173) */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              to="/dealer"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2563eb] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Tiếp tục chọn sản phẩm
            </Link>
            <h1 className="mt-1 text-[22px] font-bold leading-[28px] text-[#0f172a]">
              Giỏ hàng & Thanh toán
            </h1>
          </div>

          <div className="rounded-full border border-[#e2e8f0] bg-[#f1f5f9] px-4 py-1.5 text-[12px] font-medium text-[#475569]">
            Số lượng tổng trong giỏ:{' '}
            <strong className="text-[#0f172a]">{preview?.totalQuantity ?? 0} sản phẩm</strong>
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#b91c1c]">
            {error}
          </div>
        )}

        {!preview || preview.items.length === 0 ? (
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-12 text-center">
            <p className="text-[14px] text-[#475569]">Giỏ hàng của bạn đang trống.</p>
            <Link
              to="/dealer"
              className="mt-4 inline-flex h-9 items-center rounded-[8px] bg-[#2563eb] px-4 text-[13px] font-semibold text-white hover:bg-[#1d4ed8]"
            >
              Quay lại danh mục sản phẩm
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* LEFT COLUMN (64% -> 8 cols) */}
            <div className="lg:col-span-8 space-y-5">
              {/* Card 1: Cart Products Table */}
              <div className="overflow-hidden rounded-[12px] border border-[#e2e8f0] bg-white">
                <div className="border-b border-[#e2e8f0] px-5 py-3.5">
                  <h2 className="text-[16px] font-semibold text-[#0f172a]">
                    Sản phẩm đặt mua ({preview.items.length})
                  </h2>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#475569]">
                      <tr>
                        <th className="px-5 py-2.5">Sản phẩm</th>
                        <th className="px-3 py-2.5 text-center">Số lượng</th>
                        <th className="px-3 py-2.5 text-right">Đơn giá sỉ</th>
                        <th className="px-5 py-2.5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2e8f0]">
                      {preview.items.map((item) => (
                        <tr key={item.productId}>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3.5">
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-1">
                                {item.imageUrl ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    className="h-full w-full object-contain"
                                  />
                                ) : (
                                  <span className="text-[10px] text-slate-400">IMG</span>
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-[14px] text-[#0f172a]">
                                  {item.name}
                                </div>
                            <div className="mt-0.5 text-[12px] font-medium text-[#475569]">
                              SKU: {item.sku} · Còn {item.stockAvailable} sp
                            </div>
                            {preview.discountPercent > 0 && (
                              <div className="mt-0.5 text-[12px] font-medium text-[#0369a1]">
                                Áp dụng giảm giá bậc {preview.discountPercent}%
                              </div>
                            )}
                            {(item.isHidden || item.insufficientStock) && (
                              <div className="mt-1 inline-flex items-center gap-1 rounded bg-[#fef2f2] px-2 py-0.5 text-[11px] font-medium text-[#b91c1c]">
                                <AlertTriangle className="h-3 w-3" />
                                {item.isHidden
                                  ? 'Sản phẩm đã bị Admin ẩn (ngừng bán)'
                                  : `Không đủ tồn khả dụng (còn ${item.stockAvailable})`}
                              </div>
                            )}
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-4">
                            <div className="mx-auto inline-flex items-center rounded-[8px] border border-[#e2e8f0] bg-white">
                              <button
                                type="button"
                                onClick={() => updateQty(item.productId, item.quantity - 1)}
                                className="flex h-8 w-7 items-center justify-center text-[#475569] hover:bg-slate-50 cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                value={item.quantity}
                                onChange={(e) =>
                                  updateQty(item.productId, Number(e.target.value))
                                }
                                className="h-8 w-11 text-center text-[13px] font-semibold text-[#0f172a] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => updateQty(item.productId, item.quantity + 1)}
                                className="flex h-8 w-7 items-center justify-center text-[#475569] hover:bg-slate-50 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="px-3 py-4 text-right whitespace-nowrap">
                            <div className="text-[14px] font-semibold text-[#0f172a]">
                              {formatVnd(item.unitPrice)}
                            </div>
                            {item.unitPrice < item.basePrice && (
                              <div className="text-[12px] text-[#475569] line-through">
                                {formatVnd(item.basePrice)}
                              </div>
                            )}
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <span className="text-[14px] font-bold text-[#0f172a]">
                                {formatVnd(item.lineTotal)}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.productId, 0)}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                                title="Xóa sản phẩm"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center gap-2 border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-2.5 text-[12px] text-[#475569]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Đơn giá theo bậc được khóa cố định tại thời điểm xác nhận đặt hàng.</span>
                </div>
              </div>

              {/* Card 2: Payment Method */}
              <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 space-y-4">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">
                  Phương thức thanh toán
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CREDIT')}
                    className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'CREDIT'
                        ? 'border-[#2563eb] bg-[#eff6ff]'
                        : 'border-[#e2e8f0] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={paymentMethod === 'CREDIT'}
                      readOnly
                      className="mt-1 accent-[#2563eb]"
                    />
                    <div>
                      <div className="text-[14px] font-semibold text-[#0f172a]">
                        Thanh toán Công nợ
                      </div>
                      <div className="text-[12px] text-[#475569]">
                        Ghi nhận vào dư nợ lũy kế đại lý
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('TRANSFER')}
                    className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'TRANSFER'
                        ? 'border-[#2563eb] bg-[#eff6ff]'
                        : 'border-[#e2e8f0] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={paymentMethod === 'TRANSFER'}
                      readOnly
                      className="mt-1 accent-[#2563eb]"
                    />
                    <div>
                      <div className="text-[14px] font-semibold text-[#0f172a]">
                        Chuyển khoản ngân hàng
                      </div>
                      <div className="text-[12px] text-[#475569]">
                        Thanh toán trước khi xuất kho
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (36% -> 4 cols) */}
            <div className="lg:col-span-4">
              <div className="sticky top-20 rounded-[12px] border border-[#e2e8f0] bg-white p-5 space-y-4">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">
                  Tóm tắt & Hạn mức công nợ
                </h2>

                <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-3.5 space-y-2.5">
                  <div className="flex justify-between text-[12px]">
                    <div>
                      <div className="text-[#475569]">Hạn mức khả dụng</div>
                      <div className="text-[14px] font-bold text-[#2563eb]">
                        {formatVnd(remaining)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[#475569]">Giá trị đơn</div>
                      <div className="text-[14px] font-bold text-[#0f172a]">
                        {formatVnd(totalAmount)}
                      </div>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        preview.willRequireApproval ? 'bg-[#f97316]' : 'bg-[#2563eb]'
                      }`}
                      style={{ width: `${limitPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2 text-[13px] pt-1">
                  <div className="flex justify-between text-[#475569]">
                    <span>Tạm tính ({preview.totalQuantity} sản phẩm)</span>
                    <span className="font-medium text-[#0f172a]">
                      {formatVnd(preview.subtotalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#475569]">
                    <span>Chiết khấu giá bậc ({preview.discountPercent}%)</span>
                    <span className="font-medium text-[#15803d]">
                      -{formatVnd(preview.subtotalAmount - preview.totalAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#e2e8f0] pt-3">
                    <span className="text-[14px] font-semibold text-[#0f172a]">
                      Tổng thanh toán
                    </span>
                    <span className="text-[20px] font-bold text-[#0f172a]">
                      {formatVnd(preview.totalAmount)}
                    </span>
                  </div>
                </div>

                {preview.willRequireApproval && (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-[#fed7aa] bg-[#fff7ed] p-3 text-[12px] text-[#9a3412]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Đơn vượt hạn mức khả dụng <strong>+{formatVnd(overAmount)}</strong>, sẽ
                      chuyển trạng thái <strong>Chờ duyệt</strong> để Nhân viên kiểm tra.
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting || preview.hasIssues}
                  onClick={handleCheckout}
                  className="h-11 w-full rounded-[8px] bg-[#2563eb] text-[14px] font-semibold text-white hover:bg-[#1d4ed8] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Đang xử lý...' : 'Xác nhận đặt hàng'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
