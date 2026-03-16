import { useState, useMemo } from 'react';
import { comparerDocuments } from '../services/api.js';

const FIELDS = [
  { key:'type',         label:'Type',           crit:false },
  { key:'fournisseur',  label:'Fournisseur',     crit:true  },
  { key:'siren',        label:'SIREN',           crit:true  },
  { key:'siret',        label:'SIRET',           crit:true  },
  { key:'iban',         label:'IBAN',            crit:true  },
  { key:'montantHT',    label:'Montant HT',      crit:false },
  { key:'montantTTC',   label:'Montant TTC',     crit:false },
  { key:'tvaRate',      label:'TVA',             crit:false },
  { key:'date',         label:'Date',            crit:false },
  { key:'dateEcheance', label:'Échéance',        crit:false },
  { key:'adresse',      label:'Adresse',         crit:false },
  { key:'objet',        label:'Objet',           crit:false },
  { key:'numDoc',       label:'N° Document',     crit:false },
];

const VM = {
  COHERENT:         { color:'#22d3a0', bg:'#020a06', label:'Documents coherents',     icon:'OK' },
  ATTENTION:        { color:'#fbbf24', bg:'#0a0800', label:'Points d attention',     icon:'!' },
  SUSPICION_FRAUDE: { color:'#f97316', bg:'#0a0400', label:'Suspicion de fraude',    icon:'AL' },
  FRAUDE_PROBABLE:  { color:'#f43f5e', bg:'#0a0208', label:'Fraude probable',        icon:'AL' },
};
const GC = { critique:'#f43f5e', majeure:'#fbbf24', mineure:'#94a3b8' };

const gv = (d, k) => { const v = d?.[k]; return (v==null||v===''||v==='—'||v==='undefined'||v==='null') ? null : String(v).trim(); };
const nm  = s => (s||'').replace(/[\s\u00A0]/g,'').toLowerCase();
const ip  = ib => ib ? ib.replace(/\s/g,'').slice(0,2).toUpperCase() : null;
function localAnalysis(docA, docB) {
  const inc = [], com = [], alr = [];

  for (const { key, label, crit } of FIELDS) {
    const vA = gv(docA,key), vB = gv(docB,key);
    if (!vA && !vB) continue;

    if (!vA || !vB) {
      if (crit) inc.push({ champ:key, label, valeurA:vA||'—', valeurB:vB||'—', gravite:'majeure',
        explication:`${label} absent d'un document`, risque:'Champ obligatoire manquant' });
      continue;
    }

    if (key==='iban') {
      const pA=ip(vA), pB=ip(vB);
      const etrA=pA&&pA!=='FR', etrB=pB&&pB!=='FR';
      if (etrA||etrB) {
        const p=etrA?pA:pB;
        inc.push({ champ:'iban', label:'IBAN', valeurA:vA, valeurB:vB, gravite:'critique',
          explication:`IBAN domicilié en ${p} — pays étranger sur facture française`,
          risque:`Fraude au virement - IBAN ${p} suspect` });
        alr.push(`IBAN ${p} détecté — fraude au virement bancaire probable`);
      } else if (nm(vA)!==nm(vB)) {
        inc.push({ champ:'iban', label:'IBAN', valeurA:vA, valeurB:vB, gravite:'critique',
          explication:'IBAN différent entre les deux documents',
          risque:'Changement de RIB non confirmé — contacter le fournisseur' });
      } else com.push(`IBAN identique`);
      continue;
    }

    if (key==='siret'||key==='siren') {
      if (nm(vA)!==nm(vB)) inc.push({ champ:key, label, valeurA:vA, valeurB:vB, gravite:'critique',
        explication:`${label} différents`, risque:'Identifiants légaux incohérents — fraude documentaire' });
      else com.push(`${label} : ${vA}`);
      continue;
    }

    if (key==='fournisseur') {
      if (nm(vA)!==nm(vB)) inc.push({ champ:key, label, valeurA:vA, valeurB:vB, gravite:'critique',
        explication:`Fournisseurs différents : "${vA}" ≠ "${vB}"`, risque:'Documents issus de sociétés différentes' });
      else com.push(`Fournisseur : ${vA}`);
      continue;
    }

    if (key==='montantHT'||key==='montantTTC') {
      const nA=vA.replace(/[^0-9,.]/g,'').replace(',','.'), nB=vB.replace(/[^0-9,.]/g,'').replace(',','.');
      if (nA&&nB&&nA!==nB) inc.push({ champ:key, label, valeurA:vA, valeurB:vB, gravite:'majeure',
        explication:`${label} différent`, risque:'Montant incohérent — vérifier la facturation' });
      else com.push(`${label} : ${vA}`);
      continue;
    }

    if (nm(vA)!==nm(vB)) inc.push({ champ:key, label, valeurA:vA, valeurB:vB, gravite:'mineure', explication:`${label} différent`, risque:'' });
    else com.push(`${label} : ${vA}`);
  }
  for (const [doc,lbl] of [[docA,'A'],[docB,'B']]) {
    if (doc.anomalie) {
      const msg = doc.anomalieMsg||'anomalie signalée';
      inc.push({ champ:`anom_${lbl}`, label:`Anomalie doc ${lbl}`, valeurA:lbl==='A'?msg:'—', valeurB:lbl==='B'?msg:'—',
        gravite:'critique', explication:`Doc ${lbl} signalé suspect : ${msg}`,
        risque:'Document déjà marqué comme suspect dans DocFlow' });
      alr.push(`Doc ${lbl} — anomalie active : ${msg}`);
    }
  }
  for (const [doc,lbl] of [[docA,'A'],[docB,'B']]) {
    const ib=gv(doc,'iban');
    const p=ib?ip(ib):null;
    if (p&&p!=='FR'&&!inc.find(i=>i.champ==='iban')) {
      inc.push({ champ:`iban_${lbl}`, label:`IBAN étranger doc ${lbl}`, valeurA:lbl==='A'?ib:'—', valeurB:lbl==='B'?ib:'—',
        gravite:'critique', explication:`IBAN ${p} sur doc ${lbl}`, risque:`IBAN ${p} - fraude au virement probable` });
      alr.push(`IBAN ${p} sur doc ${lbl}`);
    }
  }

  const nc=inc.filter(i=>i.gravite==='critique').length;
  const nm2=inc.filter(i=>i.gravite==='majeure').length;
  const etr=alr.some(a=>a.includes('IBAN'));

  let verdict,score;
  if (nc>=2||(nc>=1&&(etr||docA.anomalie||docB.anomalie))) { verdict='FRAUDE_PROBABLE'; score=15; }
  else if (nc===1) { verdict='SUSPICION_FRAUDE'; score=40; }
  else if (nm2>=1||inc.length>0) { verdict='ATTENTION'; score=70; }
  else { verdict='COHERENT'; score=95; }

  const rec = {
    FRAUDE_PROBABLE:'Bloquer tout paiement et alerter le responsable financier immediatement.',
    SUSPICION_FRAUDE:'Contacter le fournisseur par un canal connu avant tout virement.',
    ATTENTION:'Verifiez les points signales avant de valider le paiement.',
    COHERENT:'Documents coherents. Aucune anomalie majeure detectee.',
  }[verdict];

  return { compatible:verdict==='COHERENT', score_confiance:score, verdict, recommandation:rec,
    incoherences:inc, points_communs:com.slice(0,8), alertes_specifiques:alr, source:'local' };
}
export default function Comparaison({ docs }) {
  const [docAId, setDocAId] = useState('');
  const [docBId, setDocBId] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg]   = useState('');
  const [mode, setMode]       = useState('');
  const [tab, setTab]         = useState('tableau');

  const docA = docs.find(d=>d.id===docAId);
  const docB = docs.find(d=>d.id===docBId);

  const quickDiffs = useMemo(() => {
    if (!docA||!docB) return [];
    return FIELDS.filter(({key})=>{ const vA=gv(docA,key),vB=gv(docB,key); return vA&&vB&&nm(vA)!==nm(vB); });
  },[docA,docB]);

  const runLocal = async () => {
    if (!docA||!docB||docA.id===docB.id) { setErrMsg('Sélectionnez 2 documents différents'); return; }
    setLoading(true); setErrMsg(''); setResult(null); setMode('local'); setTab('analyse');
    await new Promise(r=>setTimeout(r,300));
    setResult(localAnalysis(docA,docB));
    setLoading(false);
  };

  const runAI = async () => {
    if (!docA||!docB||docA.id===docB.id) { setErrMsg('Sélectionnez 2 documents différents'); return; }
    setLoading(true); setErrMsg(''); setResult(null); setMode('ai'); setTab('analyse');
    try {
      const r = await comparerDocuments(docA, docB);
      if (!r?.verdict) throw new Error('Réponse IA incomplète');
      if (!r.incoherences && r['incohérences']) r.incoherences = r['incohérences'];
      setResult(r);
    } catch(e) {
      setErrMsg(`Erreur IA : ${e.message}`);
      setMode('');
    }
    setLoading(false);
  };

  const r = result;
  const meta = r ? (VM[r.verdict]||VM.ATTENTION) : null;
  const incs = r ? (r.incoherences||r['incohérences']||[]) : [];
  const nbCrit = incs.filter(i=>i.gravite==='critique').length;

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
<div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
          {[['A','#38bdf8',docAId,id=>{setDocAId(id);setResult(null);setErrMsg('');}],
            ['B','#a78bfa',docBId,id=>{setDocBId(id);setResult(null);setErrMsg('');}]
          ].map(([lbl,col,val,setter])=>(
            <div key={lbl} className="form-field" style={{margin:0}}>
              <label className="form-label" style={{display:'flex',alignItems:'center',gap:6}}>
                <span style={{width:8,height:8,borderRadius:'50%',background:col,display:'inline-block'}}/>
                Document {lbl}
              </label>
              <select className="form-input" value={val} onChange={e=>setter(e.target.value)}>
                <option value="">— Choisir —</option>
                {docs.map(d=>(
                  <option key={d.id} value={d.id}>
                    {d.anomalie?'Alerte - ':''}{d.name.slice(0,34)} [{d.type}]
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
{docA&&docB&&(
          <div style={{display:'flex',gap:12,alignItems:'center',padding:'8px 10px',
            background:'var(--bg)',border:'1px solid var(--brd)',marginBottom:12,flexWrap:'wrap'}}>
            <span style={{fontSize:9,color:'var(--dim)'}}>Différences :</span>
            <span style={{fontSize:14,fontWeight:700,color:quickDiffs.length>0?'var(--amber)':'var(--green)'}}>{quickDiffs.length}</span>
            <span style={{fontSize:9,color:'var(--dim)'}}>Critiques :</span>
            <span style={{fontSize:14,fontWeight:700,color:quickDiffs.filter(f=>f.crit).length>0?'var(--red)':'var(--green)'}}>
              {quickDiffs.filter(f=>f.crit).length}
            </span>
            {(docA.anomalie||docB.anomalie)&&(
              <span style={{fontSize:9,padding:'2px 8px',background:'#f43f5e15',color:'var(--red)',fontWeight:700,border:'1px solid #f43f5e30'}}>
                {[docA,docB].filter(d=>d.anomalie).length} anomalie(s) signalee(s)
              </span>
            )}
            <span style={{fontSize:9,color:'var(--green)',marginLeft:'auto'}}>
              IA via serveur securise
            </span>
          </div>
        )}
<div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
          <button className="btn btn-ai" onClick={runAI} disabled={loading||!docAId||!docBId}>
            {loading&&mode==='ai'
              ? <><span className="spin">...</span> Analyse IA Groq...</>
              : 'Analyser avec l IA Groq'}
          </button>
          <button className="btn btn-secondary" onClick={runLocal} disabled={loading||!docAId||!docBId}>
            {loading&&mode==='local' ? <><span className="spin">...</span></> : 'Analyse locale'}
          </button>
        </div>

        {errMsg&&(
          <div style={{marginTop:10,padding:'10px 14px',
            background:errMsg.startsWith('OK')?'#020a06':'#0a0208',
            borderLeft:`3px solid ${errMsg.startsWith('OK')?'var(--green)':'var(--red)'}`,
            fontSize:10,color:errMsg.startsWith('OK')?'var(--green)':'var(--red)',lineHeight:1.7}}>
            {errMsg}
          </div>
        )}
      </div>
{docA&&docB&&(
        <div style={{display:'flex',borderBottom:'1px solid var(--brd)'}}>
          {[['tableau','Tableau comparatif'],['analyse',r?`Verdict - ${r.verdict.replace(/_/g,' ')}`:'Resultat analyse']].map(([id,lbl])=>(
            <div key={id} onClick={()=>setTab(id)} style={{padding:'8px 16px',cursor:'pointer',fontSize:10,fontWeight:600,
              color:tab===id?'var(--green)':'var(--muted)',
              borderBottom:tab===id?'2px solid var(--green)':'2px solid transparent',
              marginBottom:-1,opacity:id==='analyse'&&!r&&!loading?0.5:1}}>
              {lbl}
              {id==='analyse'&&r&&(
                <span style={{marginLeft:6,fontSize:8,padding:'1px 5px',background:meta?.color+'20',color:meta?.color}}>
                  {r.score_confiance}%
                </span>
              )}
            </div>
          ))}
        </div>
      )}
{docA&&docB&&tab==='tableau'&&(
        <div style={{background:'var(--surf)',border:'1px solid var(--brd)',overflow:'hidden'}}>
          <div style={{display:'grid',gridTemplateColumns:'130px 1fr 1fr',background:'var(--bg)',borderBottom:'2px solid var(--brd)'}}>
            <div style={{padding:'10px 12px',fontSize:8,color:'var(--dim)',letterSpacing:1.5,textTransform:'uppercase',borderRight:'1px solid var(--brd)'}}>Champ</div>
            {[docA,docB].map((d,i)=>(
              <div key={i} style={{padding:'10px 14px',borderRight:i===0?'1px solid var(--brd)':'none'}}>
                <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:2}}>
                  <div style={{width:9,height:9,borderRadius:'50%',background:i===0?'#38bdf8':'#a78bfa',flexShrink:0}}/>
                  <span style={{fontSize:10,fontWeight:700,color:'var(--txt)'}}>Doc {i===0?'A':'B'}</span>
                  {d.anomalie&&<span style={{fontSize:8,padding:'1px 5px',background:'#f43f5e20',color:'var(--red)',fontWeight:700}}>ANOMALIE</span>}
                </div>
                <div style={{fontSize:9,color:'var(--muted)'}}>{d.name.slice(0,38)}</div>
                <div style={{fontSize:8,color:'var(--dim)',marginTop:1}}>{d.type} · Zone {d.zone?.toUpperCase()}</div>
              </div>
            ))}
          </div>

          {FIELDS.map(({key,label,crit})=>{
            const vA=gv(docA,key), vB=gv(docB,key);
            const diff=vA&&vB&&nm(vA)!==nm(vB);
            const ibanEtr=[vA,vB].filter(Boolean).some(v=>{const p=ip(v);return p&&p!=='FR';});
            return (
              <div key={key} style={{display:'grid',gridTemplateColumns:'130px 1fr 1fr',borderBottom:'1px solid var(--brd)',
                background:ibanEtr?'#0e0208':diff&&crit?'#0c0208':diff?'#0a0608':'transparent'}}>
                <div style={{padding:'8px 12px',borderRight:'1px solid var(--brd)',display:'flex',alignItems:'center',gap:5}}>
                  {diff&&<span style={{fontSize:11,color:crit||ibanEtr?'var(--red)':'var(--amber)',fontWeight:700,flexShrink:0}}>≠</span>}
                  <span style={{fontSize:9,color:'var(--dim)',textTransform:'uppercase',letterSpacing:.3}}>{label}</span>
                </div>
                {[vA,vB].map((v,i)=>{
                  const p=v?ip(v):null;
                  const etr=key==='iban'&&p&&p!=='FR';
                  return (
                    <div key={i} style={{padding:'8px 12px',borderRight:i===0?'1px solid var(--brd)':'none',
                      fontSize:10,wordBreak:'break-word',fontStyle:!v?'italic':'normal',
                      color:etr?'var(--red)':diff?(crit?'var(--red)':'var(--amber)'):v?'var(--muted)':'var(--dim)',
                      fontWeight:etr||diff?600:400}}>
                      {v||'— non extrait'}
                      {etr&&<span style={{marginLeft:6,fontSize:8,background:'#f43f5e20',color:'var(--red)',padding:'1px 4px'}}>{p}</span>}
                    </div>
                  );
                })}
              </div>
            );
          })}
<div style={{display:'grid',gridTemplateColumns:'130px 1fr 1fr',borderBottom:'1px solid var(--brd)',
            background:(docA.anomalie||docB.anomalie)?'#0a0208':'transparent'}}>
            <div style={{padding:'8px 12px',borderRight:'1px solid var(--brd)',display:'flex',alignItems:'center',gap:5}}>
              {(docA.anomalie||docB.anomalie)&&<span style={{fontSize:11,color:'var(--red)',fontWeight:700}}>Alerte</span>}
              <span style={{fontSize:9,color:'var(--dim)',textTransform:'uppercase'}}>Anomalie</span>
            </div>
            {[docA,docB].map((d,i)=>(
              <div key={i} style={{padding:'8px 12px',borderRight:i===0?'1px solid var(--brd)':'none',
                fontSize:9,color:d.anomalie?'var(--red)':'var(--green)',fontWeight:d.anomalie?600:400}}>
                {d.anomalie?`${d.anomalieMsg||'Anomalie signalee'}`:'Aucune'}
              </div>
            ))}
          </div>

          <div style={{padding:'8px 14px',background:'var(--bg)',display:'flex',gap:16,alignItems:'center',fontSize:9,color:'var(--dim)'}}>
            <span>Différences : <strong style={{color:quickDiffs.length>0?'var(--amber)':'var(--green)',fontSize:13}}>{quickDiffs.length}</strong></span>
            <span>Critiques : <strong style={{color:quickDiffs.filter(f=>f.crit).length>0?'var(--red)':'var(--green)',fontSize:13}}>{quickDiffs.filter(f=>f.crit).length}</strong></span>
            {!r&&<span style={{marginLeft:'auto',color:'var(--amber)'}}>Lancez une analyse pour le verdict</span>}
          </div>
        </div>
      )}
{tab==='analyse'&&(
        <div>
          {loading&&(
            <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'52px',textAlign:'center'}}>
              <div style={{fontSize:28,marginBottom:14}}><span className="spin" style={{display:'inline-block'}}>...</span></div>
              <div style={{fontSize:12,color:'var(--muted)',fontWeight:600}}>
                {mode==='ai'?'Analyse IA Groq en cours…':'Analyse locale…'}
              </div>
              {mode==='ai'&&<div style={{fontSize:10,color:'var(--dim)',marginTop:6}}>Cela peut prendre 15 à 30 secondes</div>}
            </div>
          )}

          {!loading&&!r&&(
            <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'52px',textAlign:'center'}}>
              <div style={{fontSize:36,opacity:.1,marginBottom:12}}>-</div>
              <div style={{fontSize:11,color:'var(--muted)'}}>Lancez une analyse pour voir le verdict ici</div>
            </div>
          )}

          {!loading&&r&&meta&&(
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              <div style={{padding:'18px 20px',background:meta.bg,border:`1px solid ${meta.color}30`,borderLeft:`4px solid ${meta.color}`}}>
                <div style={{display:'flex',gap:16,alignItems:'flex-start',flexWrap:'wrap'}}>
                  <div style={{fontSize:40,flexShrink:0,lineHeight:1}}>{meta.icon}</div>
                  <div style={{flex:1,minWidth:200}}>
                    <div style={{fontFamily:"'Bricolage Grotesque',sans-serif",fontWeight:800,fontSize:20,color:meta.color,marginBottom:4}}>
                      {meta.label}
                      <span style={{fontSize:9,fontWeight:400,color:'var(--dim)',marginLeft:10}}>
                        {r.source==='local'?'analyse locale':'analyse IA Groq'}
                      </span>
                    </div>
                    <div style={{fontSize:11,color:'var(--txt)',lineHeight:1.7}}>{r.recommandation}</div>
                  </div>
                  <div style={{textAlign:'center',paddingLeft:16,borderLeft:`1px solid ${meta.color}20`,flexShrink:0}}>
                    <div style={{fontSize:7,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',marginBottom:4}}>Score</div>
                    <div style={{fontFamily:"'Bricolage Grotesque',sans-serif",fontWeight:800,fontSize:32,color:meta.color,lineHeight:1}}>{r.score_confiance}%</div>
                  </div>
                </div>
                {r.alertes_specifiques?.length>0&&(
                  <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${meta.color}20`}}>
                    {r.alertes_specifiques.map((a,i)=>(
                      <div key={i} style={{fontSize:10,color:meta.color,padding:'2px 0',fontWeight:600}}>{a}</div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{display:'grid',gridTemplateColumns:'3fr 2fr',gap:12}}>
                <div style={{background:'var(--surf)',border:'1px solid var(--brd)',overflow:'hidden'}}>
                  <div style={{padding:'9px 14px',borderBottom:'1px solid var(--brd)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <span style={{fontSize:9,color:'var(--muted)',letterSpacing:2,textTransform:'uppercase'}}>Incohérences</span>
                    <span style={{fontSize:16,fontWeight:800,color:incs.length>0?'var(--red)':'var(--green)'}}>{incs.length}</span>
                  </div>
                  {incs.length===0
                    ?<div style={{padding:20,textAlign:'center',color:'var(--green)',fontSize:11}}>Aucune incoherence</div>
                    :incs.map((inc,i)=>(
                      <div key={i} style={{padding:'11px 14px',borderBottom:'1px solid var(--brd)',background:inc.gravite==='critique'?'#0a0208':'transparent'}}>
                        <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:6}}>
                          <span style={{fontSize:8,fontWeight:700,padding:'2px 7px',letterSpacing:1,textTransform:'uppercase',
                            background:(GC[inc.gravite]||'#94a3b8')+'20',color:GC[inc.gravite]||'#94a3b8'}}>
                            {inc.gravite}
                          </span>
                          <span style={{fontSize:10,color:'var(--txt)',fontWeight:600}}>{inc.label||inc.champ}</span>
                        </div>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:5,marginBottom:6}}>
                          {['A','B'].map((lbl,j)=>(
                            <div key={j} style={{fontSize:9,padding:'4px 8px',
                              background:j===0?'#050e18':'#0a0518',
                              border:`1px solid ${j===0?'#38bdf820':'#a78bfa20'}`,
                              color:j===0?'#38bdf8':'#a78bfa',wordBreak:'break-all'}}>
                              <span style={{fontSize:7,color:'var(--dim)',display:'block',marginBottom:1}}>DOC {lbl}</span>
                              {j===0?inc.valeurA:inc.valeurB}
                            </div>
                          ))}
                        </div>
                        <div style={{fontSize:10,color:'var(--muted)',lineHeight:1.6}}>{inc.explication}</div>
                        {inc.risque&&<div style={{fontSize:9,color:GC[inc.gravite]||'var(--amber)',marginTop:4,fontWeight:600}}>{inc.risque}</div>}
                      </div>
                    ))
                  }
                </div>
                <div style={{display:'flex',flexDirection:'column',gap:10}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                    {[['Critiques',nbCrit,'var(--red)'],['Majeures',incs.filter(i=>i.gravite==='majeure').length,'var(--amber)'],
                      ['Communes',r.points_communs?.length||0,'var(--green)'],['Alertes',r.alertes_specifiques?.length||0,'var(--red)']
                    ].map(([l,v,c])=>(
                      <div key={l} style={{padding:'9px',background:'var(--surf)',border:`1px solid ${c}20`,textAlign:'center'}}>
                        <div style={{fontSize:7,color:'var(--dim)',textTransform:'uppercase',letterSpacing:1,marginBottom:3}}>{l}</div>
                        <div style={{fontSize:18,fontWeight:800,color:v>0?c:'var(--dim)'}}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:14,flex:1}}>
                    <div style={{fontSize:9,color:'var(--green)',letterSpacing:2,textTransform:'uppercase',marginBottom:10}}>Points communs</div>
                    {!r.points_communs?.length
                      ?<div style={{fontSize:10,color:'var(--dim)'}}>Aucun point commun</div>
                      :r.points_communs.map((p,i)=>(
                        <div key={i} style={{display:'flex',gap:7,padding:'4px 0',borderBottom:'1px solid var(--brd)',fontSize:10,color:'var(--muted)'}}>
                          <span style={{color:'var(--green)',flexShrink:0}}>OK</span>{p}
                        </div>
                      ))
                    }
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!docA&&!docB&&(
        <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'52px 24px',textAlign:'center'}}>
          <div style={{fontSize:44,marginBottom:14,opacity:.08}}>-</div>
          <div style={{fontFamily:"'Bricolage Grotesque',sans-serif",fontWeight:700,fontSize:15,color:'var(--muted)',marginBottom:10}}>
            Comparaison documentaire anti-fraude
          </div>
          <div style={{fontSize:11,color:'var(--dim)',lineHeight:2,maxWidth:460,margin:'0 auto 16px'}}>
            Sélectionnez deux documents · Tableau comparatif en temps réel<br/>
            Analyse IA Groq ou analyse locale instantanee
          </div>
          <div style={{padding:'10px 16px',background:'var(--bg)',border:'1px solid var(--brd)',display:'inline-flex',gap:8,alignItems:'center',fontSize:10,color:'var(--dim)'}}>
            Testez <strong style={{color:'#22d3a0'}}>DEMO-001</strong> (EDF valide) vs <strong style={{color:'var(--red)'}}>DEMO-003</strong> (fraude IBAN lituanien)
          </div>
        </div>
      )}
    </div>
  );
}
