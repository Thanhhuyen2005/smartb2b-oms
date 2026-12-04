import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { configureSqlite } from '../src/lib/prisma.js';
import { autoCancelExpiredTransferOrders } from '../src/services/orderService.js';

const testDbPath = path.resolve(__dirname, '../prisma/test.db');
const testDbUrl = `file:${testDbPath.replace(/\\/g, '/')}`;

let prisma: PrismaClient;
let app: ReturnType<typeof createApp>;

async function loginAs(username: string, password = '123456') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  return agent;
}

beforeAll(async () => {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${testDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  execFileSync(process.execPath, [path.resolve(__dirname, '../node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: 'pipe',
  });

  prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
  await configureSqlite(prisma);
  app = createApp(prisma);

  const passwordHash = await bcrypt.hash('123456', 10);

  await prisma.cauHinhHeThong.create({
    data: {
      settingKey: 'AUTO_CANCEL_HOURS',
      settingValue: '24',
      description: 'Test 24h',
    },
  });

  await prisma.mocGiaBac.createMany({
    data: [
      { minQty: 1, maxQty: 10, discountPercent: 0 },
      { minQty: 11, maxQty: 50, discountPercent: 5 },
      { minQty: 51, maxQty: null, discountPercent: 10 },
    ],
  });

  await prisma.nguoiDung.create({
    data: {
      username: 'admin',
      email: 'admin@test.vn',
      passwordHash,
      fullName: 'Admin',
      role: 'ADMIN',
    },
  });

  await prisma.nguoiDung.create({
    data: {
      username: 'staff',
      passwordHash,
      fullName: 'Staff',
      role: 'STAFF',
    },
  });

  const d1 = await prisma.nguoiDung.create({
    data: { username: 'dealer1', passwordHash, fullName: 'Dealer 1', role: 'DEALER' },
  });
  await prisma.daiLy.create({
    data: {
      userId: d1.id,
      companyName: 'Đại lý 1',
      phone: '0900000001',
      address: 'HN',
      creditLimit: 500_000,
      currentDebt: 0,
    },
  });

  const d2 = await prisma.nguoiDung.create({
    data: { username: 'dealer2', passwordHash, fullName: 'Dealer 2', role: 'DEALER' },
  });
  await prisma.daiLy.create({
    data: {
      userId: d2.id,
      companyName: 'Đại lý 2',
      phone: '0900000002',
      address: 'HCM',
      creditLimit: 500_000,
      currentDebt: 0,
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${testDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
});

describe('SmartB2B OMS Integration Tests', () => {
  it('enforces auth, RBAC, and immediate session block when locked (US-01, FN-13)', async () => {
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const dealerAgent = await loginAs('dealer1');
    const adminRes = await dealerAgent.get('/api/admin/products');
    expect(adminRes.status).toBe(403);

    const adminAgent = await loginAs('admin');
    const usersRes = await adminAgent.get('/api/admin/users?search=dealer2');
    const dealer2Id = usersRes.body.users[0].id;

    const d2Agent = await loginAs('dealer2');
    expect((await d2Agent.get('/api/auth/me')).status).toBe(200);

    // Lock dealer2 -> existing session blocked immediately
    await adminAgent.patch(`/api/admin/users/${dealer2Id}/lock`);
    expect((await d2Agent.get('/api/auth/me')).status).toBe(403);

    // Unlock back for concurrency test
    await adminAgent.patch(`/api/admin/users/${dealer2Id}/lock`);
  });

  it('applies tiered pricing (BR-01) and preserves price snapshot on basePrice change (BR-06)', async () => {
    const adminAgent = await loginAs('admin');
    const pRes = await adminAgent.post('/api/admin/products').send({
      sku: 'TEST-TIER',
      name: 'Sản phẩm test giá bậc',
      category: 'Test',
      basePrice: 10_000,
      stockReal: 100,
    });
    expect(pRes.status).toBe(201);
    const productId = pRes.body.product.id;

    const dealerAgent = await loginAs('dealer1');

    // 11 items -> 5% discount
    const preview11 = await dealerAgent.post('/api/dealer/cart/preview').send({
      items: [{ productId, quantity: 11 }],
      paymentMethod: 'CREDIT',
    });
    expect(preview11.body.discountPercent).toBe(5);
    expect(preview11.body.totalAmount).toBe(11 * 9_500);

    // 51 items -> 10% discount
    const preview51 = await dealerAgent.post('/api/dealer/cart/preview').send({
      items: [{ productId, quantity: 51 }],
      paymentMethod: 'CREDIT',
    });
    expect(preview51.body.discountPercent).toBe(10);
    expect(preview51.body.totalAmount).toBe(51 * 9_000);

    // Checkout 11 items -> 104,500 (within 500,000 limit -> APPROVED)
    const orderRes = await dealerAgent.post('/api/dealer/orders').send({
      items: [{ productId, quantity: 11 }],
      paymentMethod: 'CREDIT',
    });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.order.status).toBe('APPROVED');
    expect(orderRes.body.order.totalAmount).toBe(104_500);

    // Admin changes basePrice -> old order keeps 10,000 basePrice
    await adminAgent.patch(`/api/admin/products/${productId}`).send({ basePrice: 20_000 });
    const oldOrder = await dealerAgent.get(`/api/dealer/orders/${orderRes.body.order.id}`);
    expect(oldOrder.body.order.chiTiet[0].basePrice).toBe(10_000);
    expect(oldOrder.body.order.totalAmount).toBe(104_500);
  });

  it('prevents overselling when two dealers order the last unit concurrently (US-04)', async () => {
    const adminAgent = await loginAs('admin');
    const pRes = await adminAgent.post('/api/admin/products').send({
      sku: 'LAST-ONE',
      name: 'Món cuối cùng',
      category: 'Test',
      basePrice: 100_000,
      stockReal: 1,
    });
    const productId = pRes.body.product.id;

    const [d1, d2] = await Promise.all([loginAs('dealer1'), loginAs('dealer2')]);
    const [r1, r2] = await Promise.all([
      d1.post('/api/dealer/orders').send({ items: [{ productId, quantity: 1 }], paymentMethod: 'TRANSFER' }),
      d2.post('/api/dealer/orders').send({ items: [{ productId, quantity: 1 }], paymentMethod: 'TRANSFER' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const prod = await prisma.sanPham.findUnique({ where: { id: productId } });
    expect(prod!.stockReserved).toBe(1);
    expect(prod!.stockReal).toBe(1);
  });

  it('handles over-limit credit orders, approval, rejection, export slip, shipping, and cancel rules (BR-02..BR-08)', async () => {
    const adminAgent = await loginAs('admin');
    const staffAgent = await loginAs('staff');
    const d1Agent = await loginAs('dealer1');

    const pRes = await adminAgent.post('/api/admin/products').send({
      sku: 'FLOW-SKU',
      name: 'Sản phẩm luồng chuẩn',
      category: 'Test',
      basePrice: 300_000,
      stockReal: 10,
    });
    const productId = pRes.body.product.id;

    // Dealer1 already has 104,500 debt (limit 500,000). Ordering 2 * 300,000 = 600,000 -> exceeds limit -> PENDING_APPROVAL
    const overOrderRes = await d1Agent.post('/api/dealer/orders').send({
      items: [{ productId, quantity: 2 }],
      paymentMethod: 'CREDIT',
    });
    expect(overOrderRes.status).toBe(201);
    expect(overOrderRes.body.order.status).toBe('PENDING_APPROVAL');
    const overOrderId = overOrderRes.body.order.id;

    // Reject without reason -> 400
    const badReject = await staffAgent.post(`/api/staff/orders/${overOrderId}/reject`).send({ reason: '   ' });
    expect(badReject.status).toBe(400);

    // Approve -> APPROVED, debt increases
    const approveRes = await staffAgent.post(`/api/staff/orders/${overOrderId}/approve`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.order.status).toBe('APPROVED');

    // Dealer cannot cancel APPROVED order
    const dealerCancelApproved = await d1Agent.post(`/api/dealer/orders/${overOrderId}/cancel`);
    expect(dealerCancelApproved.status).toBe(400);

    // Admin cannot set stockReal < stockReserved (currently reserved = 2) (BR-07)
    const badStock = await adminAgent.patch(`/api/admin/products/${productId}/stock`).send({ stockReal: 1 });
    expect(badStock.status).toBe(400);

    // Admin cannot delete product in order (BR-08)
    const badDelete = await adminAgent.delete(`/api/admin/products/${productId}`);
    expect(badDelete.status).toBe(400);

    // Cannot ship without export slip (US-09)
    const badShip = await staffAgent.post(`/api/staff/orders/${overOrderId}/ship`);
    expect(badShip.status).toBe(400);

    // Create export slip -> still APPROVED, stock unchanged
    const slipRes = await staffAgent.post(`/api/staff/orders/${overOrderId}/export-slip`);
    expect(slipRes.status).toBe(201);

    // Ship -> SHIPPED, stockReal & stockReserved decremented
    const shipRes = await staffAgent.post(`/api/staff/orders/${overOrderId}/ship`);
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.order.status).toBe('SHIPPED');

    const prodAfterShip = await prisma.sanPham.findUnique({ where: { id: productId } });
    expect(prodAfterShip!.stockReal).toBe(8);
    expect(prodAfterShip!.stockReserved).toBe(0);

    // Cannot cancel SHIPPED order (BR-05)
    const cancelShipped = await staffAgent.post(`/api/staff/orders/${overOrderId}/cancel`).send({ reason: 'Test' });
    expect(cancelShipped.status).toBe(400);
  });

  it('auto-cancels expired TRANSFER orders and restores stock_reserved (BR-03, FN-10)', async () => {
    const adminAgent = await loginAs('admin');
    const d1Agent = await loginAs('dealer1');

    const pRes = await adminAgent.post('/api/admin/products').send({
      sku: 'AUTO-CANCEL-SKU',
      name: 'Sản phẩm test tự hủy',
      category: 'Test',
      basePrice: 50_000,
      stockReal: 5,
    });
    const productId = pRes.body.product.id;

    const orderRes = await d1Agent.post('/api/dealer/orders').send({
      items: [{ productId, quantity: 3 }],
      paymentMethod: 'TRANSFER',
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    // Backdate createdAt by 25 hours
    await prisma.donHang.update({
      where: { id: orderId },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });

    const cancelled = await autoCancelExpiredTransferOrders(prisma);
    expect(cancelled).toBeGreaterThanOrEqual(1);

    const updatedOrder = await prisma.donHang.findUnique({
      where: { id: orderId },
      include: { lichSuDuyet: true },
    });
    expect(updatedOrder!.status).toBe('CANCELLED');
    expect(updatedOrder!.lichSuDuyet[0].action).toBe('AUTO_CANCEL');
    expect(updatedOrder!.lichSuDuyet[0].actorId).toBeNull();

    const prod = await prisma.sanPham.findUnique({ where: { id: productId } });
    expect(prod!.stockReserved).toBe(0);
  });
});
