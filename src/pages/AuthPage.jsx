import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, ShieldCheck, Sparkles, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';

export default function AuthPage() {
  const navigate = useNavigate();
  const { isFirebaseConfigured, loginWithFirebase, registerWithFirebase, enterDemoMode } = useApp();
  const [tab, setTab] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    shopName: '',
    ownerName: '',
    city: 'Bengaluru',
    licenceNumber: '',
    phone: '',
    email: '',
    password: ''
  });

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginWithFirebase(loginForm.email, loginForm.password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await registerWithFirebase(regForm);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = () => {
    enterDemoMode();
    navigate('/');
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="brand-mark">
            <Store size={22} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>SmartStock Connect</div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>AI Retail Inventory & City B2B Network</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <h1 style={{ fontSize: 38, lineHeight: 1.15, letterSpacing: '-0.03em' }}>
            Cut expiry waste. Predict stockouts. Trade across your city.
          </h1>
          <p style={{ opacity: 0.85, fontSize: 15, maxWidth: 460 }}>
            Real-time POS checkout, honest AI demand forecasting, and a verified shop-to-shop
            marketplace with a 7-step transaction lifecycle.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={17} /> Unique Shop IDs & Licence-verified B2B trading
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={17} /> AI discount pricing & Haversine distance matching
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, opacity: 0.7 }}>
          Firebase Project: {isFirebaseConfigured ? 'Configured (.env detected)' : 'Not configured (Demo Mode ready)'}
        </div>
      </div>

      <div className="auth-panel">
        <div className="card auth-card">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/')} style={{ marginBottom: 14 }}>
            <ArrowLeft size={14} /> Back to Dashboard
          </button>

          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Shopkeeper Access</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 18 }}>
            Sign in with Firebase Auth or explore immediately in Demonstration Mode.
          </p>

          <div className="tabs" style={{ width: '100%', marginBottom: 18 }}>
            <button className={`tab-btn ${tab === 'login' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setTab('login')}>
              Sign In
            </button>
            <button className={`tab-btn ${tab === 'register' ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setTab('register')}>
              Register Shop
            </button>
          </div>

          {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-field">
                <label>Shop Email or Licence Number</label>
                <input
                  className="input"
                  type="text"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  placeholder="you@shop.com or KA-BLR-2025-4821"
                />
              </div>
              <div className="form-field">
                <label>Password</label>
                <input
                  className="input"
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  placeholder="••••••••"
                />
              </div>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign In with Firebase'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                <div className="form-field full">
                  <label>Shop Name</label>
                  <input
                    className="input"
                    required
                    value={regForm.shopName}
                    onChange={(e) => setRegForm({ ...regForm, shopName: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Owner Name</label>
                  <input
                    className="input"
                    required
                    value={regForm.ownerName}
                    onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>City</label>
                  <input
                    className="input"
                    required
                    value={regForm.city}
                    onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Shop Licence Number</label>
                  <input
                    className="input"
                    required
                    value={regForm.licenceNumber}
                    onChange={(e) => setRegForm({ ...regForm, licenceNumber: e.target.value })}
                    placeholder="KA-BLR-2026-XXXX"
                  />
                </div>
                <div className="form-field">
                  <label>Phone Number</label>
                  <input
                    className="input"
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    placeholder="+91 98XXXXXXXX"
                  />
                </div>
                <div className="form-field">
                  <label>Email</label>
                  <input
                    className="input"
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Password</label>
                  <input
                    className="input"
                    type="password"
                    required
                    minLength={6}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  />
                </div>
              </div>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? 'Creating shop…' : 'Register & Generate Shop ID'}
              </button>
            </form>
          )}

          <div style={{ margin: '18px 0', borderTop: '1px solid var(--border)' }} />

          <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleDemo}>
            Continue in Demonstration Mode
          </button>
        </div>
      </div>
    </div>
  );
}
