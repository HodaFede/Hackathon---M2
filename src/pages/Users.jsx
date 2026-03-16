import { useState, useEffect } from 'react';
import { getUsers, createUser, deleteUser } from '../services/api.js';

const ROLE_META = {
  admin:     { color:'#f43f5e', desc:'Accès total + gestion utilisateurs' },
  operateur: { color:'#22d3a0', desc:'Import, édition, vérification' },
  lecteur:   { color:'#6b7280', desc:'Lecture seule — pas d\'import' },
};

export default function Users({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ username:'', password:'', role:'operateur' });
  const [err, setErr] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try { setUsers(await getUsers()); }
    catch { setUsers([{ id:'local', username: currentUser?.username || 'admin', role:'admin', created_at: new Date().toISOString() }]); }
    setLoading(false);
  }

  const submit = async () => {
    setErr(''); setSuccess('');
    if (!form.username.trim() || !form.password.trim()) { setErr('Remplissez tous les champs'); return; }
    try {
      await createUser(form);
      setSuccess(`Utilisateur "${form.username}" créé avec le rôle ${form.role}`);
      setForm({ username:'', password:'', role:'operateur' });
      setShowForm(false);
      load();
    } catch(e) { setErr(e.message); }
  };

  const remove = async (user) => {
    if (!confirm(`Supprimer l'utilisateur "${user.username}" ?`)) return;
    try { await deleteUser(user.id); load(); }
    catch(e) { setErr(e.message); }
  };

  return (
    <div>
      {err && <div className="alert alert-err" style={{marginBottom:12}}><div><div className="alert-title" style={{color:'var(--red)'}}>Erreur</div><div className="alert-body">{err}</div></div></div>}
      {success && <div className="alert alert-ok" style={{marginBottom:12}}><div><div className="alert-title" style={{color:'var(--green)'}}>{success}</div></div></div>}
<div className="g3" style={{marginBottom:18}}>
        {Object.entries(ROLE_META).map(([role, meta]) => (
          <div key={role} style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:'12px 14px'}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
              <span className="chip" style={{background:meta.color+'20',color:meta.color}}>{role}</span>
            </div>
            <div style={{fontSize:10,color:'var(--muted)',lineHeight:1.6}}>{meta.desc}</div>
          </div>
        ))}
      </div>

      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:14}}>
        <div className="sh-title" style={{fontFamily:'Bricolage Grotesque,sans-serif',fontWeight:700,fontSize:11,color:'var(--muted)',letterSpacing:1,textTransform:'uppercase'}}>
          {loading?'Chargement…':`${users.length} utilisateur(s)`}
        </div>
        <div style={{flex:1,height:1,background:'var(--brd)'}}/>
        <button className="btn btn-primary btn-sm" onClick={()=>setShowForm(!showForm)}>
          {showForm?'Annuler':'+ Nouvel utilisateur'}
        </button>
      </div>

      {showForm && (
        <div style={{background:'var(--surf)',border:'1px solid var(--brd)',padding:16,marginBottom:16}}>
          <div className="form-row form-3">
            <div className="form-field">
              <label className="form-label">Identifiant</label>
              <input className="form-input" value={form.username} onChange={e=>setForm(p=>({...p,username:e.target.value}))} placeholder="jean.dupont"/>
            </div>
            <div className="form-field">
              <label className="form-label">Mot de passe</label>
              <input className="form-input" type="password" value={form.password} onChange={e=>setForm(p=>({...p,password:e.target.value}))} placeholder="••••••••"/>
            </div>
            <div className="form-field">
              <label className="form-label">Rôle</label>
              <select className="form-input" value={form.role} onChange={e=>setForm(p=>({...p,role:e.target.value}))}>
                <option value="lecteur">Lecteur</option>
                <option value="operateur">Opérateur</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div style={{marginTop:10,display:'flex',gap:8,justifyContent:'flex-end'}}>
            <button className="btn btn-secondary btn-sm" onClick={()=>setShowForm(false)}>Annuler</button>
            <button className="btn btn-primary btn-sm" onClick={submit}>Créer l'utilisateur</button>
          </div>
        </div>
      )}

      <div className="table-wrap">
        {users.length === 0 ? (
          <div className="empty-row"><div className="empty-icon">-</div><div className="empty-text">Aucun utilisateur.<br/>Configurez Supabase pour activer la gestion multi-utilisateurs.</div></div>
        ) : (
          <table>
            <thead><tr><th>Identifiant</th><th>Rôle</th><th>Créé le</th><th>Dernière connexion</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map(u=>(
                <tr key={u.id}>
                  <td style={{color:'var(--txt)',fontWeight:u.id===currentUser?.id?600:400}}>
                    {u.username}
                    {u.id===currentUser?.id && <span style={{fontSize:8,color:'var(--muted)',marginLeft:6}}>(vous)</span>}
                  </td>
                  <td><span className="chip" style={{background:ROLE_META[u.role]?.color+'20',color:ROLE_META[u.role]?.color}}>{u.role}</span></td>
                  <td style={{fontSize:10}}>{u.created_at?new Date(u.created_at).toLocaleDateString('fr-FR'):'—'}</td>
                  <td style={{fontSize:10,color:'var(--dim)'}}>{u.last_login?new Date(u.last_login).toLocaleString('fr-FR'):'Jamais'}</td>
                  <td>
                    {u.id !== currentUser?.id ? (
                      <button className="btn btn-danger btn-sm" onClick={()=>remove(u)}>Supprimer</button>
                    ) : (
                      <span style={{fontSize:9,color:'var(--dim)'}}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
