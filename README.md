# SmartB2B OMS — Hệ thống Thương mại điện tử B2B & Quản lý Đơn hàng - Kho vận

Nền tảng quản lý đặt hàng sỉ B2B, kiểm soát tồn kho thời gian thực, đối chiếu hạn mức công nợ đại lý và điều phối xuất kho khép kín cho 3 phân hệ: **Đại lý (`DEALER`)**, **Nhân viên (`STAFF`)** và **Quản trị viên (`ADMIN`)**.

- **Frontend (Vercel):** https://smartb2b-oms.vercel.app
- **Backend API (Render):** https://smartb2b-oms.onrender.com

---

## Tính năng chính

### 1. Xác thực & Phân quyền (`RBAC`)
- Cổng đăng nhập tập trung (`/login`) bằng Email & Mật khẩu, tự động điều hướng theo vai trò (`DEALER` → `/dealer`, `STAFF` → `/staff`, `ADMIN` → `/admin`).
- Hỗ trợ phiên đăng nhập qua HTTP-only Cookie kết hợp `Authorization: Bearer <token>` và kiểm tra trạng thái khóa tài khoản tức thời.

### 2. Phân hệ Đại lý (`DEALER`)
- **Đặt hàng sỉ (`/dealer`):** Tìm kiếm theo tên/SKU, lọc danh mục, sắp xếp giá, popup Chi tiết sản phẩm kèm bảng giá bậc thang, chặn đặt khi hết hàng (`stockAvailable <= 0`).
- **Giỏ hàng & Thanh toán (`/dealer/cart`):** Tự động tính chiết khấu theo bậc tổng số lượng (`1–10 sp: 0%`, `11–50 sp: 5%`, `51+ sp: 10%`), chọn thanh toán **Chuyển khoản (`TRANSFER`)** hoặc **Công nợ (`CREDIT`)** với cơ chế tự duyệt trong hạn mức / chuyển chờ duyệt khi vượt hạn mức.
- **Đơn hàng của tôi (`/dealer/orders`):** Theo dõi trạng thái xử lý, lịch sử duyệt, phiếu xuất kho và hủy đơn chưa duyệt.
- **Công nợ & Hạn mức (`/dealer/debt`):** Biểu đồ tỷ lệ sử dụng hạn mức, thông tin chuyển khoản kèm nút sao chép STK và lịch sử biến động công nợ lũy kế.

### 3. Phân hệ Nhân viên (`STAFF`)
- **Duyệt đơn công nợ (`/staff?tab=approval`):** Đối chiếu hạn mức công nợ, duyệt đơn (`APPROVED`) hoặc từ chối kèm lý do bắt buộc.
- **Xác nhận thanh toán (`/staff?tab=payment`):** Lọc theo đại lý, theo dõi đơn chuyển khoản (cảnh báo sắp hết hạn 24h) và xác nhận đã nhận tiền.
- **Xuất kho & Giao hàng (`/staff?tab=warehouse`):** Lập phiếu xuất kho (`PX-...`) và xác nhận giao hàng (`SHIPPED`), tự động trừ tồn kho thực tế (`stockReal`) và giải phóng tồn giữ (`stockReserved`).
- **Tác vụ tự động (`node-cron`):** Tự động hủy các đơn chuyển khoản quá hạn thanh toán (`AUTO_CANCEL_HOURS`, mặc định 24h) và hoàn trả tồn kho giữ chỗ.

### 4. Phân hệ Quản trị viên (`ADMIN`)
- **Quản lý sản phẩm & Tồn kho (`/admin?tab=products`):** Thêm/sửa/ẩn-hiện/xóa sản phẩm (hỗ trợ URL ảnh hoặc tải ảnh từ máy), cập nhật tồn kho thực tế (`stockReal >= stockReserved`), phân trang 10 sản phẩm/trang.
- **Quản lý tài khoản (`/admin?tab=users`):** Tạo tài khoản bằng Email, chỉnh sửa, khóa/mở khóa trực tiếp trên bảng, xóa tài khoản.
- **Cấu hình hệ thống (`/admin?tab=config`):** Thiết lập thời hạn tự hủy đơn, bảng mốc giá bậc thang và điều chỉnh hạn mức công nợ từng đại lý.

---

## Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, Vite 7, Tailwind CSS v4, React Router v7, Lucide React
- **Backend:** Node.js, Express 4, TypeScript, Prisma ORM, PostgreSQL (Supabase), JWT, `bcryptjs`, `zod`, `node-cron`
- **Kiểm thử:** Vitest, Supertest

---

## Cấu trúc thư mục

```text
Code/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma       # Mô hình CSDL Prisma (PostgreSQL)
│   │   └── seed.ts             # Dữ liệu mẫu (tài khoản, 18 sản phẩm, mốc giá bậc)
│   ├── src/
│   │   ├── lib/                # Prisma client, error handler
│   │   ├── middleware/         # JWT auth & RBAC middleware (kèm cache phiên)
│   │   ├── routes/             # auth, dealer, staff, admin API routes
│   │   ├── services/           # Nghiệp vụ hủy đơn & auto-cancel cron
│   │   ├── app.ts              # Cấu hình Express & CORS
│   │   └── index.ts            # Entrypoint server & cron job
│   └── tests/
│       └── oms.test.ts         # Bộ test tích hợp Vitest + Supertest
├── frontend/
│   ├── public/products/        # Hình ảnh sản phẩm mẫu
│   ├── src/
│   │   ├── components/         # Layout & UI components
│   │   ├── contexts/           # AuthContext
│   │   ├── lib/                # apiFetch, formatters
│   │   └── pages/              # Login, Dealer, Staff, Admin pages
│   └── vercel.json             # Cấu hình SPA rewrite cho Vercel
├── render.yaml                 # Cấu hình tham khảo deploy Backend trên Render
└── package.json                # Script chạy song song Backend & Frontend
```

---

## Tài khoản mẫu (Seed mặc định, mật khẩu: `123456`)

| Vai trò | Email | Ghi chú |
| :--- | :--- | :--- |
| **Admin** | `admin@smartb2b.vn` | Quản trị toàn hệ thống |
| **Nhân viên** | `staff@smartb2b.vn` | Duyệt công nợ, xác nhận CK, xuất kho |
| **Đại lý 1** | `daily1@smartb2b.vn` | Công ty TNHH VPP Minh Anh (Hạn mức: 50.000.000 đ) |
| **Đại lý 2** | `daily2@smartb2b.vn` | Nhà phân phối Hoàng Gia (Hạn mức: 20.000.000 đ) |

---

## Cài đặt & Chạy ở Local

### 1. Cài đặt dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Cấu hình biến môi trường
Tạo file `backend/.env` dựa theo `backend/.env.example`:
```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"
JWT_SECRET="your-secret-key"
PORT=4000
FRONTEND_URL="http://localhost:5173"
```

### 3. Khởi tạo CSDL & dữ liệu mẫu
```bash
npm --prefix backend run prisma:generate
npx --prefix backend prisma db push
npm --prefix backend run seed
```

### 4. Chạy ứng dụng (Development)
```bash
npm run dev
```
- Frontend chạy tại: `http://localhost:5173`
- Backend API chạy tại: `http://localhost:4000`

### 5. Build Production & Kiểm thử
```bash
# Build cả Backend và Frontend
npm run build

# Chạy test tích hợp Backend (Vitest)
npm run test:backend
```

---

## Triển khai (Deployment)

- **Frontend (Vercel):**
  - Root Directory: `frontend`
  - Framework Preset: `Vite`
  - Environment Variable: `VITE_API_URL=https://smartb2b-oms.onrender.com`
- **Backend (Render) + Database (Supabase PostgreSQL):**
  - Root Directory: `backend`
  - Build Command: `npm install && npm run build`
  - Start Command: `npm run start:prod`
  - Environment Variables: `NODE_ENV=production`, `DATABASE_URL` (Session pooler Supabase port `5432`), `JWT_SECRET`, `FRONTEND_URL=https://smartb2b-oms.vercel.app`
