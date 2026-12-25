import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import ProtectedLayout from '@/routes/ProtectedLayout';
import GuestOnlyRoute from '@/routes/GuestOnlyRoute';
import PlaceholderPage from '@/routes/PlaceholderPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage';
import VerifyEmailPage from '@/pages/auth/VerifyEmailPage';
import OverviewPage from '@/pages/OverviewPage';
import NewInvestigationPage from '@/pages/NewInvestigationPage';
import InvestigationResultsPage from '@/pages/InvestigationResultsPage';
import InvestigationDetailPage from '@/pages/InvestigationDetailPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />

          {/* Public authentication screens */}
          <Route element={<GuestOnlyRoute />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
          </Route>
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />

          {/* Authenticated dashboard shell */}
          <Route element={<ProtectedLayout />}>
            <Route path="overview" element={<OverviewPage />} />
            <Route path="investigations/new" element={<NewInvestigationPage />} />
            <Route path="investigations/results/:id" element={<InvestigationResultsPage />} />
            <Route path="investigations/:id" element={<InvestigationDetailPage />} />
            <Route path="investigation-history" element={<PlaceholderPage title="Investigation History" />} />
            <Route path="threat-intelligence" element={<PlaceholderPage title="Threat Intelligence" />} />
            <Route path="community-reports" element={<PlaceholderPage title="Community Reports" />} />
            <Route
              path="community-reports/:id"
              element={<PlaceholderPage title="Community Report Detail" />}
            />
            <Route path="scam-alerts" element={<PlaceholderPage title="Scam Alerts" />} />
            <Route path="notifications" element={<PlaceholderPage title="Notifications" />} />
            <Route path="analytics" element={<PlaceholderPage title="Analytics" />} />
            <Route path="settings" element={<PlaceholderPage title="Settings" />} />
            <Route path="admin/moderation" element={<PlaceholderPage title="Admin Moderation" />} />
          </Route>

          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
