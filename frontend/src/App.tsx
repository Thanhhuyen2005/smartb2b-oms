import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, type UserRole } from '@/contexts/AuthContext';
import { LoginPage } from '@/pages/LoginPage';
import { DealerOrderPage } from '@/pages/dealer/DealerOrderPage';
import { DealerCartPage } from '@/pages/dealer/DealerCartPage';
import { DealerOrdersPage } from '@/pages/dealer/DealerOrdersPage';
import { DealerDebtPage } from '@/pages/dealer/DealerDebtPage';
import { StaffDashboardPage } from '@/pages/staff/StaffDashboardPage';
import { AdminPage } from '@/pages/admin/AdminPage';

function homeForRole(role: UserRole) {
  if (role === 'DEALER') return '/dealer';
  if (role === 'STAFF') return '/staff';
  return '/admin';
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Đang tải...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homeForRole(user.role)} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RootRedirect />} />

          <Route
            path="/dealer"
            element={
              <ProtectedRoute allowedRoles={['DEALER']}>
                <DealerOrderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dealer/cart"
            element={
              <ProtectedRoute allowedRoles={['DEALER']}>
                <DealerCartPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dealer/orders"
            element={
              <ProtectedRoute allowedRoles={['DEALER']}>
                <DealerOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dealer/debt"
            element={
              <ProtectedRoute allowedRoles={['DEALER']}>
                <DealerDebtPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={['STAFF']}>
                <StaffDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
