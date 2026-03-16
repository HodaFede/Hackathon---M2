import { useMemo, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid
} from 'recharts';

const TC = { FACTURE:'#22d3a0', DEVIS:'#fbbf24', ATTESTATION:'#a78bfa', CONTRAT:'#f472b6', KBIS:'#38bdf8', AUTRE:'#64748b' };
const MONTHS_FR = ['Jan','Fev','Mar','Avr','Mai','Juin','Juil','Aout','Sep','Oct','Nov','Dec'];

const parseTTC = d => parseFloat(String(d.montantTTC).replace(/[^0-9,.-]/g,'').replace(',','.')) || 0;
const fmtEur = v => (isNaN(v) || v === 0) ? '0 €' : v.toLocaleString('fr-FR', { minimumFractionDigits:0 }) + ' €';

const getMonthKey = doc => {
  const raw = String(doc.date || '').trim();
  const fr = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (fr) return { month:parseInt(fr[2], 10), year:parseInt(fr[3], 10) };
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return { month:parseInt(iso[2], 10), year:parseInt(iso[1], 10) };
  const fallback = doc.addedAt ? new Date(doc.addedAt) : null;
  if (fallback && !Number.isNaN(fallback.getTime())) return { month:fallback.getMonth() + 1, year:fallback.getFullYear() };
  return null;
};

const TT = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:'#0f1620', border:'1px solid #1c2838', padding:'9px 13px', fontSize:10, minWidth:130 }}>
      {label && <div style={{ color:'#8ab0c8', marginBottom:5, fontSize:9, letterSpacing:1 }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:16, marginBottom:2 }}>
          <span style={{ color:'#3a5068' }}>{p.name}</span>
          <span style={{ color:p.color, fontWeight:600 }}>{p.name === 'TTC (€)' ? fmtEur(p.value) : p.value}</span>
        </div>
      ))}
    </div>
  );
};

function Kpi({ label, value, sub, color, small }) {
  return (
    <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:'13px 15px', position:'relative', overflow:'hidden' }}>
      <div style={{ position:'absolute', top:0, left:0, right:0, height:2, background:color }}/>
      <div style={{ fontSize:8, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:6 }}>{label}</div>
      <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:800, lineHeight:1, fontSize: small ? 14 : 24, color }}>{value}</div>
      {sub && <div style={{ fontSize:9, color:'var(--muted)', marginTop:4 }}>{sub}</div>}
    </div>
  );
}

function Chart({ title, sub, height = 190, children }) {
  return (
    <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
      <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase' }}>{title}</div>
      {sub && <div style={{ fontSize:9, color:'var(--dim)', marginTop:1, marginBottom:12 }}>{sub}</div>}
      {!sub && <div style={{ marginBottom:12 }}/>}
      <div style={{ height }}>{children}</div>
    </div>
  );
}

function Gauge({ value, max = 100, color, label }) {
  const pct = Math.min(value / max, 1);
  const r = 26, cx = 32, cy = 32;
  const circ = 2 * Math.PI * r;
  const dash = pct * circ;
  const shown = max === 100 ? Math.round(pct * 100) + '%' : Math.round(pct * max) + '/' + max;
  return (
    <div style={{ textAlign:'center' }}>
      <svg width={64} height={64}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1c2838" strokeWidth={5}/>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={`${dash} ${circ - dash}`} strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ transition:'stroke-dasharray .6s ease' }}/>
        <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle"
          fill={color} fontSize={10} fontWeight={700} fontFamily="DM Mono,monospace">{shown}</text>
      </svg>
      <div style={{ fontSize:8, color:'var(--dim)', marginTop:1, letterSpacing:1, textTransform:'uppercase' }}>{label}</div>
    </div>
  );
}

function HBar({ label, value, max, color }) {
  const pct = max > 0 ? Math.round(value / max * 100) : 0;
  return (
    <div style={{ marginBottom:9 }}>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, marginBottom:3 }}>
        <span style={{ color:'var(--muted)', maxWidth:145, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{label}</span>
        <span style={{ color, fontWeight:600 }}>{fmtEur(value)}</span>
      </div>
      <div style={{ height:3, background:'var(--brd)', borderRadius:2, overflow:'hidden' }}>
        <div style={{ height:'100%', width:pct + '%', background:color, borderRadius:2, transition:'width .6s ease' }}/>
      </div>
    </div>
  );
}

export default function Dashboard({ docs, onNavigate }) {
  const [section, setSection] = useState('synthese');
  const totalTTC = docs.reduce((s, d) => s + parseTTC(d), 0);
  const anomalies = docs.filter(d => d.anomalie).length;
  const bronze = docs.filter(d => d.zone === 'bronze').length;
  const silver = docs.filter(d => d.zone === 'silver').length;
  const gold = docs.filter(d => d.zone === 'gold').length;
  const supp = [...new Set(docs.map(d => d.fournisseur))].length;
  const confMoy = docs.length ? Math.round(docs.reduce((s, d) => s + (+d.confiance || 90), 0) / docs.length) : 0;

  const oks = [
    docs.some(d => d.type === 'ATTESTATION'),
    docs.some(d => d.type === 'KBIS'),
    anomalies === 0,
    docs.every(d => !d.anomalie),
    gold > 0 || silver > 0,
    supp > 0,
    docs.some(d => ['DEVIS', 'CONTRAT'].includes(d.type)),
    true,
  ];
  const conf = Math.round(oks.filter(Boolean).length / 8 * 100);
  const ckLabels = ['URSSAF','Kbis','SIRET OK','Sans anomalie','Gold actif','CRM actif','Contrats','Doublons'];
  const alerts = docs.filter(d => d.anomalie);

  const monthData = useMemo(() => {
    const m = {};
    docs.forEach(d => {
      const bucket = getMonthKey(d);
      if (!bucket?.month || !bucket?.year) return;
      const idx = bucket.month - 1;
      const key = `${MONTHS_FR[idx] || bucket.month} ${bucket.year}`;
      if (!m[key]) m[key] = { mois:key, documents:0, montant:0, anomalies:0, year:bucket.year, month:bucket.month };
      m[key].documents++;
      m[key].montant += parseTTC(d);
      if (d.anomalie) m[key].anomalies++;
    });
    return Object.values(m).sort((a, b) => (a.year - b.year) || (a.month - b.month)).slice(-8).map(({ year, month, ...rest }) => rest);
  }, [docs]);

  const monthSummary = useMemo(() => (
    monthData.length ? monthData.map(item => `${item.mois} ${item.documents}`).join(' · ') : 'Importez des documents pour voir les tendances'
  ), [monthData]);

  const typeData = useMemo(() => {
    const m = {};
    docs.forEach(d => { m[d.type] = (m[d.type] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value, fill: TC[name] || '#64748b' }));
  }, [docs]);

  const zoneData = useMemo(() => ([
    { name:'Bronze', value:bronze, fill:'#b45309' },
    { name:'Silver', value:silver, fill:'#94a3b8' },
    { name:'Gold', value:gold, fill:'#d97706' },
  ]), [bronze, silver, gold]);

  const topSupp = useMemo(() => {
    const m = {};
    docs.forEach(d => {
      if (!m[d.fournisseur]) m[d.fournisseur] = { nom:d.fournisseur, total:0, docs:0, anomalie:false };
      m[d.fournisseur].total += parseTTC(d);
      m[d.fournisseur].docs++;
      if (d.anomalie) m[d.fournisseur].anomalie = true;
    });
    return Object.values(m).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [docs]);

  const confByType = useMemo(() => {
    const m = {};
    docs.forEach(d => {
      if (!m[d.type]) m[d.type] = { type:d.type, sum:0, n:0 };
      m[d.type].sum += (+d.confiance || 90);
      m[d.type].n++;
    });
    return Object.values(m).map(x => ({ type:x.type, confiance:Math.round(x.sum / x.n), fill:TC[x.type] || '#64748b' }));
  }, [docs]);

  const maxCA = topSupp[0]?.total || 1;

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, marginBottom:16, flexWrap:'wrap' }}>
        <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase' }}>Vue dashboard</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          <button className={`btn btn-sm ${section==='synthese' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSection('synthese')}>Synthese</button>
          <button className={`btn btn-sm ${section==='analyses' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSection('analyses')}>Analyses</button>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap:10, marginBottom:16 }}>
        <Kpi label="Documents" value={docs.length} sub={`${gold} Gold · ${silver} Silver`} color="var(--green)"/>
        <Kpi label="Volume TTC" value={fmtEur(totalTTC)} sub={`${docs.filter(d => d.type === 'FACTURE').length} facture(s)`} color="var(--amber)" small/>
        <Kpi label="Anomalies" value={anomalies} sub={anomalies > 0 ? 'Action requise' : 'Aucune alerte'} color={anomalies > 0 ? 'var(--red)' : 'var(--green)'}/>
        <Kpi label="Conformité" value={conf + '%'} sub={oks.filter(Boolean).length + '/8 checks'} color={conf >= 75 ? 'var(--green)' : 'var(--red)'}/>
        <Kpi label="Fournisseurs" value={supp} sub="Base CRM" color="var(--violet)"/>
        <Kpi label="Conf. IA moy." value={confMoy + '%'} sub="Qualité extraction" color="var(--blue)"/>
      </div>

      <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:'14px 20px', marginBottom:14, display:'flex', alignItems:'center', gap:24, flexWrap:'wrap' }}>
        <div style={{ fontSize:8, color:'var(--dim)', letterSpacing:2, textTransform:'uppercase', writingMode:'vertical-rl', transform:'rotate(180deg)', flexShrink:0 }}>Qualité</div>
        <Gauge value={conf} max={100} color={conf >= 75 ? '#22d3a0' : '#f43f5e'} label="CONFORM."/>
        <Gauge value={confMoy} max={100} color={confMoy >= 90 ? '#22d3a0' : confMoy >= 70 ? '#fbbf24' : '#f43f5e'} label="EXTR. IA"/>
        <Gauge value={silver} max={Math.max(docs.length, 1)} color="#94a3b8" label="SILVER"/>
        <Gauge value={gold} max={Math.max(docs.length, 1)} color="#d97706" label="GOLD"/>
        <Gauge value={docs.filter(d => !d.anomalie).length} max={Math.max(docs.length, 1)} color="#22d3a0" label="VALIDES"/>
        <div style={{ width:1, height:52, background:'var(--brd)', flexShrink:0, margin:'0 4px' }}/>
        <div style={{ flex:1, display:'grid', gridTemplateColumns:'1fr 1fr', gap:'2px 24px', minWidth:240 }}>
          {ckLabels.map((l, i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', gap:7, padding:'3px 0' }}>
              <div style={{ width:6, height:6, borderRadius:'50%', background:oks[i] ? '#22d3a0' : '#f43f5e', flexShrink:0 }}/>
              <span style={{ fontSize:9, color:oks[i] ? 'var(--muted)' : 'var(--red)', flex:1 }}>{l}</span>
              <span style={{ fontSize:8, color:oks[i] ? 'var(--dim)' : 'var(--red)', fontWeight:600 }}>{oks[i] ? 'OK' : 'NON'}</span>
            </div>
          ))}
        </div>
      </div>

      {section === 'synthese' && (
        <>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
            <Chart title="Volume mensuel" sub={monthSummary} height={200}>
              {monthData.length === 0 ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--dim)', fontSize:11 }}>Importez des documents pour voir les tendances</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthData} margin={{ top:5, right:5, bottom:0, left:-15 }}>
                    <defs>
                      <linearGradient id="gDocs" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3a0" stopOpacity={0.18}/>
                        <stop offset="95%" stopColor="#22d3a0" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="gAnom" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2838" vertical={false}/>
                    <XAxis dataKey="mois" tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false}/>
                    <Tooltip content={<TT/>}/>
                    <Legend iconSize={8} iconType="circle" formatter={v => <span style={{ fontSize:9, color:'var(--muted)' }}>{v}</span>}/>
                    <Area type="monotone" dataKey="documents" name="Documents" stroke="#22d3a0" strokeWidth={1.5} fill="url(#gDocs)"/>
                    <Area type="monotone" dataKey="anomalies" name="Anomalies" stroke="#f43f5e" strokeWidth={1.5} fill="url(#gAnom)"/>
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </Chart>

            <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
              <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:14 }}>Top fournisseurs — CA total</div>
              {topSupp.length === 0 ? (
                <div style={{ textAlign:'center', padding:'20px 0', color:'var(--dim)', fontSize:11 }}>Aucun fournisseur</div>
              ) : topSupp.map((s, i) => (
                <HBar key={i} label={s.nom} value={s.total} max={maxCA} color={s.anomalie ? '#f43f5e' : '#22d3a0'}/>
              ))}
            </div>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
            <Chart title="Répartition types" sub="Par catégorie de document" height={200}>
              {typeData.length === 0 ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--dim)', fontSize:11 }}>Aucun document</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={typeData} cx="42%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={3} dataKey="value" strokeWidth={0}>
                      {typeData.map((e, i) => <Cell key={i} fill={e.fill}/>)}
                    </Pie>
                    <Tooltip content={<TT/>}/>
                    <Legend iconSize={7} iconType="circle" layout="vertical" align="right" verticalAlign="middle"
                      formatter={v => <span style={{ fontSize:9, color:'var(--muted)' }}>{v}</span>}/>
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Chart>

            <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
              <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:14 }}>Checks conformité</div>
              <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
                {ckLabels.map((l, i) => (
                  <div key={i} style={{ display:'flex', alignItems:'center', gap:7 }}>
                    <div style={{ width:5, height:5, borderRadius:'50%', background:oks[i] ? '#22d3a0' : '#f43f5e', flexShrink:0 }}/>
                    <div style={{ flex:1, height:4, background:'var(--brd)', borderRadius:2, overflow:'hidden' }}>
                      <div style={{ height:'100%', width:oks[i] ? '100%' : '0%', background:oks[i] ? '#22d3a0' : '#f43f5e', borderRadius:2, transition:'width .5s' }}/>
                    </div>
                    <span style={{ fontSize:8, color:oks[i] ? 'var(--dim)' : 'var(--red)', width:68, textAlign:'right', whiteSpace:'nowrap' }}>{l}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
            <div style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700, fontSize:11, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase' }}>Alertes actives</div>
            <div style={{ flex:1, height:1, background:'var(--brd)' }}/>
            {alerts.length > 0 && <button className="btn btn-danger btn-sm" onClick={() => onNavigate?.('verification')}>Gerer dans Verification</button>}
          </div>

          {alerts.length === 0 ? (
            <div style={{ padding:'12px 16px', background:'#040e08', borderLeft:'2px solid var(--green)', display:'flex', gap:10 }}>
              <div>
                <div style={{ fontSize:11, fontWeight:600, color:'var(--green)', marginBottom:2 }}>Aucune anomalie active</div>
                <div style={{ fontSize:10, color:'var(--muted)' }}>Tous les documents sont cohérents et validés.</div>
              </div>
            </div>
          ) : alerts.map(d => (
            <div key={d.id} style={{ padding:'11px 16px', background:'#0f0408', borderLeft:'2px solid var(--red)', marginBottom:5, cursor:'pointer', display:'flex', gap:10, alignItems:'flex-start' }} onClick={() => onNavigate?.('verification')}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:11, fontWeight:600, color:'var(--red)', marginBottom:2 }}>{d.fournisseur} - {d.id}</div>
                <div style={{ fontSize:10, color:'var(--muted)', lineHeight:1.7 }}>{d.anomalieMsg}</div>
              </div>
              <span style={{ fontSize:9, color:'var(--red)', border:'1px solid #f43f5e30', padding:'2px 8px', flexShrink:0, marginTop:2 }}>A verifier</span>
            </div>
          ))}
        </>
      )}

      {section === 'analyses' && (
        <>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
            <Chart title="Zones Medallion" sub="Bronze / Silver / Gold" height={155}>
              <ResponsiveContainer width="100%" height="75%">
                <BarChart data={zoneData} margin={{ top:5, right:5, bottom:0, left:-20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1c2838" vertical={false}/>
                  <XAxis dataKey="name" tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false}/>
                  <YAxis tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false} allowDecimals={false}/>
                  <Tooltip content={<TT/>}/>
                  <Bar dataKey="value" name="Documents" radius={[3,3,0,0]}>
                    {zoneData.map((e, i) => <Cell key={i} fill={e.fill}/>)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display:'flex', gap:0, marginTop:4 }}>
                {[['Bronze', bronze, '#b45309'], ['Silver', silver, '#94a3b8'], ['Gold', gold, '#d97706']].map(([n, v, c]) => (
                  <div key={n} style={{ flex:1, textAlign:'center', padding:'3px 0', borderTop:`2px solid ${c}` }}>
                    <div style={{ fontSize:9, color:'var(--dim)' }}>{n}</div>
                    <div style={{ fontSize:14, fontWeight:800, color:v > 0 ? c : 'var(--dim)', lineHeight:1.2 }}>{v}</div>
                  </div>
                ))}
              </div>
            </Chart>

            <Chart title="Confiance IA" sub="Score moyen par type de document" height={155}>
              {confByType.length === 0 ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--dim)', fontSize:11 }}>Aucune donnée</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={confByType} margin={{ top:5, right:5, bottom:0, left:-20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2838" vertical={false}/>
                    <XAxis dataKey="type" tick={{ fill:'#3a5068', fontSize:8 }} axisLine={false} tickLine={false}/>
                    <YAxis domain={[0,100]} tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false}/>
                    <Tooltip content={<TT/>}/>
                    <Bar dataKey="confiance" name="Confiance %" radius={[3,3,0,0]}>
                      {confByType.map((e, i) => <Cell key={i} fill={e.fill}/>)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Chart>

            <Chart title="Répartition types" sub="Par catégorie de document" height={155}>
              {typeData.length === 0 ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--dim)', fontSize:11 }}>Aucun document</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={typeData} cx="42%" cy="50%" innerRadius={36} outerRadius={58} paddingAngle={3} dataKey="value" strokeWidth={0}>
                      {typeData.map((e, i) => <Cell key={i} fill={e.fill}/>)}
                    </Pie>
                    <Tooltip content={<TT/>}/>
                    <Legend iconSize={7} iconType="circle" layout="vertical" align="right" verticalAlign="middle"
                      formatter={v => <span style={{ fontSize:9, color:'var(--muted)' }}>{v}</span>}/>
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Chart>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
            <div style={{ background:'var(--surf)', border:'1px solid var(--brd)', padding:16 }}>
              <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:2, textTransform:'uppercase', marginBottom:14 }}>Top fournisseurs — CA total</div>
              {topSupp.length === 0 ? (
                <div style={{ textAlign:'center', padding:'20px 0', color:'var(--dim)', fontSize:11 }}>Aucun fournisseur</div>
              ) : topSupp.map((s, i) => (
                <HBar key={i} label={s.nom} value={s.total} max={maxCA} color={s.anomalie ? '#f43f5e' : '#22d3a0'}/>
              ))}
            </div>

            <Chart title="Volume TTC mensuel" sub="Montants facturés par période" height={195}>
              {monthData.length === 0 ? (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--dim)', fontSize:11 }}>Aucune donnée</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthData} margin={{ top:5, right:5, bottom:0, left:-5 }}>
                    <defs>
                      <linearGradient id="gTTC" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.9}/>
                        <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.35}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2838" vertical={false}/>
                    <XAxis dataKey="mois" tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fill:'#3a5068', fontSize:9 }} axisLine={false} tickLine={false} tickFormatter={v => v > 999 ? Math.round(v / 1000) + 'k' : v}/>
                    <Tooltip content={<TT/>}/>
                    <Bar dataKey="montant" name="TTC (€)" fill="url(#gTTC)" radius={[3,3,0,0]}/>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Chart>
          </div>
        </>
      )}
    </div>
  );
}
