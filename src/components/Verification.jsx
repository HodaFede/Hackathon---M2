import { useState } from 'react';
import { verifierCoherence } from '../services/api.js';

export default function Verification({ docs, onSave, onDelete, onLog }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const anomalies = docs.filter(d => d.anomalie);

  const run = async () => {
    if (docs.length < 2) {
      onLog('var(--red)', 'Minimum 2 documents requis pour la vérification croisée');
      return;
    }
    setLoading(true);
    setResult(null);
    onLog('var(--muted)', 'Vérification croisée en cours…');
    try {
      const r = await verifierCoherence(docs);
      setResult(r);
      onLog('var(--green)', `Terminé — score d'intégrité : ${r.scoreIntegrite}%`);
      r.alertes?.forEach(a => onLog(a.gravite === 'critique' ? 'var(--red)' : 'var(--amber)', a.titre));
    } catch (e) {
      onLog('var(--red)', 'Erreur vérification : ' + e.message);
    }
    setLoading(false);
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 18, alignItems: 'center' }}>
        <button className="btn btn-ai" onClick={run} disabled={loading || docs.length < 2}>
          {loading ? <><span className="spin">...</span> Analyse en cours...</> : 'Lancer la vérification croisée'}
        </button>
        <span style={{ fontSize: 10, color: 'var(--muted)' }}>
          Détection automatique d'incohérences entre {docs.length} documents
        </span>
      </div>

      {result && (
        <div className="ai-box" style={{ marginBottom: 18 }}>
          <div className="ai-box-title">Résultats — Score d'intégrité : {result.scoreIntegrite}%</div>
          <div style={{ fontSize: 11, color: 'var(--txt)', marginBottom: 12, lineHeight: 1.7 }}>{result.resume}</div>
          {!result.alertes?.length ? (
            <div style={{ color: 'var(--green)', fontSize: 11 }}>Aucune incoherence detectee entre les documents</div>
          ) : (
            result.alertes.map((a, i) => (
              <div key={i} className={`alert ${a.gravite === 'critique' ? 'alert-err' : 'alert-warn'}`} style={{ marginBottom: 6 }}>
                <div>
                  <div className="alert-title" style={{ color: a.gravite === 'critique' ? 'var(--red)' : 'var(--amber)' }}>{a.titre}</div>
                  <div className="alert-body">
                    {a.detail}<br/>
                    <span style={{ color: 'var(--dim)' }}>{a.action} · Documents : {a.docIds?.join(', ')}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <div className="sh"><div className="sh-title">Anomalies actives</div><div className="sh-line"/></div>

      {anomalies.length === 0 ? (
        <div className="alert alert-ok">
          <div>
            <div className="alert-title" style={{ color: 'var(--green)' }}>Aucune anomalie</div>
            <div className="alert-body">Tous les documents sont cohérents.</div>
          </div>
        </div>
      ) : (
        anomalies.map(d => (
          <div key={d.id} className="alert alert-err" style={{ cursor: 'pointer', marginBottom: 6 }}>
            <div style={{ flex: 1 }}>
              <div className="alert-title" style={{ color: 'var(--red)' }}>{d.fournisseur} — {d.id}</div>
              <div className="alert-body">{d.anomalieMsg}</div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => {
                onSave({ ...d, anomalie: false, anomalieMsg: null, validated: true });
                onLog('var(--green)', `${d.id} — anomalie levée manuellement`);
              }}>Lever</button>
              <button className="btn btn-danger btn-sm" onClick={() => onDelete(d.id)}>✕</button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
