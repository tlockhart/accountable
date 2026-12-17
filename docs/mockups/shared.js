// Sample data and SVG chart helpers shared by the three mockups.
const STAGES = [
  { id: 'new', name: 'New', color: '#118AB2', text: '#fff', prob: 5 },
  { id: 'qualified', name: 'Qualified', color: '#FFC145', text: '#073B4C', prob: 20 },
  { id: 'proposal', name: 'Proposal', color: '#F78C6B', text: '#073B4C', prob: 40 },
  { id: 'negotiation', name: 'Negotiation', color: '#06D6A0', text: '#073B4C', prob: 70 },
  { id: 'won', name: 'Won', color: '#04785B', text: '#fff', prob: 100 },
  { id: 'lost', name: 'Lost', color: '#8CA3AB', text: '#073B4C', prob: 0 },
];

const DEALS = {
  new: [
    ['Warehouse scanners', 'Harbor Logistics', 18000, '14 Jan 2027'],
    ['Brand refresh', 'Pinecone Studio', 9500, '28 Jan 2027'],
    ['Payroll migration', 'Northfield Clinic', 26000, '09 Feb 2027'],
    ['Fleet tracking', 'Redwood Freight', 31000, '02 Dec 2026', true],
  ],
  qualified: [
    ['Website redesign', 'Acme Ltd', 48000, '20 Jan 2027'],
    ['Data warehouse', 'Brightwater Energy', 72000, '12 Feb 2027'],
    ['Support contract', 'Lumen Dental', 14500, '05 Jan 2027'],
    ['Mobile booking app', 'Oakline Hotels', 55000, '10 Dec 2026', true],
  ],
  proposal: [
    ['CRM rollout', 'Kestrel Insurance', 64000, '15 Jan 2027'],
    ['Online store', 'Fernhill Grocers', 38000, '22 Dec 2026'],
    ['Security audit', 'Northfield Clinic', 21000, '30 Jan 2027'],
    ['Training program', 'Harbor Logistics', 12000, '18 Dec 2026'],
  ],
  negotiation: [
    ['Platform upgrade', 'Brightwater Energy', 96000, '23 Dec 2026'],
    ['Annual retainer', 'Pinecone Studio', 36000, '31 Dec 2026'],
    ['Dashboard build', 'Kestrel Insurance', 44000, '08 Jan 2027'],
    ['Booking portal', 'Oakline Hotels', 29000, '14 Dec 2026', true],
  ],
  won: [
    ['Inventory system', 'Fernhill Grocers', 52000, '02 Dec 2026'],
    ['Intranet', 'Redwood Freight', 24000, '26 Nov 2026'],
    ['Analytics setup', 'Lumen Dental', 17500, '19 Nov 2026'],
    ['Site migration', 'Acme Ltd', 41000, '08 Nov 2026'],
  ],
  lost: [
    ['Chat assistant', 'Harbor Logistics', 33000, '30 Nov 2026'],
    ['Print campaign', 'Pinecone Studio', 8000, '12 Nov 2026'],
    ['Kiosk pilot', 'Oakline Hotels', 27000, '21 Oct 2026'],
  ],
};

const COLUMN = {
  new: { count: 38, value: 612000, exp: 30600 },
  qualified: { count: 31, value: 884000, exp: 176800 },
  proposal: { count: 24, value: 745000, exp: 298000 },
  negotiation: { count: 12, value: 538000, exp: 376600 },
  won: { count: 52, value: 1286000, exp: 1286000 },
  lost: { count: 19, value: 402000, exp: 0 },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WON_REVENUE = [64, 82, 71, 105, 96, 128, 112, 139, 121, 150, 134, 84];
const WON_COUNT = [3, 4, 4, 5, 5, 6, 5, 7, 6, 7, 6, 4];
const FUNNEL = [
  { name: 'New', v: 2779000 }, { name: 'Qualified', v: 2167000 },
  { name: 'Proposal', v: 1283000 }, { name: 'Negotiation', v: 538000 },
  { name: 'Won', v: 1286000 },
];
const FOLLOW_OVERDUE = [
  ['Send revised quote', 'Oakline Hotels', '11 Dec 2026'],
  ['Call about contract terms', 'Kestrel Insurance', '14 Dec 2026'],
  ['Email security questionnaire', 'Northfield Clinic', '15 Dec 2026'],
];
const FOLLOW_SOON = [
  ['Demo for finance team', 'Brightwater Energy', '18 Dec 2026'],
  ['Check in after proposal', 'Fernhill Grocers', '22 Dec 2026'],
  ['Book kickoff call', 'Pinecone Studio', '05 Jan 2027'],
];
const RECENT = [
  ['stage', 'Platform upgrade moved from Proposal to Negotiation', '17 Dec, 09:12'],
  ['call', 'Call with Dana Reyes about pricing', '16 Dec, 16:40'],
  ['email', 'Sent proposal to Kestrel Insurance', '16 Dec, 11:05'],
  ['stage', 'Inventory system moved to Won', '15 Dec, 14:30'],
  ['note', 'Brightwater wants a fixed-price option', '15 Dec, 10:02'],
  ['call', 'Intro call with Redwood Freight', '14 Dec, 15:20'],
];

const usd = (n) => 'US$' + n.toLocaleString('en-US');
const usdK = (n) => (n >= 1000000 ? 'US$' + (n / 1000000).toFixed(1) + 'M' : 'US$' + Math.round(n / 1000) + 'k');

function lineChart(vals, { color = '#04785B', w = 560, h = 220, fill = false, ink = '#073B4C', grid = '#E3EBED' } = {}) {
  const pad = { l: 52, r: 12, t: 12, b: 26 };
  const max = 160, iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const x = (i) => pad.l + (i * iw) / (vals.length - 1);
  const y = (v) => pad.t + ih - (v / max) * ih;
  let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Revenue won by month">`;
  [0, 40, 80, 120, 160].forEach((t) => {
    s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="${grid}"/>`;
    s += `<text x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="${ink}" font-family="JetBrains Mono">${t ? 'US$' + t + 'k' : '0'}</text>`;
  });
  const pts = vals.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  if (fill) s += `<polygon points="${x(0)},${y(0)} ${pts} ${x(vals.length - 1)},${y(0)}" fill="${color}" opacity=".15"/>`;
  s += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  vals.forEach((v, i) => {
    s += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${color}"/>`;
    s += `<text x="${x(i)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="${ink}" font-family="Instrument Sans">${MONTHS[i]}</text>`;
  });
  return s + '</svg>';
}

function barChart(vals, { color = '#118AB2', w = 560, h = 220, ink = '#073B4C', grid = '#E3EBED' } = {}) {
  const pad = { l: 30, r: 8, t: 12, b: 26 };
  const max = 8, iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const bw = iw / vals.length;
  const y = (v) => pad.t + ih - (v / max) * ih;
  let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Deals won by month">`;
  [0, 2, 4, 6, 8].forEach((t) => {
    s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="${grid}"/>`;
    s += `<text x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="${ink}" font-family="JetBrains Mono">${t}</text>`;
  });
  vals.forEach((v, i) => {
    const bx = pad.l + i * bw + bw * 0.2;
    s += `<rect x="${bx}" y="${y(v)}" width="${bw * 0.6}" height="${y(0) - y(v)}" rx="4" fill="${color}"/>`;
    s += `<text x="${bx + bw * 0.3}" y="${h - 8}" text-anchor="middle" font-size="10" fill="${ink}" font-family="Instrument Sans">${MONTHS[i]}</text>`;
  });
  return s + '</svg>';
}

function stageBars({ track = '#E9EFF1' } = {}) {
  const open = STAGES.slice(0, 4);
  const max = Math.max(...open.map((s) => COLUMN[s.id].value));
  return open.map((s) => {
    const c = COLUMN[s.id];
    return `<div class="sbar"><div class="sbar-label">${s.name}<small>${c.count} deals</small></div>
      <div class="sbar-track" style="background:${track}"><div style="width:${(c.value / max) * 100}%;background:${s.color}"></div></div>
      <div class="sbar-val mono">${usdK(c.value)}</div></div>`;
  }).join('');
}

function funnel() {
  const max = FUNNEL[0].v, rowH = 38;
  let s = `<svg viewBox="0 0 440 ${rowH * FUNNEL.length}" width="100%" role="img" aria-label="Sales funnel">`;
  FUNNEL.forEach((f, i) => {
    const wd = Math.max(190, (f.v / max) * 400);
    const x = (440 - wd) / 2;
    s += `<rect x="${x}" y="${i * rowH + 2}" width="${wd}" height="${rowH - 6}" rx="6" fill="${STAGES[i].color}"/>`;
    s += `<text x="220" y="${i * rowH + 24}" text-anchor="middle" font-size="12" font-weight="600" fill="${STAGES[i].text}" font-family="Instrument Sans">${f.name}  <tspan font-family="JetBrains Mono" font-weight="400">${usdK(f.v)}</tspan></text>`;
  });
  return s + '</svg>';
}

function followList(items, overdue) {
  return items.map((f) => `<li><div><strong>${f[0]}</strong><small>${f[1]}</small></div>
    <span class="due ${overdue ? 'late-text' : ''}">${overdue ? 'Overdue · ' : ''}${f[2]}</span><button class="btn btn-ghost">Done</button></li>`).join('');
}

const ICON = { stage: '⇄', call: '☏', email: '✉', note: '✎' };
function recentList() {
  return RECENT.map((r) => `<li><span class="ico">${ICON[r[0]]}</span><div><strong>${r[1]}</strong><small>${r[2]}</small></div></li>`).join('');
}

function card(d) {
  const late = d[4] ? `<span class="late-tag">Late</span>` : '';
  return `<div class="deal" tabindex="0"><div class="deal-name">${d[0]}</div><div class="deal-org">${d[1]}</div>
    <div class="deal-row"><span class="mono">${usd(d[2])}</span><span class="deal-date ${d[4] ? 'late-text' : ''}">${d[3]} ${late}</span></div></div>`;
}

function showView(name) {
  document.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.dataset.view !== name; });
  document.querySelectorAll('[data-nav]').forEach((el) => el.classList.toggle('active', el.dataset.nav === name));
}
const currentView = () => (location.hash === '#pipeline' ? 'pipeline' : 'dashboard');
window.addEventListener('hashchange', () => showView(currentView()));
document.addEventListener('DOMContentLoaded', () => showView(currentView()));
