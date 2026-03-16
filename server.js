import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const app = express()
const PORT = process.env.PORT || 3001

const GROQ_MODEL = process.env.GROQ_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct'
const GROQ_API_KEY = process.env.GROQ_API_KEY || ''
const DEFAULT_MAX_OUTPUT_TOKENS = 1200

const hasSupabaseConfig = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_SERVICE_KEY &&
  !process.env.SUPABASE_URL.includes('VOTRE_PROJET')
)

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }))
app.use(express.json({ limit: '25mb' }))

const sb = hasSupabaseConfig
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  : null

const rateLimits = new Map()
const TRACKED_DOC_FIELDS = [
  'name',
  'type',
  'zone',
  'fournisseur',
  'siren',
  'siret',
  'num_doc',
  'montant_ht',
  'montant_tva',
  'montant_ttc',
  'tva_rate',
  'date_doc',
  'date_echeance',
  'iban',
  'adresse',
  'objet',
  'confiance',
  'anomalie',
  'anomalie_msg',
  'resume',
  'validated',
  'notes'
]

function rateLimit(max, windowMs) {
  return (req, res, next) => {

    const key = req.ip + req.path
    const now = Date.now()

    const entry = rateLimits.get(key) || {
      count: 0,
      start: now
    }

    if (now - entry.start > windowMs) {
      entry.count = 0
      entry.start = now
    }

    entry.count++
    rateLimits.set(key, entry)

    if (entry.count > max) {
      return res.status(429).json({
        error: 'Trop de requêtes — réessayez plus tard'
      })
    }

    next()
  }
}

const requireAuth = (roles = []) => (req, res, next) => {

  const auth = req.headers.authorization

  if (!auth?.startsWith('Bearer '))
    return res.status(401).json({ error: 'Non authentifié' })

  try {

    const payload = jwt.verify(
      auth.slice(7),
      process.env.JWT_SECRET
    )

    if (roles.length && !roles.includes(payload.role)) {
      return res.status(403).json({ error: 'Permissions insuffisantes' })
    }

    req.user = payload
    next()

  } catch {
    res.status(401).json({ error: 'Session expirée' })
  }
}

function sha256(password) {
  return crypto.createHash('sha256').update(password).digest('hex')
}

async function insertHistory(entry) {
  if (!sb) return
  await sb.from('docflow_history').insert(entry)
}

function buildDocDiff(before = {}, after = {}) {
  const details = {}

  for (const key of TRACKED_DOC_FIELDS) {
    const prev = before[key] ?? null
    const next = after[key] ?? null
    if (prev === next) continue
    details[key] = { before: prev, after: next }
  }

  return details
}

function isPromoted(beforeZone, afterZone) {
  const order = { bronze: 0, silver: 1, gold: 2 }
  if (!(beforeZone in order) || !(afterZone in order)) return false
  return order[afterZone] > order[beforeZone]
}

function toGroqMessages(messages = [], system = '') {
  const mapped = []

  if (system) {
    mapped.push({ role: 'system', content: system })
  }

  for (const message of messages || []) {
    const role = message.role === 'assistant' ? 'assistant' : 'user'

    if (!Array.isArray(message.content)) {
      mapped.push({ role, content: String(message.content || '') })
      continue
    }

    mapped.push({
      role,
      content: message.content.map(part => {
        if (part.type === 'text') {
          return { type: 'text', text: part.text || '' }
        }

        const mimeType =
          part.inlineData?.mimeType ||
          part.source?.media_type ||
          ''

        const data =
          part.inlineData?.data ||
          part.source?.data ||
          ''

        if (mimeType.startsWith('image/') && data) {
          return {
            type: 'image_url',
            image_url: {
              url: `data:${mimeType};base64,${data}`
            }
          }
        }

        return {
          type: 'text',
          text: '[Piece jointe non image ignoree]'
        }
      })
    })
  }

  return mapped
}

app.post('/api/login', rateLimit(10, 60000), async (req, res) => {

  const { username, password } = req.body || {}

  if (!username || !password)
    return res.status(400).json({ error: 'Identifiants manquants' })

  if (!sb) {

    if (
      username === (process.env.ADMIN_USER || 'admin') &&
      password === (process.env.ADMIN_PASS || 'docflow2024')
    ) {

      const token = jwt.sign(
        { username, role: 'admin', id: 'local' },
        process.env.JWT_SECRET,
        { expiresIn: '8h' }
      )

      return res.json({ token, username, role: 'admin' })
    }

    return res.status(401).json({ error: 'Identifiants incorrects' })
  }

  const { data: user, error } = await sb
    .from('docflow_users')
    .select('*')
    .eq('username', username)
    .single()

  if (error || !user)
    return res.status(401).json({ error: 'Identifiants incorrects' })

  const hash = sha256(password)

  const valid =
    user.password_hash === hash ||
    user.password_hash === password

  if (!valid)
    return res.status(401).json({ error: 'Identifiants incorrects' })

  await sb
    .from('docflow_users')
    .update({ last_login: new Date().toISOString() })
    .eq('id', user.id)

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  )

  res.json({
    token,
    username: user.username,
    role: user.role
  })
})

app.get('/api/users', requireAuth(['admin']), async (req, res) => {

  if (!sb) {
    return res.json([
      {
        id: 'local',
        username: process.env.ADMIN_USER || 'admin',
        role: 'admin',
        created_at: new Date().toISOString(),
        last_login: null
      }
    ])
  }

  const { data, error } = await sb
    .from('docflow_users')
    .select('id, username, role, created_at, last_login')
    .order('created_at', { ascending: true })

  if (error)
    return res.status(500).json({ error: error.message })

  res.json(data || [])
})

app.post('/api/users', requireAuth(['admin']), async (req, res) => {

  const { username, password, role } = req.body || {}

  if (!username || !password || !role)
    return res.status(400).json({ error: 'Champs manquants' })

  if (!['admin', 'operateur', 'lecteur'].includes(role))
    return res.status(400).json({ error: 'Role invalide' })

  if (!sb)
    return res.status(501).json({ error: 'Supabase requis pour gerer les utilisateurs' })

  const payload = {
    username: username.trim(),
    password_hash: sha256(password),
    role
  }

  const { error } = await sb
    .from('docflow_users')
    .insert(payload)

  if (error)
    return res.status(400).json({ error: error.message })

  res.json({ ok: true })
})

app.delete('/api/users/:id', requireAuth(['admin']), async (req, res) => {

  if (!sb)
    return res.status(501).json({ error: 'Supabase requis' })

  if (req.params.id === req.user.id)
    return res.status(400).json({ error: 'Impossible de supprimer votre propre compte' })

  const { error } = await sb
    .from('docflow_users')
    .delete()
    .eq('id', req.params.id)

  if (error)
    return res.status(400).json({ error: error.message })

  res.json({ ok: true })
})

app.get('/api/docs', requireAuth(), async (req, res) => {

  if (!sb)
    return res.status(503).json({ error: 'Supabase non configuré' })

  const { data, error } = await sb
    .from('docflow_docs')
    .select('*')
    .order('added_at', { ascending: false })

  if (error)
    return res.status(500).json({ error: error.message })

  res.json(data || [])
})

app.post('/api/docs', requireAuth(['admin', 'operateur']), async (req, res) => {

  if (!sb)
    return res.status(501).json({ error: 'Supabase requis' })

  const doc = {
    id: crypto.randomUUID(),
    ...req.body,
    added_by: req.user.id,
    added_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }

  const { error } = await sb
    .from('docflow_docs')
    .insert(doc)

  if (error)
    return res.status(400).json({ error: error.message })

  await insertHistory({
    doc_id: doc.id,
    user_id: req.user.id,
    username: req.user.username,
    action: 'created',
    details: { name: doc.name, type: doc.type, zone: doc.zone }
  })

  res.json({ ok: true })
})

app.put('/api/docs/:id', requireAuth(['admin', 'operateur']), async (req, res) => {

  if (!sb)
    return res.status(501).json({ error: 'Supabase requis' })

  const { data: existing, error: fetchError } = await sb
    .from('docflow_docs')
    .select('*')
    .eq('id', req.params.id)
    .single()

  if (fetchError || !existing)
    return res.status(404).json({ error: 'Document introuvable' })

  const nextDoc = {
    ...req.body,
    updated_at: new Date().toISOString()
  }

  const { error } = await sb
    .from('docflow_docs')
    .update(nextDoc)
    .eq('id', req.params.id)

  if (error)
    return res.status(400).json({ error: error.message })

  const details = buildDocDiff(existing, { ...existing, ...nextDoc })
  const hasChanges = Object.keys(details).length > 0

  if (hasChanges) {
    await insertHistory({
      doc_id: req.params.id,
      user_id: req.user.id,
      username: req.user.username,
      action: 'updated',
      details: { name: nextDoc.name || existing.name, ...details }
    })

    if (isPromoted(existing.zone, nextDoc.zone)) {
      await insertHistory({
        doc_id: req.params.id,
        user_id: req.user.id,
        username: req.user.username,
        action: 'promoted',
        details: {
          name: nextDoc.name || existing.name,
          zone: { before: existing.zone, after: nextDoc.zone }
        }
      })
    }

    if (existing.anomalie && nextDoc.anomalie === false) {
      await insertHistory({
        doc_id: req.params.id,
        user_id: req.user.id,
        username: req.user.username,
        action: 'anomaly_cleared',
        details: {
          name: nextDoc.name || existing.name,
          anomalie_msg: {
            before: existing.anomalie_msg,
            after: nextDoc.anomalie_msg || null
          }
        }
      })
    }
  }

  res.json({ ok: true })
})

app.delete('/api/docs/:id', requireAuth(['admin', 'operateur']), async (req, res) => {

  if (!sb)
    return res.status(501).json({ error: 'Supabase requis' })

  const { data: existing, error: fetchError } = await sb
    .from('docflow_docs')
    .select('*')
    .eq('id', req.params.id)
    .single()

  if (fetchError || !existing)
    return res.status(404).json({ error: 'Document introuvable' })

  const { error } = await sb
    .from('docflow_docs')
    .delete()
    .eq('id', req.params.id)

  if (error)
    return res.status(400).json({ error: error.message })

  await insertHistory({
    doc_id: req.params.id,
    user_id: req.user.id,
    username: req.user.username,
    action: 'deleted',
    details: {
      name: existing.name,
      type: existing.type,
      zone: existing.zone
    }
  })

  res.json({ ok: true })
})

app.get('/api/history', requireAuth(), async (req, res) => {

  if (!sb)
    return res.status(503).json({ error: 'Supabase non configuré' })

  let query = sb
    .from('docflow_history')
    .select('*')
    .order('created_at', { ascending: false })

  if (req.query.doc_id) {
    query = query.eq('doc_id', req.query.doc_id)
  }

  const { data, error } = await query

  if (error)
    return res.status(500).json({ error: error.message })

  res.json(data || [])
})

app.post('/api/ai/messages',
  requireAuth(['admin','operateur']),
  rateLimit(30,60000),
  async (req,res) => {

  if (!GROQ_API_KEY)
    return res.status(500).json({
      error:'Cle API Groq non configuree'
    })

  try {

    const body = {
      model: GROQ_MODEL,
      messages: toGroqMessages(req.body.messages || [], req.body.system || ''),
      max_completion_tokens: Math.min(
        req.body.max_tokens || DEFAULT_MAX_OUTPUT_TOKENS,
        2048
      ),
      temperature: 0.1
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        Authorization:`Bearer ${GROQ_API_KEY}`
      },
      body:JSON.stringify(body)
    })

    const data = await response.json()

    if (!response.ok) {
      return res.status(response.status).json({
        error:data?.error?.message || 'Erreur Groq'
      })
    }

    res.json(data)

  } catch(err) {

    res.status(500).json({
      error:err.message
    })

  }

})

app.listen(PORT, () => {

  console.log('\nDocFlow v3\n')

  console.log(`API        : http://localhost:${PORT}`)
  console.log(`Groq       : ${GROQ_API_KEY ? 'actif' : 'cle manquante'}`)
  console.log(`Modele IA  : ${GROQ_MODEL}`)
  console.log(`Supabase   : ${sb ? 'connecté' : 'non configuré'}`)
  console.log('Serveur prêt\n')

})
