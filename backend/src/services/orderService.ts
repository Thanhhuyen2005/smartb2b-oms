import { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';

export type CancelAction = 'REJECT' | 'CANCEL' | 'AUTO_CANCEL';

/**
 * Tìm phần trăm giảm giá bậc theo tổng số lượng trong đơn (BR-01).
 */
export async function getTierDiscountPercent(
  tx: Prisma.TransactionClient | PrismaClient,
  totalQuantity: number,
): Promise<number> {
  if (totalQuantity <= 0) return 0;
  const tiers = await tx.mocGiaBac.findMany({
    orderBy: { minQty: 'asc' },
  });
  for (const tier of tiers) {
    const withinMin = totalQuantity >= tier.minQty;
    const withinMax = tier.maxQty === null || totalQuantity <= tier.maxQty;
    if (withinMin && withinMax) {
      return tier.discountPercent;
    }
  }
  return 0;
}

/**
 * Hủy đơn hàng trong transaction: hoàn stock_reserved, hoàn công nợ nếu đơn CREDIT đã APPROVED,
 * cập nhật trạng thái CANCELLED và ghi lịch sử duyệt (BR-03, BR-04, BR-05).
 */
export async function cancelOrderInTx(
  tx: Prisma.TransactionClient,
  params: {
    orderId: number;
    actorId: number | null;
    action: CancelAction;
    reason: string | null;
    allowedCurrentStatuses: string[];
  },
) {
  const order = await tx.donHang.findUnique({
    where: { id: params.orderId },
    include: { chiTiet: true },
  });

  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  }
  if (order.status === 'SHIPPED') {
    throw new AppError(400, 'ORDER_ALREADY_SHIPPED', 'Đơn đã giao vận chuyển (SHIPPED), không thể hủy');
  }
  if (!params.allowedCurrentStatuses.includes(order.status)) {
    throw new AppError(
      400,
      'INVALID_ORDER_STATUS',
      `Không thể thực hiện thao tác ở trạng thái ${order.status}`,
    );
  }

  // Hoàn tồn kho đang giữ (stock_reserved)
  for (const item of order.chiTiet) {
    const updated = await tx.$executeRaw`
      UPDATE san_pham
      SET stock_reserved = stock_reserved - ${item.quantity},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ${item.productId} AND stock_reserved >= ${item.quantity}
    `;
    if (updated === 0) {
      throw new AppError(500, 'STOCK_CONSISTENCY_ERROR', 'Lỗi hoàn tồn kho đang giữ');
    }
  }

  // Nếu đơn công nợ đang ở APPROVED, hoàn lại nợ hiện tại (BR-04, BR-05)
  if (order.paymentMethod === 'CREDIT' && order.status === 'APPROVED') {
    await tx.daiLy.update({
      where: { id: order.dealerId },
      data: { currentDebt: { decrement: order.totalAmount } },
    });
  }

  const updatedOrder = await tx.donHang.update({
    where: { id: order.id },
    data: { status: 'CANCELLED' },
  });

  await tx.lichSuDuyet.create({
    data: {
      orderId: order.id,
      actorId: params.actorId,
      action: params.action,
      reason: params.reason,
    },
  });

  return updatedOrder;
}

/**
 * Tác vụ định kỳ tự hủy đơn chuyển khoản quá hạn (FN-10, BR-03).
 */
export async function autoCancelExpiredTransferOrders(prisma: PrismaClient): Promise<number> {
  const config = await prisma.cauHinhHeThong.findUnique({
    where: { settingKey: 'AUTO_CANCEL_HOURS' },
  });
  const hours = config ? Number(config.settingValue) : 24;
  const effectiveHours = Number.isFinite(hours) && hours > 0 ? hours : 24;
  const cutoff = new Date(Date.now() - effectiveHours * 60 * 60 * 1000);

  const expiredOrders = await prisma.donHang.findMany({
    where: {
      paymentMethod: 'TRANSFER',
      status: 'PENDING_PAYMENT',
      createdAt: { lt: cutoff },
    },
    select: { id: true },
  });

  let cancelledCount = 0;
  for (const ord of expiredOrders) {
    try {
      await prisma.$transaction(async (tx) => {
        await cancelOrderInTx(tx, {
          orderId: ord.id,
          actorId: null,
          action: 'AUTO_CANCEL',
          reason: `Tự động hủy do quá hạn thanh toán ${effectiveHours} giờ`,
          allowedCurrentStatuses: ['PENDING_PAYMENT'],
        });
      });
      cancelledCount++;
    } catch (err) {
      console.error(`Auto-cancel failed for order ${ord.id}:`, err);
    }
  }

  return cancelledCount;
}
