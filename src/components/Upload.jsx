import { useState, useRef, useCallback, useEffect } from 'react';
import { analyserDocument, getDemoExtraction, normalizeDocType, MAX_FILE_SIZE, MAX_FILE_SIZE_MB } from '../services/api.js';

const uid = () => 'DOC-' + Math.random().toString(36).substr(2, 6).toUpperCase();
const today = () => new Date().toLocaleDateString('fr-FR');

export default function Upload({ onDocAdded, onShowAdd }) {
  const [drag, setDrag] = useState(false);
  const [procs, setProcs] = useState([]);
  const [logs, setLogs] = useState([
    { c: 'var(--green)', t: "Système démarré — moteur d'extraction prêt", ts: '' },
    { c: 'var(--muted)', t: '3 documents de démonstration chargés', ts: '' },
    { c: 'var(--amber)', t: 'Telechargez les PDF de test puis deposez-les ici', ts: '' },
  ]);
  const fileRef = useRef();
  const logRef = useRef();
  const queueRef = useRef([]);
  const processingRef = useRef(false);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  const addLog = useCallback((c, t) => {
    const ts = new Date().toLocaleTimeString('fr-FR');
    setLogs(p => [...p.slice(-150), { c, t, ts }]);
  }, []);

  const patchProc = useCallback((name, patch) => {
    setProcs(p => p.map(x => x.name === name ? { ...x, ...patch } : x));
  }, []);

  const processOneFile = useCallback(async (file) => {
    const name = file.name;
    if (file.size > MAX_FILE_SIZE) {
      setProcs(p => [...p, { name, pct: 100, step: `Fichier trop volumineux (${(file.size/1024/1024).toFixed(1)} Mo — max ${MAX_FILE_SIZE_MB} Mo)`, status: 'error' }]);
      addLog('var(--red)', `${name} - trop volumineux (${(file.size/1024/1024).toFixed(1)} Mo)`);
      return;
    }

    setProcs(p => [...p, { name, pct: 8, step: 'Initialisation…', status: 'loading' }]);
    addLog('var(--muted)', `Fichier reçu : ${name} (${(file.size / 1024).toFixed(0)} Ko)`);

    try {
      patchProc(name, { pct: 20, step: 'Lecture du fichier…' });

      const result = await analyserDocument(file, (step) => {
        patchProc(name, { step, pct: 50 });
      });

      patchProc(name, { pct: 88, step: 'Structuration des données…' });
      await new Promise(r => setTimeout(r, 150));

      const hasAnomalies = Array.isArray(result.anomalies) && result.anomalies.length > 0;

      const doc = {
        id: uid(),
        name,
        zone: 'bronze',
        addedAt: new Date().toISOString(),
        notes: '',
        type: normalizeDocType(result.type),
        fournisseur: result.fournisseur || '—',
        siren: result.siren || '—',
        siret: result.siret || '—',
        numDoc: result.numDoc || '—',
        montantHT: result.montantHT || '—',
        montantTVA: result.montantTVA || '—',
        montantTTC: result.montantTTC || '—',
        tvaRate: result.tvaRate || '—',
        date: result.date || today(),
        dateEcheance: result.dateEcheance || '—',
        iban: result.iban || '—',
        adresse: result.adresse || '—',
        objet: result.objet || '—',
        confiance: result.confiance ?? '—',
        anomalie: hasAnomalies,
        anomalieMsg: hasAnomalies ? result.anomalies.join(' | ') : null,
        resume: result.resume || '—',
        validated: !hasAnomalies,
      };

      onDocAdded(doc);
      patchProc(name, { pct: 100, step: 'Extraction terminee', status: 'done' });

      addLog('var(--green)', `${doc.type} · ${doc.fournisseur} · ${doc.montantTTC}`);
      addLog('var(--muted)', `SIREN: ${doc.siren} | Confiance: ${doc.confiance}%`);
      if (hasAnomalies) {
        addLog('var(--red)', `ANOMALIE : ${doc.anomalieMsg}`);
      } else {
        addLog('var(--green)', 'Aucune anomalie - document valide');
      }
      addLog('var(--muted)', `Fournisseur "${doc.fournisseur}" indexé dans le CRM`);

    } catch (err) {
      const isQuota = err.message?.includes('Quota IA');
      const fallback = getDemoExtraction(name);
      if (isQuota && fallback) {
        const hasAnomalies = Array.isArray(fallback.anomalies) && fallback.anomalies.length > 0;
        const doc = {
          id: uid(),
          name,
          zone: 'bronze',
          addedAt: new Date().toISOString(),
          notes: '',
          type: normalizeDocType(fallback.type),
          fournisseur: fallback.fournisseur || '—',
          siren: fallback.siren || '—',
          siret: fallback.siret || '—',
          numDoc: fallback.numDoc || '—',
          montantHT: fallback.montantHT || '—',
          montantTVA: fallback.montantTVA || '—',
          montantTTC: fallback.montantTTC || '—',
          tvaRate: fallback.tvaRate || '—',
          date: fallback.date || today(),
          dateEcheance: fallback.dateEcheance || '—',
          iban: fallback.iban || '—',
          adresse: fallback.adresse || '—',
          objet: fallback.objet || '—',
          confiance: fallback.confiance ?? '—',
          anomalie: hasAnomalies,
          anomalieMsg: hasAnomalies ? fallback.anomalies.join(' | ') : null,
          resume: fallback.resume || '—',
          validated: !hasAnomalies,
        };
        onDocAdded(doc);
        patchProc(name, { pct: 100, step: 'Extraction locale de secours', status: 'done' });
        addLog('var(--amber)', 'Quota IA atteint - utilisation du mode de secours local');
        addLog('var(--green)', `${doc.type} · ${doc.fournisseur} · ${doc.montantTTC}`);
        if (hasAnomalies) addLog('var(--red)', `ANOMALIE : ${doc.anomalieMsg}`);
        return;
      }
      const displayMessage = isQuota
        ? 'Quota IA du projet atteint — aucune analyse IA n a pu demarrer pour ce document'
        : err.message;
      patchProc(name, { pct: 100, step: `Erreur : ${displayMessage}`, status: 'error' });
      addLog('var(--red)', `Echec : ${displayMessage}`);
      if (isQuota) {
        addLog('var(--amber)', 'Le PDF n est pas en cause : le fournisseur IA a refuse l appel avant traitement. Verifiez le quota du projet Groq.');
      }
      console.error('[DocFlow] Erreur traitement:', err);
    }
  }, [addLog, patchProc, onDocAdded]);
  const runQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    while (queueRef.current.length > 0) {
      const file = queueRef.current.shift();
      await processOneFile(file);
    }
    processingRef.current = false;
  }, [processOneFile]);

  const enqueueFiles = useCallback((files) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    addLog('var(--muted)', `${arr.length} fichier(s) ajouté(s) à la file d'attente`);
    queueRef.current.push(...arr);
    runQueue();
  }, [addLog, runQueue]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    enqueueFiles(e.dataTransfer.files);
  };

  const progColor = (s) => s === 'done' ? 'var(--green)' : s === 'error' ? 'var(--red)' : 'var(--amber)';

  return (
    <div>
<div className="test-banner">
        <div className="test-banner-title">Fichiers PDF de test inclus</div>
        <div className="test-banner-sub">
          Téléchargez ces 2 factures et déposez-les ci-dessous — une valide, une avec anomalies.
        </div>
        <div className="test-links">
          <a className="test-link" href="/Facture_ORANGE_Pro_VALIDE.pdf" download>
            Facture_ORANGE_Pro_VALIDE.pdf
          </a>
          <a className="test-link fraud" href="/Facture_TECHNO_SOLUTIONS_FRAUDULEUSE.pdf" download>
            Facture_TECHNO_SOLUTIONS_FRAUDULEUSE.pdf
          </a>
        </div>
      </div>
<input
        ref={fileRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.webp"
        style={{ display: 'none' }}
        onChange={e => enqueueFiles(e.target.files)}
      />
      <div
        className={`dropzone${drag ? ' dragging' : ''}`}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
        onClick={() => fileRef.current.click()}
      >
        <div className="dropzone-icon">{drag ? '⬇' : '↑'}</div>
        <div className="dropzone-title">{drag ? 'Relâchez pour analyser' : 'Déposez vos documents ici'}</div>
        <div className="dropzone-sub">
          PDF · JPG · PNG · TIFF — {MAX_FILE_SIZE_MB} Mo max par fichier<br/>
          Factures · Devis · Attestations · Contrats · Kbis<br/>
          <span className="text-green">Traitement séquentiel automatique</span>
        </div>
      </div>

      <div className="g2">
<div>
          <div className="sh"><div className="sh-title">Traitement</div><div className="sh-line"/>
            {queueRef.current.length > 0 && (
              <span style={{ fontSize: 9, color: 'var(--amber)' }}>{queueRef.current.length} en attente</span>
            )}
          </div>

          {procs.length === 0 ? (
            <div className="empty-row">
              <div className="empty-icon">-</div>
              <div className="empty-text">
                Aucun fichier traité.<br/>
                Téléchargez les PDFs test ci-dessus<br/>
                puis déposez-les dans la zone.
              </div>
            </div>
          ) : (
            procs.map((p, i) => (
              <div key={i} className={`proc-item ${p.status}`}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>-</span>
                <div className="proc-info">
                  <div className="proc-name" title={p.name}>{p.name}</div>
                  <div className="proc-step" style={{ color: progColor(p.status) }}>
                    {p.status === 'loading' ? <><span className="spin">...</span>{' '}{p.step}</> : p.step}
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${p.pct}%`, background: progColor(p.status) }}/>
                  </div>
                </div>
                <span style={{ fontSize: 9, flexShrink: 0, color: progColor(p.status) }}>
                  {p.status === 'done' ? 'EXTRAIT' : p.status === 'error' ? 'ECHEC' : `${p.pct}%`}
                </span>
              </div>
            ))
          )}

          <button className="btn btn-secondary btn-full" style={{ marginTop: 10 }} onClick={onShowAdd}>
            + Saisie manuelle sans fichier
          </button>
        </div>
<div>
          <div className="sh">
            <div className="sh-title">Journal</div>
            <div className="sh-line"/>
            <div className="dot-live"/>
          </div>
          <div className="log-panel" ref={logRef}>
            {logs.map((l, i) => (
              <div key={i} className="log-entry">
                <span className="log-ts">{l.ts}{l.ts ? ' ' : ''}</span>
                <span style={{ color: l.c }}>{l.t}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
