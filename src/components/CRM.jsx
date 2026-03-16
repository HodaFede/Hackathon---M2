import { useState } from 'react';
import { scorerFournisseur } from '../services/api.js';

const parseTTC = d => parseFloat(String(d.montantTTC).replace(/[^0-9,.-]/g,'').replace(',','.')) || 0;
const fmtEur = n => { const v=parseFloat(String(n).replace(/[^0-9,.-]/g,'').replace(',','.')); return isNaN(v)?'—':v.toLocaleString('fr-FR',{minimumFractionDigits:2})+' €'; };

const RISK = {
  FAIBLE:     { color:'#22d3a0', bg:'#040e08' },
  ACCEPTABLE: { color:'#38bdf8', bg:'#030a10' },
  MOYEN:      { color:'#fbbf24', bg:'#0d0b04' },
  ÉLEVÉ:      { color:'#f97316', bg:'#0d0704' },
  CRITIQUE:   { color:'#f43f5e', bg:'#0d0408' },
};

function RiskGauge({ score, niveau }) {
  const m = RISK[niveau] || RISK.MOYEN;
  const r=22, cx=28, cy=28, c=2*Math.PI*r, d=score/100*c;
  return (
    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
      <svg width={56} height={56}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1c2838" strokeWidth={5}/>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={m.color} strokeWidth={5}
          strokeDasharray={`${d} ${c-d}`} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`}/>
        <text x={cx} y={cy+1} textAnchor="middle" dominantBaseline="middle"
          fill={m.color} fontSize={11} fontWeight={700} fontFamily="DM Mono,monospace">{score}</text>
      </svg>
      <div>
        <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase' }}>Risque</div>
        <div style={{ fontSize:11, color:m.color, fontWeight:600 }}>{niveau}</div>
      </div>
    </div>
  );
}

export default function CRM({ docs, onNavigate }) {
  const [selected, setSelected] = useState(null);
  const [scoring, setScoring] = useState(false);
  const [scoreErr, setScoreErr] = useState('');
  const [search, setSearch] = useState('');
  const [riskScores, setRiskScores] = useState({});
  const suppMap = {};
  docs.forEach(d => {
    if (!suppMap[d.fournisseur]) suppMap[d.fournisseur] = { nom:d.fournisseur, siren:d.siren, docs:[], anomalie:false, total:0 };
    suppMap[d.fournisseur].docs.push(d);
    if (d.anomalie) suppMap[d.fournisseur].anomalie = true;
    suppMap[d.fournisseur].total += parseTTC(d);
  });
  const all = Object.values(suppMap).sort((a, b) => {
    if (a.anomalie !== b.anomalie) return a.anomalie ? -1 : 1;
    return b.total - a.total;
  });
  const filtered = all.filter(s => !search || s.nom.toLowerCase().includes(search.toLowerCase()) || s.siren?.includes(search));
  const sel = selected ? suppMap[selected] : null;

  const scorer = async () => {
    if (!sel) return;
    setScoring(true); setScoreErr('');
    try {
      const r = await scorerFournisseur(sel, sel.docs);
      setRiskScores(p => ({ ...p, [sel.nom]: r }));
    } catch(e) { setScoreErr(e.message); }
    setScoring(false);
  };

  const risk = sel ? riskScores[sel.nom] : null;

  const exportCSV = () => {
    const csv = ['Fournisseur,SIREN,Docs,Total TTC,Anomalie,Score Risque,Niveau',
      ...all.map(s => `"${s.nom}",${s.siren||''},${s.docs.length},"${fmtEur(s.total)}",${s.anomalie},${riskScores[s.nom]?.score||''},${riskScores[s.nom]?.niveau||''}`)
    ].join('\n');
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='crm_fournisseurs.csv'; a.click();
  };

  return (
    <div>
      <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:14 }}>
        <input className="search-input" placeholder="Rechercher un fournisseur…" value={search} onChange={e=>setSearch(e.target.value)} style={{ flex:1, maxWidth:260 }}/>
        <span style={{ fontSize:9, color:'var(--muted)' }}>{all.length} fournisseur(s) — alimenté automatiquement</span>
        <button className="btn btn-secondary btn-sm" style={{ marginLeft:'auto' }} onClick={exportCSV}>↓ CSV</button>
      </div>

      {all.length === 0 ? (
        <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:'48px 24px', textAlign:'center' }}>
          <div style={{ fontSize:28, opacity:.15, marginBottom:10 }}>⊙</div>
          <div style={{ fontSize:11, color:'var(--dim)', lineHeight:1.8 }}>Aucun fournisseur.<br/>Importez des documents pour alimenter le CRM.</div>
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
<div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {filtered.map(s => {
              const r = riskScores[s.nom];
              const rm = r ? (RISK[r.niveau]||RISK.MOYEN) : null;
              return (
                <div key={s.nom} onClick={() => setSelected(s.nom)}
                  style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:14,
                    background:selected===s.nom?'#0a1822':s.anomalie?'#0c0508':'var(--surf)',
                    border:`1px solid ${selected===s.nom?'#3a5068':s.anomalie?'#f43f5e25':'var(--brd)'}`,
                    padding:12, cursor:'pointer', transition:'all .1s' }}>
                  <div style={{ minWidth:0, flex:1 }}>
                    <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700, fontSize:12, color:'var(--txt)', marginBottom:1 }}>{s.nom}</div>
                    <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:.5 }}>SIREN: {s.siren||'—'} · {s.docs.length} doc(s)</div>
                  </div>
                  <div style={{ fontSize:10, color:'var(--green)', whiteSpace:'nowrap' }}>{fmtEur(s.total)}</div>
                  <div style={{ fontSize:10, color:s.anomalie?'var(--red)':'var(--green)', whiteSpace:'nowrap', minWidth:70, textAlign:'right' }}>
                    {s.anomalie?'Anomalie':'OK'}
                  </div>
                  <div style={{ minWidth:52, textAlign:'right' }}>
                    {rm && <span style={{ fontSize:9, padding:'2px 6px', background:rm.bg, border:`1px solid ${rm.color}30`, color:rm.color, fontWeight:700 }}>{r.score}</span>}
                  </div>
                </div>
              );
            })}
          </div>
{sel && (
            <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
<div style={{ background:'var(--surf)', border:`1px solid ${sel.anomalie?'#f43f5e30':'var(--brd)'}`, padding:16 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:12 }}>
                  <div>
                    <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:800, fontSize:16, color:'var(--txt)' }}>{sel.nom}</div>
                    <div style={{ fontSize:9, color:'var(--muted)', marginTop:2 }}>
                      SIREN : {sel.siren} · {sel.docs.length} document(s) · CA : {fmtEur(sel.total)}
                    </div>
                  </div>
                  <button onClick={() => setSelected(null)} style={{ background:'none', border:'none', color:'var(--dim)', cursor:'pointer', fontSize:14 }}>✕</button>
                </div>
{risk ? (
                  <div style={{ background:RISK[risk.niveau]?.bg||'var(--bg)', border:`1px solid ${RISK[risk.niveau]?.color||'var(--brd)'}20`, padding:12, marginBottom:10 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:10 }}>
                      <RiskGauge score={risk.score} niveau={risk.niveau}/>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:9, color:'var(--dim)', letterSpacing:1.5, textTransform:'uppercase', marginBottom:3 }}>Diligence requise</div>
                        <div style={{ fontSize:12, color:risk.diligence_requise?'var(--red)':'var(--green)', fontWeight:600 }}>
                          {risk.diligence_requise ? 'Audit requis' : 'Niveau standard'}
                        </div>
                      </div>
                      <button className="btn btn-secondary btn-sm" onClick={scorer} disabled={scoring}>
                        {scoring ? <span className="spin">...</span> : '↺ Recalculer'}
                      </button>
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      <div>
                        <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase', marginBottom:5 }}>Facteurs de risque</div>
                        {risk.facteurs?.map((f,i)=>(
                          <div key={i} style={{ display:'flex', justifyContent:'space-between', padding:'3px 0', borderBottom:'1px solid var(--brd)', fontSize:10 }}>
                            <span style={{ color:'var(--muted)' }}>{f.label}</span>
                            <span style={{ color:f.impact<0?'var(--red)':'var(--green)', fontWeight:600 }}>{f.impact>0?'+':''}{f.impact} pts</span>
                          </div>
                        ))}
                      </div>
                      <div>
                        <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase', marginBottom:5 }}>Points positifs</div>
                        {risk.points_positifs?.map((p,i)=>(
                          <div key={i} style={{ fontSize:9, color:'var(--green)', padding:'3px 0', borderBottom:'1px solid var(--brd)' }}>{p}</div>
                        ))}
                        <div style={{ marginTop:8 }}>
                          <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase', marginBottom:4 }}>Recommandations</div>
                          {risk.recommandations?.map((r,i)=>(
                            <div key={i} style={{ fontSize:9, color:'var(--amber)', padding:'2px 0' }}>{r}</div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:10 }}>
                    <div style={{ flex:1, padding:'9px 12px', background:'var(--bg)', border:'1px solid var(--brd)', fontSize:10, color:'var(--dim)' }}>
                      Score de risque non calculé
                    </div>
                    <button className="btn btn-ai" onClick={scorer} disabled={scoring}>
                      {scoring ? <><span className="spin">...</span> Calcul…</> : 'Calculer le risque'}
                    </button>
                  </div>
                )}
                {scoreErr && <div style={{ fontSize:9, color:'var(--red)' }}>{scoreErr}</div>}
              </div>
<div style={{ background:'var(--surf)', border:'1px solid var(--brd)', overflow:'hidden' }}>
                <div style={{ padding:'9px 14px', borderBottom:'1px solid var(--brd)', fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase' }}>
                  Documents ({sel.docs.length})
                </div>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>
                      {['Type','Fichier','TTC','Zone','État'].map(h=>(
                        <th key={h} style={{ padding:'6px 10px', fontSize:8, color:'var(--dim)', letterSpacing:1.5, textTransform:'uppercase', textAlign:'left', borderBottom:'1px solid var(--brd)', background:'var(--bg)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sel.docs.map(d=>(
                      <tr key={d.id} style={{ borderBottom:'1px solid #0d1828', background:d.anomalie?'#0d0408':'transparent' }}>
                        <td style={{ padding:'7px 10px' }}>
                          <span style={{ fontSize:8, padding:'1px 5px', background:'#22d3a015', color:'var(--green)', fontWeight:600 }}>{d.type}</span>
                        </td>
                        <td style={{ padding:'7px 10px', fontSize:10, color:'var(--muted)', maxWidth:140, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.name.substring(0,30)}</td>
                        <td style={{ padding:'7px 10px', fontSize:10, color:'var(--green)' }}>{d.montantTTC}</td>
                        <td style={{ padding:'7px 10px', fontSize:8, color:d.zone==='gold'?'#d97706':d.zone==='silver'?'#94a3b8':'#b45309', textTransform:'uppercase', letterSpacing:1 }}>{d.zone}</td>
                        <td style={{ padding:'7px 10px', fontSize:11, color:d.anomalie?'var(--red)':'var(--green)' }}>{d.anomalie?'Alerte':'OK'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display:'flex', gap:8 }}>
                {sel.anomalie && <button className="btn btn-danger" style={{ flex:1, justifyContent:'center' }} onClick={() => onNavigate('verification')}>Traiter l anomalie</button>}
                <button className="btn btn-secondary" style={{ flex:1, justifyContent:'center' }} onClick={() => onNavigate('docs')}>Voir dans Documents</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
