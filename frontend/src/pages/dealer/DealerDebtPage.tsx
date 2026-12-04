import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Info, Landmark, Minus, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDateTime, formatVnd } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { Layout } from '@/components/Layout';

interface DebtResponse {
  creditLimit: number;
  currentDebt: number;
  remainingLimit: number;
  orders: Array<{
    id: number;
    orderCode: string;
    status: string;
    totalAmount: number;
    createdAt: string;
  }>;
}

const BANK_ACCOUNT = '1029 8845 6601';

export function DealerDebtPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DebtResponse | null>(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'APPROVED' | 'SHIPPED'>('ALL');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<DebtResponse>('/api/dealer/debt').then(setData);
  }, []);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(BANK_ACCOUNT.replace(/\s+/g, ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const usedPercent = useMemo(() => {
    if (!data || data.creditLimit <= 0) return 0;
    return Math.min(100, Math.round((data.currentDebt / data.creditLimit) * 100));
  }, [data]);

  // Compute running balance chronologically so each row shows "Dư nợ sau"
  const ledgerRows = useMemo(() => {
    if (!data) return [];
    const chronological = [...data.orders].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    let running = 0;
    const withBalance = chronological.map((ord) => {
      running += ord.totalAmount;
      return {
        ...ord,
        balanceAfter: running,
      };
    });
    return withBalance.reverse();
  }, [data]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgerRows.filter((row) => {
      const matchType = filterType === 'ALL' || row.status === filterType;
      const matchQ = !q || row.orderCode.toLowerCase().includes(q);
      return matchType && matchQ;
    });
  }, [ledgerRows, search, filterType]);

  const dealerCode = user?.daiLy?.id ? `DL-${String(user.daiLy.id).padStart(3, '0')}` : 'DAILY';

  return (
    <Layout>
      <div className="space-y-5">
        {/* Section - Tổng quan công nợ và hạn mức */}
        <section className="flex flex-col gap-4 rounded-[14px] border border-[#E2E8F0] bg-gradient-to-r from-white to-[#F0F7FF] px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[18px] font-bold leading-[24px] text-[#0F172A]">
              Công nợ &amp; Hạn mức
            </h1>
            <p className="mt-1 text-[13px] leading-[18px] text-[#475569]">
              Tổng nợ chỉ tính các đơn công nợ đang ở trạng thái Đã duyệt hoặc Đã giao.
            </p>
          </div>

          {data && (
            <div className="flex flex-wrap items-center divide-x divide-[#E2E8F0]">
              <div className="pr-5">
                <div className="text-[12px] font-medium text-[#475569]">Hạn mức được cấp</div>
                <div className="text-[16px] font-bold leading-[22px] text-[#0F172A]">
                  {formatVnd(data.creditLimit)}
                </div>
              </div>
              <div className="px-5">
                <div className="text-[12px] font-medium text-[#475569]">Dư nợ hiện tại</div>
                <div className="text-[16px] font-bold leading-[22px] text-[#C2410C]">
                  {formatVnd(data.currentDebt)}
                </div>
              </div>
              <div className="pl-5">
                <div className="text-[12px] font-medium text-[#475569]">Hạn mức khả dụng</div>
                <div className="text-[16px] font-bold leading-[22px] text-[#2563EB]">
                  {formatVnd(data.remainingLimit)}
                </div>
              </div>
            </div>
          )}
        </section>

        {data && (
          <>
            {/* Section - Chi tiết hạn mức và đối soát */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left (55% -> 7 cols): Credit Utilization */}
              <div className="flex flex-col justify-between gap-6 rounded-[14px] border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-[16px] font-semibold leading-[22px] text-[#0F172A]">
                      Tỷ lệ sử dụng hạn mức
                    </h2>
                    <p className="mt-0.5 text-[13px] leading-[18px] text-[#475569]">
                      Theo dõi mức độ sử dụng hạn mức tín dụng hiện tại
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#EFF6FF] px-3 py-1 text-[12px] font-semibold text-[#1D4ED8]">
                    Đã dùng {usedPercent}%
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                      style={{ width: `${usedPercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#475569]">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                      <span>Đã sử dụng: {formatVnd(data.currentDebt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#E2E8F0]" />
                      <span>Còn khả dụng: {formatVnd(data.remainingLimit)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 rounded-[10px] bg-[#EFF6FF] px-4 py-3 text-[13px] leading-[18px] text-[#1D4ED8]">
                  <Info className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#1D4ED8]" />
                  <span>
                    Đơn hàng công nợ mới vượt quá hạn mức khả dụng sẽ cần nhân viên phê duyệt thủ
                    công trước khi xuất kho.
                  </span>
                </div>
              </div>

              {/* Right (45% -> 5 cols): Bank Transfer Details */}
              <div className="flex flex-col justify-between gap-4 rounded-[14px] border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold leading-[22px] text-[#0F172A]">
                    Thông tin chuyển khoản thanh toán
                  </h2>
                  <Landmark className="h-5 w-5 text-[#2563EB]" />
                </div>

                <div className="divide-y divide-[rgba(226,232,240,0.6)] text-[13px]">
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#475569]">Ngân hàng</span>
                    <span className="text-right font-semibold text-[#0F172A]">
                      Vietcombank — CN TP.HCM
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#475569]">Số tài khoản</span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#2563EB]">{BANK_ACCOUNT}</span>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        title="Sao chép số tài khoản"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#475569]">Chủ tài khoản</span>
                    <span className="text-right font-semibold text-[#0F172A]">
                      CÔNG TY TNHH SMARTB2B OMS
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#475569]">Nội dung CK</span>
                    <span className="font-semibold text-[#0F172A]">TTCN {dealerCode}</span>
                  </div>
                </div>

                <div className="border-t border-[rgba(226,232,240,0.6)] pt-2 text-[12px] font-medium text-[#475569]">
                  Vui lòng ghi đúng mã đơn hàng hoặc mã đại lý khi chuyển khoản để được đối soát
                  nhanh.
                </div>
              </div>
            </section>

            {/* Section - Lọc lịch sử biến động công nợ */}
            <section className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-[260px]">
                <Search className="absolute left-3.5 top-2.5 h-[18px] w-[18px] text-[#475569]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm mã đơn hàng, chứng từ..."
                  className="h-9 w-full rounded-full border border-[#E2E8F0] bg-white pl-10 pr-4 text-[13px] text-[#0F172A] placeholder:text-[#475569] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: 'Tất cả biến động' },
                  { key: 'APPROVED', label: 'Đơn đã duyệt' },
                  { key: 'SHIPPED', label: 'Đơn đã giao hàng' },
                ].map((pill) => {
                  const active = filterType === pill.key;
                  return (
                    <button
                      key={pill.key}
                      onClick={() => setFilterType(pill.key as typeof filterType)}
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

              <div className="text-[12px] font-medium text-[#475569]">
                Hiển thị {filteredRows.length} giao dịch công nợ
              </div>
            </section>

            {/* Section - Lịch sử biến động công nợ */}
            <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-center text-[13px]">
                  <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase text-[#475569]">
                    <tr className="h-[39px]">
                      <th className="px-4 py-2.5">Ngày</th>
                      <th className="px-4 py-2.5">Mã chứng từ</th>
                      <th className="px-4 py-2.5">Nội dung</th>
                      <th className="px-4 py-2.5">Tăng nợ</th>
                      <th className="px-4 py-2.5">Giảm nợ</th>
                      <th className="px-4 py-2.5">Dư nợ sau</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((ord) => {
                      const isShipped = ord.status === 'SHIPPED';
                      return (
                        <tr
                          key={ord.id}
                          className="h-[54px] border-t border-[rgba(226,232,240,0.6)] bg-white"
                        >
                          <td className="px-4 py-3 text-[13px] text-[#475569] whitespace-nowrap">
                            {formatDateTime(ord.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-mono text-[14px] font-semibold text-[#2563EB] whitespace-nowrap">
                            {ord.orderCode}
                          </td>
                          <td className="px-4 py-3 text-[13px] text-[#0F172A]">
                            Đơn hàng công nợ {ord.orderCode}
                          </td>
                          <td className="px-4 py-3 text-[14px] font-semibold text-[#C2410C] whitespace-nowrap">
                            +{formatVnd(ord.totalAmount)}
                          </td>
                          <td className="px-4 py-3 text-[#475569]">
                            <span className="inline-flex items-center justify-center">
                              <Minus className="h-3.5 w-3.5" />
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[14px] font-semibold text-[#0F172A] whitespace-nowrap">
                            {formatVnd(ord.balanceAfter)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                                isShipped
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-[#FFEDD5] text-[#C2410C]'
                              }`}
                            >
                              {isShipped ? 'Đã giao hàng' : 'Đã duyệt'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-[#475569]">
                          Hiện chưa có giao dịch công nợ nào phù hợp.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  );
}
