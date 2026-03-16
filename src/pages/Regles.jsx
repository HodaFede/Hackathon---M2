import { useState } from 'react';

export const MEDALLION_RULES = {
  bronze: {
    label: 'Bronze — Zone brute',
    color: '#b45309',
    bg: '#0d0700',
    desc: 'Données brutes ingérées. Aucune transformation. Tolérance maximale aux erreurs.',
    entree: 'Tout document importé atterrit ici automatiquement.',
    criteres_promotion: [
      { id: 'no_extract_error', label: "Extraction IA sans erreur", desc: 'Le moteur IA a réussi à extraire au moins un champ métier', requis: true },
      { id: 'has_fournisseur',  label: 'Fournisseur identifié',     desc: 'Raison sociale non vide et différente de "—"',             requis: true },
      { id: 'has_date',        label: 'Date présente',              desc: 'Date d\'émission au format JJ/MM/AAAA',                    requis: true },
      { id: 'confiance_min',   label: 'Confiance IA ≥ 60 %',       desc: 'Score de confiance de l\'extraction supérieur à 60 (ignoré si IA non utilisée)', requis: true },
    ]
  },
  silver: {
    label: 'Silver — Zone nettoyée',
    color: '#94a3b8',
    bg: '#0b0c0e',
    desc: 'Données validées et enrichies. SIREN contrôlé, anomalies corrigées.',
    entree: 'Depuis Bronze, si tous les critères ci-dessous sont remplis.',
    criteres_promotion: [
      { id: 'siren_valid',  label: 'SIREN valide (Luhn)',   desc: 'Algorithme de Luhn confirmé sur le numéro SIREN',                                    requis: true },
      { id: 'no_anomalie',  label: 'Aucune anomalie active', desc: 'Pas d\'anomalie signalée ou toutes levées manuellement',                            requis: true },
      { id: 'has_montant',  label: 'Montant TTC présent',   desc: 'Montant TTC extrait et parseable (facultatif pour KBIS/ATTESTATION)',                requis: false },
      { id: 'confiance_75', label: 'Confiance IA ≥ 75 %',  desc: 'Score de confiance supérieur à 75 — ignoré si le document a été saisi manuellement', requis: true },
    ]
  },
  gold: {
    label: 'Gold — Zone curée',
    color: '#d97706',
    bg: '#0d0a00',
    desc: 'Données certifiées, prêtes pour l\'analyse et les tableaux de bord.',
    entree: 'Depuis Silver, validation manuelle obligatoire d\'un opérateur.',
    criteres_promotion: [
      { id: 'validated',  label: 'Validé par un opérateur', desc: 'Un opérateur a explicitement validé le document',                                    requis: true },
      { id: 'complete',   label: 'Dossier complet',         desc: 'Au moins fournisseur + SIREN + date + montant renseignés',                           requis: true },
      { id: 'no_anomalie',label: 'Zéro anomalie',           desc: 'Aucune anomalie de quelque type que ce soit',                                        requis: true },
      { id: 'confiance_90',label:'Confiance IA ≥ 90 %',    desc: 'Score de confiance supérieur à 90 (bonus)',                                          requis: false },
    ]
  }
};

export function evaluerDocument(doc) {
  const confianceVal = +doc.confiance || 0;
  const confianceKnown = doc.confiance !== '—' && doc.confiance !== '' && confianceVal > 0;

  const checks = {
    no_extract_error: confianceVal > 0 && doc.fournisseur !== '—',
    has_fournisseur:  doc.fournisseur && doc.fournisseur !== '—',
    has_date:         doc.date && doc.date !== '—' && doc.date.includes('/'),
    confiance_min:    !confianceKnown || confianceVal >= 60,
    siren_valid: (() => {
      const s = (doc.siren || '').replace(/\s/g,'');
      if (!/^\d{9}$/.test(s)) return false;
      let sum = 0;
      for (let i=0; i<9; i++) { let d=+s[i]; if(i%2===1){d*=2;if(d>9)d-=9;} sum+=d; }
      return sum%10===0;
    })(),
    no_anomalie:   !doc.anomalie,
    has_montant:   doc.montantTTC && doc.montantTTC !== '—',
    confiance_75:  !confianceKnown || confianceVal >= 75,
    validated:     !!doc.validated,
    complete:      ['fournisseur','siren','date','montantTTC'].every(k => doc[k] && doc[k] !== '—'),
    confiance_90:  !confianceKnown || confianceVal >= 90,
  };

  const canSilver = MEDALLION_RULES.silver.criteres_promotion
    .filter(r => r.requis).every(r => checks[r.id]);
  const canGold = MEDALLION_RULES.gold.criteres_promotion
    .filter(r => r.requis).every(r => checks[r.id]);

  const eligibleZone = canGold ? 'gold' : canSilver ? 'silver' : 'bronze';

  return { checks, canSilver, canGold, eligibleZone };
}
export function countEligiblePromotions(docs) {
  return docs.filter(d => {
    const { canSilver, canGold } = evaluerDocument(d);
    return (d.zone === 'bronze' && canSilver) || (d.zone === 'silver' && canGold);
  }).length;
}

export default function Regles({ docs, onPromote, onSave }) {
  const [tab, setTab] = useState('bronze');
  const [autoResult, setAutoResult] = useState(null);
  const [promoting, setPromoting] = useState(false);

  const analyses = docs.map(d => ({ ...d, ...evaluerDocument(d) }));

  const eligibleSilver = analyses.filter(d => d.zone === 'bronze' && d.canSilver);
  const eligibleGold   = analyses.filter(d => d.zone === 'silver' && d.canGold);
  const promoCount = eligibleSilver.length + eligibleGold.length;

  const autoPromoter = async () => {
    setPromoting(true);
    setAutoResult(null);
    const promoted = [];
    for (const d of eligibleSilver) {
      await onPromote(d.id);
      promoted.push({ id: d.id, name: d.name, from: 'bronze', to: 'silver' });
    }

    setAutoResult(promoted);
    setPromoting(false);
  };

  const zones = ['bronze', 'silver', 'gold'];

  return (
    <div>
<div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:'14px 16px', marginBottom:14 }}>
        <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700, fontSize:14, color:'var(--txt)', marginBottom:4 }}>
          Architecture Medallion — Règles de qualification
        </div>
        <div style={{ fontSize:11, color:'var(--muted)', lineHeight:1.7 }}>
          Les documents progressent de <span style={{color:'#b45309',fontWeight:600}}>Bronze</span> / <span style={{color:'#94a3b8',fontWeight:600}}>Silver</span> dès que les critères sont remplis.
          La promotion vers <span style={{color:'#d97706',fontWeight:600}}>Gold</span> requiert une validation manuelle.
        </div>
<div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginTop:12 }}>
<div style={{ padding:'10px 14px', background: eligibleSilver.length>0 ? '#071510' : 'var(--bg)', border:`1px solid ${eligibleSilver.length>0?'#22d3a030':'var(--brd)'}` }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
              <span style={{ fontSize:10, color:'var(--muted)' }}>
                Bronze / Silver <strong style={{color:eligibleSilver.length>0?'var(--green)':'var(--dim)'}}>{eligibleSilver.length}</strong> doc(s) eligibles Bronze/Silver
              </span>
              {eligibleSilver.length > 0 && (
                <button className="btn btn-primary btn-sm" onClick={autoPromoter} disabled={promoting}>
                  {promoting ? <><span className="spin">...</span></> : `↑ Promouvoir tous (${eligibleSilver.length})`}
                </button>
              )}
            </div>
            {eligibleSilver.length === 0 && <div style={{fontSize:9,color:'var(--dim)'}}>Aucun document Bronze ne remplit tous les critères Silver.</div>}
          </div>
<div style={{ padding:'10px 14px', background: eligibleGold.length>0 ? '#0a0800' : 'var(--bg)', border:`1px solid ${eligibleGold.length>0?'#d9770630':'var(--brd)'}` }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
              <span style={{ fontSize:10, color:'var(--muted)' }}>
                Silver / Gold <strong style={{color:eligibleGold.length>0?'#d97706':'var(--dim)'}}>{eligibleGold.length}</strong> doc(s) eligibles Silver/Gold
              </span>
            </div>
            {eligibleGold.length > 0
              ? <div style={{fontSize:9,color:'#d97706'}}>Validation manuelle requise. Cliquez sur Promouvoir pour chaque document dans l'onglet Silver.</div>
              : <div style={{fontSize:9,color:'var(--dim)'}}>Aucun document Silver ne remplit tous les critères Gold.</div>
            }
          </div>
        </div>

        {autoResult?.length > 0 && (
          <div style={{ marginTop:10, padding:'9px 12px', background:'#040e08', border:'1px solid #22d3a025', fontSize:10, color:'var(--green)' }}>
            {autoResult.length} document(s) promus en Silver : {autoResult.map(r => r.name.substring(0,20)).join(', ')}
          </div>
        )}
        {autoResult?.length === 0 && (
          <div style={{ marginTop:10, padding:'9px 12px', background:'var(--bg)', border:'1px solid var(--brd)', fontSize:10, color:'var(--dim)' }}>
            Aucun document à promouvoir automatiquement.
          </div>
        )}
      </div>
<div style={{ display:'flex', gap:0, marginBottom:14, borderBottom:'1px solid var(--brd)' }}>
        {zones.map(z => {
          const meta = MEDALLION_RULES[z];
          const count = docs.filter(d => d.zone === z).length;
          const eligible = analyses.filter(d => d.zone === z && (z==='bronze'?d.canSilver:d.canGold)).length;
          return (
            <div key={z} onClick={() => setTab(z)}
              style={{ padding:'9px 18px', cursor:'pointer', fontSize:10, fontWeight:600, letterSpacing:1, textTransform:'uppercase',
                color: tab===z ? meta.color : 'var(--muted)',
                borderBottom: tab===z ? `2px solid ${meta.color}` : '2px solid transparent',
                marginBottom:-1, transition:'all .1s', position:'relative' }}>
              {meta.label.split(' — ')[0]}
              <span style={{ marginLeft:6, fontSize:8, background:meta.color+'20', color:meta.color, padding:'1px 5px', borderRadius:2 }}>{count}</span>
              {eligible > 0 && z !== 'gold' && (
                <span style={{ marginLeft:4, fontSize:8, background:'#22d3a020', color:'var(--green)', padding:'1px 5px', borderRadius:2 }}>↑{eligible}</span>
              )}
            </div>
          );
        })}
      </div>

      {zones.filter(z => z === tab).map(zone => {
        const meta = MEDALLION_RULES[zone];
        const zoneDocs = analyses.filter(d => d.zone === zone);
        return (
          <div key={zone}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
              <div style={{ background:meta.bg, border:`1px solid ${meta.color}20`, padding:16 }}>
                <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:800, fontSize:18, color:meta.color, marginBottom:4 }}>
                  {meta.label}
                </div>
                <div style={{ fontSize:11, color:'var(--muted)', lineHeight:1.7, marginBottom:10 }}>{meta.desc}</div>
                <div style={{ fontSize:10, color:'var(--dim)', lineHeight:1.7 }}>
                  <strong style={{ color:'var(--muted)' }}>Entrée :</strong> {meta.entree}
                </div>
              </div>
              <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
                <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:12 }}>
                  Critères de promotion
                </div>
                {meta.criteres_promotion.map(r => (
                  <div key={r.id} style={{ display:'flex', gap:8, padding:'6px 0', borderBottom:'1px solid var(--brd)' }}>
                    <div style={{ width:6, height:6, borderRadius:'50%', background:meta.color, marginTop:4, flexShrink:0 }}/>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:10, color:'var(--muted)', fontWeight:600 }}>{r.label}</div>
                      <div style={{ fontSize:9, color:'var(--dim)', marginTop:1 }}>{r.desc}</div>
                    </div>
                    <span style={{ fontSize:8, padding:'1px 5px', borderRadius:2, flexShrink:0, alignSelf:'flex-start', marginTop:1,
                      background:r.requis?'#f43f5e15':'#22d3a015', color:r.requis?'var(--red)':'var(--green)' }}>
                      {r.requis ? 'REQUIS' : 'BONUS'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:8, display:'flex', alignItems:'center', gap:10 }}>
              {zoneDocs.length} document(s) dans cette zone
              <div style={{flex:1,height:1,background:'var(--brd)'}}/>
            </div>

            {zoneDocs.length === 0 ? (
              <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:'32px 20px', textAlign:'center', color:'var(--dim)', fontSize:11 }}>
                Aucun document en zone {zone}
              </div>
            ) : (
              <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', overflow:'hidden' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ padding:'7px 12px', fontSize:8, color:'var(--dim)', letterSpacing:2, textTransform:'uppercase', textAlign:'left', borderBottom:'1px solid var(--brd)', background:'var(--bg)' }}>Document</th>
                      {meta.criteres_promotion.map(r => (
                        <th key={r.id} style={{ padding:'7px 8px', fontSize:8, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase', textAlign:'center', borderBottom:'1px solid var(--brd)', background:'var(--bg)', whiteSpace:'nowrap' }}>
                          {r.label.split(' ')[0]}
                        </th>
                      ))}
                      <th style={{ padding:'7px 12px', fontSize:8, color:'var(--dim)', letterSpacing:2, textTransform:'uppercase', textAlign:'center', borderBottom:'1px solid var(--brd)', background:'var(--bg)' }}>Éligible</th>
                      <th style={{ padding:'7px 12px', background:'var(--bg)', borderBottom:'1px solid var(--brd)' }}/>
                    </tr>
                  </thead>
                  <tbody>
                    {zoneDocs.map(d => {
                      const nextZone = zone === 'bronze' ? 'silver' : 'gold';
                      const canPromote = zone === 'bronze' ? d.canSilver : d.canGold;
                      return (
                        <tr key={d.id} style={{ borderBottom:'1px solid #0d1828', background: canPromote ? '#040e08' : 'transparent' }}>
                          <td style={{ padding:'8px 12px' }}>
                            <div style={{ fontSize:11, color:'var(--muted)' }}>{d.name.substring(0,30)}</div>
                            <div style={{ fontSize:9, color:'var(--dim)' }}>{d.id} · {d.type} · conf. {d.confiance!=='—'?d.confiance+'%':'manuelle'}</div>
                          </td>
                          {meta.criteres_promotion.map(r => (
                            <td key={r.id} style={{ padding:'8px', textAlign:'center' }}>
                              <span style={{ fontSize:12, color:d.checks[r.id]?'var(--green)':'var(--red)' }}>
                                {d.checks[r.id] ? 'OK' : 'NON'}
                              </span>
                            </td>
                          ))}
                          <td style={{ textAlign:'center', padding:8 }}>
                            <span style={{ fontSize:10, fontWeight:600, color:canPromote?'var(--green)':'var(--dim)' }}>
                              {canPromote ? `${nextZone}` : '—'}
                            </span>
                          </td>
                          <td style={{ padding:'8px 12px' }}>
                            {canPromote && zone !== 'gold' && (
                              <button className="btn btn-amber btn-sm" onClick={() => onPromote(d.id)}>
                                ↑ {nextZone}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
