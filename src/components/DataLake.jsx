const TC = { FACTURE: '#22d3a0', DEVIS: '#fbbf24', ATTESTATION: '#a78bfa', CONTRAT: '#f472b6', KBIS: '#38bdf8', AUTRE: '#64748b' };
const ZC = { bronze: '#b45309', silver: '#94a3b8', gold: '#d97706' };

export default function DataLake({ docs, onPromote }) {
  const anomalies = docs.filter(d => d.anomalie);
  const confMoy = docs.length
    ? (docs.reduce((s, d) => s + (+d.confiance || 90), 0) / docs.length).toFixed(0)
    : '—';

  const zones = [
    {
      n: 'Bronze', c: '#b45309', icon: '', sub: 'Raw Zone',
      desc: 'Documents originaux non transformés. Immutabilité garantie, source de vérité absolue, rétention légale 7 ans.',
      stats: [['Documents', docs.length], ['Format', 'PDF / Images'], ['Rétention', '7 ans'], ['État', 'Brut']],
    },
    {
      n: 'Silver', c: '#94a3b8', icon: '', sub: 'Clean Zone',
      desc: 'Données structurées après extraction IA : classifiées, dédoublonnées, validées. Format JSON normalisé.',
      stats: [['En Silver', docs.filter(d => d.zone === 'silver').length + '/' + docs.length], ['Conf. moy.', confMoy + '%'], ['Format', 'JSON'], ['Schéma', 'v2.0']],
    },
    {
      n: 'Gold', c: '#d97706', icon: '', sub: 'Curated Zone',
      desc: 'Données enrichies et vérifiées, prêtes pour consommation métier. Alimentent CRM et Conformité.',
      stats: [['Validés', docs.filter(d => d.zone === 'gold').length + '/' + docs.length], ['Anomalies', anomalies.length], ['Destinations', 'CRM + Conf.'], ['API', 'REST']],
    },
  ];

  return (
    <div>
      <div className="zones-grid">
        {zones.map(z => (
          <div key={z.n} className="zone-card" style={{ borderTop: `3px solid ${z.c}`, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 12, right: 14, fontSize: 28, opacity: .07 }}>{z.icon}</div>
            <div className="zone-name" style={{ color: z.c }}>{z.n}</div>
            <div className="zone-sub">{z.sub}</div>
            <div className="zone-desc">{z.desc}</div>
            <div style={{ marginTop: 12, borderTop: '1px solid var(--brd)', paddingTop: 10 }}>
              {z.stats.map(([k, v]) => (
                <div key={k} className="zone-stat">
                  <span style={{ color: 'var(--dim)' }}>{k}</span>
                  <span style={{ color: z.c, fontWeight: 600 }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="sh"><div className="sh-title">Gestion des zones</div><div className="sh-line"/></div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>ID</th><th>Document</th><th>Type</th><th>Fournisseur</th><th>Résumé extrait</th><th>Zone</th><th>Action</th></tr>
          </thead>
          <tbody>
            {docs.map(d => (
              <tr key={d.id}>
                <td style={{ fontSize: 9, color: 'var(--dim)' }}>{d.id}</td>
                <td className="truncate" style={{ maxWidth: 120, fontSize: 10 }}>{d.name}</td>
                <td>
                  <span className="chip" style={{ background: (TC[d.type] || '#64748b') + '20', color: TC[d.type] || '#64748b' }}>{d.type}</span>
                </td>
                <td style={{ fontSize: 10 }}>{d.fournisseur}</td>
                <td className="truncate" style={{ fontSize: 9, color: 'var(--muted)', maxWidth: 200 }} title={d.resume}>{d.resume}</td>
                <td>
                  <span className="chip" style={{ background: ZC[d.zone] + '20', color: ZC[d.zone] }}>{d.zone}</span>
                </td>
                <td>
                  {d.zone !== 'gold' ? (
                    <button className="btn btn-amber btn-sm" onClick={() => onPromote(d.id)}>
                      ↑ {d.zone === 'bronze' ? 'Silver' : 'Gold'}
                    </button>
                  ) : (
                    <span style={{ fontSize: 9, color: 'var(--dim)' }}>Gold</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
