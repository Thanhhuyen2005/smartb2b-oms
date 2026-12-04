import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; variant: 'warning' | 'info' | 'success' | 'neutral' | 'danger' }
> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', variant: 'warning' },
  PENDING_APPROVAL: { label: 'Chờ duyệt công nợ', variant: 'info' },
  APPROVED: { label: 'Đã duyệt / Chờ xuất kho', variant: 'success' },
  SHIPPED: { label: 'Đã giao vận chuyển', variant: 'neutral' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CREDIT: 'Công nợ',
  TRANSFER: 'Chuyển khoản',
};

export const ACTION_LABEL: Record<string, string> = {
  APPROVE: 'Duyệt đơn',
  REJECT: 'Từ chối đơn',
  CANCEL: 'Hủy đơn',
  AUTO_CANCEL: 'Hệ thống tự hủy quá hạn',
  CONFIRM_PAYMENT: 'Xác nhận đã thanh toán',
};
