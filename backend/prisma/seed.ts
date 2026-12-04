import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('123456', 10);

  await prisma.cauHinhHeThong.upsert({
    where: { settingKey: 'AUTO_CANCEL_HOURS' },
    update: {},
    create: {
      settingKey: 'AUTO_CANCEL_HOURS',
      settingValue: '24',
      description: 'Thời hạn tự hủy đơn chuyển khoản chưa thanh toán (giờ)',
    },
  });

  const existingTiers = await prisma.mocGiaBac.count();
  if (existingTiers === 0) {
    await prisma.mocGiaBac.createMany({
      data: [
        { minQty: 1, maxQty: 10, discountPercent: 0 },
        { minQty: 11, maxQty: 50, discountPercent: 5 },
        { minQty: 51, maxQty: null, discountPercent: 10 },
      ],
    });
  }

  await prisma.nguoiDung.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@smartb2b.vn',
      passwordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: 'ADMIN',
      isLocked: false,
    },
  });

  await prisma.nguoiDung.upsert({
    where: { username: 'staff' },
    update: { fullName: 'Nguyễn Minh Tuấn' },
    create: {
      username: 'staff',
      email: 'staff@smartb2b.vn',
      passwordHash,
      fullName: 'Nguyễn Minh Tuấn',
      role: 'STAFF',
      isLocked: false,
    },
  });

  const dealer1User = await prisma.nguoiDung.upsert({
    where: { username: 'daily1' },
    update: { fullName: 'Trần Thị Lan' },
    create: {
      username: 'daily1',
      email: 'daily1@smartb2b.vn',
      passwordHash,
      fullName: 'Trần Thị Lan',
      role: 'DEALER',
      isLocked: false,
    },
  });

  await prisma.daiLy.upsert({
    where: { userId: dealer1User.id },
    update: {},
    create: {
      userId: dealer1User.id,
      companyName: 'Công ty TNHH Văn phòng phẩm Minh Anh',
      phone: '0901234567',
      address: '123 Nguyễn Văn Cừ, Quận 5, TP.HCM',
      creditLimit: 50_000_000,
      currentDebt: 0,
    },
  });

  const dealer2User = await prisma.nguoiDung.upsert({
    where: { username: 'daily2' },
    update: { fullName: 'Lê Hoàng Nam' },
    create: {
      username: 'daily2',
      email: 'daily2@smartb2b.vn',
      passwordHash,
      fullName: 'Lê Hoàng Nam',
      role: 'DEALER',
      isLocked: false,
    },
  });

  await prisma.daiLy.upsert({
    where: { userId: dealer2User.id },
    update: {},
    create: {
      userId: dealer2User.id,
      companyName: 'Nhà phân phối Hoàng Gia',
      phone: '0918765432',
      address: '45 Lê Lợi, Quận Hải Châu, Đà Nẵng',
      creditLimit: 20_000_000,
      currentDebt: 0,
    },
  });

  const products = [
    {
      sku: 'VPP-A4-01',
      name: 'Giấy in A4 Double A 80gsm (Thùng 5 ram)',
      category: 'Giấy & Sổ sách',
      basePrice: 385_000,
      imageUrl: '/products/VPP-A4-01.jpg',
      stockReal: 200,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-BUT-02',
      name: 'Bút bi Thiên Long TL-027 (Hộp 20 cây)',
      category: 'Bút viết',
      basePrice: 75_000,
      imageUrl: '/products/VPP-BUT-02.jpg',
      stockReal: 500,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'TBVP-MUC-03',
      name: 'Hộp mực in Canon 325 chính hãng',
      category: 'Thiết bị văn phòng',
      basePrice: 1_450_000,
      imageUrl: '/products/TBVP-MUC-03.jpg',
      stockReal: 45,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'TBVP-HUY-04',
      name: 'Máy hủy tài liệu Silicon PS-612C',
      category: 'Thiết bị văn phòng',
      basePrice: 3_200_000,
      imageUrl: '/products/TBVP-HUY-04.jpg',
      stockReal: 15,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'HTD-NUOC-05',
      name: 'Nước lau sàn Sunlight can 3.8kg (Thùng 4 can)',
      category: 'Hàng tiêu dùng',
      basePrice: 420_000,
      imageUrl: '/products/HTD-NUOC-05.jpg',
      stockReal: 120,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'HTD-KHAN-06',
      name: 'Khăn giấy rút Bless You (Thùng 24 gói)',
      category: 'Hàng tiêu dùng',
      basePrice: 310_000,
      imageUrl: '/products/HTD-KHAN-06.jpg',
      stockReal: 80,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-FILE-07',
      name: 'Bìa còng F4 KingJim 7cm (Thùng 20 cái)',
      category: 'Giấy & Sổ sách',
      basePrice: 640_000,
      imageUrl: '/products/VPP-FILE-07.jpg',
      stockReal: 0,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-KEO-08',
      name: 'Băng keo trong 4.8cm (Cây 6 cuộn)',
      category: 'Vật tư đóng gói',
      basePrice: 68_000,
      imageUrl: '/products/VPP-KEO-08.jpg',
      stockReal: 300,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-SO-09',
      name: 'Sổ tay bìa da A5 200 trang (Lốc 10 cuốn)',
      category: 'Giấy & Sổ sách',
      basePrice: 450_000,
      imageUrl: '/products/VPP-SO-09.jpg',
      stockReal: 90,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-GHIM-10',
      name: 'Kẹp bướm sắt 25mm Deli (Hộp 12 cái)',
      category: 'Giấy & Sổ sách',
      basePrice: 32_000,
      imageUrl: '/products/VPP-GHIM-10.jpg',
      stockReal: 350,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-BUTD-11',
      name: 'Bút dạ quang Thiên Long HL-02 (Hộp 10 cây)',
      category: 'Bút viết',
      basePrice: 88_000,
      imageUrl: '/products/VPP-BUTD-11.jpg',
      stockReal: 240,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-BUTL-12',
      name: 'Bút lông bảng trắng Pentel (Hộp 12 cây)',
      category: 'Bút viết',
      basePrice: 195_000,
      imageUrl: '/products/VPP-BUTL-12.jpg',
      stockReal: 180,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'TBVP-MAY-13',
      name: 'Máy tính cầm tay Casio FX-580VN X (Hộp 5 chiếc)',
      category: 'Thiết bị văn phòng',
      basePrice: 3_450_000,
      imageUrl: '/products/TBVP-MAY-13.jpg',
      stockReal: 25,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'TBVP-SCAN-14',
      name: 'Máy quét mã vạch không dây Zebex Z-3152',
      category: 'Thiết bị văn phòng',
      basePrice: 1_850_000,
      imageUrl: '/products/TBVP-SCAN-14.jpg',
      stockReal: 12,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'TBVP-CHUOT-15',
      name: 'Chuột không dây Logitech B175 (Thùng 10 con)',
      category: 'Thiết bị văn phòng',
      basePrice: 1_950_000,
      imageUrl: '/products/TBVP-CHUOT-15.jpg',
      stockReal: 30,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'HTD-NUOCR-16',
      name: 'Nước rửa chén Sunlight chanh 3.6kg (Thùng 4 can)',
      category: 'Hàng tiêu dùng',
      basePrice: 395_000,
      imageUrl: '/products/HTD-NUOCR-16.jpg',
      stockReal: 110,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'HTD-XABONG-17',
      name: 'Nước rửa tay Lifebuoy can 4L (Thùng 4 can)',
      category: 'Hàng tiêu dùng',
      basePrice: 560_000,
      imageUrl: '/products/HTD-XABONG-17.jpg',
      stockReal: 65,
      stockReserved: 0,
      isHidden: false,
    },
    {
      sku: 'VPP-TUI-18',
      name: 'Túi nilon đóng hàng PE 25x35cm (Kiện 10kg)',
      category: 'Vật tư đóng gói',
      basePrice: 480_000,
      imageUrl: '/products/VPP-TUI-18.jpg',
      stockReal: 75,
      stockReserved: 0,
      isHidden: false,
    },
  ];

  for (const p of products) {
    await prisma.sanPham.upsert({
      where: { sku: p.sku },
      update: { imageUrl: p.imageUrl },
      create: p,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
