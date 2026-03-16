import { useState, useEffect, useCallback, useRef } from 'react';
import { getDocs, createDoc, updateDoc, deleteDocApi, fromDbDoc } from '../services/api.js';

const LS_KEY = 'df_docs_v4';

const lsRead = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch { return null; }
};
const lsWrite = (docs) => {
  try { localStorage.setItem(LS_KEY, JSON.stringify(docs)); } catch {}
};

export const DEMO_DOCS = [
  { id:'DEMO-001', name:'Facture_EDF_Jan2024.pdf', type:'FACTURE', zone:'gold', fournisseur:'EDF SA', siren:'552081317', siret:'55208131700070', numDoc:'FAC-2024-847', montantHT:'1 535,42 €', montantTVA:'307,08 €', montantTTC:'1 842,50 €', tvaRate:'20%', date:'15/01/2024', dateEcheance:'15/02/2024', iban:'FR76 3000 4028 3700 0047 83', adresse:'22 Av. de Wagram, 75008 Paris', objet:"Fourniture d'électricité janvier 2024", confiance:99, anomalie:false, anomalieMsg:null, resume:"Facture EDF fourniture d'électricité — janvier 2024", validated:true, notes:'', addedAt:'2024-01-15T10:00:00Z' },
  { id:'DEMO-002', name:'Attestation_URSSAF_Q1.pdf', type:'ATTESTATION', zone:'gold', fournisseur:'URSSAF IDF', siren:'130025265', siret:'13002526500013', numDoc:'—', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'01/01/2024', dateEcheance:'31/03/2024', iban:'—', adresse:'—', objet:'Attestation de vigilance sociale', confiance:99, anomalie:false, anomalieMsg:null, resume:'Attestation URSSAF de vigilance valide — Q1 2024', validated:true, notes:'', addedAt:'2024-01-01T08:00:00Z' },
  { id:'DEMO-003', name:'Facture_TECHNO_FRAUDULEUSE.pdf', type:'FACTURE', zone:'bronze', fournisseur:'TECHNO SOLUTIONS SAS', siren:'791243516', siret:'79124351900087', numDoc:'FAC-2024-892', montantHT:'40 166,67 €', montantTVA:'8 033,33 €', montantTTC:'48 200,00 €', tvaRate:'20%', date:'15/02/2024', dateEcheance:'15/03/2024', iban:'LT12 1000 0111 0100 1000', adresse:'8 Impasse du Commerce, 93200 Saint-Denis', objet:'Conseil en transformation digitale', confiance:94, anomalie:true, anomalieMsg:'SIRET facture (79124351900087) ≠ SIRET attestation (79124351600031). IBAN vers banque étrangère (Lituanie) suspect.', resume:'Facture avec SIRET incohérent et IBAN étranger — risque fraude élevé', validated:false, notes:'Vérification urgente', addedAt:'2024-02-15T09:00:00Z' },
  { id:'DEMO-004', name:'Attestation_URSSAF_ALPHA_Q2.pdf', type:'ATTESTATION', zone:'gold', fournisseur:'ALPHA BATIMENT SAS', siren:'433998903', siret:'43399890300021', numDoc:'—', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'18/03/2024', dateEcheance:'30/03/2024', iban:'—', adresse:'12 Rue des Lilas, 69003 Lyon', objet:'Attestation de vigilance sociale', confiance:98, anomalie:false, anomalieMsg:null, resume:'Attestation URSSAF valide mars 2024', validated:true, notes:'', addedAt:'2024-03-18T09:10:00Z' },
  { id:'DEMO-005', name:'Attestation_URSSAF_BETA_Q3.pdf', type:'ATTESTATION', zone:'silver', fournisseur:'BETA SERVICES', siren:'451221784', siret:'45122178400018', numDoc:'—', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'26/03/2024', dateEcheance:'31/03/2024', iban:'—', adresse:'8 Rue Victor Hugo, 33000 Bordeaux', objet:'Attestation de vigilance sociale', confiance:94, anomalie:false, anomalieMsg:null, resume:'Attestation URSSAF valide fin mars 2024', validated:true, notes:'A verifier avec contrat cadre', addedAt:'2024-03-26T10:40:00Z' },
  { id:'DEMO-009', name:'Devis_RENOVA_BUREAUX.pdf', type:'DEVIS', zone:'silver', fournisseur:'RENOVA PRO', siren:'478331650', siret:'47833165000019', numDoc:'DEV-2024-114', montantHT:'8 500,00 €', montantTVA:'1 700,00 €', montantTTC:'10 200,00 €', tvaRate:'20%', date:'12/02/2024', dateEcheance:'12/03/2024', iban:'FR76 1027 8000 0100 1234 5678 901', adresse:'24 Rue Nationale, 59800 Lille', objet:'Travaux de renovation bureaux', confiance:93, anomalie:false, anomalieMsg:null, resume:'Devis de renovation de bureaux', validated:true, notes:'Accepte par direction', addedAt:'2024-02-12T14:20:00Z' },
  { id:'DEMO-010', name:'Devis_SECURITE_RESEAU.pdf', type:'DEVIS', zone:'bronze', fournisseur:'SECURENET', siren:'444556210', siret:'44455621000027', numDoc:'DEV-2024-208', montantHT:'4 200,00 €', montantTVA:'840,00 €', montantTTC:'5 040,00 €', tvaRate:'20%', date:'21/03/2024', dateEcheance:'21/04/2024', iban:'FR76 3000 4000 5000 6000 7000 222', adresse:'17 Rue de la Republique, 69002 Lyon', objet:'Audit securite reseau', confiance:88, anomalie:false, anomalieMsg:null, resume:'Devis pour audit de securite informatique', validated:true, notes:'En attente de bon de commande', addedAt:'2024-03-21T09:50:00Z' },
  { id:'DEMO-014', name:'Contrat_MAINTENANCE_INFRA.pdf', type:'CONTRAT', zone:'gold', fournisseur:'INFRA SYSTEMS', siren:'492118440', siret:'49211844000025', numDoc:'CTR-2024-045', montantHT:'18 000,00 €', montantTVA:'3 600,00 €', montantTTC:'21 600,00 €', tvaRate:'20%', date:'01/02/2024', dateEcheance:'31/01/2025', iban:'FR76 3000 1000 2000 3000 4000 501', adresse:'11 Rue Ampere, 91300 Massy', objet:'Contrat de maintenance infrastructure', confiance:96, anomalie:false, anomalieMsg:null, resume:'Contrat annuel de maintenance informatique', validated:true, notes:'Renouvelable tacitement', addedAt:'2024-02-01T09:00:00Z' },
  { id:'DEMO-015', name:'Contrat_NETTOYAGE_SIEGE.pdf', type:'CONTRAT', zone:'silver', fournisseur:'PROPRETE PLUS', siren:'504981227', siret:'50498122700016', numDoc:'CTR-2024-088', montantHT:'9 600,00 €', montantTVA:'1 920,00 €', montantTTC:'11 520,00 €', tvaRate:'20%', date:'15/03/2024', dateEcheance:'14/03/2025', iban:'FR76 1020 7800 0100 2345 6789 012', adresse:'7 Rue des Artisans, 44000 Nantes', objet:'Contrat de nettoyage du siege', confiance:93, anomalie:false, anomalieMsg:null, resume:'Contrat de nettoyage annuel', validated:true, notes:'Clause de revision annuelle', addedAt:'2024-03-15T12:10:00Z' },
  { id:'DEMO-019', name:'Kbis_ALPHA_BATIMENT.pdf', type:'KBIS', zone:'gold', fournisseur:'ALPHA BATIMENT SAS', siren:'433998903', siret:'43399890300021', numDoc:'KBIS-2024-001', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'11/01/2024', dateEcheance:'—', iban:'—', adresse:'12 Rue des Lilas, 69003 Lyon', objet:'Extrait Kbis', confiance:99, anomalie:false, anomalieMsg:null, resume:'Extrait Kbis a jour', validated:true, notes:'RCS Lyon', addedAt:'2024-01-11T10:00:00Z' },
  { id:'DEMO-020', name:'Kbis_BETA_SERVICES.pdf', type:'KBIS', zone:'silver', fournisseur:'BETA SERVICES', siren:'451221784', siret:'45122178400018', numDoc:'KBIS-2024-002', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'20/02/2024', dateEcheance:'—', iban:'—', adresse:'8 Rue Victor Hugo, 33000 Bordeaux', objet:'Extrait Kbis', confiance:95, anomalie:false, anomalieMsg:null, resume:'Extrait Kbis recent', validated:true, notes:'', addedAt:'2024-02-20T09:20:00Z' },
  { id:'DEMO-021', name:'Devis_CYBER_DEFENSE_ANOMALIE.pdf', type:'DEVIS', zone:'bronze', fournisseur:'CYBER DEFENSE PRO', siren:'512778904', siret:'51277890400042', numDoc:'DEV-2024-337', montantHT:'14 500,00 €', montantTVA:'2 900,00 €', montantTTC:'17 400,00 €', tvaRate:'20%', date:'08/03/2024', dateEcheance:'22/03/2024', iban:'DE89 3704 0044 0532 0130 00', adresse:'5 Rue de l Innovation, 31000 Toulouse', objet:'Mise en conformite securite SI', confiance:82, anomalie:true, anomalieMsg:'IBAN allemand sur devis francais et delai de validite inhabituellement court.', resume:'Devis avec IBAN etranger et signaux de fraude potentiels', validated:false, notes:'Verifier l identite bancaire avant validation', addedAt:'2024-03-08T11:15:00Z' },
  { id:'DEMO-022', name:'Contrat_CONSULTING_INCOHERENT.pdf', type:'CONTRAT', zone:'bronze', fournisseur:'CONSULTING NEXT', siren:'523119847', siret:'52311984700017', numDoc:'CTR-2024-133', montantHT:'22 000,00 €', montantTVA:'4 400,00 €', montantTTC:'26 400,00 €', tvaRate:'20%', date:'27/03/2024', dateEcheance:'26/03/2025', iban:'FR76 3000 5000 7000 9000 1000 333', adresse:'19 Boulevard Voltaire, 75011 Paris', objet:'Contrat de conseil strategique', confiance:79, anomalie:true, anomalieMsg:'SIRET contractuel incoherent avec les informations fournisseur de reference.', resume:'Contrat avec incoherence sur l identifiant legal du fournisseur', validated:false, notes:'Demander un KBIS et un RIB a jour', addedAt:'2024-03-27T16:05:00Z' },
  { id:'DEMO-023', name:'Attestation_URSSAF_EXPIREE_GAMMA.pdf', type:'ATTESTATION', zone:'bronze', fournisseur:'GAMMA INDUSTRIE', siren:'531884209', siret:'53188420900029', numDoc:'—', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'05/03/2024', dateEcheance:'10/03/2024', iban:'—', adresse:'42 Rue des Forges, 57000 Metz', objet:'Attestation de vigilance sociale', confiance:76, anomalie:true, anomalieMsg:'Attestation URSSAF expiree a la date de controle.', resume:'Attestation sociale expiree, piece non conforme', validated:false, notes:'Demander une attestation a jour', addedAt:'2024-03-11T08:45:00Z' },
  { id:'DEMO-024', name:'Kbis_DELTA_SERVICES_OBSOLETE.pdf', type:'KBIS', zone:'bronze', fournisseur:'DELTA SERVICES', siren:'489223761', siret:'48922376100031', numDoc:'KBIS-2023-991', montantHT:'—', montantTVA:'—', montantTTC:'—', tvaRate:'—', date:'09/03/2024', dateEcheance:'—', iban:'—', adresse:'3 Rue du Port, 13002 Marseille', objet:'Extrait Kbis', confiance:81, anomalie:true, anomalieMsg:'Extrait Kbis trop ancien et adresse societaire incoherente avec le dossier fournisseur.', resume:'KBIS obsolete avec incoherence d adresse', validated:false, notes:'Exiger un extrait recent et verifier le siege social', addedAt:'2024-03-09T15:20:00Z' },
];

const DEMO = DEMO_DOCS;
const DEMO_BY_NAME = Object.fromEntries(DEMO_DOCS.map(doc => [doc.name, doc]));

export function useStore() {
  const [docs, setDocs] = useState(() => lsRead() || DEMO);
  const [loading, setLoading] = useState(false);
  const [useRemote, setUseRemote] = useState(false);
  const ready = useRef(false);
  useEffect(() => {
    ready.current = true;
    (async () => {
      try {
        const remote = await getDocs();
        if (Array.isArray(remote) && remote.length > 0) {
          const remoteDocs = remote.map(fromDbDoc).map(doc => {
            const demo = DEMO_BY_NAME[doc.name];
            if (!demo) return doc;
            return {
              ...demo,
              ...doc,
              date: doc.date || demo.date,
              dateEcheance: doc.dateEcheance || demo.dateEcheance,
              montantHT: doc.montantHT || demo.montantHT,
              montantTVA: doc.montantTVA || demo.montantTVA,
              montantTTC: doc.montantTTC || demo.montantTTC,
              tvaRate: doc.tvaRate || demo.tvaRate,
              iban: doc.iban || demo.iban,
              adresse: doc.adresse || demo.adresse,
              objet: doc.objet || demo.objet,
              confiance: doc.confiance || demo.confiance,
              anomalie: typeof doc.anomalie === 'boolean' ? doc.anomalie : demo.anomalie,
              anomalieMsg: doc.anomalieMsg || demo.anomalieMsg,
              resume: doc.resume || demo.resume,
              validated: typeof doc.validated === 'boolean' ? doc.validated : demo.validated,
              notes: doc.notes || demo.notes,
              addedAt: doc.addedAt || demo.addedAt,
            };
          });
          setDocs(remoteDocs);
          lsWrite(remoteDocs);
          setUseRemote(true);
        } else if (Array.isArray(remote)) {
          setUseRemote(true);
          const local = lsRead();
          if (local?.length) {
            for (const doc of local) {
              try { await createDoc(doc); } catch {}
            }
          }
        }
      } catch {
        setUseRemote(false);
      }
    })();
  }, []);
  const addDoc = useCallback(async (doc) => {
    setDocs(prev => {
      const next = [doc, ...prev];
      lsWrite(next);
      return next;
    });
    if (useRemote) { try { await createDoc(doc); } catch (e) { console.warn('Supabase:', e.message); } }
  }, [useRemote]);

  const saveDoc = useCallback(async (doc) => {
    setDocs(prev => {
      const next = prev.map(x => x.id === doc.id ? doc : x);
      lsWrite(next);
      return next;
    });
    if (useRemote) { try { await updateDoc(doc); } catch (e) { console.warn('Supabase:', e.message); } }
  }, [useRemote]);

  const deleteDoc = useCallback(async (id) => {
    setDocs(prev => {
      const next = prev.filter(x => x.id !== id);
      lsWrite(next);
      return next;
    });
    if (useRemote) { try { await deleteDocApi(id); } catch (e) { console.warn('Supabase:', e.message); } }
  }, [useRemote]);

  const promote = useCallback(async (id) => {
    const nextZone = z => z === 'bronze' ? 'silver' : 'gold';
    let promoted = null;
    setDocs(prev => {
      const next = prev.map(d => {
        if (d.id !== id) return d;
        promoted = { ...d, zone: nextZone(d.zone) };
        return promoted;
      });
      lsWrite(next);
      return next;
    });
    if (useRemote && promoted) { try { await updateDoc(promoted); } catch {} }
  }, [useRemote]);

  const clearData = useCallback(() => {
    localStorage.removeItem(LS_KEY);
    lsWrite(DEMO);
    setDocs(DEMO);
  }, []);

  return { docs, loading, useRemote, addDoc, saveDoc, deleteDoc, promote, clearData };
}
