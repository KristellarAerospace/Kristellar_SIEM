import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Shield } from 'lucide-react';
// css file lives in ../css/Login.css relative to this pages folder
import '../css/Login.css';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // simple fetch to auth endpoint; adjust URL as needed
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!resp.ok) {
        // backend should return 401/400 for bad creds
        throw new Error('Invalid operator ID or passkey');
      }

      const data = await resp.json();
      // store token securely; for demo we use localStorage
      if (data.token) {
        localStorage.setItem('authToken', data.token);
      }

      // TODO: initialize socket.io client here using returned token

      navigate('/dashboard');
    } catch (err) {
      console.error('Login error', err);
      setError(err.message || 'Unable to authenticate');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        
        <div className="login-header">
          <div className="shield-icon-wrapper">
            <Shield className="shield-icon" size={40} />
          </div>
          <h1>Kristellar SOC</h1>
          <p>System Authentication</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="input-group">
            <label htmlFor="username">Operator ID</label>
            <div className="input-wrapper">
              <User className="input-icon" size={20} />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="password">Passkey</label>
            <div className="input-wrapper">
              <Lock className="input-icon" size={20} />
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <div className="remember-me">
              <input type="checkbox" id="remember" />
              <label htmlFor="remember">Remember session</label>
            </div>
            <a href="#" className="forgot-password">Forgot passkey?</a>
          </div>

          {error && <div className="login-error" role="alert">{error}</div>}

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? 'Signing in…' : 'Initialize Access'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;