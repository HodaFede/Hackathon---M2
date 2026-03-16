import { useState, useEffect } from 'react';
import { genererConformite } from '../services/api.js';

function buildChecks(docs, suppliers) {
  return [
    { l:'Attestation URSSAF présente',    ok:docs.some(d=>d.type==='ATTESTATION'),  d:docs.filter(d=>d.type==='ATTESTATION').length+' doc(s)',    detail:'Obligatoire pour tout prestataire > 5 000 € HT (L.243-15 CSS)' },
    { l:'Kbis / Extrait RCS présent',     ok:docs.some(d=>d.type==='KBIS'),         d:docs.some(d=>d.type==='KBIS')?'Présent':'Manquant',          detail:'Requis pour vérifier l\'existence légale du fournisseur' },
    { l:'Cohérence SIRET / SIREN',        ok:docs.filter(d=>d.anomalie).length===0, d:docs.filter(d=>d.anomalie).length===0?'OK':docs.filter(d=>d.anomalie).length+' anomalie(s)', detail:'Incohérence SIRET = risque fraude documentaire' },
    { l:'Documents sans anomalie',        ok:docs.every(d=>!d.anomalie),            d:`${docs.filter(d=>!d.anomalie).length}/${docs.length} propres`, detail:'Chaque anomalie non levée est un risque réglementaire' },
    { l:'Zone Gold ou Silver alimentée',  ok:docs.some(d=>d.zone==='gold'||d.zone==='silver'), d:docs.filter(d=>d.zone==='gold'||d.zone==='silver').length+' doc(s)', detail:'Données qualifiées disponibles pour audit' },
    { l:'Base fournisseurs à jour',       ok:(suppliers||[]).length>0,               d:(suppliers||[]).length+' fournisseur(s)',                     detail:'CRM fournisseurs actif et alimenté' },
    { l:'Documents contractuels présents',ok:docs.some(d=>['DEVIS','CONTRAT'].includes(d.type)), d:docs.filter(d=>['DEVIS','CONTRAT'].includes(d.type)).length+' doc(s)', detail:'Devis ou contrat requis pour engagement de dépense' },
    { l:'IBAN domicilié en France',       ok:docs.every(d=>!d.iban||d.iban==='—'||d.iban.replace(/\s/g,'').startsWith('FR')), d:'—', detail:'IBAN étranger = risque fraude au virement' },
  ];
}

function localReport(checks, docs, suppliers) {
  const ok=checks.filter(c=>c.ok).length;
  const score=Math.round(ok/checks.length*100);
  const niveau=score>=90?'Excellent':score>=75?'Satisfaisant':score>=50?'Insuffisant':'Critique';
  const ko=checks.filter(c=>!c.ok);
  const anoms=docs.filter(d=>d.anomalie);
  return {
    score, niveau,
    resumeExecutif:`Analyse de ${docs.length} document(s) et ${(suppliers||[]).length} fournisseur(s). `+
      (ko.length===0?'Tous les checks réglementaires sont satisfaits.':`${ko.length} point(s) non conformes : ${ko.map(c=>c.l).join(', ')}.`)+
      (anoms.length>0?` ${anoms.length} anomalie(s) active(s) a traiter en priorite.`:''),
    pointsForts:checks.filter(c=>c.ok).map(c=>c.l),
    lacunes:ko.map(c=>`${c.l} — ${c.detail}`),
    actions:ko.map(c=>({
      priorite:c.l.includes('SIRET')||c.l.includes('anomalie')||c.l.includes('IBAN')?'haute':'moyenne',
      action:`Régulariser : ${c.l}`,
      deadline:c.l.includes('URSSAF')||c.l.includes('Kbis')?'Sous 7 jours':'Sous 30 jours',
    })),
    alerteFraude:anoms.length>0,
    detailFraude:anoms.length>0?anoms.map(d=>`${d.fournisseur}: ${d.anomalieMsg||'anomalie'}`).join(' | '):'',
    source:'local',
  };
}

export default function Conformite({ docs, suppliers }) {
  const [loading, setLoading]   = useState(false);
  const [result, setResult]     = useState(null);
  const [errMsg, setErrMsg]     = useState('');
  const [mode, setMode]         = useState('');
  const [expanded, setExpanded] = useState(null);

  const checks = buildChecks(docs, suppliers||[]);
  const score  = Math.round(checks.filter(c=>c.ok).length/checks.length*100);
  const scoreColor = score>=75?'var(--green)':score>=50?'var(--amber)':'var(--red)';
  useEffect(() => {
    const r = localReport(buildChecks(docs, suppliers||[]), docs, suppliers||[]);
    setResult(r);
    setMode('local');
  }, [docs, suppliers]);

  const runLocal = () => {
    setErrMsg(''); setMode('local');
    setResult(localReport(checks, docs, suppliers||[]));
  };

  const runAI = async () => {
    setLoading(true); setErrMsg(''); setResult(null); setMode('ai');
    try {
      const r = await genererConformite(docs, suppliers || []);
      if (!r||typeof r.score==='undefined') throw new Error('Réponse IA incomplète');
      setResult(r);
    } catch(e) {
      setErrMsg(`Erreur IA : ${e.message}`);
      setMode('local');
      setResult(localReport(checks, docs, suppliers||[]));
    }
    setLoading(false);
  };

  const exportPdf = () => {
    if (!result) return;
    const date = new Date().toLocaleDateString('fr-FR');
    const scoreCol = result.score>=75?'#15803d':'#dc2626';
    const w = window.open('','_blank');
    if (!w) { alert('Autorisez les pop-ups pour localhost dans votre navigateur'); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Conformité DocFlow</title>
<style>
*{box-sizing:border-box}
body{font-family:Arial,sans-serif;color:#1e293b;padding:40px;max-width:820px;margin:0 auto;line-height:1.6;font-size:13px}
h1{font-size:20px;border-bottom:3px solid #22d3a0;padding-bottom:8px;margin-bottom:4px}
h2{font-size:10px;color:#64748b;letter-spacing:2px;text-transform:uppercase;margin:20px 0 8px}
.score{font-size:52px;font-weight:900;color:${scoreCol};line-height:1;margin:10px 0 4px}
.niv{display:inline-block;padding:3px 12px;border-radius:3px;font-size:13px;font-weight:700;background:${result.score>=75?'#dcfce7':'#fee2e2'};color:${scoreCol}}
.fraude{background:#fef2f2;border-left:4px solid #dc2626;padding:10px 14px;margin:12px 0;color:#dc2626;font-weight:600}
.resume{background:#f8fafc;border-left:4px solid #22d3a0;padding:12px 16px;font-size:12px;margin:10px 0;color:#334155}
ul{margin:4px 0;padding-left:20px}
li{margin-bottom:3px;font-size:12px}
.ok{color:#15803d}
.ko{color:#dc2626}
table{width:100%;border-collapse:collapse;margin-top:8px}
td,th{padding:7px 10px;border:1px solid #e2e8f0;font-size:11px;text-align:left}
th{background:#f8fafc;font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#64748b}
.haute{background:#fee2e2;color:#dc2626;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:700}
.moyenne{background:#fef9c3;color:#854d0e;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:700}
.footer{margin-top:24px;padding-top:8px;border-top:1px solid #e2e8f0;font-size:9px;color:#94a3b8}
@media print{@page{margin:20mm}body{padding:0}}
</style></head><body>
<h1>Rapport de Conformité — DocFlow Intelligence</h1>
<p style="color:#64748b;font-size:11px;margin:0 0 14px">Généré le ${date} · ${docs.length} docs · ${(suppliers||[]).length} fournisseurs · ${result.source==='local'?'Analyse locale':'Analyse IA Groq'}</p>
<div class="score">${result.score}%</div><br>
<span class="niv">${result.niveau}</span>
${result.alerteFraude?`<div class="fraude"> ATTENTION : ALERTE FRAUDE - ${result.detailFraude}</div>`:''}
<div class="resume">${result.resumeExecutif}</div>
<h2>Points forts (${result.pointsForts?.length||0})</h2>
<ul>${(result.pointsForts||[]).map(p=>`<li class="ok">${p}</li>`).join('')||'<li style="color:#94a3b8">Aucun</li>'}</ul>
<h2>Lacunes (${result.lacunes?.length||0})</h2>
<ul>${(result.lacunes||[]).map(p=>`<li class="ko">${p}</li>`).join('')||'<li class="ok">Aucune lacune</li>'}</ul>
${result.actions?.length?`
<h2>Plan d'actions</h2>
<table>
  <tr><th>Priorité</th><th>Action</th><th>Délai</th></tr>
  ${result.actions.map(a=>`<tr><td><span class="${a.priorite}">${a.priorite.toUpperCase()}</span></td><td>${a.action}</td><td>${a.deadline}</td></tr>`).join('')}
</table>`:''}
<h2>Checks réglementaires</h2>
<table>
  <tr><th>Contrôle</th><th>Statut</th><th>Détail</th></tr>
  ${checks.map(c=>`<tr><td>${c.l}</td><td style="color:${c.ok?'#15803d':'#dc2626'};font-weight:700">${c.ok?'Conforme':'Non conforme'}</td><td style="color:#64748b">${c.d}</td></tr>`).join('')}
</table>
<div class="footer">DocFlow Intelligence — Rapport automatique · Ne constitue pas un avis juridique</div>
</body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };

  const R=38,CX=48,CY=48,C=2*Math.PI*R,dash=(score/100)*C;

  return (
    <div style={{display:'flex',flexDirection:'column',gap:14}}>

      <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'14px 16px',display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
        <button className="btn btn-ai" onClick={runAI} disabled={loading}>
          {loading&&mode==='ai' ? <><span className="spin">...</span> Analyse IA Groq...</> : 'Generer rapport IA'}
        </button>
        <button className="btn btn-secondary" onClick={runLocal} disabled={loading}>
          Recalculer (local)
        </button>
        {result&&(
          <button className="btn btn-secondary" onClick={exportPdf}>↓ Exporter PDF</button>
        )}
        <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:8}}>
          {mode==='local'&&<span style={{fontSize:9,color:'var(--muted)'}}>Analyse locale - mise a jour automatique</span>}
          {mode==='ai'&&!loading&&<span style={{fontSize:9,color:'var(--green)'}}>Analyse IA Groq</span>}
        </div>
      </div>

      {errMsg&&(
        <div style={{padding:'10px 14px',background:'#0a0208',borderLeft:'3px solid var(--red)',fontSize:10,color:'var(--red)',lineHeight:1.7}}>
          {errMsg}
        </div>
      )}

      {loading&&mode==='ai'&&(
        <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'40px',textAlign:'center'}}>
          <div style={{fontSize:28,marginBottom:12}}><span className="spin" style={{display:'inline-block'}}>...</span></div>
          <div style={{fontSize:11,color:'var(--muted)'}}>Génération du rapport IA… (15-30 secondes)</div>
        </div>
      )}

      {!loading&&result&&(
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          <div style={{display:'grid',gridTemplateColumns:'auto 1fr',gap:14,background:'var(--surf)',border:'1px solid var(--brd)',padding:16}}>
            <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',paddingRight:16,borderRight:'1px solid var(--brd)'}}>
              <svg width={96} height={96}>
                <circle cx={CX} cy={CY} r={R} fill="none" stroke="#1c2838" strokeWidth={7}/>
                <circle cx={CX} cy={CY} r={R} fill="none" stroke={scoreColor} strokeWidth={7}
                  strokeDasharray={`${dash} ${C-dash}`} strokeLinecap="round"
                  transform={`rotate(-90 ${CX} ${CY})`}
                  style={{transition:'stroke-dasharray .8s ease'}}/>
                <text x={CX} y={CY-4} textAnchor="middle" dominantBaseline="middle"
                  fill={scoreColor} fontSize={22} fontWeight={800} fontFamily="DM Mono,monospace">{result.score}</text>
                <text x={CX} y={CY+14} textAnchor="middle" fill="var(--dim)" fontSize={9} fontFamily="sans-serif">/ 100</text>
              </svg>
              <div style={{fontSize:10,fontWeight:700,color:scoreColor,marginTop:4}}>{result.niveau}</div>
              <div style={{fontSize:8,color:'var(--dim)',marginTop:2}}>{result.source==='local'?'local':'IA Groq'}</div>
            </div>
            <div>
              {result.alerteFraude&&(
                <div style={{padding:'8px 12px',background:'#0d0408',border:'1px solid #f43f5e30',borderLeft:'3px solid var(--red)',color:'var(--red)',fontSize:10,fontWeight:700,marginBottom:10}}>
                  ALERTE FRAUDE - {result.detailFraude}
                </div>
              )}
              <div style={{fontSize:9,color:'var(--muted)',letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Résumé exécutif</div>
              <div style={{fontSize:11,color:'var(--txt)',lineHeight:1.8}}>{result.resumeExecutif}</div>
            </div>
          </div>

          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            {[['pointsForts','Points forts','var(--green)','OK'],['lacunes','Lacunes','var(--red)','NON']].map(([key,title,col,icon])=>(
              <div key={key} style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:14}}>
                <div style={{fontSize:9,color:col,letterSpacing:2,textTransform:'uppercase',marginBottom:10}}>
                  {title} ({result[key]?.length||0})
                </div>
                {!result[key]?.length
                  ?<div style={{fontSize:10,color:key==='lacunes'?'var(--green)':'var(--dim)'}}>{key==='lacunes'?'Aucune lacune':'Aucun point'}</div>
                  :result[key].map((p,i)=>(
                    <div key={i} style={{display:'flex',gap:8,padding:'5px 0',borderBottom:'1px solid var(--brd)',fontSize:10,color:'var(--muted)'}}>
                      <span style={{color:col,flexShrink:0}}>{icon}</span>{p}
                    </div>
                  ))
                }
              </div>
            ))}
          </div>

          {result.actions?.length>0&&(
            <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:14}}>
              <div style={{fontSize:9,color:'var(--violet)',letterSpacing:2,textTransform:'uppercase',marginBottom:10}}>
                Plan d'actions ({result.actions.length})
              </div>
              {result.actions.map((a,i)=>(
                <div key={i} style={{display:'flex',gap:10,padding:'7px 0',borderBottom:'1px solid var(--brd)',alignItems:'center'}}>
                  <span style={{fontSize:8,fontWeight:700,padding:'2px 7px',flexShrink:0,letterSpacing:1,textTransform:'uppercase',
                    background:a.priorite==='haute'?'#f43f5e20':'#fbbf2420',
                    color:a.priorite==='haute'?'var(--red)':'var(--amber)'}}>
                    {a.priorite}
                  </span>
                  <span style={{color:'var(--txt)',flex:1,fontSize:10}}>{a.action}</span>
                  <span style={{fontSize:9,color:'var(--dim)',flexShrink:0}}>{a.deadline}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
        {[
          ['Checks OK', checks.filter(c=>c.ok).length+'/'+checks.length, 'var(--green)'],
          ['À corriger', checks.filter(c=>!c.ok).length, checks.filter(c=>!c.ok).length>0?'var(--red)':'var(--green)'],
          ['Score',      score+'%', scoreColor],
          ['Silver+Gold', docs.filter(d=>d.zone==='silver'||d.zone==='gold').length, '#94a3b8'],
        ].map(([l,v,c])=>(
          <div key={l} style={{flex:1,minWidth:80,background:'var(--surf)',border:`1px solid ${c}20`,padding:'10px 14px',textAlign:'center'}}>
            <div style={{fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',marginBottom:4}}>{l}</div>
            <div style={{fontFamily:"'Bricolage Grotesque',sans-serif",fontWeight:800,fontSize:22,color:c}}>{v}</div>
          </div>
        ))}
      </div>

      <div style={{fontSize:9,color:'var(--muted)',letterSpacing:2,textTransform:'uppercase',marginBottom:8,display:'flex',alignItems:'center',gap:10}}>
        Checks réglementaires <div style={{flex:1,height:1,background:'var(--brd)'}}/>
      </div>

      <div style={{background:'var(--surf)',border:'1px solid var(--brd)',overflow:'hidden'}}>
        {checks.map((c,i)=>(
          <div key={i} onClick={()=>setExpanded(expanded===i?null:i)}
            style={{borderBottom:i<checks.length-1?'1px solid var(--brd)':'none',background:c.ok?'transparent':'#0a0205',cursor:'pointer'}}>
            <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px'}}>
              <div style={{width:26,height:26,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,
                background:c.ok?'#040e08':'#120306',color:c.ok?'var(--green)':'var(--red)',fontWeight:700,fontSize:12}}>
                {c.ok?'OK':'NON'}
              </div>
              <span style={{flex:1,fontSize:11,color:c.ok?'var(--muted)':'var(--txt)',fontWeight:c.ok?400:600}}>{c.l}</span>
              <span style={{fontSize:10,color:c.ok?'var(--green)':'var(--amber)'}}>{c.d}</span>
              <span style={{fontSize:9,padding:'2px 8px',letterSpacing:1,textTransform:'uppercase',fontWeight:700,
                background:c.ok?'#031208':'#120306',color:c.ok?'var(--green)':'var(--red)'}}>
                {c.ok?'Conforme':'Action'}
              </span>
              <span style={{fontSize:10,color:'var(--dim)'}}>{expanded===i?'▲':'▼'}</span>
            </div>
            {expanded===i&&(
              <div style={{padding:'0 14px 12px 50px',fontSize:10,color:'var(--dim)',lineHeight:1.7}}>
                {c.detail}
                {!c.ok&&<div style={{marginTop:4,color:'var(--amber)',fontWeight:600}}>Corriger pour ameliorer le score</div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
