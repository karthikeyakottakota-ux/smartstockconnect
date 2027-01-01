import React, { useState } from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  AlertTriangle,
  Store,
  Sparkles,
  ArrowLeftRight,
  Bell,
  Menu,
  X,
  RotateCcw,
  LogIn,
  LogOut,
  CheckCircle2,
  MapPin
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { daysUntil } from '../services/utils.js';

const PAGE_TITLES = {
  '/': 'Dashboard Overview',
  '/inventory': 'Smart Inventory Management',
  '/sales': 'Sales & POS Checkout',
  '/expiry': 'Expiry Alert Center',
  '/marketplace': 'City-Level B2B Marketplace',
  '/predictions': 'AI Demand Predictions',
  '/transactions': 'Transactions & Ratings'
};

export default function Layout({ children }) {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const {
    mode,
    shop,
    inventory,
    orders,
    notifications,
    expiryThresholds,
    markAllNotificationsRead,
    resetDemo,
    logout,
    toasts
  } = useApp();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const expiryCount = inventory.filter((item) => {
    const d = daysUntil(item.expiryDate);
    return d !== null && d <= expiryThresholds.urgent;
  }).length;
  const activeOrders = orders.filter((o) => o.status !== 'rated').length;

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/inventory', label: 'Inventory', icon: Package },
    { to: '/sales', label: 'Sales & POS', icon: ShoppingCart },
    { to: '/expiry', label: 'Expiry Alerts', icon: AlertTriangle, badge: expiryCount || null },
    { to: '/marketplace', label: 'City Marketplace', icon: Store },
    { to: '/predictions', label: 'AI Predictions', icon: Sparkles },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, badge: activeOrders || null }
  ];

  const pageTitle = PAGE_TITLES[location.pathname] || 'SmartStock Connect';

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Store size={20} />
          </div>
          <div>
            <div className="brand-title">SmartStock Connect</div>
            <div className="brand-sub">AI Retail & B2B Network</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {badge ? <span className="nav-badge">{badge}</span> : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="shop-chip">
            <div className="shop-chip-name">{shop.shopName}</div>
            <div className="shop-chip-meta">{shop.shopId}</div>
            <div
              className="shop-chip-meta"
              style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}
            >
              <MapPin size={11} />
              <span>{shop.area ? `${shop.area}, ` : ''}{shop.city}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {mode === 'demo' ? (
              <Link to="/auth" className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
                <LogIn size={13} /> Firebase Sign In
              </Link>
            ) : (
              <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={logout}>
                <LogOut size={13} /> Sign Out
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
            <span className={`badge ${mode === 'firebase' ? 'badge-success' : 'badge-info'}`}>
              {mode === 'firebase' ? 'Live Firebase' : 'Demo Mode'}
            </span>
          </div>

          <div className="topbar-right">
            {mode === 'demo' && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={resetDemo}
                title="Reset sample data"
              >
                <RotateCcw size={13} /> Reset Demo
              </button>
            )}

            <button
              className="btn btn-ghost btn-icon"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 3,
                    right: 3,
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: '#dc2626',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {mode === 'demo' && (
          <div className="mode-banner">
            <span>
              <strong>Demonstration Mode active:</strong> Changes persist locally in your browser.
              Connect your Firebase account anytime for live multi-shop sync.
            </span>
            <Link to="/auth" className="btn btn-primary btn-sm">
              Connect Firebase Auth
            </Link>
          </div>
        )}

        <main className="page-content">{children}</main>
      </div>

      {notifOpen && (
        <div className="notif-panel">
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <strong>Alerts & Matches</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={markAllNotificationsRead}>
                Mark all read
              </button>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setNotifOpen(false)}>
                <X size={15} />
              </button>
            </div>
          </div>
          <div style={{ maxHeight: 340, overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className={`notif-item ${!n.read ? 'unread' : ''}`}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <CheckCircle2
                size={16}
                color={t.type === 'danger' ? '#f87171' : t.type === 'success' ? '#4ade80' : '#38bdf8'}
              />
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
