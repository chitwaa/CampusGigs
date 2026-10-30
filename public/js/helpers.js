/* Small helpers: DOM lookup, escaping, money and date formatting, status pills, empty state card */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'ZMW ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = d => d ? new Date(d).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'}) : '';
const PILL = {open:'bg-emerald-100 text-emerald-700',completed:'bg-indigo-100 text-indigo-700',flagged:'bg-red-100 text-red-700',
  pending:'bg-amber-100 text-amber-700',accepted:'bg-emerald-100 text-emerald-700',rejected:'bg-slate-200 text-slate-600',
  active:'bg-emerald-100 text-emerald-700',suspended:'bg-red-100 text-red-700',admin:'bg-violet-100 text-violet-700',student:'bg-sky-100 text-sky-700'};
const pill = s => `<span class="pill ${PILL[s] || 'bg-slate-100 text-slate-600'}">${esc(s)}</span>`;
const empty = (icon, text) => `<div class="card p-10 text-center text-slate-400"><i class="fa-solid ${icon} text-3xl mb-3"></i><p class="text-sm">${text}</p></div>`;
