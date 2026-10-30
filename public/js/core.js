/* App state, the api() wrapper, toasts and the modal */
const S = { token: localStorage.getItem('cg_token'), user: null, cats: [], view: null, portal: 'student', mode: 'login', filter: 'ALL', q: '', sort: 'mix', mf: 'all', mq: '', uq: '' };

/* "Due in 3 days" style label + colour */
function dueInfo(d) {
  const n = Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5);
  if (isNaN(n)) return { t: 'Due ' + fmt(d), c: 'text-slate-500' };
  if (n < 0) return { t: 'Overdue · ' + fmt(d), c: 'text-red-600 font-semibold' };
  if (n === 0) return { t: 'Due today', c: 'text-amber-600 font-semibold' };
  if (n === 1) return { t: 'Due tomorrow', c: 'text-amber-600 font-semibold' };
  return { t: `Due in ${n} days · ${fmt(d)}`, c: 'text-slate-500' };
}

/* API base URL: empty string means same origin (works on Vercel and locally with `vercel dev`) */
const API_BASE = '';

/**
 * Make an API request to the backend.
 * Sends/receives JSON. Attaches the JWT token from localStorage.
 * Throws an error (with .status) on non-2xx responses.
 */
async function api(path, o = {}) {
  const method = o.method || 'GET';
  const headers = { 'Content-Type': 'application/json' };
  if (S.token) headers['Authorization'] = 'Bearer ' + S.token;

  const res = await fetch(API_BASE + '/api' + path, {
    method,
    headers,
    body: method !== 'GET' && method !== 'HEAD' ? JSON.stringify(o.body || {}) : undefined
  });

  let data;
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.status = res.status;
    if (err.status === 401 && S.user) logout();
    throw err;
  }
  return data;
}

const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(okMsg, 'ok'); return r; } catch (e) { toast(e.message, 'err'); } };

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  const c = { ok: 'bg-emerald-600', err: 'bg-red-600', info: 'bg-slate-900' }[type];
  el.className = `${c} text-white text-sm font-medium rounded-xl px-4 py-3 shadow-lg pop`;
  el.textContent = msg; $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3600);
}
function openModal(title, body) {
  $('#modal').innerHTML = `<div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onclick="if(event.target===this)closeModal()">
    <div class="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl pop max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-center mb-4"><h3 class="font-bold text-lg">${title}</h3>
      <button class="text-slate-400 hover:text-slate-700" onclick="closeModal()" aria-label="Close"><i class="fa-solid fa-xmark text-lg"></i></button></div>${body}</div></div>`;
}
const closeModal = () => $('#modal').innerHTML = '';
const formVal = id => document.getElementById(id).value;

/* ---------------- INPUT VALIDATION ---------------- */
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e).trim());
const validLen = (v, min, max) => { const s = String(v ?? '').trim(); return s.length >= min && s.length <= max; };
const validNum = (v, min, max) => { const n = Number(v); return !isNaN(n) && n >= min && n <= max; };
const validDate = d => { const dt = new Date(d + 'T00:00:00'); return !isNaN(dt.getTime()) && dt >= new Date(new Date().toDateString()); };
const faIcon = i => /^fa-[a-z0-9-]+$/.test(String(i).trim());
function showFieldError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.borderColor = '#ef4444';
  el.style.boxShadow = '0 0 0 3px rgba(239,68,68,.15)';
  const lbl = el.previousElementSibling;
  const errId = id + '-err';
  let span = document.getElementById(errId);
  if (!span) { span = document.createElement('span'); span.id = errId; span.className = 'text-red-600 text-xs mt-1 block'; lbl?.after(span); }
  span.textContent = msg;
}
function clearFieldErrors() {
  document.querySelectorAll('[id$="-err"]').forEach(e => e.remove());
  document.querySelectorAll('.inp').forEach(e => { e.style.borderColor = ''; e.style.boxShadow = ''; });
}
