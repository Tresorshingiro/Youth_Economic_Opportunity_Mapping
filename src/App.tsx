import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './auth';
import TopBar from './components/TopBar';
import LoginPage from './pages/LoginPage';

// The map pages carry @arcgis/core; load them only after sign-in.
const YouthPage = lazy(() => import('./pages/YouthPage'));
const EconomyPage = lazy(() => import('./pages/EconomyPage'));

function Shell() {
  return (
    <RequireAuth>
      <div className="flex min-h-full flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-4 sm:px-4 sm:py-5 lg:px-6">
          <Suspense fallback={<div className="skeleton h-[70vh] w-full" aria-busy="true" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </RequireAuth>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<Shell />}>
        <Route path="/youth" element={<YouthPage />} />
        <Route path="/economy" element={<EconomyPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/youth" replace />} />
    </Routes>
  );
}
