import { useState, useEffect } from 'react';
import { getHistory } from '../services/api.js';

const ACTION_META = {
  created:          { label:'Créé',           color:'var(--green)',  dot:'#22d3a0' },
  updated:          { label:'Modifié',         color:'var(--amber)',  dot:'#fbbf24' },
  promoted:         { label:'Promu',           color:'var(--blue)',   dot:'#38bdf8' },
  deleted:          { label:'Supprimé',        color:'var(--red)',    dot:'#f43f5e' },
  anomaly_cleared:  { label:'Anomalie levée',  color:'var(--violet)', dot:'#a78bfa' },
};

function formatDetails(details) {
  if (!details || typeof details !== 'object') return null;
  return Object.entries(details)
    .filter(([k]) => !['name'].includes(k))
    .map(([k, v]) => {
      if (v?.before !== undefined) return `${k}: "${v.before}" -> "${v.after}"`;
      return `${k}: ${JSON.stringify(v)}`;
    }).join(' · ');
}

export default function History({ docs }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [filterDoc, setFilterDoc] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await getHistory(filterDoc || undefined);
        setHistory(data);
      } catch {
        setHistory([]);
      }
      setLoading(false);
    })();
  }, [filterDoc]);

  const filtered = history.filter(h => {
    if (!filter) return true;
    return h.username?.includes(filter) || h.doc_id?.includes(filter) || h.action?.includes(filter);
  });

  return (
    <div>
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <input className="search-input" placeholder="Filtrer par utilisateur, doc, action…" value={filter} onChange={e => setFilter(e.target.value)} />
        <select className="filter-select" value={filterDoc} onChange={e => setFilterDoc(e.target.value)}>
          <option value="">Tous les documents</option>
          {docs.map(d => <option key={d.id} value={d.id}>{d.id} — {d.name.substring(0, 30)}</option>)}
        </select>
        <span style={{ fontSize: 9, color: 'var(--muted)' }}>{filtered.length} entrée(s)</span>
      </div>

      {!loading && history.length === 0 && (
        <div style={{ background: 'var(--surf)', border: '1px solid var(--brd)', padding: '32px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: 28, marginBottom: 10, opacity: .2 }}>⏱</div>
          <div style={{ fontSize: 11, color: 'var(--dim)', lineHeight: 1.8 }}>
            Aucun historique disponible.<br/>
            L'historique est enregistré dans Supabase.<br/>
            Configurez <span style={{ color: 'var(--amber)' }}>SUPABASE_URL</span> dans le .env pour activer cette fonctionnalité.
          </div>
        </div>
      )}

      {loading && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 11 }}>
          <span className="spin">...</span> Chargement de l'historique…
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="table-wrap">
          {filtered.map((h, i) => {
            const meta = ACTION_META[h.action] || { label: h.action, color: 'var(--muted)', dot: 'var(--muted)' };
            const details = formatDetails(h.details);
            return (
              <div key={h.id || i} className="hist-item">
                <div className="hist-dot" style={{ background: meta.dot, marginTop: 4 }}/>
                <div className="hist-content">
                  <div className="hist-action">
                    <span style={{ color: meta.color, fontWeight: 600 }}>{meta.label}</span>
                    {h.details?.name && <span style={{ color: 'var(--muted)' }}> — {h.details.name}</span>}
                  </div>
                  <div className="hist-meta">
                    <span style={{ color: 'var(--txt)' }}>{h.username}</span>
                    {' · '}
                    <span style={{ color: 'var(--dim)' }}>{h.doc_id}</span>
                    {' · '}
                    <span style={{ color: 'var(--dim)' }}>{h.created_at ? new Date(h.created_at).toLocaleString('fr-FR') : '—'}</span>
                  </div>
                  {details && <div className="hist-details">{details}</div>}
                </div>
                <span className="chip" style={{ background: meta.dot + '20', color: meta.dot, flexShrink: 0, alignSelf: 'flex-start' }}>
                  {meta.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
