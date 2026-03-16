import { useState, useEffect } from 'react';
import { isAuthenticated, getUser, clearToken } from './services/api.js';
import { useStore } from './hooks/useStore.js';
import { Login, GdprBanner } from './components/Auth.jsx';
import Layout from './components/Layout.jsx';
import { EditModal, AddModal } from './components/Modals.jsx';

import Dashboard    from './pages/Dashboard.jsx';
import Documents    from './pages/Documents.jsx';
import History      from './pages/History.jsx';
import Users        from './pages/Users.jsx';
import Comparaison  from './pages/Comparaison.jsx';
import Regles       from './pages/Regles.jsx';

import Upload       from './components/Upload.jsx';
import Verification from './components/Verification.jsx';
import DataLake     from './components/DataLake.jsx';
import CRM          from './components/CRM.jsx';
import Conformite   from './components/Conformite.jsx';

const ALLOWED_PAGES = {
  admin: ['dashboard', 'upload', 'docs', 'verification', 'datalake', 'regles', 'comparaison', 'crm', 'conformite', 'history', 'users'],
  operateur: ['dashboard', 'upload', 'docs', 'verification', 'datalake', 'regles', 'comparaison', 'crm', 'conformite', 'history'],
  lecteur: ['dashboard', 'docs', 'comparaison', 'history'],
};

export default function App() {
  const [authed, setAuthed] = useState(isAuthenticated);
  const [user, setUser]     = useState(getUser);

  useEffect(() => {
    const h = () => { setAuthed(false); setUser(null); };
    window.addEventListener('auth:expired', h);
    return () => window.removeEventListener('auth:expired', h);
  }, []);

  if (!authed || !user) {
    return <Login onLogin={() => { setUser(getUser()); setAuthed(true); }}/>;
  }
  return <MainApp user={user} onLogout={() => { clearToken(); setAuthed(false); setUser(null); }}/>;
}

function MainApp({ user, onLogout }) {
  const [page, setPage]       = useState('dashboard');
  const { docs, loading, useRemote, addDoc, saveDoc, deleteDoc, promote, clearData } = useStore();
  const [editDoc, setEditDoc] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const allowedPages = ALLOWED_PAGES[user?.role] || ALLOWED_PAGES.lecteur;

  const suppliers = Object.values(
    docs.reduce((m, d) => {
      if (!m[d.fournisseur]) m[d.fournisseur] = { nom:d.fournisseur, siren:d.siren, docs:[], anomalie:false, total:0 };
      m[d.fournisseur].docs.push(d);
      if (d.anomalie) m[d.fournisseur].anomalie = true;
      m[d.fournisseur].total += parseFloat(String(d.montantTTC).replace(/[^0-9,.-]/g,'').replace(',','.'))||0;
      return m;
    }, {})
  );

  useEffect(() => {
    if (!allowedPages.includes(page)) {
      setPage('dashboard');
    }
  }, [allowedPages, page]);

  useEffect(() => {
    if (user?.role === 'lecteur') {
      setEditDoc(null);
      setShowAdd(false);
    }
  }, [user?.role]);

  const topbar = (
    <>
      {useRemote
        ? <span style={{fontSize:8,color:'var(--green)',letterSpacing:1,textTransform:'uppercase'}}>Supabase</span>
        : <span style={{fontSize:8,color:'var(--amber)',letterSpacing:1,textTransform:'uppercase'}}>localStorage</span>}
      {user?.role !== 'lecteur' && <button className="btn btn-secondary btn-sm" onClick={()=>setShowAdd(true)}>+ Manuel</button>}
      {user?.role !== 'lecteur' && <button className="btn btn-primary btn-sm" onClick={()=>setPage('upload')}>↑ Importer</button>}
    </>
  );

  if (loading) return (
    <div style={{height:'100vh',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:12,color:'var(--muted)'}}>
      <span className="spin" style={{fontSize:20}}>...</span>
      <div style={{fontSize:11}}>Chargement…</div>
    </div>
  );

  const pages = {
    dashboard:    <Dashboard    docs={docs} onNavigate={setPage}/>,
    upload:       <Upload       onDocAdded={addDoc} onShowAdd={()=>setShowAdd(true)}/>,
    docs:         <Documents    docs={docs} onEdit={setEditDoc} onDelete={deleteDoc} onPromote={promote} onAdd={()=>setShowAdd(true)} onClearStorage={clearData} user={user}/>,
    verification: <Verification docs={docs} onSave={saveDoc} onDelete={deleteDoc} onLog={()=>{}}/>,
    datalake:     <DataLake     docs={docs} onPromote={promote}/>,
    regles:       <Regles       docs={docs} onPromote={promote} onSave={saveDoc}/>,
    comparaison:  <Comparaison  docs={docs}/>,
    crm:          <CRM          docs={docs} onNavigate={setPage}/>,
    conformite:   <Conformite   docs={docs} suppliers={suppliers} onLog={()=>{}}/>,
    history:      <History      docs={docs}/>,
    users:        <Users        currentUser={user}/>,
  };

  return (
    <>
      <Layout page={page} setPage={setPage} docs={docs} user={user} onLogout={onLogout} topbarSlot={topbar} allowedPages={allowedPages}>
        {allowedPages.includes(page) ? (pages[page] || pages.dashboard) : pages.dashboard}
      </Layout>
      {user?.role !== 'lecteur' && editDoc && <EditModal doc={editDoc} onClose={()=>setEditDoc(null)} onSave={d=>{saveDoc(d);setEditDoc(null);}} onDelete={id=>{deleteDoc(id);setEditDoc(null);}}/>}
      {user?.role !== 'lecteur' && showAdd  && <AddModal onClose={()=>setShowAdd(false)} onAdd={d=>{addDoc(d);setShowAdd(false);}}/>}
      <GdprBanner/>
    </>
  );
}
