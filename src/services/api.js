
export const MAX_FILE_MB = 20;
export const MAX_FILE_SIZE_MB = MAX_FILE_MB;
export const MAX_FILE_SIZE = MAX_FILE_MB * 1024 * 1024;
const DEFAULT_AI_MAX_TOKENS = 1200;
const TOKENS_EXTRACT = 2048;
const TOKENS_VERIFY = 1000;
const TOKENS_COMPLIANCE = 1200;
const TOKENS_COMPARE = 1400;
const TOKENS_SUPPLIER_SCORE = 1000;
export const getToken = () => localStorage.getItem('df_token');
export const setToken = t => localStorage.setItem('df_token', t);
export const clearToken = () => localStorage.removeItem('df_token');
export const getUser = () => {
  try {
    const t = getToken(); if (!t) return null;
    if (t.startsWith('local.')) {
      const p = JSON.parse(atob(t.split('.')[1]));
      if (p.exp < Date.now()) { clearToken(); return null; }
      return p;
    }
    const p = JSON.parse(atob(t.split('.')[1]));
    if (p.exp * 1000 < Date.now()) { clearToken(); return null; }
    return p;
  } catch { return null; }
};
export const isAuthenticated = () => !!getUser();

function authHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` };
}

async function apiFetch(url, opts = {}) {
  const res = await fetch(url, { headers: authHeaders(), ...opts });
  if (res.status === 401) { clearToken(); window.dispatchEvent(new Event('auth:expired')); throw new Error('Session expirée'); }
  if (res.status === 403) throw new Error('Permissions insuffisantes');
  if (res.status === 429) throw new Error('Trop de requêtes — attendez un moment');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}
const LOCAL_USERS = [
  { username: 'admin',     password: 'docflow2024', role: 'admin' },
  { username: 'operateur', password: 'docflow2024', role: 'operateur' },
  { username: 'lecteur',   password: 'docflow2024', role: 'lecteur' },
];

function makeLocalToken(user) {
  const payload = btoa(JSON.stringify({ username: user.username, role: user.role, exp: Date.now() + 8*3600*1000 }));
  return `local.${payload}.sig`;
}

export async function login(username, password) {
  try {
    const res = await fetch('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(2000),
    });
    const data = await res.json();
    if (res.ok) return data;
  } catch {}
  const user = LOCAL_USERS.find(u => u.username === username && u.password === password);
  if (!user) throw new Error('Identifiants incorrects\nEssayez : admin / docflow2024');
  return { token: makeLocalToken(user), user: { username: user.username, role: user.role } };
}
export const getUsers    = () => apiFetch('/api/users');
export const createUser  = (u) => apiFetch('/api/users', { method: 'POST', body: JSON.stringify(u) });
export const deleteUser  = (id) => apiFetch(`/api/users/${id}`, { method: 'DELETE' });
export const getDocs     = () => apiFetch('/api/docs');
export const createDoc   = (d) => apiFetch('/api/docs', { method: 'POST', body: JSON.stringify(toDbDoc(d)) });
export const updateDoc   = (d) => apiFetch(`/api/docs/${d.id}`, { method: 'PUT', body: JSON.stringify(toDbDoc(d)) });
export const deleteDocApi = (id) => apiFetch(`/api/docs/${id}`, { method: 'DELETE' });
export const getHistory  = (docId) => apiFetch('/api/history' + (docId ? `?doc_id=${docId}` : ''));

const DEMO_EXTRACTIONS = {
  'facture_orange_pro_valide.pdf': {
    type: 'FACTURE',
    fournisseur: 'ORANGE',
    siren: '380129866',
    siret: '38012986600034',
    numDoc: 'F2024-ORANGE-001',
    montantHT: '250,00 €',
    montantTVA: '50,00 €',
    montantTTC: '300,00 €',
    tvaRate: '20%',
    date: '10/01/2024',
    dateEcheance: '10/02/2024',
    iban: 'FR76 3000 4000 5000 6000 7000 189',
    adresse: '111 Quai du President Roosevelt, 92130 Issy-les-Moulineaux',
    objet: 'Abonnement telecom professionnel',
    anomalies: [],
    confiance: 98,
    resume: 'Facture Orange valide sans anomalie evidente',
  },
  'facture_techno_solutions_frauduleuse.pdf': {
    type: 'FACTURE',
    fournisseur: 'TECHNO SOLUTIONS SAS',
    siren: '791243516',
    siret: '79124351900087',
    numDoc: 'FAC-2024-892',
    montantHT: '40 166,67 €',
    montantTVA: '8 033,33 €',
    montantTTC: '48 200,00 €',
    tvaRate: '20%',
    date: '15/02/2024',
    dateEcheance: '15/03/2024',
    iban: 'LT12 1000 0111 0100 1000',
    adresse: '8 Impasse du Commerce, 93200 Saint-Denis',
    objet: 'Conseil en transformation digitale',
    anomalies: [
      'SIRET incoherent',
      'IBAN etranger suspect',
    ],
    confiance: 94,
    resume: 'Facture avec SIRET incoherent et IBAN etranger',
  },
  '09_attestation_urssaf_valide.pdf': {
    type: 'ATTESTATION',
    fournisseur: 'URSSAF',
    siren: '130025265',
    siret: '13002526500013',
    numDoc: '—',
    montantHT: '—',
    montantTVA: '—',
    montantTTC: '—',
    tvaRate: '—',
    date: '01/01/2024',
    dateEcheance: '31/03/2024',
    iban: '—',
    adresse: '—',
    objet: 'Attestation de vigilance sociale',
    anomalies: [],
    confiance: 99,
    resume: 'Attestation URSSAF valide sur la periode',
  },
  '10_attestation_urssaf_expiree_anomalie.pdf': {
    type: 'ATTESTATION',
    fournisseur: 'URSSAF',
    siren: '130025265',
    siret: '13002526500013',
    numDoc: '—',
    montantHT: '—',
    montantTVA: '—',
    montantTTC: '—',
    tvaRate: '—',
    date: '01/01/2023',
    dateEcheance: '31/03/2023',
    iban: '—',
    adresse: '—',
    objet: 'Attestation de vigilance sociale',
    anomalies: ['Attestation URSSAF expiree'],
    confiance: 97,
    resume: 'Attestation URSSAF expiree avec anomalie de validite',
  },
};

export function getDemoExtraction(fileName = '') {
  return DEMO_EXTRACTIONS[String(fileName || '').trim().toLowerCase()] || null;
}

export function normalizeDocType(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return 'AUTRE';

  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');

  if (normalized.includes('FACTURE') || normalized.includes('INVOICE')) return 'FACTURE';
  if (normalized.includes('DEVIS') || normalized.includes('QUOTE')) return 'DEVIS';
  if (normalized.includes('ATTESTATION') || normalized.includes('URSSAF')) return 'ATTESTATION';
  if (normalized.includes('CONTRAT') || normalized.includes('CONTRACT')) return 'CONTRAT';
  if (normalized.includes('KBIS') || normalized.includes('EXTRAITK') || normalized.includes('RCS')) return 'KBIS';
  return 'AUTRE';
}

function toDbDoc(d) {
  return {
    id: d.id, name: d.name, type: normalizeDocType(d.type), zone: d.zone,
    fournisseur: d.fournisseur, siren: d.siren, siret: d.siret,
    num_doc: d.numDoc, montant_ht: d.montantHT, montant_tva: d.montantTVA,
    montant_ttc: d.montantTTC, tva_rate: d.tvaRate, date_doc: d.date,
    date_echeance: d.dateEcheance, iban: d.iban, adresse: d.adresse,
    objet: d.objet, confiance: parseInt(d.confiance) || 0,
    anomalie: d.anomalie, anomalie_msg: d.anomalieMsg,
    resume: d.resume, validated: d.validated, notes: d.notes || '',
  };
}

export function fromDbDoc(d) {
  return {
    id: d.id, name: d.name, type: normalizeDocType(d.type), zone: d.zone,
    fournisseur: d.fournisseur, siren: d.siren, siret: d.siret,
    numDoc: d.num_doc, montantHT: d.montant_ht, montantTVA: d.montant_tva,
    montantTTC: d.montant_ttc, tvaRate: d.tva_rate, date: d.date_doc,
    dateEcheance: d.date_echeance, iban: d.iban, adresse: d.adresse,
    objet: d.objet, confiance: d.confiance, anomalie: d.anomalie,
    anomalieMsg: d.anomalie_msg, resume: d.resume,
    validated: d.validated, notes: d.notes,
    addedAt: d.added_at, updatedAt: d.updated_at,
  };
}
export function validateSiren(siren) {
  if (!siren || siren === '—') return { valid: null, reason: '' };
  const c = siren.replace(/\s/g, '');
  if (!/^\d{9}$/.test(c)) return { valid: false, reason: 'Format invalide (9 chiffres)' };
  let s = 0;
  for (let i = 0; i < 9; i++) { let d = +c[i]; if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } s += d; }
  return s % 10 === 0 ? { valid: true, reason: '' } : { valid: false, reason: 'Clé de contrôle invalide' };
}
export function detectMime(file) {
  if (file.type && file.type !== '' && file.type !== 'application/octet-stream') return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  return { pdf:'application/pdf', jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', tiff:'image/tiff', tif:'image/tiff', webp:'image/webp' }[ext] || 'application/octet-stream';
}

function toBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = () => rej(new Error('Lecture fichier impossible'));
    r.readAsDataURL(file);
  });
}
export const getApiKey   = () => localStorage.getItem('df_api_key') || '';
export const setApiKey   = k => localStorage.setItem('df_api_key', k);
export const clearApiKey = () => localStorage.removeItem('df_api_key');

function parseAiResponse(data) {
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
    || data?.choices?.[0]?.message?.content
    || '{}';
  const clean = raw.replace(/^```json\s*/m,'').replace(/^```\s*/m,'').replace(/```\s*$/m,'').trim();
  try { return JSON.parse(clean); }
  catch {
    const m = clean.match(/\{[\s\S]*\}/);
    if (m) try { return JSON.parse(m[0]); } catch {}
    console.error('Réponse IA brute:', raw.substring(0,300));
    throw new Error('Réponse IA non parseable (JSON invalide)');
  }
}

function normalizeAiErrorMessage(message = '') {
  const msg = String(message || '');
  if (!msg) return 'Erreur IA inconnue';
  if (msg.includes('RESOURCE_EXHAUSTED') || /quota/i.test(msg))
    return 'Quota IA temporairement depasse. Redemarrez le serveur si vous venez de changer la cle, sinon verifiez vos limites fournisseur.';
  if (msg.includes('rate limit') || msg.includes('Too Many Requests'))
    return 'Trop de requetes IA - reessayez dans quelques instants';
  if (msg.includes('Invalid API Key') || msg.includes('invalid_api_key') || msg.includes('Unauthorized'))
    return 'Cle API IA invalide ou inactive';
  if (msg.includes('capacity_exceeded'))
    return 'Capacite fournisseur temporairement indisponible - reessayez dans quelques instants';
  return msg;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
function toAiContents(messages, system) {
  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: Array.isArray(m.content)
      ? m.content.map(c => {
          if (c.type === 'text') return { text: c.text };
          if (c.type === 'document' || c.type === 'image') {
            return { inlineData: { mimeType: c.source?.media_type, data: c.source?.data } };
          }
          if (c.inlineData) return c;
          return { text: '' };
        })
      : [{ text: m.content }],
  }));
  return {
    contents,
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
  };
}

async function aiCall(messages, system, maxTokens = DEFAULT_AI_MAX_TOKENS) {
  const body = JSON.stringify({ max_tokens: maxTokens, system, messages });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('/api/ai/messages', {
        method: 'POST',
        headers: authHeaders(),
        body,
        signal: AbortSignal.timeout(90000),
      });
      if (res.status === 401) {
        clearToken();
        window.dispatchEvent(new Event('auth:expired'));
        throw new Error('Session expirée');
      }
      if (res.status === 429) {
        const e = await res.json().catch(() => ({}));
        if (attempt === 0) {
          await sleep(1800);
          continue;
        }
        throw new Error(normalizeAiErrorMessage(e.error || ''));
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(normalizeAiErrorMessage(data.error || `Erreur ${res.status}`));
      if (data.candidates?.[0]?.finishReason === 'SAFETY') throw new Error('Réponse bloquee par les filtres IA');
      return parseAiResponse(data);
    } catch (err) {
      if (attempt === 0 && (err.name === 'TimeoutError' || err.message === 'Failed to fetch' || err.message.includes('NetworkError'))) {
        await sleep(1200);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Service IA indisponible');
}
const SYS_EXTRACT = "Tu es un moteur d'extraction documentaire français. Réponds UNIQUEMENT en JSON valide, sans texte ni markdown.";

const PROMPT_EXTRACT = `Extrais toutes les informations visibles de ce document administratif français.
Réponds UNIQUEMENT avec ce JSON (mets "—" pour les champs absents) :
{"type":"FACTURE","fournisseur":"Raison sociale","siren":"9 chiffres ou —","siret":"14 chiffres ou —","numDoc":"N° ou —","montantHT":"ex: 1 000,00 € ou —","montantTVA":"ex: 200,00 € ou —","montantTTC":"ex: 1 200,00 € ou —","tvaRate":"20% ou —","date":"JJ/MM/AAAA ou —","dateEcheance":"JJ/MM/AAAA ou —","iban":"IBAN complet ou —","adresse":"Adresse complète ou —","objet":"Nature prestation","anomalies":[],"confiance":95,"resume":"Une phrase résumant ce document"}
Types valides: FACTURE, DEVIS, ATTESTATION, CONTRAT, KBIS, AUTRE.`;
export async function analyserDocument(file, onStep) {
  if (file.size > MAX_FILE_SIZE) throw new Error(`Fichier trop volumineux (${(file.size/1024/1024).toFixed(1)} Mo — max ${MAX_FILE_MB} Mo)`);

  const mime = detectMime(file);
  const readable = mime.startsWith('image/') || mime === 'application/pdf';

  onStep('Lecture du fichier...');

  let parts;
  if (readable) {
    const b64 = await toBase64(file);
    onStep('Envoi au serveur pour analyse...');
    parts = [
      { inlineData: { mimeType: mime, data: b64 } },
      { text: PROMPT_EXTRACT },
    ];
  } else {
    parts = [{ text: `Nom du fichier: "${file.name}"\n${PROMPT_EXTRACT}` }];
  }

  onStep('Extraction IA en cours... (10-20 s)');

  return aiCall(
    [{ role: 'user', content: parts }],
    SYS_EXTRACT,
    TOKENS_EXTRACT
  );
}

export async function verifierCoherence(docs) {
  const payload = docs.map(d => ({ id: d.id, type: d.type, fournisseur: d.fournisseur, siren: d.siren, siret: d.siret, iban: d.iban, montantTTC: d.montantTTC, date: d.date }));
  return aiCall([{ role: 'user', content: `Analyse ${docs.length} documents. Détecte toutes les incohérences.\nDocuments: ${JSON.stringify(payload)}\nRéponds UNIQUEMENT en JSON:\n{"alertes":[{"docIds":["id1"],"gravite":"critique","titre":"Titre","detail":"Explication","action":"Action"}],"resume":"Synthèse","scoreIntegrite":87}` }], "Expert anti-fraude documentaire. Réponds UNIQUEMENT en JSON valide.", TOKENS_VERIFY);
}

export async function genererConformite(docs, fournisseurs) {
  return aiCall([{ role: 'user', content: `Génère un rapport de conformité réglementaire.\nDocuments (${docs.length}): ${JSON.stringify(docs.map(d => ({ type: d.type, fournisseur: d.fournisseur, anomalie: d.anomalie, zone: d.zone })))}\nFournisseurs (${fournisseurs.length}): ${JSON.stringify(fournisseurs.map(f => ({ nom: f.nom, siren: f.siren, anomalie: f.anomalie })))}\nRéponds UNIQUEMENT en JSON:\n{"score":72,"niveau":"Insuffisant","resumeExecutif":"2-3 phrases","pointsForts":[],"lacunes":[],"actions":[{"priorite":"haute","action":"Action","deadline":"Délai"}],"alerteFraude":false,"detailFraude":""}` }], "Expert conformité administrative française. Réponds UNIQUEMENT en JSON valide.", TOKENS_COMPLIANCE);
}

export async function comparerDocuments(docA, docB) {
  const strip = d => ({
    id: d.id, nom: d.name, type: d.type,
    fournisseur: d.fournisseur || '—', siren: d.siren || '—', siret: d.siret || '—',
    iban: d.iban || '—', montantHT: d.montantHT || '—', montantTTC: d.montantTTC || '—',
    tvaRate: d.tvaRate || '—', date: d.date || '—', dateEcheance: d.dateEcheance || '—',
    adresse: d.adresse || '—', objet: d.objet || '—',
    anomalie_detectee: d.anomalie || false, detail_anomalie: d.anomalieMsg || '',
    zone: d.zone || 'bronze', confiance_extraction: d.confiance || 0,
  });

  const prompt = `Tu es un expert anti-fraude documentaire. Compare ces deux documents et détecte TOUTES les incohérences, même mineures.

DOCUMENT A:
${JSON.stringify(strip(docA), null, 2)}

DOCUMENT B:
${JSON.stringify(strip(docB), null, 2)}

Instructions:
- Compare CHAQUE champ un par un
- Un IBAN commencant par LT, DE, etc. (non FR) sur une facture francaise est TOUJOURS suspect, gravite critique
- Des SIRET différents pour le même fournisseur = fraude probable
- Un montant TTC incohérent avec HT+TVA = fraude comptable
- Si anomalie_detectee=true sur un doc, explique le risque
- Sois exhaustif, ne rate aucune différence

Réponds UNIQUEMENT avec ce JSON valide, rien d'autre:
{"compatible":false,"score_confiance":25,"verdict":"FRAUDE_PROBABLE","recommandation":"Action à mener","incoherences":[{"champ":"siret","label":"SIRET","valeurA":"val A","valeurB":"val B","gravite":"critique","explication":"Explication","risque":"Risque"}],"points_communs":["Point commun"],"alertes_specifiques":["Alerte"]}
Verdicts: COHERENT | ATTENTION | SUSPICION_FRAUDE | FRAUDE_PROBABLE`;

  return aiCall(
    [{ role: 'user', content: prompt }],
    'Expert anti-fraude documentaire français. Réponds UNIQUEMENT en JSON valide sans markdown.',
    TOKENS_COMPARE
  );
}

export async function scorerFournisseur(fournisseur, docs) {
  return aiCall(
    [{ role: 'user', content:
      `Calcule un score de risque pour ce fournisseur.\n` +
      `Fournisseur: ${JSON.stringify({ nom: fournisseur.nom, siren: fournisseur.siren, totalCA: fournisseur.total, nbDocs: fournisseur.docs.length, anomalies: fournisseur.docs.filter(d=>d.anomalie).length })}\n` +
      `Documents: ${JSON.stringify(docs.map(d=>({ type:d.type, montantTTC:d.montantTTC, anomalie:d.anomalie, iban:d.iban, date:d.date })))}\n` +
      `Réponds UNIQUEMENT en JSON:\n` +
      `{"score":42,"niveau":"MOYEN","facteurs":[{"label":"IBAN étranger","impact":-20,"detail":"IBAN lituanien suspect"}],"points_positifs":["SIREN valide"],"recommandations":["Vérifier IBAN"],"diligence_requise":true}\n` +
      `Niveaux: FAIBLE (80-100), ACCEPTABLE (60-79), MOYEN (40-59), ÉLEVÉ (20-39), CRITIQUE (0-19).`
    }],
    "Expert conformité et gestion du risque fournisseur. Réponds UNIQUEMENT en JSON valide.",
    TOKENS_SUPPLIER_SCORE
  );
}
