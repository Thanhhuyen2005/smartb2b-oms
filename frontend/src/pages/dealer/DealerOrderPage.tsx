import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Package, Search, Tag, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatVnd } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { Layout } from '@/components/Layout';

interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  basePrice: number;
  imageUrl?: string | null;
  stockReal: number;
  stockReserved: number;
  stockAvailable: number;
}

interface Tier {
  id: number;
  minQty: number;
  maxQty: number | null;
  discountPercent: number;
}

interface CartEntry {
  productId: number;
  quantity: number;
}

const CART_STORAGE_KEY = 'smartb2b_cart';

export function DealerOrderPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [processingOrdersCount, setProcessingOrdersCount] = useState(0);
  const [debtInfo, setDebtInfo] = useState({
    creditLimit: user?.daiLy?.creditLimit ?? 0,
    currentDebt: user?.daiLy?.currentDebt ?? 0,
    remainingLimit: Math.max(
      0,
      (user?.daiLy?.creditLimit ?? 0) - (user?.daiLy?.currentDebt ?? 0),
    ),
  });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc'>('default');
  const [qtyInputs, setQtyInputs] = useState<Record<number, number>>({});
  const [addedToast, setAddedToast] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const loadData = useCallback(async () => {
    const [prodRes, debtRes, ordersRes] = await Promise.all([
      apiFetch<{ products: Product[]; tiers: Tier[] }>('/api/dealer/products'),
      apiFetch<{ creditLimit: number; currentDebt: number; remainingLimit: number }>(
        '/api/dealer/debt',
      ),
      apiFetch<{ orders: Array<{ status: string }> }>('/api/dealer/orders'),
    ]);
    setProducts(prodRes.products);
    setTiers(prodRes.tiers);
    setDebtInfo(debtRes);
    setProcessingOrdersCount(
      ordersRes.orders.filter((o) =>
        ['PENDING_PAYMENT', 'PENDING_APPROVAL', 'APPROVED'].includes(o.status),
      ).length,
    );
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );

  const bestTier = useMemo(() => {
    if (tiers.length === 0) return null;
    return tiers[tiers.length - 1];
  }, [tiers]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat = categoryFilter === 'ALL' || p.category === categoryFilter;
      const matchQ =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.basePrice - b.basePrice);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.basePrice - a.basePrice);
    return list;
  }, [products, search, categoryFilter, sortBy]);

  const addToCart = (product: Product) => {
    const qty = Math.max(1, qtyInputs[product.id] ?? 1);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + qty } : i,
        );
      }
      return [...prev, { productId: product.id, quantity: qty }];
    });
    setAddedToast(`Đã thêm ${qty} × "${product.name}" vào giỏ hàng`);
    setTimeout(() => setAddedToast(''), 2500);
  };

  return (
    <Layout cartCount={cart.length}>
      <div className="space-y-5">
        {/* Greeting + 3 Compact Metrics Banner (Figma 33:1691) */}
        <section className="flex flex-col gap-4 rounded-[14px] border border-[#e2e8f0] bg-gradient-to-r from-white to-[#f0f7ff] px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[18px] font-bold leading-[24px] text-[#0f172a]">
              Xin chào, {user?.daiLy?.companyName || user?.fullName}
            </h1>
          </div>

          <div className="flex items-center divide-x divide-[#e2e8f0]">
            <div className="pr-5">
              <div className="text-[12px] font-medium text-[#475569]">Hạn mức khả dụng</div>
              <div className="text-[16px] font-bold text-[#2563eb]">
                {formatVnd(debtInfo.remainingLimit)}
              </div>
            </div>
            <div className="px-5">
              <div className="text-[12px] font-medium text-[#475569]">Dư nợ hiện tại</div>
              <div className="text-[16px] font-semibold text-[#0f172a]">
                {formatVnd(debtInfo.currentDebt)}
              </div>
            </div>
            <div className="pl-5">
              <div className="text-[12px] font-medium text-[#475569]">Đơn đang xử lý</div>
              <div className="text-[16px] font-semibold text-[#0f172a]">
                {processingOrdersCount} đơn
              </div>
            </div>
          </div>
        </section>

        {addedToast && (
          <div className="flex items-center justify-between rounded-[12px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2.5 text-[13px] text-[#166534]">
            <span>{addedToast}</span>
            <Link to="/dealer/cart" className="font-semibold text-[#15803d] underline">
              Xem giỏ hàng →
            </Link>
          </div>
        )}

        {/* Filter Bar: Rounded Search + Category Pills + Sort Dropdown (Figma 33:1713) */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[260px]">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-[#475569]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm sản phẩm, mã SKU..."
              className="h-9 w-full rounded-full border border-[#e2e8f0] bg-white pl-10 pr-4 text-[13px] text-[#0f172a] placeholder:text-[#475569] focus:border-[#2563eb] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`h-9 rounded-full px-3.5 text-[13px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#eff6ff] font-semibold text-[#1d4ed8]'
                      : 'border border-[#e2e8f0] bg-white font-medium text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {cat === 'ALL' ? 'Tất cả' : cat}
                </button>
              );
            })}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 rounded-full border border-[#e2e8f0] bg-white px-4 text-[13px] font-medium text-[#0f172a] focus:border-[#2563eb] focus:outline-none"
          >
            <option value="default">Sắp xếp: Mặc định</option>
            <option value="price_asc">Giá: Thấp đến cao</option>
            <option value="price_desc">Giá: Cao đến thấp</option>
          </select>
        </section>

        {/* 3-Column Product Grid (Figma 33:1737) */}
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((p) => {
            const outOfStock = p.stockAvailable <= 0;
            const lowStock = p.stockAvailable > 0 && p.stockAvailable <= 5;
            const inCart = cart.some((c) => c.productId === p.id);
            const qtyVal = qtyInputs[p.id] ?? 1;
            const bestPrice = bestTier
              ? Math.round(p.basePrice * (1 - bestTier.discountPercent / 100))
              : p.basePrice;

            return (
              <article
                key={p.id}
                className="flex flex-col justify-between gap-3.5 rounded-[14px] border border-[#e2e8f0] bg-white p-4 transition-shadow hover:shadow-sm"
              >
                <div className="space-y-3.5">
                  <div
                    onClick={() => setSelectedProduct(p)}
                    className="group relative flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[10px] bg-[#f8fafc]"
                  >
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-full w-full object-contain p-3 transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <Package className="h-12 w-12 text-slate-300" />
                    )}
                    <span
                      className={`absolute left-2.5 top-2.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        outOfStock
                          ? 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]'
                          : lowStock
                            ? 'border-[#fed7aa] bg-[#ffedd5] text-[#9a3412]'
                            : 'border-[#e2e8f0] bg-white/90 text-[#475569]'
                      }`}
                    >
                      {outOfStock ? 'Hết hàng' : `Sẵn kho: ${p.stockAvailable}`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedProduct(p);
                      }}
                      title="Xem chi tiết sản phẩm"
                      className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e2e8f0] bg-white/90 text-[#475569] shadow-xs transition-colors hover:bg-[#2563eb] hover:text-white cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </div>

                  <div>
                    <h2
                      onClick={() => setSelectedProduct(p)}
                      className="cursor-pointer text-[14px] font-semibold leading-[19px] text-[#0f172a] line-clamp-2 hover:text-[#2563eb]"
                    >
                      {p.name}
                    </h2>
                    <div className="mt-0.5 text-[12px] font-medium text-[#64748b]">
                      SKU: {p.sku} · {p.category}
                    </div>
                  </div>

                  <div>
                    <div className="text-[18px] font-bold text-[#0f172a]">
                      {formatVnd(p.basePrice)}
                    </div>
                    {bestTier && bestTier.discountPercent > 0 && (
                      <div className="mt-1 flex items-center gap-1 text-[12px] font-medium text-[#0369a1]">
                        <Tag className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Giá sỉ bậc: từ {formatVnd(bestPrice)} (khi đơn ≥{bestTier.minQty} sp)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, p.stockAvailable)}
                    disabled={outOfStock}
                    value={qtyVal}
                    onChange={(e) =>
                      setQtyInputs((prev) => ({
                        ...prev,
                        [p.id]: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="h-9 w-16 rounded-[8px] border border-[#e2e8f0] bg-white text-center text-[13px] font-semibold text-[#0f172a] disabled:bg-slate-100"
                  />
                  <button
                    disabled={outOfStock}
                    onClick={() => addToCart(p)}
                    className="h-9 flex-1 rounded-[8px] border border-[#e2e8f0] bg-white text-[13px] font-semibold text-[#2563eb] transition-colors hover:bg-[#2563eb] hover:text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {outOfStock ? 'Hết hàng' : inCart ? 'Thêm tiếp vào giỏ' : 'Thêm vào giỏ'}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {/* Product Detail Popup */}
      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1C30]/50 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[680px] overflow-hidden rounded-[12px] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#EFF4FF] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <h3 className="text-[16px] font-semibold text-[#0B1C30]">Chi tiết sản phẩm</h3>
                <span className="rounded-[4px] bg-white px-2 py-0.5 font-mono text-[12px] font-semibold text-[#2563eb] border border-[#e2e8f0]">
                  {selectedProduct.sku}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#434655] hover:bg-[#DBE1FF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                {selectedProduct.imageUrl ? (
                  <img
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Package className="h-16 w-16 text-slate-300" />
                )}
                <span
                  className={`absolute left-3 top-3 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    selectedProduct.stockAvailable <= 0
                      ? 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]'
                      : selectedProduct.stockAvailable <= 5
                        ? 'border-[#fed7aa] bg-[#ffedd5] text-[#9a3412]'
                        : 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
                  }`}
                >
                  {selectedProduct.stockAvailable <= 0
                    ? 'Hết hàng'
                    : `Sẵn kho: ${selectedProduct.stockAvailable}`}
                </span>
              </div>

              <div className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <span className="inline-block rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563eb]">
                    {selectedProduct.category}
                  </span>
                  <h4 className="text-[18px] font-bold leading-[24px] text-[#0f172a]">
                    {selectedProduct.name}
                  </h4>
                  <div className="text-[22px] font-bold text-[#2563eb]">
                    {formatVnd(selectedProduct.basePrice)}
                  </div>

                  <div className="space-y-1.5 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-3 text-[12px]">
                    <div className="flex justify-between">
                      <span className="text-[#475569]">Tồn kho khả dụng:</span>
                      <span className="font-semibold text-[#0f172a]">
                        {selectedProduct.stockAvailable}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#475569]">Đang giữ chỗ:</span>
                      <span className="font-semibold text-[#0f172a]">
                        {selectedProduct.stockReserved}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#475569]">Tồn kho thực tế:</span>
                      <span className="font-semibold text-[#0f172a]">
                        {selectedProduct.stockReal}
                      </span>
                    </div>
                  </div>

                  {tiers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[12px] font-semibold text-[#0f172a]">
                        Bảng giá sỉ theo bậc số lượng
                      </div>
                      <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0] text-[12px]">
                        {tiers.map((t, idx) => {
                          const tierPrice = Math.round(
                            selectedProduct.basePrice * (1 - t.discountPercent / 100),
                          );
                          return (
                            <div
                              key={t.id}
                              className={`flex items-center justify-between px-3 py-1.5 ${
                                idx % 2 === 1 ? 'bg-[#f8fafc]' : 'bg-white'
                              }`}
                            >
                              <span className="text-[#475569]">
                                {t.minQty}
                                {t.maxQty ? `–${t.maxQty}` : '+'} sp (-{t.discountPercent}%)
                              </span>
                              <span className="font-semibold text-[#0f172a]">
                                {formatVnd(tierPrice)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] bg-[#EFF4FF] px-6 py-3.5">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-[#434655]">Số lượng:</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, selectedProduct.stockAvailable)}
                  disabled={selectedProduct.stockAvailable <= 0}
                  value={qtyInputs[selectedProduct.id] ?? 1}
                  onChange={(e) =>
                    setQtyInputs((prev) => ({
                      ...prev,
                      [selectedProduct.id]: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="h-9 w-20 rounded-[8px] border border-[#e2e8f0] bg-white text-center text-[13px] font-semibold text-[#0f172a] disabled:bg-slate-100"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="h-9 rounded-[8px] border border-[#e2e8f0] bg-white px-4 text-[13px] font-medium text-[#434655] hover:bg-slate-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={selectedProduct.stockAvailable <= 0}
                  onClick={() => {
                    addToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                  className="h-9 rounded-[8px] border border-[#e2e8f0] bg-white px-4 text-[13px] font-semibold text-[#2563eb] transition-colors hover:bg-[#2563eb] hover:text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {selectedProduct.stockAvailable <= 0 ? 'Hết hàng' : 'Thêm vào giỏ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
