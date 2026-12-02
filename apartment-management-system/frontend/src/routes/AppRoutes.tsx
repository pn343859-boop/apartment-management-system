import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Pages
import { AdminLoginPage } from '../pages/public/AdminLoginPage';
import { AdminRegisterPage } from '../pages/public/AdminRegisterPage';
import { UserLoginPage } from '../pages/public/UserLoginPage';
import { AcceptInvitationPage } from '../pages/public/AcceptInvitationPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { ResidentDashboardPage } from '../pages/resident/ResidentDashboardPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { SecurityDashboardPage } from '../pages/security/SecurityDashboardPage';

// Protected Route Wrapper
const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: ('ADMIN' | 'RESIDENT' | 'STAFF' | 'SECURITY')[];
}> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/user/login" replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />;
    if (user.role === 'STAFF') return <Navigate to="/staff/dashboard" replace />;
    if (user.role === 'SECURITY') return <Navigate to="/security/dashboard" replace />;
    return <Navigate to="/resident/dashboard" replace />;
  }

  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  const { user, isAuthenticated } = useAuth();

  return (
    <Routes>
      {/* Public Authentication Portals */}
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin/register" element={<AdminRegisterPage />} />
      <Route path="/user/login" element={<UserLoginPage />} />
      <Route path="/accept-invitation" element={<AcceptInvitationPage />} />

      {/* Role Protected Routes */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/resident/dashboard"
        element={
          <ProtectedRoute allowedRoles={['RESIDENT']}>
            <ResidentDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/staff/dashboard"
        element={
          <ProtectedRoute allowedRoles={['STAFF']}>
            <StaffDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/security/dashboard"
        element={
          <ProtectedRoute allowedRoles={['SECURITY']}>
            <SecurityDashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Root Fallback */}
      <Route
        path="*"
        element={
          isAuthenticated ? (
            user?.role === 'ADMIN' ? (
              <Navigate to="/admin/dashboard" replace />
            ) : user?.role === 'STAFF' ? (
              <Navigate to="/staff/dashboard" replace />
            ) : user?.role === 'SECURITY' ? (
              <Navigate to="/security/dashboard" replace />
            ) : (
              <Navigate to="/resident/dashboard" replace />
            )
          ) : (
            <Navigate to="/user/login" replace />
          )
        }
      />
    </Routes>
  );
};
