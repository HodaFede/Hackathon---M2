import { useState } from 'react';
import { getApiKey, clearApiKey } from '../services/api.js';

export default function ApiKeyPanel() {
  const [open, setOpen]   = useState(false);
  const hasLegacyKey = !!getApiKey();

  return (
    <div style={{ padding:'10px 16px', borderTop:'1px solid var(--brd)' }}>
      <div onClick={() => setOpen(o => !o)} style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer' }}>
        <div style={{ width:7, height:7, borderRadius:'50%', background: 'var(--green)', flexShrink:0 }}/>
        <span style={{ fontSize:9, color:'var(--dim)', letterSpacing:1, textTransform:'uppercase', flex:1 }}>
          IA Groq via serveur securise
        </span>
        <span style={{ fontSize:9, color:'var(--dim)' }}>Config</span>
      </div>

      {open && (
        <div style={{ marginTop:10, background:'var(--bg)', border:'1px solid var(--brd)', padding:12 }}>
          <div style={{ fontSize:9, color:'var(--muted)', marginBottom:8, lineHeight:1.6 }}>
            Les appels IA passent uniquement par le backend.
            <br/>
            La clé Google n'est plus stockée ni utilisée dans le navigateur.
          </div>
          {hasLegacyKey ? (
            <button className="btn btn-secondary btn-sm" onClick={() => clearApiKey()}>
              Effacer l'ancienne clé locale
            </button>
          ) : (
            <div style={{ fontSize:9, color:'var(--green)' }}>
              Aucune cle locale detectee
            </div>
          )}
        </div>
      )}
    </div>
  );
}
