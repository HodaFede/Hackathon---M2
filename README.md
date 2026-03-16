# Hackathon 2026 - DocFlow v3

Plateforme de traitement automatique de documents administratifs.

## Lancement

```bash
cp .env.example .env
npm install
npm run dev
```

Application web : `http://localhost:5173` (ou un autre port si 5173 est deja pris)

Identifiants par defaut : `admin / docflow2024`

## Supabase

1. Creez un projet sur Supabase
2. Ouvrez le SQL Editor
3. Copiez le contenu de `supabase/schema.sql`
4. Lancez le script
5. Ajoutez les cles dans `.env`

Sans Supabase, les donnees sont stockees en `localStorage`.
Avec Supabase, la base est partagee entre utilisateurs et postes, et l'historique est actif.

## Fonctionnalites

| Element | Detail |
|---------|--------|
| Dashboard | KPIs et graphiques |
| Utilisateurs | Roles admin, operateur, lecteur |
| Historique | Suivi des actions |
| Previsualisation | Apercu PDF et donnees extraites |
| CRM | Regroupement par fournisseur |
| Conformite | Rapport + score |
| IA | Analyse via serveur (Groq) |

## Structure

```text
src/
├── App.jsx
├── services/api.js
├── hooks/useStore.js
├── components/
│   ├── Auth.jsx
│   ├── Layout.jsx
│   ├── Modals.jsx
│   ├── PdfViewer.jsx
│   ├── Upload.jsx
│   ├── Verification.jsx
│   ├── DataLake.jsx
│   ├── CRM.jsx
│   └── Conformite.jsx
└── pages/
    ├── Dashboard.jsx
    ├── Documents.jsx
    ├── Comparaison.jsx
    ├── History.jsx
    ├── Regles.jsx
    └── Users.jsx
```
