import { clearToken } from '../services/api.js';
import ApiKeyPanel from './ApiKeyPanel.jsx';
import { countEligiblePromotions } from '../pages/Regles.jsx';

const ROLE_COLORS = { admin:'#f43f5e', operateur:'#22d3a0', lecteur:'#6b7280' };

export default function Layout({ page, setPage, docs, user, onLogout, topbarSlot, children, allowedPages = [] }) {
  const anomalies = docs.filter(d => d.anomalie).length;
  const gold      = docs.filter(d => d.zone === 'gold').length;
  const silver    = docs.filter(d => d.zone === 'silver').length;
  const supp      = [...new Set(docs.map(d => d.fournisseur))].length;
  const oks = [
    docs.some(d=>d.type==='ATTESTATION'),
    docs.some(d=>d.type==='KBIS'),
    anomalies===0,
    docs.every(d=>!d.anomalie),
    gold>0||silver>0,
    supp>0,
    docs.some(d=>['DEVIS','CONTRAT'].includes(d.type)),
    true,
  ];
  const conf = Math.round(oks.filter(Boolean).length/8*100);
  const promotionCount = countEligiblePromotions(docs);

  const navs = [
    { id:'dashboard',    icon:'▦', label:'Dashboard' },
    { id:'upload',       icon:'↑', label:'Importer' },
    { id:'docs',         icon:'≡', label:'Documents' },
    { id:'comparaison',  icon:'', label:'Comparaison' },
    { id:'verification', icon:'', label:'Vérification',    badge: anomalies||null },
    { id:'datalake',     icon:'', label:'Data Lake' },
    { id:'regles',       icon:'', label:'Règles Medallion', badge: promotionCount||null },
    { id:'crm',          icon:'⊙', label:'CRM' },
    { id:'conformite',   icon:'', label:'Conformité' },
    { id:'history',      icon:'⏱', label:'Historique' },
    { id:'users',        icon:'⊕', label:'Utilisateurs',    admin: true },
  ].filter(n => allowedPages.includes(n.id) && (!n.admin || user?.role==='admin'));

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-name">DocFlow<br/>Platform</div>
          <div className="brand-sub">Hackathon 2026</div>
        </div>
        <nav className="nav">
          {navs.map(n => (
            <div key={n.id} className={`nav-item${page===n.id?' active':''}`} onClick={()=>setPage(n.id)}>
              <span>{n.icon}</span>
              {n.label}
              {n.badge ? <span className="nav-badge">{n.badge}</span> : null}
            </div>
          ))}
        </nav>
        <div className="sidebar-stats">
          <div style={{fontSize:8,color:'var(--dim)',letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Résumé</div>
          {[
            ['Documents', docs.length,  null],
            ['Anomalies', anomalies,    anomalies>0?'var(--red)':'var(--green)'],
            ['Silver',    silver,       '#94a3b8'],
            ['Gold',      gold,         '#d97706'],
            ['Conformité',conf+'%',     conf>=75?'var(--green)':'var(--red)'],
          ].map(([k,v,c])=>(
            <div key={k} className="stat-row">
              <span style={{color:'var(--dim)'}}>{k}</span>
              <span style={{color:c||'var(--green)'}}>{v}</span>
            </div>
          ))}
          {promotionCount > 0 && (
            <div style={{marginTop:6,padding:'5px 8px',background:'#040e08',border:'1px solid #22d3a025',fontSize:9,color:'var(--green)',cursor:'pointer'}}
              onClick={()=>setPage('regles')}>
              ↑ {promotionCount} doc(s) à promouvoir
            </div>
          )}
        </div>
        <div className="sidebar-user">
          <div style={{marginBottom:4}}>
            <span style={{color:'var(--txt)'}}>{user?.username}</span>
            <span className="role-badge" style={{marginLeft:6,background:ROLE_COLORS[user?.role]+'20',color:ROLE_COLORS[user?.role]}}>{user?.role}</span>
          </div>
          <button className="btn btn-secondary btn-sm btn-full" onClick={()=>{clearToken();onLogout();}}>Déconnexion</button>
        </div>
        <ApiKeyPanel />
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="topbar-title">{navs.find(n=>n.id===page)?.label || 'DocFlow'}</div>
          <div className="dot-live"/>
          {topbarSlot}
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
