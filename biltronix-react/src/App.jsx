import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import SalesPage from './pages/SalesPage.jsx';
import CarTipsPage from './pages/CarTipsPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import InspectionPortalPage from './pages/InspectionPortalPage.jsx';
import SeoManager from './components/seo/SeoManager.jsx';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#060d1b] px-6 text-center text-white">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#cfa78a]">Biltronix Automobile</p>
          <h1 className="mt-2 text-2xl font-bold">Something went wrong loading this page</h1>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            Please refresh to reload the workshop portal.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-md bg-[#cfa78a] px-5 py-2.5 text-sm font-semibold text-slate-950"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SeoManager />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/sales" element={<SalesPage />} />
        <Route path="/car-tips" element={<CarTipsPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/inspection-app" element={<InspectionPortalPage />} />
        <Route path="/inspection-app/dashboard" element={<InspectionPortalPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppErrorBoundary>
  );
}
