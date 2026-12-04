import 'dotenv/config';
import cron from 'node-cron';
import { configureSqlite, prisma } from './lib/prisma.js';
import { createApp } from './app.js';
import { autoCancelExpiredTransferOrders } from './services/orderService.js';

async function bootstrap() {
  await configureSqlite(prisma);

  const app = createApp(prisma);
  const port = Number(process.env.PORT || 4000);

  app.listen(port, () => {
    console.log(`SmartB2B OMS API listening on http://localhost:${port}`);
  });

  // Tác vụ định kỳ tự hủy đơn chuyển khoản quá hạn (FN-10, BR-03) — chạy mỗi phút
  cron.schedule('* * * * *', async () => {
    try {
      const count = await autoCancelExpiredTransferOrders(prisma);
      if (count > 0) {
        console.log(`[Cron] Auto-cancelled ${count} expired TRANSFER order(s).`);
      }
    } catch (err) {
      console.error('[Cron] Auto-cancel job error:', err);
    }
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
