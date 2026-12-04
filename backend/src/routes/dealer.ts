import { Router } from 'express';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { cancelOrderInTx, getTierDiscountPercent } from '../services/orderService.js';

const cartItemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().positive('Số lượng phải lớn hơn 0'),
});

const previewCartSchema = z.object({
  items: z.array(cartItemSchema),
  paymentMethod: z.enum(['TRANSFER', 'CREDIT']).optional().default('CREDIT'),
});

const createOrderSchema = z.object({
  items: z.array(cartItemSchema).min(1, 'Giỏ hàng không được trống'),
  paymentMethod: z.enum(['TRANSFER', 'CREDIT']),
});

function normalizeCartItems(items: Array<{ productId: number; quantity: number }>) {
  const map = new Map<number, number>();
  for (const item of items) {
    map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(map.entries())
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId - b.productId);
}

export function createDealerRouter(prisma: PrismaClient) {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(prisma);

  router.use(requireAuth, requireRole('DEALER'));

  router.get('/products', async (_req, res, next) => {
    try {
      const [products, tiers] = await Promise.all([
        prisma.sanPham.findMany({
          where: { isHidden: false },
          orderBy: { id: 'asc' },
        }),
        prisma.mocGiaBac.findMany({ orderBy: { minQty: 'asc' } }),
      ]);

      res.json({
        products: products.map((p) => ({
          ...p,
          stockAvailable: p.stockReal - p.stockReserved,
        })),
        tiers,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/cart/preview', async (req, res, next) => {
    try {
      const { items, paymentMethod } = previewCartSchema.parse(req.body);
      const normalized = normalizeCartItems(items);

      const totalQuantity = normalized.reduce((sum, i) => sum + i.quantity, 0);

      if (normalized.length === 0) {
        const dealer = await prisma.daiLy.findUnique({
          where: { id: req.user!.dealerId! },
        });
        if (!dealer) {
          throw new AppError(404, 'DEALER_NOT_FOUND', 'Không tìm thấy hồ sơ đại lý');
        }
        res.json({
          items: [],
          totalQuantity: 0,
          discountPercent: 0,
          subtotalAmount: 0,
          totalAmount: 0,
          willRequireApproval: false,
          hasIssues: false,
          dealer: {
            creditLimit: dealer.creditLimit,
            currentDebt: dealer.currentDebt,
            remainingLimit: Math.max(0, dealer.creditLimit - dealer.currentDebt),
          },
        });
        return;
      }

      const [dealer, products, discountPercent] = await Promise.all([
        prisma.daiLy.findUnique({ where: { id: req.user!.dealerId! } }),
        prisma.sanPham.findMany({
          where: { id: { in: normalized.map((i) => i.productId) } },
        }),
        getTierDiscountPercent(prisma, totalQuantity),
      ]);
      if (!dealer) {
        throw new AppError(404, 'DEALER_NOT_FOUND', 'Không tìm thấy hồ sơ đại lý');
      }
      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotalAmount = 0;
      let hasIssues = false;

      const previewItems = normalized.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          hasIssues = true;
          return {
            productId: item.productId,
            quantity: item.quantity,
            exists: false,
            isHidden: true,
            stockAvailable: 0,
            insufficientStock: true,
            basePrice: 0,
            unitPrice: 0,
            lineTotal: 0,
            name: 'Sản phẩm không tồn tại',
            sku: '',
          };
        }

        const stockAvailable = product.stockReal - product.stockReserved;
        const insufficientStock = item.quantity > stockAvailable;
        if (product.isHidden || insufficientStock) {
          hasIssues = true;
        }

        const unitPrice = Math.round(product.basePrice * (1 - discountPercent / 100));
        const lineTotal = unitPrice * item.quantity;
        subtotalAmount += product.basePrice * item.quantity;

        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          imageUrl: product.imageUrl,
          quantity: item.quantity,
          exists: true,
          isHidden: product.isHidden,
          stockAvailable,
          insufficientStock,
          basePrice: product.basePrice,
          unitPrice,
          lineTotal,
        };
      });

      const totalAmount = previewItems.reduce((sum, i) => sum + i.lineTotal, 0);
      const willRequireApproval =
        paymentMethod === 'CREDIT' && dealer.currentDebt + totalAmount > dealer.creditLimit;

      res.json({
        items: previewItems,
        totalQuantity,
        discountPercent,
        subtotalAmount,
        totalAmount,
        willRequireApproval,
        hasIssues,
        dealer: {
          creditLimit: dealer.creditLimit,
          currentDebt: dealer.currentDebt,
          remainingLimit: Math.max(0, dealer.creditLimit - dealer.currentDebt),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders', async (req, res, next) => {
    try {
      const { items, paymentMethod } = createOrderSchema.parse(req.body);
      const normalized = normalizeCartItems(items);
      const dealerId = req.user!.dealerId;
      if (!dealerId) {
        throw new AppError(403, 'NOT_A_DEALER', 'Tài khoản không gắn hồ sơ đại lý');
      }

      const createdOrder = await prisma.$transaction(async (tx) => {
        const products = await tx.sanPham.findMany({
          where: { id: { in: normalized.map((i) => i.productId) } },
        });
        const productMap = new Map(products.map((p) => [p.id, p]));

        for (const item of normalized) {
          const p = productMap.get(item.productId);
          if (!p) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', `Sản phẩm #${item.productId} không tồn tại`);
          }
          if (p.isHidden) {
            throw new AppError(400, 'PRODUCT_HIDDEN', `Sản phẩm "${p.name}" đã bị ẩn và ngừng bán`);
          }
        }

        // Giữ tồn kho bằng câu lệnh cập nhật có điều kiện để chống bán vượt tồn đồng thời
        for (const item of normalized) {
          const p = productMap.get(item.productId)!;
          const affected = await tx.$executeRaw`
            UPDATE san_pham
            SET stock_reserved = stock_reserved + ${item.quantity},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${item.productId}
              AND is_hidden = ${false}
              AND (stock_real - stock_reserved) >= ${item.quantity}
          `;
          if (affected === 0) {
            throw new AppError(
              409,
              'INSUFFICIENT_STOCK',
              `Sản phẩm "${p.name}" không đủ tồn kho khả dụng`,
            );
          }
        }

        const totalQuantity = normalized.reduce((sum, i) => sum + i.quantity, 0);
        const discountPercent = await getTierDiscountPercent(tx, totalQuantity);

        let subtotalAmount = 0;
        let totalAmount = 0;
        const orderItemsData = normalized.map((item) => {
          const p = productMap.get(item.productId)!;
          const unitPrice = Math.round(p.basePrice * (1 - discountPercent / 100));
          const lineTotal = unitPrice * item.quantity;
          subtotalAmount += p.basePrice * item.quantity;
          totalAmount += lineTotal;
          return {
            productId: p.id,
            quantity: item.quantity,
            basePrice: p.basePrice,
            unitPrice,
            lineTotal,
          };
        });

        const dealer = await tx.daiLy.findUnique({ where: { id: dealerId } });
        if (!dealer) {
          throw new AppError(404, 'DEALER_NOT_FOUND', 'Không tìm thấy hồ sơ đại lý');
        }

        let status = 'PENDING_PAYMENT';
        if (paymentMethod === 'CREDIT') {
          if (dealer.currentDebt + totalAmount <= dealer.creditLimit) {
            status = 'APPROVED';
            await tx.daiLy.update({
              where: { id: dealer.id },
              data: { currentDebt: { increment: totalAmount } },
            });
          } else {
            status = 'PENDING_APPROVAL';
          }
        }

        const orderCode = `DH-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

        return tx.donHang.create({
          data: {
            orderCode,
            dealerId: dealer.id,
            paymentMethod,
            status,
            subtotalAmount,
            discountPercent,
            totalAmount,
            chiTiet: {
              create: orderItemsData,
            },
          },
          include: {
            chiTiet: { include: { sanPham: true } },
            lichSuDuyet: true,
            phieuXuatKho: true,
          },
        });
      });

      res.status(201).json({ order: createdOrder });
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders', async (req, res, next) => {
    try {
      const orders = await prisma.donHang.findMany({
        where: { dealerId: req.user!.dealerId! },
        orderBy: { createdAt: 'desc' },
        include: {
          chiTiet: { include: { sanPham: { select: { id: true, sku: true, name: true } } } },
          lichSuDuyet: {
            orderBy: { createdAt: 'desc' },
            include: { nguoiDung: { select: { id: true, fullName: true, role: true } } },
          },
          phieuXuatKho: true,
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
      const order = await prisma.donHang.findFirst({
        where: { id: orderId, dealerId: req.user!.dealerId! },
        include: {
          chiTiet: { include: { sanPham: true } },
          lichSuDuyet: {
            orderBy: { createdAt: 'desc' },
            include: { nguoiDung: { select: { id: true, fullName: true, role: true } } },
          },
          phieuXuatKho: true,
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

  router.post('/orders/:id/cancel', async (req, res, next) => {
    try {
      const orderId = Number(req.params.id);
      const existing = await prisma.donHang.findFirst({
        where: { id: orderId, dealerId: req.user!.dealerId! },
      });
      if (!existing) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
      }

      const order = await prisma.$transaction((tx) =>
        cancelOrderInTx(tx, {
          orderId,
          actorId: req.user!.id,
          action: 'CANCEL',
          reason: 'Đại lý hủy đơn trước khi duyệt',
          allowedCurrentStatuses: ['PENDING_PAYMENT', 'PENDING_APPROVAL'],
        }),
      );

      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.get('/debt', async (req, res, next) => {
    try {
      const dealerId = req.user!.dealerId!;
      const [dealer, debtOrders] = await Promise.all([
        prisma.daiLy.findUnique({ where: { id: dealerId } }),
        prisma.donHang.findMany({
          where: {
            dealerId,
            paymentMethod: 'CREDIT',
            status: { in: ['APPROVED', 'SHIPPED'] },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            orderCode: true,
            status: true,
            totalAmount: true,
            createdAt: true,
          },
        }),
      ]);
      if (!dealer) {
        throw new AppError(404, 'DEALER_NOT_FOUND', 'Không tìm thấy hồ sơ đại lý');
      }

      res.json({
        creditLimit: dealer.creditLimit,
        currentDebt: dealer.currentDebt,
        remainingLimit: Math.max(0, dealer.creditLimit - dealer.currentDebt),
        orders: debtOrders,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
