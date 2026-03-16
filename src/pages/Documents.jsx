import { useEffect, useRef, useState } from 'react';
import { validateSiren } from '../services/api.js';
import PdfViewer from '../components/PdfViewer.jsx';

const PAGE_SIZE = 20;
const COLS_KEY = 'df_docs_columns_v1';
const DEFAULT_COL_WIDTHS = { id:180, file:240, type:120, fournisseur:180, siren:150, ttc:130, conf:90, zone:110, etat:110, date:110, actions:170 };
const TC = { FACTURE:'#22d3a0', DEVIS:'#fbbf24', ATTESTATION:'#a78bfa', CONTRAT:'#f472b6', KBIS:'#38bdf8', AUTRE:'#64748b' };
const ZC = { bronze:'#b45309', silver:'#94a3b8', gold:'#d97706' };
const fmtEur = v => { const n=parseFloat(String(v).replace(/[^0-9,.-]/g,'').replace(',','.')); return isNaN(n)?v||'—':n.toLocaleString('fr-FR',{minimumFractionDigits:2})+' €'; };
const parseMontant = v => parseFloat(String(v).replace(/[^0-9,.-]/g,'').replace(',','.')) || 0;

export default function Documents({ docs, onEdit, onDelete, onPromote, onAdd, onClearStorage, user }) {
  const [search,   setSearch]   = useState('');
  const [typeFlt,  setTypeFlt]  = useState('TOUS');
  const [zoneFlt,  setZoneFlt]  = useState('TOUS');
  const [sortBy,   setSortBy]   = useState('date_desc'); // tri par défaut
  const [page,     setPage]     = useState(1);
  const [viewDoc,  setViewDoc]  = useState(null);
  const [colWidths, setColWidths] = useState(() => {
    try { return { ...DEFAULT_COL_WIDTHS, ...JSON.parse(localStorage.getItem(COLS_KEY) || '{}') }; }
    catch { return DEFAULT_COL_WIDTHS; }
  });
  const resizeRef = useRef(null);

  useEffect(() => { localStorage.setItem(COLS_KEY, JSON.stringify(colWidths)); }, [colWidths]);
  useEffect(() => () => {
    if (!resizeRef.current) return;
    window.removeEventListener('mousemove', resizeRef.current.onMove);
    window.removeEventListener('mouseup', resizeRef.current.onUp);
  }, []);

  const anomalies = docs.filter(d => d.anomalie);
  const totalTTC  = docs.reduce((s,d) => s + parseMontant(d.montantTTC), 0);
  const oks = [
    docs.some(d=>d.type==='ATTESTATION'),
    docs.some(d=>d.type==='KBIS'),
    anomalies.length===0,
    docs.every(d=>!d.anomalie),
    docs.some(d=>d.zone==='gold'||d.zone==='silver'),
    [...new Set(docs.map(d=>d.fournisseur))].length>0,
    docs.some(d=>['DEVIS','CONTRAT'].includes(d.type)),
    true,
  ];
  const confScore = Math.round(oks.filter(Boolean).length/8*100);
  const filtered = docs.filter(d => {
    const q = search.toLowerCase();
    return (
      (!search || [d.name,d.fournisseur,d.siren,d.id,d.numDoc].some(v=>v?.toLowerCase().includes(q))) &&
      (typeFlt==='TOUS' || d.type===typeFlt) &&
      (zoneFlt==='TOUS' || d.zone===zoneFlt)
    );
  });
  const sorted = [...filtered].sort((a,b) => {
    switch(sortBy) {
      case 'date_desc': {
        const da = a.date?.split('/').reverse().join('') || '';
        const db = b.date?.split('/').reverse().join('') || '';
        return db.localeCompare(da);
      }
      case 'date_asc': {
        const da = a.date?.split('/').reverse().join('') || '';
        const db = b.date?.split('/').reverse().join('') || '';
        return da.localeCompare(db);
      }
      case 'montant_desc': return parseMontant(b.montantTTC) - parseMontant(a.montantTTC);
      case 'montant_asc':  return parseMontant(a.montantTTC) - parseMontant(b.montantTTC);
      case 'fournisseur':  return (a.fournisseur||'').localeCompare(b.fournisseur||'');
      case 'zone':         return ['bronze','silver','gold'].indexOf(a.zone) - ['bronze','silver','gold'].indexOf(b.zone);
      case 'anomalie':     return (b.anomalie?1:0) - (a.anomalie?1:0);
      default: return 0;
    }
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length/PAGE_SIZE));
  const cur        = Math.min(page, totalPages);
  const paginated  = sorted.slice((cur-1)*PAGE_SIZE, cur*PAGE_SIZE);
  const canEdit    = user?.role !== 'lecteur';

  const startResize = (key, event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = colWidths[key];
    const onMove = e => setColWidths(prev => ({ ...prev, [key]: Math.max(80, startWidth + e.clientX - startX) }));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      resizeRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    resizeRef.current = { onMove, onUp };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const exportCSV = () => {
    const csv = [
      'ID,Nom,Type,Fournisseur,SIREN,SIRET,Montant TTC,Zone,Anomalie,Résumé',
      ...docs.map(d=>`${d.id},"${d.name}",${d.type},"${d.fournisseur}",${d.siren},${d.siret},"${d.montantTTC}",${d.zone},${d.anomalie},"${d.resume||''}"`)
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    a.download = `docflow_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
  };
  const SortTh = ({ label, field }) => {
    const active = sortBy.startsWith(field);
    const isDesc = sortBy === field+'_desc';
    return (
      <th onClick={() => { setSortBy(active&&isDesc ? field+'_asc' : field+'_desc'); setPage(1); }}
        style={{ padding:'7px 10px', fontSize:8, color:active?'var(--green)':'var(--dim)', letterSpacing:2, textTransform:'uppercase',
          textAlign:'left', borderBottom:'1px solid var(--brd)', background:'var(--bg)', cursor:'pointer', userSelect:'none', whiteSpace:'nowrap' }}>
        {label} {active ? (isDesc?'↓':'↑') : ''}
      </th>
    );
  };
  const Resizer = ({ colKey }) => <div className="col-resizer" onMouseDown={e => startResize(colKey, e)} />;

  return (
    <div>
      {viewDoc && <PdfViewer doc={viewDoc} onClose={()=>setViewDoc(null)}/>}
<div className="kpis kpis-4">
        <div className="kpi green">
          <div className="kpi-label">Documents</div>
          <div className="kpi-value">{docs.length}</div>
          <div className="kpi-sub">{docs.filter(d=>d.zone==='gold').length} Gold · {docs.filter(d=>d.zone==='silver').length} Silver</div>
        </div>
        <div className="kpi amber">
          <div className="kpi-label">Total TTC</div>
          <div className="kpi-value" style={{fontSize:totalTTC>99999?16:26}}>{fmtEur(totalTTC)}</div>
          <div className="kpi-sub">{docs.filter(d=>d.type==='FACTURE').length} facture(s)</div>
        </div>
        <div className="kpi red">
          <div className="kpi-label">Anomalies</div>
          <div className="kpi-value" style={{color:anomalies.length>0?'var(--red)':'var(--green)'}}>{anomalies.length}</div>
          <div className="kpi-sub">{anomalies.length>0?'Action requise':'Aucune alerte'}</div>
        </div>
        <div className="kpi violet">
          <div className="kpi-label">Conformité</div>
          <div className="kpi-value" style={{color:confScore>=75?'var(--green)':'var(--red)'}}>{confScore}%</div>
          <div className="kpi-sub">{oks.filter(Boolean).length}/8 checks</div>
        </div>
      </div>
<div className="toolbar">
        <input className="search-input" placeholder="Nom, fournisseur, SIREN…" value={search}
          onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
        <select className="filter-select" value={typeFlt} onChange={e=>{setTypeFlt(e.target.value);setPage(1);}}>
          <option value="TOUS">Tous types</option>
          {Object.keys(TC).map(t=><option key={t}>{t}</option>)}
        </select>
        <select className="filter-select" value={zoneFlt} onChange={e=>{setZoneFlt(e.target.value);setPage(1);}}>
          <option value="TOUS">Toutes zones</option>
          {['bronze','silver','gold'].map(z=><option key={z}>{z}</option>)}
        </select>
        <select className="filter-select" value={sortBy} onChange={e=>{setSortBy(e.target.value);setPage(1);}}>
          <option value="date_desc">Date ↓</option>
          <option value="date_asc">Date ↑</option>
          <option value="montant_desc">Montant ↓</option>
          <option value="montant_asc">Montant ↑</option>
          <option value="fournisseur">Fournisseur A-Z</option>
          <option value="zone">Zone (Bronze/Gold)</option>
          <option value="anomalie">Anomalies d'abord</option>
        </select>
        <span style={{fontSize:9,color:'var(--muted)'}}>{sorted.length} résultat(s)</span>
        <div style={{marginLeft:'auto',display:'flex',gap:6}}>
          {canEdit&&<button className="btn btn-secondary btn-sm" onClick={onAdd}>+ Ajouter</button>}
          <button className="btn btn-secondary btn-sm" onClick={exportCSV}>↓ CSV</button>
          {canEdit&&<button className="btn btn-danger btn-sm" onClick={()=>{if(confirm('Réinitialiser ?'))onClearStorage();}}>↺</button>}
        </div>
      </div>
<div className="table-wrap">
        {paginated.length===0 ? (
          <div className="empty-row">
            <div className="empty-icon">-</div>
            <div className="empty-text">Aucun document.<br/>Importez des PDFs ou utilisez la saisie manuelle.</div>
          </div>
        ) : (
          <>
            <table style={{ tableLayout:'fixed', width:'100%' }}>
              <colgroup>
                <col style={{width:colWidths.id}} />
                <col style={{width:colWidths.file}} />
                <col style={{width:colWidths.type}} />
                <col style={{width:colWidths.fournisseur}} />
                <col style={{width:colWidths.siren}} />
                <col style={{width:colWidths.ttc}} />
                <col style={{width:colWidths.conf}} />
                <col style={{width:colWidths.zone}} />
                <col style={{width:colWidths.etat}} />
                <col style={{width:colWidths.date}} />
                <col style={{width:colWidths.actions}} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>ID<Resizer colKey="id"/></th>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>Fichier<Resizer colKey="file"/></th>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>Type<Resizer colKey="type"/></th>
                  <th style={{position:'relative'}}><SortTh label="Fournisseur" field="fournisseur"/><Resizer colKey="fournisseur"/></th>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>SIREN<Resizer colKey="siren"/></th>
                  <th style={{position:'relative'}}><SortTh label="TTC" field="montant"/><Resizer colKey="ttc"/></th>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>Conf.<Resizer colKey="conf"/></th>
                  <th style={{position:'relative'}}><SortTh label="Zone" field="zone"/><Resizer colKey="zone"/></th>
                  <th style={{position:'relative'}}><SortTh label="État" field="anomalie"/><Resizer colKey="etat"/></th>
                  <th style={{position:'relative'}}><SortTh label="Date" field="date"/><Resizer colKey="date"/></th>
                  <th style={{position:'relative',padding:'7px 10px',fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',textAlign:'left',borderBottom:'1px solid var(--brd)',background:'var(--bg)'}}>Actions<Resizer colKey="actions"/></th>
                </tr>
              </thead>
              <tbody>
                {paginated.map(d => {
                  const siren = validateSiren(d.siren);
                  return (
                    <tr key={d.id} className={d.anomalie?'row-anom':''}>
                      <td style={{fontSize:9,color:'var(--dim)'}} className="truncate">{d.id}</td>
                      <td className="truncate" title={d.name}>{d.name}</td>
                      <td>
                        <span className="chip" style={{background:(TC[d.type]||'#64748b')+'20',color:TC[d.type]||'#64748b'}}>
                          {d.type}
                        </span>
                      </td>
                      <td className="truncate">{d.fournisseur}</td>
                      <td style={{fontSize:10}}>
                        <span style={{color:siren.valid===false?'var(--red)':'var(--muted)'}} title={siren.valid===false?'Erreur: '+siren.reason:''}>
                          {siren.valid===false?'Erreur: ':''}{d.siren}
                        </span>
                      </td>
                      <td style={{color:'var(--green)'}}>{d.montantTTC}</td>
                      <td>
                        <span style={{fontSize:9,color:+d.confiance>=90?'var(--green)':+d.confiance>=70?'var(--amber)':'var(--red)'}}>
                          {d.confiance!=='—'?d.confiance+'%':'—'}
                        </span>
                      </td>
                      <td>
                        <span className="chip" style={{background:ZC[d.zone]+'20',color:ZC[d.zone]}}>{d.zone}</span>
                      </td>
                      <td>
                        {d.anomalie
                          ? <span style={{color:'var(--red)',fontSize:11}} title={d.anomalieMsg||''}>Alerte</span>
                          : <span style={{color:'var(--green)'}}>OK</span>
                        }
                      </td>
                      <td style={{fontSize:9,color:'var(--dim)',whiteSpace:'nowrap'}}>{d.date||'—'}</td>
                      <td>
                        <div style={{display:'flex',gap:3}}>
                          <button className="btn btn-secondary btn-sm" title="Prévisualiser" onClick={()=>setViewDoc(d)}>Voir</button>
                          {canEdit&&<button className="btn btn-secondary btn-sm" onClick={()=>onEdit(d)}>✎</button>}
                          {canEdit&&d.zone!=='gold'&&<button className="btn btn-amber btn-sm" title={`Promouvoir ${d.zone==='bronze'?'silver':'gold'}`} onClick={()=>onPromote(d.id)}>↑</button>}
                          {canEdit&&<button className="btn btn-danger btn-sm" onClick={()=>onDelete(d.id)}>✕</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {totalPages>1&&(
              <div className="pagination">
                <span className="pagination-info">{(cur-1)*PAGE_SIZE+1}–{Math.min(cur*PAGE_SIZE,sorted.length)} sur {sorted.length}</span>
                <button className="page-btn" disabled={cur===1} onClick={()=>setPage(1)}>«</button>
                <button className="page-btn" disabled={cur===1} onClick={()=>setPage(p=>p-1)}>‹</button>
                {Array.from({length:totalPages},(_,i)=>i+1).filter(p=>Math.abs(p-cur)<=2).map(p=>(
                  <button key={p} className={`page-btn${p===cur?' active':''}`} onClick={()=>setPage(p)}>{p}</button>
                ))}
                <button className="page-btn" disabled={cur===totalPages} onClick={()=>setPage(p=>p+1)}>›</button>
                <button className="page-btn" disabled={cur===totalPages} onClick={()=>setPage(totalPages)}>»</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
