-- ═══════════════════════════════════════════════════════════════════
--  DocFlow Intelligence v3 — Schéma Supabase
--  Copiez ce contenu dans : Supabase → SQL Editor → New query → Run
-- ═══════════════════════════════════════════════════════════════════

-- ── UTILISATEURS ──────────────────────────────────────────────────
create table if not exists docflow_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  role text not null default 'operateur' check (role in ('admin','operateur','lecteur')),
  created_at timestamptz default now(),
  last_login timestamptz
);

-- Insérer un admin par défaut (mot de passe: docflow2024)
-- Hash bcrypt de "docflow2024" (cost 10)
insert into docflow_users (username, password_hash, role)
values ('admin', '$2b$10$rOzJqQZKqUoQKyC5Q3GZIO3QWnVqPf7WKP0KQVqOhGpD2T6kJmNRy', 'admin')
on conflict (username) do nothing;

-- ── DOCUMENTS ─────────────────────────────────────────────────────
create table if not exists docflow_docs (
  id text primary key,
  name text not null,
  type text not null default 'AUTRE',
  zone text not null default 'bronze' check (zone in ('bronze','silver','gold')),
  fournisseur text default '—',
  siren text default '—',
  siret text default '—',
  num_doc text default '—',
  montant_ht text default '—',
  montant_tva text default '—',
  montant_ttc text default '—',
  tva_rate text default '—',
  date_doc text default '—',
  date_echeance text default '—',
  iban text default '—',
  adresse text default '—',
  objet text default '—',
  confiance int default 0,
  anomalie boolean default false,
  anomalie_msg text,
  resume text,
  validated boolean default false,
  notes text default '',
  added_by uuid references docflow_users(id),
  added_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ── HISTORIQUE ────────────────────────────────────────────────────
create table if not exists docflow_history (
  id uuid primary key default gen_random_uuid(),
  doc_id text references docflow_docs(id) on delete cascade,
  user_id uuid references docflow_users(id),
  username text not null,
  action text not null,   -- 'created','updated','promoted','deleted','anomaly_cleared'
  details jsonb,
  created_at timestamptz default now()
);

-- ── INDEXES ───────────────────────────────────────────────────────
create index if not exists idx_docs_zone on docflow_docs(zone);
create index if not exists idx_docs_type on docflow_docs(type);
create index if not exists idx_docs_anomalie on docflow_docs(anomalie);
create index if not exists idx_history_doc_id on docflow_history(doc_id);
create index if not exists idx_history_created_at on docflow_history(created_at desc);

-- ── RLS désactivé pour simplifier (activer en prod avec policies) ──
alter table docflow_users disable row level security;
alter table docflow_docs disable row level security;
alter table docflow_history disable row level security;

-- ── DOCS DE DÉMO ──────────────────────────────────────────────────
insert into docflow_docs (id, name, type, zone, fournisseur, siren, siret, num_doc, montant_ht, montant_ttc, tva_rate, date_doc, iban, objet, confiance, anomalie, resume, validated, notes)
values
  ('DEMO-001','Facture_EDF_Jan2024.pdf','FACTURE','gold','EDF SA','552081317','55208131700070','FAC-2024-847','1 535,42 €','1 842,50 €','20%','15/01/2024','FR76 3000 4028 3700 0047 83',"Fourniture d'électricité janvier 2024",99,false,"Facture EDF pour fourniture d'électricité — janvier 2024",true,''),
  ('DEMO-002','Attestation_URSSAF_Q1.pdf','ATTESTATION','gold','URSSAF IDF','130025265','13002526500013','—','—','—','—','01/01/2024','—','Attestation de vigilance sociale',99,false,'Attestation URSSAF de vigilance valide — Q1 2024',true,''),
  ('DEMO-003','Facture_TECHNO_FRAUDULEUSE.pdf','FACTURE','bronze','TECHNO SOLUTIONS SAS','791243516','79124351900087','FAC-2024-892','40 166,67 €','48 200,00 €','20%','15/02/2024','LT12 1000 0111 0100 1000','Conseil en transformation digitale',94,true,'SIRET incohérent et IBAN étranger — risque fraude élevé',false,'Vérification urgente')
on conflict (id) do nothing;
