import { useState, useEffect } from 'react';

export default function PdfViewer({ doc, onClose }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('preview');

  useEffect(() => {
    const name = doc.name || '';
    const tryLoad = async () => {
      try {
        const res = await fetch(`/${encodeURIComponent(name)}`);
        if (res.ok) {
          const blob = await res.blob();
          setUrl(URL.createObjectURL(blob));
          setLoading(false);
          return;
        }
      } catch {}
      setLoading(false);
    };
    tryLoad();
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [doc.name]);

  const fields = [
    ['Type', doc.type], ['Fournisseur', doc.fournisseur], ['SIREN', doc.siren], ['SIRET', doc.siret],
    ['N° Document', doc.numDoc], ['Montant HT', doc.montantHT], ['Montant TVA', doc.montantTVA],
    ['Montant TTC', doc.montantTTC], ['TVA', doc.tvaRate], ['Date émission', doc.date],
    ['Date échéance', doc.dateEcheance], ['IBAN', doc.iban], ['Adresse', doc.adresse],
    ['Objet', doc.objet], ['Confiance IA', doc.confiance !== '—' ? doc.confiance + '%' : '—'],
    ['Zone', doc.zone], ['État', doc.validated ? 'Valide' : 'En attente'],
  ];

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-lg" style={{ display:'flex', flexDirection:'column', height:'85vh' }}>
        <div className="modal-header">
          <div>
            <div className="modal-title">{doc.name}</div>
            <div style={{ fontSize:9, color:'var(--muted)', marginTop:2 }}>{doc.id} · {doc.fournisseur}</div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>

        <div className="modal-tabs">
          {[['preview','Prévisualisation'],['data','Données extraites'],['resume','Synthèse']].map(([id,label])=>(
            <div key={id} className={`modal-tab${tab===id?' active':''}`} onClick={()=>setTab(id)}>{label}</div>
          ))}
        </div>

        <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
          {tab==='preview' && (
            <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column', background:'#000' }}>
              {loading ? (
                <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--muted)', gap:8 }}>
                  <span className="spin">...</span> Chargement...
                </div>
              ) : url ? (
                <>
                  <div className="pdf-toolbar">
                    <span style={{ fontSize:9, color:'var(--muted)' }}>{doc.name}</span>
                    <a href={url} download={doc.name} className="btn btn-secondary btn-sm" style={{ marginLeft:'auto' }}>↓ Télécharger</a>
                  </div>
                  <iframe src={url} className="pdf-frame" style={{ flex:1, width:'100%', border:'none' }} title={doc.name}/>
                </>
              ) : (
                <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', color:'var(--muted)', gap:12 }}>
                  <div style={{ fontSize:40, opacity:.2 }}>-</div>
                  <div style={{ fontSize:11, color:'var(--dim)', textAlign:'center', lineHeight:1.8 }}>
                    Le fichier original n'est pas stocké sur ce serveur.<br/>
                    <span style={{ color:'var(--muted)' }}>Seules les données extraites sont conservées.</span><br/><br/>
                    <span style={{ fontSize:9 }}>Pour prévisualiser, déposez à nouveau le fichier depuis votre ordinateur.</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab==='data' && (
            <div style={{ flex:1, overflowY:'auto', padding:16 }}>
              {doc.anomalie && (
                <div className="alert alert-err" style={{ marginBottom:12 }}>
                  <div>
                    <div className="alert-title" style={{ color:'var(--red)' }}>Anomalie detectee</div>
                    <div className="alert-body">{doc.anomalieMsg}</div>
                  </div>
                </div>
              )}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:4 }}>
                {fields.map(([k, v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between', padding:'6px 10px', background:'var(--surf2)', borderBottom:'1px solid var(--dim)' }}>
                    <span style={{ fontSize:9, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase' }}>{k}</span>
                    <span style={{ fontSize:11, color: k==='Montant TTC'?'var(--green)':k==='État'&&doc.validated?'var(--green)':k==='État'?'var(--amber)':'var(--muted)', fontWeight:k==='Montant TTC'?600:400, maxWidth:180, textAlign:'right', wordBreak:'break-word' }}>{v || '—'}</span>
                  </div>
                ))}
              </div>
              {doc.notes && (
                <div style={{ marginTop:12, padding:10, background:'var(--surf2)', border:'1px solid var(--brd)' }}>
                  <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1.5, textTransform:'uppercase', marginBottom:4 }}>Notes internes</div>
                  <div style={{ fontSize:11, color:'var(--muted)', lineHeight:1.6 }}>{doc.notes}</div>
                </div>
              )}
            </div>
          )}

          {tab==='resume' && (
            <div style={{ flex:1, overflowY:'auto', padding:16 }}>
              <div className="ai-box">
                <div className="ai-box-title">Synthèse IA</div>
                <div style={{ fontSize:12, color:'var(--txt-hi)', lineHeight:1.8 }}>{doc.resume || 'Aucune synthèse disponible.'}</div>
              </div>
              {doc.objet && doc.objet !== '—' && (
                <div style={{ padding:'10px 12px', background:'var(--surf2)', border:'1px solid var(--brd)', marginTop:10 }}>
                  <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1.5, textTransform:'uppercase', marginBottom:4 }}>Objet de la prestation</div>
                  <div style={{ fontSize:11, color:'var(--muted)', lineHeight:1.6 }}>{doc.objet}</div>
                </div>
              )}
              <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginTop:14 }}>
                {[['Confiance extraction', (doc.confiance||'—')+' %', doc.confiance>=90?'var(--green)':doc.confiance>=70?'var(--amber)':'var(--red)'], ['Zone actuelle', doc.zone.toUpperCase(), doc.zone==='gold'?'#d97706':doc.zone==='silver'?'#94a3b8':'#b45309'], ['État validation', doc.validated?'Validé':'En attente', doc.validated?'var(--green)':'var(--amber)']].map(([l,v,c])=>(
                  <div key={l} style={{ padding:'10px 12px', background:'var(--surf2)', border:'1px solid var(--brd)', textAlign:'center' }}>
                    <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:1.5, textTransform:'uppercase', marginBottom:4 }}>{l}</div>
                    <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700, fontSize:16, color:c }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
