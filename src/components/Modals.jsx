import { useState } from 'react';

const TC_KEYS = ['FACTURE','DEVIS','ATTESTATION','CONTRAT','KBIS','AUTRE'];
const uid = () => 'DOC-' + Math.random().toString(36).substr(2,6).toUpperCase();
const today = () => new Date().toLocaleDateString('fr-FR');

export function EditModal({ doc, onClose, onSave, onDelete }) {
  const [f, setF] = useState({...doc});
  const ch = k => e => setF(p=>({...p,[k]:e.target.value}));

  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <div className="modal-header">
          <div className="modal-title">{doc.id}</div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {doc.resume&&doc.resume!=='—'&&<div className="alert alert-info" style={{marginBottom:12}}><div><div className="alert-title" style={{color:'var(--violet)'}}>Synthèse</div><div className="alert-body">{doc.resume}</div></div></div>}
          {f.anomalie&&<div className="alert alert-err" style={{marginBottom:12}}><div><div className="alert-title" style={{color:'var(--red)'}}>Anomalie</div><div className="alert-body">{f.anomalieMsg}</div></div></div>}
          <div className="form-grid">
            <div className="form-row">
              <div className="form-field"><label className="form-label">Type</label><select className="form-input" value={f.type} onChange={ch('type')}>{TC_KEYS.map(t=><option key={t}>{t}</option>)}</select></div>
              <div className="form-field"><label className="form-label">Zone</label><select className="form-input" value={f.zone} onChange={ch('zone')}><option value="bronze">Bronze</option><option value="silver">Silver</option><option value="gold">Gold</option></select></div>
            </div>
            {[['Fournisseur','fournisseur'],['SIREN','siren'],['SIRET','siret'],['N° Document','numDoc'],['Montant HT','montantHT'],['Montant TTC','montantTTC'],['Taux TVA','tvaRate'],['Date émission','date'],['Date échéance','dateEcheance'],['IBAN','iban'],['Adresse','adresse'],['Objet','objet']].map(([l,k])=>(
              <div key={k} className="form-field"><label className="form-label">{l}</label><input className="form-input" value={f[k]||''} onChange={ch(k)}/></div>
            ))}
            <div className="form-row">
              <div className="form-field"><label className="form-label">Anomalie</label><select className="form-input" value={f.anomalie?'oui':'non'} onChange={e=>setF(p=>({...p,anomalie:e.target.value==='oui',validated:e.target.value!=='oui'}))}><option value="non">Aucune</option><option value="oui">Signalée</option></select></div>
              <div className="form-field"><label className="form-label">Statut</label><select className="form-input" value={f.validated?'ok':'attente'} onChange={e=>setF(p=>({...p,validated:e.target.value==='ok'}))}><option value="ok">Validé</option><option value="attente">En attente</option></select></div>
            </div>
            {f.anomalie&&<div className="form-field"><label className="form-label">Détail anomalie</label><input className="form-input" value={f.anomalieMsg||''} onChange={ch('anomalieMsg')}/></div>}
            <div className="form-field"><label className="form-label">Notes internes</label><textarea className="form-input" value={f.notes||''} onChange={ch('notes')}/></div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-danger" onClick={()=>{onDelete(doc.id);onClose();}}>Supprimer</button>
          <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
          <button className="btn btn-primary" onClick={()=>{onSave(f);onClose();}}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}

export function AddModal({ onClose, onAdd }) {
  const [f, setF] = useState({ name:'', type:'FACTURE', fournisseur:'', siren:'', siret:'', montantHT:'', montantTVA:'', montantTTC:'', tvaRate:'20%', numDoc:'', date:today(), dateEcheance:'', iban:'', adresse:'', objet:'', notes:'' });
  const [errs, setErrs] = useState({});
  const ch = k => e => setF(p=>({...p,[k]:e.target.value}));

  const submit = () => {
    const e={};
    if(!f.name.trim()) e.name=true;
    if(!f.fournisseur.trim()) e.fournisseur=true;
    if(Object.keys(e).length){setErrs(e);return;}
    onAdd({ ...f, id:uid(), zone:'bronze', anomalie:false, anomalieMsg:null, confiance:'—', resume:'Saisie manuelle', validated:true, addedAt:new Date().toISOString() });
    onClose();
  };

  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <div className="modal-header"><div className="modal-title">Nouveau document</div><button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button></div>
        <div className="modal-body">
          <div className="form-grid">
            <div className="form-row">
              <div className="form-field"><label className="form-label">Nom fichier *</label><input className={`form-input${errs.name?' error':''}`} value={f.name} onChange={ch('name')} placeholder="Facture_X.pdf"/></div>
              <div className="form-field"><label className="form-label">Type</label><select className="form-input" value={f.type} onChange={ch('type')}>{TC_KEYS.map(t=><option key={t}>{t}</option>)}</select></div>
            </div>
            <div className="form-row">
              <div className="form-field"><label className="form-label">Fournisseur *</label><input className={`form-input${errs.fournisseur?' error':''}`} value={f.fournisseur} onChange={ch('fournisseur')} placeholder="Raison sociale"/></div>
              <div className="form-field"><label className="form-label">SIREN</label><input className="form-input" value={f.siren} onChange={ch('siren')} placeholder="9 chiffres" maxLength={9}/></div>
            </div>
            <div className="form-row">
              <div className="form-field"><label className="form-label">Montant HT</label><input className="form-input" value={f.montantHT} onChange={ch('montantHT')} placeholder="1 000,00 €"/></div>
              <div className="form-field"><label className="form-label">Montant TTC</label><input className="form-input" value={f.montantTTC} onChange={ch('montantTTC')} placeholder="1 200,00 €"/></div>
            </div>
            <div className="form-row">
              <div className="form-field"><label className="form-label">Date émission</label><input className="form-input" value={f.date} onChange={ch('date')}/></div>
              <div className="form-field"><label className="form-label">N° Document</label><input className="form-input" value={f.numDoc} onChange={ch('numDoc')} placeholder="FAC-2024-001"/></div>
            </div>
            <div className="form-field"><label className="form-label">Objet</label><input className="form-input" value={f.objet} onChange={ch('objet')} placeholder="Nature de la prestation"/></div>
            <div className="form-field"><label className="form-label">Notes internes</label><textarea className="form-input" value={f.notes} onChange={ch('notes')}/></div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
          <button className="btn btn-primary" onClick={submit}>Ajouter</button>
        </div>
      </div>
    </div>
  );
}
