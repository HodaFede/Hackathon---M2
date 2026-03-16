import { useState } from 'react';
import { login, setToken } from '../services/api.js';

export function Login({ onLogin }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!u.trim() || !p.trim()) { setErr('Remplissez tous les champs'); return; }
    setLoading(true); setErr('');
    try {
      const data = await login(u.trim(), p);
      setToken(data.token);
      onLogin(data);
    } catch (er) { setErr(er.message); }
    setLoading(false);
  };

  return (
    <div className="login-wrap">
      <div className="login-box">
        <div style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: 22, color: 'var(--green)', lineHeight: 1.2, marginBottom: 3 }}>DocFlow<br/>Platform</div>
        <div style={{ fontSize: 8, color: 'var(--muted)', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 24 }}> Hackathon 2026</div>
        {err && <div className="login-error">Erreur : {err}</div>}
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div className="form-field">
            <label className="form-label">Identifiant</label>
            <input className="form-input" type="text" value={u} onChange={e => setU(e.target.value)} placeholder="admin" autoFocus autoComplete="username" />
          </div>
          <div className="form-field">
            <label className="form-label">Mot de passe</label>
            <input className="form-input" type="password" value={p} onChange={e => setP(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading} style={{ marginTop: 6, padding: '9px 14px' }}>
            {loading ? <><span className="spin">...</span> Connexion...</> : 'Connexion'}
          </button>
        </form>
        <div style={{ marginTop: 16, padding: '9px 11px', background: '#030609', border: '1px solid var(--brd)', fontSize: 9, color: 'var(--dim)', lineHeight: 1.8 }}>
          Par défaut : <span style={{ color: 'var(--txt)' }}>admin / docflow2024</span><br/>
          Configuration possible dans <span style={{ color: 'var(--amber)' }}>.env</span> ou via la gestion des utilisateurs
        </div>
      </div>
    </div>
  );
}

export function GdprBanner() {
  const [visible, setVisible] = useState(() => !localStorage.getItem('df_gdpr'));
  if (!visible) return null;
  const accept = () => { localStorage.setItem('df_gdpr', '1'); setVisible(false); };
  return (
    <div className="gdpr-banner">
      <div className="gdpr-text">
        <strong style={{ color: 'var(--txt)' }}>Information RGPD</strong> — Cette plateforme envoie le contenu de vos documents à l'API Groq pour extraction automatique. Assurez-vous d'avoir une base légale avant de traiter des données personnelles de tiers.{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" style={{ color: 'var(--blue)' }}>Politique Google</a>
      </div>
      <button className="btn btn-primary btn-sm" onClick={accept}>Accepter</button>
    </div>
  );
}
