import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { FirstLoginPasswordPage } from './pages/FirstLoginPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { MaterialsLibraryPage } from './pages/MaterialsLibraryPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { SubjectDetailsPage } from './pages/SubjectDetailsPage';
import { FolderDetailsPage } from './pages/FolderDetailsPage';
import { VideoPlayerPage } from './pages/VideoPlayerPage';
import { PdfViewerPage } from './pages/PdfViewerPage';
import { UploadMaterialPage } from './pages/UploadMaterialPage';
import { DownloadHistoryPage } from './pages/DownloadHistoryPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminAccessPage } from './pages/AdminAccessPage';
import { AdminApprovalsPage } from './pages/AdminApprovalsPage';
import { AdminStoragePage } from './pages/AdminStoragePage';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage';
import { AdminAuditLogsPage } from './pages/AdminAuditLogsPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, isLoading, isAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading MedVault...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/first-login-password" replace />;
  if (requireAdmin && !isAdmin) return <Navigate to="/unauthorized" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { user, isLoading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={!isLoading && user ? <Navigate to="/dashboard" replace /> : <LoginPage />}
      />
      <Route
        path="/first-login-password"
        element={
          !isLoading && !user ? <Navigate to="/login" replace /> : <FirstLoginPasswordPage />
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/materials" element={<MaterialsLibraryPage title="All Study Materials" />} />
        <Route
          path="/videos"
          element={<MaterialsLibraryPage title="Video Library" fixedMediaType="video" />}
        />
        <Route path="/videos/:id" element={<VideoPlayerPage />} />
        <Route
          path="/images"
          element={<MaterialsLibraryPage title="Medical Image Gallery" fixedMediaType="image" />}
        />
        <Route
          path="/documents"
          element={<MaterialsLibraryPage title="PDF Notes & Documents" fixedMediaType="documents" />}
        />
        <Route path="/documents/:id" element={<PdfViewerPage />} />
        <Route
          path="/presentations"
          element={<MaterialsLibraryPage title="Presentations" fixedMediaType="presentation" />}
        />
        <Route
          path="/shared"
          element={<MaterialsLibraryPage title="Shared Materials" sharedOnly />}
        />
        <Route
          path="/my-uploads"
          element={<MaterialsLibraryPage title="My Uploads" myUploadsOnly />}
        />
        <Route path="/subjects" element={<SubjectsPage />} />
        <Route path="/subjects/:id" element={<SubjectDetailsPage />} />
        <Route path="/folders/:id" element={<FolderDetailsPage />} />
        <Route path="/upload" element={<UploadMaterialPage />} />
        <Route path="/downloads" element={<DownloadHistoryPage />} />
        <Route path="/bookmarks" element={<BookmarksPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />

        {/* Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute requireAdmin>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute requireAdmin>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/access"
          element={
            <ProtectedRoute requireAdmin>
              <AdminAccessPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/approvals"
          element={
            <ProtectedRoute requireAdmin>
              <AdminApprovalsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/storage"
          element={
            <ProtectedRoute requireAdmin>
              <AdminStoragePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute requireAdmin>
              <AdminAnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute requireAdmin>
              <AdminAuditLogsPage />
            </ProtectedRoute>
          }
        />

        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
            <Toaster position="top-right" richColors />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
