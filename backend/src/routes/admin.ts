import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { createAuthMiddleware, invalidateAuthCache } from '../middleware/auth.js';

const createProductSchema = z.object({
  sku: z.string().trim().min(1, 'Mã SKU không được trống'),
  name: z.string().trim().min(1, 'Tên sản phẩm không được trống'),
  category: z.string().trim().min(1, 'Nhóm hàng không được trống'),
  basePrice: z.number().int().min(0, 'Giá gốc phải >= 0'),
  imageUrl: z.string().trim().optional().nullable(),
  stockReal: z.number().int().min(0, 'Tồn kho thực tế phải >= 0').default(0),
});

const updateProductSchema = z.object({
  sku: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1).optional(),
  basePrice: z.number().int().min(0).optional(),
  imageUrl: z.string().trim().optional().nullable(),
});

const updateStockSchema = z.object({
  stockReal: z.number().int().min(0, 'Tồn kho thực tế phải >= 0'),
});

const pricingTiersSchema = z.object({
  tiers: z
    .array(
      z.object({
        minQty: z.number().int().min(1),
        maxQty: z.number().int().min(1).nullable(),
        discountPercent: z.number().min(0).max(100),
      }),
    )
    .min(1, 'Phải có ít nhất 1 mốc giá bậc'),
});

const autoCancelSettingSchema = z.object({
  hours: z.number().int().min(1, 'Thời hạn phải ít nhất 1 giờ').max(720),
});

const createUserSchema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập tối thiểu 3 ký tự').optional(),
  email: z.string().trim().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  fullName: z.string().trim().min(1, 'Họ tên không được trống'),
  role: z.enum(['DEALER', 'STAFF', 'ADMIN'], {
    errorMap: () => ({ message: 'Vui lòng chọn vai trò hợp lệ' }),
  }),
  dealerInfo: z
    .object({
      companyName: z.string().trim().min(1, 'Tên công ty đại lý không được trống'),
      phone: z.string().trim().min(1, 'Số điện thoại không được trống'),
      address: z.string().trim().min(1, 'Địa chỉ không được trống'),
      creditLimit: z.number().int().min(0, 'Hạn mức phải >= 0').default(0),
    })
    .optional(),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional().nullable(),
  role: z.enum(['DEALER', 'STAFF', 'ADMIN']).optional(),
  password: z.string().min(6).optional(),
});

const updateCreditLimitSchema = z.object({
  creditLimit: z.number().int().min(0, 'Hạn mức công nợ phải >= 0'),
});

export function createAdminRouter(prisma: PrismaClient) {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(prisma);

  router.use(requireAuth, requireRole('ADMIN'));

  // --- Sản phẩm & Tồn kho (FN-12, BR-06, BR-07, BR-08) ---
  router.get('/products', async (_req, res, next) => {
    try {
      const products = await prisma.sanPham.findMany({
        orderBy: { id: 'asc' },
        include: {
          _count: { select: { chiTietDonHang: true } },
        },
      });
      res.json({
        products: products.map((p) => ({
          ...p,
          stockAvailable: p.stockReal - p.stockReserved,
          hasOrders: p._count.chiTietDonHang > 0,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/products', async (req, res, next) => {
    try {
      const data = createProductSchema.parse(req.body);
      const existing = await prisma.sanPham.findUnique({ where: { sku: data.sku } });
      if (existing) {
        throw new AppError(409, 'DUPLICATE_SKU', `Mã SKU "${data.sku}" đã tồn tại`);
      }
      const product = await prisma.sanPham.create({ data });
      res.status(201).json({ product: { ...product, stockAvailable: product.stockReal } });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/products/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = updateProductSchema.parse(req.body);
      const product = await prisma.sanPham.update({
        where: { id },
        data,
      });
      res.json({
        product: { ...product, stockAvailable: product.stockReal - product.stockReserved },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/products/:id/toggle-hide', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const current = await prisma.sanPham.findUnique({ where: { id } });
      if (!current) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm');
      }
      const product = await prisma.sanPham.update({
        where: { id },
        data: { isHidden: !current.isHidden },
      });
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/products/:id/stock', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { stockReal } = updateStockSchema.parse(req.body);
      const current = await prisma.sanPham.findUnique({ where: { id } });
      if (!current) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm');
      }
      if (stockReal < current.stockReserved) {
        throw new AppError(
          400,
          'STOCK_BELOW_RESERVED',
          `Tồn kho thực tế mới (${stockReal}) không được nhỏ hơn số lượng đang giữ (${current.stockReserved})`,
        );
      }
      const product = await prisma.sanPham.update({
        where: { id },
        data: { stockReal },
      });
      res.json({
        product: { ...product, stockAvailable: product.stockReal - product.stockReserved },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/products/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const orderLines = await prisma.chiTietDonHang.count({ where: { productId: id } });
      if (orderLines > 0) {
        throw new AppError(
          400,
          'PRODUCT_IN_ORDERS',
          'Sản phẩm đã có trong đơn hàng cũ, không thể xóa vĩnh viễn. Vui lòng dùng chức năng Ẩn.',
        );
      }
      await prisma.sanPham.delete({ where: { id } });
      res.json({ message: 'Đã xóa sản phẩm' });
    } catch (err) {
      next(err);
    }
  });

  // --- Cấu hình Giá bậc, Hạn mức, Thời hạn tự hủy (FN-11) ---
  router.get('/pricing-tiers', async (_req, res, next) => {
    try {
      const tiers = await prisma.mocGiaBac.findMany({ orderBy: { minQty: 'asc' } });
      res.json({ tiers });
    } catch (err) {
      next(err);
    }
  });

  router.put('/pricing-tiers', async (req, res, next) => {
    try {
      const { tiers } = pricingTiersSchema.parse(req.body);
      const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);

      if (sorted[0].minQty !== 1) {
        throw new AppError(400, 'INVALID_TIERS', 'Khoảng đầu tiên phải bắt đầu từ số lượng 1');
      }

      for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        const isLast = i === sorted.length - 1;
        if (!isLast && cur.maxQty === null) {
          throw new AppError(400, 'INVALID_TIERS', 'Chỉ khoảng cuối cùng được để trống maxQty');
        }
        if (cur.maxQty !== null && cur.maxQty < cur.minQty) {
          throw new AppError(400, 'INVALID_TIERS', 'maxQty phải lớn hơn hoặc bằng minQty');
        }
        if (i > 0) {
          const prev = sorted[i - 1];
          if (prev.maxQty === null || cur.minQty !== prev.maxQty + 1) {
            throw new AppError(
              400,
              'INVALID_TIERS',
              'Các khoảng số lượng phải liền kề nhau và không chồng lấn',
            );
          }
        }
      }

      const saved = await prisma.$transaction(async (tx) => {
        await tx.mocGiaBac.deleteMany();
        await tx.mocGiaBac.createMany({ data: sorted });
        return tx.mocGiaBac.findMany({ orderBy: { minQty: 'asc' } });
      });

      res.json({ tiers: saved });
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', async (_req, res, next) => {
    try {
      const settings = await prisma.cauHinhHeThong.findMany();
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings/auto-cancel-hours', async (req, res, next) => {
    try {
      const { hours } = autoCancelSettingSchema.parse(req.body);
      const setting = await prisma.cauHinhHeThong.upsert({
        where: { settingKey: 'AUTO_CANCEL_HOURS' },
        update: { settingValue: String(hours) },
        create: {
          settingKey: 'AUTO_CANCEL_HOURS',
          settingValue: String(hours),
          description: 'Thời hạn tự hủy đơn chuyển khoản chưa thanh toán (giờ)',
        },
      });
      res.json({ setting });
    } catch (err) {
      next(err);
    }
  });

  // --- Quản lý Tài khoản & Đại lý (FN-13) ---
  router.get('/users', async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
      const users = await prisma.nguoiDung.findMany({
        where: search
          ? {
              OR: [
                { username: { contains: search } },
                { fullName: { contains: search } },
                { email: { contains: search } },
              ],
            }
          : undefined,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          role: true,
          isLocked: true,
          createdAt: true,
          daiLy: true,
        },
      });
      res.json({ users });
    } catch (err) {
      next(err);
    }
  });

  router.post('/users', async (req, res, next) => {
    try {
      const data = createUserSchema.parse(req.body);
      if (data.role === 'DEALER' && !data.dealerInfo) {
        throw new AppError(400, 'DEALER_INFO_REQUIRED', 'Tài khoản Đại lý cần có thông tin đại lý');
      }

      const passwordHash = await bcrypt.hash(data.password, 10);
      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.nguoiDung.create({
          data: {
            username: data.username || data.email,
            email: data.email,
            passwordHash,
            fullName: data.fullName,
            role: data.role,
          },
        });

        if (data.role === 'DEALER' && data.dealerInfo) {
          await tx.daiLy.create({
            data: {
              userId: created.id,
              companyName: data.dealerInfo.companyName,
              phone: data.dealerInfo.phone,
              address: data.dealerInfo.address,
              creditLimit: data.dealerInfo.creditLimit,
            },
          });
        }

        return tx.nguoiDung.findUnique({
          where: { id: created.id },
          select: {
            id: true,
            username: true,
            email: true,
            fullName: true,
            role: true,
            isLocked: true,
            createdAt: true,
            daiLy: true,
          },
        });
      });

      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = updateUserSchema.parse(req.body);
      const updateData: Record<string, unknown> = {};
      if (data.fullName !== undefined) updateData.fullName = data.fullName;
      if (data.email !== undefined) updateData.email = data.email;
      if (data.role !== undefined) updateData.role = data.role;
      if (data.password !== undefined) {
        updateData.passwordHash = await bcrypt.hash(data.password, 10);
      }

      const user = await prisma.nguoiDung.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          role: true,
          isLocked: true,
          daiLy: true,
        },
      });
      invalidateAuthCache(id);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/:id/lock', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (id === req.user!.id) {
        throw new AppError(400, 'CANNOT_LOCK_SELF', 'Không thể tự khóa tài khoản đang đăng nhập');
      }
      const current = await prisma.nguoiDung.findUnique({ where: { id } });
      if (!current) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản');
      }
      const user = await prisma.nguoiDung.update({
        where: { id },
        data: { isLocked: !current.isLocked },
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          isLocked: true,
        },
      });
      invalidateAuthCache(id);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/users/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (id === req.user!.id) {
        throw new AppError(400, 'CANNOT_DELETE_SELF', 'Không thể tự xóa tài khoản đang đăng nhập');
      }

      const target = await prisma.nguoiDung.findUnique({
        where: { id },
        include: {
          daiLy: { include: { _count: { select: { donHang: true } } } },
          _count: {
            select: { lichSuDuyet: true, phieuXuatTao: true, phieuXuatGiao: true },
          },
        },
      });
      if (!target) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản');
      }

      const hasHistory =
        (target.daiLy?._count.donHang ?? 0) > 0 ||
        target._count.lichSuDuyet > 0 ||
        target._count.phieuXuatTao > 0 ||
        target._count.phieuXuatGiao > 0;

      if (hasHistory) {
        throw new AppError(
          400,
          'USER_HAS_HISTORY',
          'Tài khoản đã phát sinh đơn hàng hoặc lịch sử xử lý, không thể xóa. Vui lòng dùng chức năng Khóa.',
        );
      }

      await prisma.$transaction(async (tx) => {
        if (target.daiLy) {
          await tx.daiLy.delete({ where: { id: target.daiLy.id } });
        }
        await tx.nguoiDung.delete({ where: { id } });
      });

      res.json({ message: 'Đã xóa tài khoản' });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/dealers/:id/credit-limit', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { creditLimit } = updateCreditLimitSchema.parse(req.body);
      const dealer = await prisma.daiLy.update({
        where: { id },
        data: { creditLimit },
      });
      res.json({ dealer });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
