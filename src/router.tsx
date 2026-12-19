import { createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedAdminRoute } from './components/layout/ProtectedAdminRoute';
import { PublicLayout } from './components/layout/PublicLayout';
import { AdminAuctionPage } from './pages/admin/AdminAuctionPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminHistoryPage } from './pages/admin/AdminHistoryPage';
import { AdminImportPage } from './pages/admin/AdminImportPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminPlayersPage } from './pages/admin/AdminPlayersPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminSetsPage } from './pages/admin/AdminSetsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminSquadsPage } from './pages/admin/AdminSquadsPage';
import { AdminTeamsPage } from './pages/admin/AdminTeamsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { LiveAuctionPage } from './pages/public/LiveAuctionPage';
import { PlayersCataloguePage } from './pages/public/PlayersCataloguePage';
import { PublicResultsPage } from './pages/public/PublicResultsPage';
import { ScheduleRulesPage } from './pages/public/ScheduleRulesPage';
import { TeamDetailPage } from './pages/public/TeamDetailPage';
import { TeamsPage } from './pages/public/TeamsPage';

export const appRouter = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <LiveAuctionPage /> },
      { path: 'teams', element: <TeamsPage /> },
      { path: 'teams/:teamId', element: <TeamDetailPage /> },
      { path: 'players', element: <PlayersCataloguePage /> },
      { path: 'results', element: <PublicResultsPage /> },
      { path: 'rules', element: <ScheduleRulesPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin/login',
    element: <AdminLoginPage />,
  },
  {
    path: '/admin',
    element: (
      <ProtectedAdminRoute>
        <AdminLayout />
      </ProtectedAdminRoute>
    ),
    children: [
      { index: true, element: <AdminDashboardPage /> },
      { path: 'auction', element: <AdminAuctionPage /> },
      { path: 'players', element: <AdminPlayersPage /> },
      { path: 'sets', element: <AdminSetsPage /> },
      { path: 'teams', element: <AdminTeamsPage /> },
      { path: 'squads', element: <AdminSquadsPage /> },
      { path: 'history', element: <AdminHistoryPage /> },
      { path: 'reports', element: <AdminReportsPage /> },
      { path: 'settings', element: <AdminSettingsPage /> },
      { path: 'import', element: <AdminImportPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
], {
  basename: import.meta.env.BASE_URL,
});
