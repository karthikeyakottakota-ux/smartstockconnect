import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import SalesPosPage from './pages/SalesPosPage.jsx';
import ExpiryAlertsPage from './pages/ExpiryAlertsPage.jsx';
import MarketplacePage from './pages/MarketplacePage.jsx';
import PredictionsPage from './pages/PredictionsPage.jsx';
import TransactionsPage from './pages/TransactionsPage.jsx';
import AuthPage from './pages/AuthPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/auth" element={<AuthPage />} />
      <Route
        path="/*"
        element={
          <Layout>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/sales" element={<SalesPosPage />} />
              <Route path="/expiry" element={<ExpiryAlertsPage />} />
              <Route path="/marketplace" element={<MarketplacePage />} />
              <Route path="/predictions" element={<PredictionsPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}
