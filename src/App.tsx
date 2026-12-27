import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import ProtectedLayout from '@/routes/ProtectedLayout';
import GuestOnlyRoute from '@/routes/GuestOnlyRoute';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage';
import VerifyEmailPage from '@/pages/auth/VerifyEmailPage';
import OverviewPage from '@/pages/OverviewPage';
import NewInvestigationPage from '@/pages/NewInvestigationPage';
import InvestigationResultsPage from '@/pages/InvestigationResultsPage';
import InvestigationDetailPage from '@/pages/InvestigationDetailPage';
import ThreatIntelligencePage from '@/pages/ThreatIntelligencePage';
import CommunityReportsPage from '@/pages/CommunityReportsPage';
import CommunityReportDetailPage from '@/pages/CommunityReportDetailPage';
import AdminModerationPage from '@/pages/AdminModerationPage';
import ScamAlertsPage from '@/pages/ScamAlertsPage';
import InvestigationHistoryPage from '@/pages/InvestigationHistoryPage';
import NotificationsPage from '@/pages/NotificationsPage';
import AnalyticsPage from '@/pages/AnalyticsPage';
import SettingsPage from '@/pages/SettingsPage';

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
            <Route path="investigation-history" element={<InvestigationHistoryPage />} />
            <Route path="threat-intelligence" element={<ThreatIntelligencePage />} />
            <Route path="community-reports" element={<CommunityReportsPage />} />
            <Route path="community-reports/:id" element={<CommunityReportDetailPage />} />
            <Route path="scam-alerts" element={<ScamAlertsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="admin/moderation" element={<AdminModerationPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
