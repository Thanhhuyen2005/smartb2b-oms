import { Router } from 'express';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { cancelOrderInTx } from '../services/orderService.js';

const reasonSchema = z.object({
  reason: z.string().trim().min(1, 'Vui lòng nhập lý do'),
});

export function createStaffRouter(prisma: PrismaClient) {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(prisma);

  router.use(requireAuth, requireRole('STAFF'));

  router.get('/orders', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const paymentMethod =
        typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

      const orders = await prisma.donHang.findMany({
        where: {
          ...(status && status !== 'ALL' ? { status } : {}),
          ...(paymentMethod && paymentMethod !== 'ALL' ? { paymentMethod } : {}),
          ...(search
            ? {
                OR: [
                  { orderCode: { contains: search } },
                  { daiLy: { companyName: { contains: search } } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          daiLy: {
            include: {
              nguoiDung: { select: { id: true, fullName: true, username: true } },
            },
          },
          chiTiet: {
            include: { sanPham: { select: { id: true, sku: true, name: true } } },
          },
          phieuXuatKho: {
            include: {
              nguoiLapPhieu: { select: { id: true, fullName: true } },
              nguoiGiaoHang: { select: { id: true, fullName: true } },
            },
          },
          lichSuDuyet: {
            orderBy: { createdAt: 'desc' },
            include: { nguoiDung: { select: { id: true, fullName: true, role: true } } },
          },
        },
      });

      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.donHang.findUnique({
        where: { id: orderId },
        include: {
          daiLy: true,
          chiTiet: { include: { sanPham: true } },
          phieuXuatKho: {
            include: {
              nguoiLapPhieu: { select: { id: true, fullName: true } },
              nguoiGiaoHang: { select: { id: true, fullName: true } },
            },
          },
          lichSuDuyet: {
            orderBy: { createdAt: 'desc' },
            include: { nguoiDung: { select: { id: true, fullName: true, role: true } } },
          },
        },
      });
      if (!order) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/approve', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.$transaction(async (tx) => {
        const current = await tx.donHang.findUnique({ where: { id: orderId } });
        if (!current) {
          throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
        }
        if (current.status !== 'PENDING_APPROVAL') {
          throw new AppError(
            400,
            'INVALID_ORDER_STATUS',
            'Chỉ duyệt được đơn đang ở trạng thái PENDING_APPROVAL',
          );
        }

        if (current.paymentMethod === 'CREDIT') {
          await tx.daiLy.update({
            where: { id: current.dealerId },
            data: { currentDebt: { increment: current.totalAmount } },
          });
        }

        const updated = await tx.donHang.update({
          where: { id: current.id },
          data: { status: 'APPROVED' },
        });

        await tx.lichSuDuyet.create({
          data: {
            orderId: current.id,
            actorId: req.user!.id,
            action: 'APPROVE',
            reason: null,
          },
        });

        return updated;
      });

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/reject', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const { reason } = reasonSchema.parse(req.body);

      const order = await prisma.$transaction((tx) =>
        cancelOrderInTx(tx, {
          orderId,
          actorId: req.user!.id,
          action: 'REJECT',
          reason,
          allowedCurrentStatuses: ['PENDING_APPROVAL'],
        }),
      );

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/confirm-payment', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.$transaction(async (tx) => {
        const current = await tx.donHang.findUnique({ where: { id: orderId } });
        if (!current) {
          throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
        }
        if (current.paymentMethod !== 'TRANSFER' || current.status !== 'PENDING_PAYMENT') {
          throw new AppError(
            400,
            'INVALID_ORDER_STATUS',
            'Chỉ xác nhận thanh toán cho đơn chuyển khoản ở trạng thái PENDING_PAYMENT',
          );
        }

        const updated = await tx.donHang.update({
          where: { id: current.id },
          data: {
            status: 'APPROVED',
            paidAt: new Date(),
          },
        });

        await tx.lichSuDuyet.create({
          data: {
            orderId: current.id,
            actorId: req.user!.id,
            action: 'CONFIRM_PAYMENT',
            reason: 'Đã nhận tiền chuyển khoản',
          },
        });

        return updated;
      });

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/export-slip', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const slip = await prisma.$transaction(async (tx) => {
        const current = await tx.donHang.findUnique({
          where: { id: orderId },
          include: { phieuXuatKho: true },
        });
        if (!current) {
          throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
        }
        if (current.status !== 'APPROVED') {
          throw new AppError(
            400,
            'INVALID_ORDER_STATUS',
            'Chỉ được lập phiếu xuất kho cho đơn ở trạng thái APPROVED',
          );
        }
        if (current.phieuXuatKho) {
          throw new AppError(400, 'SLIP_ALREADY_EXISTS', 'Đơn hàng này đã có phiếu xuất kho');
        }

        const slipCode = `PXK-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        return tx.phieuXuatKho.create({
          data: {
            orderId: current.id,
            slipCode,
            createdBy: req.user!.id,
          },
        });
      });

      res.status(201).json({ phieuXuatKho: slip });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/ship', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.$transaction(async (tx) => {
        const current = await tx.donHang.findUnique({
          where: { id: orderId },
          include: { chiTiet: true, phieuXuatKho: true },
        });
        if (!current) {
          throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
        }
        if (current.status !== 'APPROVED') {
          throw new AppError(
            400,
            'INVALID_ORDER_STATUS',
            'Chỉ được xác nhận giao hàng cho đơn ở trạng thái APPROVED',
          );
        }
        if (!current.phieuXuatKho) {
          throw new AppError(
            400,
            'MISSING_EXPORT_SLIP',
            'Chưa lập phiếu xuất kho, không thể xác nhận giao hàng',
          );
        }

        // Trừ stock_real và stock_reserved trong cùng 1 transaction (US-09)
        for (const item of current.chiTiet) {
          const affected = await tx.$executeRaw`
            UPDATE san_pham
            SET stock_real = stock_real - ${item.quantity},
                stock_reserved = stock_reserved - ${item.quantity},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${item.productId}
              AND stock_real >= ${item.quantity}
              AND stock_reserved >= ${item.quantity}
          `;
          if (affected === 0) {
            throw new AppError(500, 'STOCK_CONSISTENCY_ERROR', 'Tồn kho không đủ để xuất giao hàng');
          }
        }

        await tx.phieuXuatKho.update({
          where: { id: current.phieuXuatKho.id },
          data: {
            shippedBy: req.user!.id,
            shippedAt: new Date(),
          },
        });

        return tx.donHang.update({
          where: { id: current.id },
          data: { status: 'SHIPPED' },
        });
      });

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/cancel', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const { reason } = reasonSchema.parse(req.body);

      const order = await prisma.$transaction((tx) =>
        cancelOrderInTx(tx, {
          orderId,
          actorId: req.user!.id,
          action: 'CANCEL',
          reason,
          allowedCurrentStatuses: ['APPROVED'],
        }),
      );

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
