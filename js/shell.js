/* Sign in / register, the page shell (header + mobile tab bar), navigation and shared view helpers */
/* ---------------- AUTH ---------------- */
function renderAuth() {
  const adm = S.portal === 'admin', reg = S.mode === 'register' && !adm;
  const seg = (p, label, icon) => `<button type="button" onclick="S.portal='${p}';S.mode='login';renderAuth()" class="flex-1 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${S.portal === p ? 'bg-white shadow text-indigo-700' : 'text-slate-500'}"><i class="fa-solid ${icon}"></i>${label}</button>`;
  $('#app').innerHTML = `<div class="min-h-screen grid lg:grid-cols-5">
    <div class="hidden lg:flex lg:col-span-2 flex-col justify-between p-12 text-white" style="background:linear-gradient(160deg,rgba(55,48,163,.9),rgba(91,33,182,.82)),url(${IMGS.campus}) center/cover">
      <div class="flex items-center gap-3 text-xl font-extrabold"><span class="w-10 h-10 rounded-xl bg-white/15 grid place-items-center"><i class="fa-solid fa-graduation-cap"></i></span>CampusGigs</div>
      <div><h1 class="text-4xl font-extrabold leading-tight">Small jobs.<br>Real campus cash.</h1>
        <p class="mt-4 text-indigo-100 max-w-sm leading-relaxed">Find small jobs you will actually enjoy, earn a little, and help fellow students along the way. Every listing is friendly, local and moderated.</p></div>
      <p class="text-sm text-indigo-100/90">Made for students, by students.</p>
    </div>
    <div class="lg:col-span-3 flex items-center justify-center p-5 sm:p-8"><div class="w-full max-w-md pop"><div class="lg:hidden flex items-center gap-2.5 font-extrabold text-lg mb-6"><span class="w-9 h-9 rounded-xl bg-indigo-600 text-white grid place-items-center text-base"><i class="fa-solid fa-graduation-cap"></i></span>CampusGigs</div>
      <h2 class="text-2xl font-extrabold">${reg ? 'Create your student account' : 'Welcome back'}</h2>
      <p class="text-sm text-slate-500 mt-1 mb-6">${adm ? 'Sign in to the admin console.' : reg ? 'Join to post gigs and send bids.' : 'Sign in to discover gigs from students around you.'}</p>
      <div class="flex gap-1 p-1 bg-slate-200/70 rounded-xl mb-5">${seg('student', 'Student', 'fa-user-graduate')}${seg('admin', 'Admin', 'fa-user-shield')}</div>
      <form onsubmit="submitAuth(event)" class="space-y-4">
        ${reg ? `<div><label class="lbl" for="aName">Full name</label><input id="aName" class="inp" required placeholder="Alex Smith"></div>` : ''}
        <div><label class="lbl" for="aEmail">University email</label><input id="aEmail" type="email" class="inp" required placeholder="you@campus.edu" autocomplete="email"></div>
        <div><label class="lbl" for="aPass">Password</label><input id="aPass" type="password" class="inp" required minlength="${reg ? 6 : 1}" placeholder="••••••••" autocomplete="${reg ? 'new-password' : 'current-password'}"></div>
        <button class="btn btn-p w-full py-3 text-sm">${reg ? 'Create account' : adm ? 'Sign in as admin' : 'Sign in as student'}</button>
      </form>
      ${adm ? '' : `<p class="text-sm text-slate-500 mt-4 text-center">${reg ? 'Already have an account?' : 'New here?'}
        <button class="font-semibold text-indigo-600 hover:underline" onclick="S.mode='${reg ? 'login' : 'register'}';renderAuth()">${reg ? 'Sign in' : 'Create an account'}</button></p>`}
      <div class="mt-6 p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-500">
        <div class="font-semibold text-slate-700 mb-1">Demo ${adm ? 'admin' : 'student'} login</div>
        <button type="button" class="text-indigo-600 hover:underline" onclick="fillDemo()">${adm ? 'admin@campus.edu · Admin123!' : 'mutinta.h@campus.edu · Student123!'}</button> (click to fill)
        ${Local.persistent() ? '' : '<div class="mt-2 text-red-600 font-semibold">Your browser is blocking storage, so changes will be lost when you close this tab.</div>'}</div>
    </div></div></div>`;
}
function fillDemo() {
  const adm = S.portal === 'admin';
  if (S.mode === 'register') { S.mode = 'login'; renderAuth(); }
  $('#aEmail').value = adm ? 'admin@campus.edu' : 'mutinta.h@campus.edu';
  $('#aPass').value = adm ? 'Admin123!' : 'Student123!';
}
async function submitAuth(e) {
  e.preventDefault();
  const reg = S.mode === 'register' && S.portal !== 'admin';
  const body = { email: formVal('aEmail'), password: formVal('aPass'), portal: S.portal };
  if (reg) body.name = formVal('aName');
  const d = await run(() => api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body }));
  if (!d) return;
  S.token = d.token; S.user = d.user; localStorage.setItem('cg_token', d.token);
  await enter();
}
function logout() {
  localStorage.removeItem('cg_token'); S.token = null; S.user = null; S.portal = 'student'; S.mode = 'login';
  S.filter = 'ALL'; S.q = ''; S.sort = 'mix'; S.mf = 'all'; S.mq = ''; S.uq = '';
  closeModal(); renderAuth();
}
async function enter() {
  S.cats = await api('/categories');
  S.view = S.user.role === 'admin' ? 'overview' : 'market';
  shell(); go(S.view);
}

/* ---------------- SHELL ---------------- */
const NAV = {
  student: [['market', 'Marketplace', 'fa-store'], ['mygigs', 'My gigs', 'fa-list-check'], ['apps', 'My applications', 'fa-paper-plane']],
  admin: [['overview', 'Overview', 'fa-chart-pie'], ['gigs', 'Moderation', 'fa-shield-halved'], ['users', 'Users', 'fa-users'], ['cats', 'Categories', 'fa-tags']]
};
function shell() {
  const u = S.user, adm = u.role === 'admin';
  $('#app').innerHTML = `<header class="bg-white/90 backdrop-blur border-b border-slate-200 sticky top-0 z-40">
    <div class="max-w-7xl mx-auto px-4 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-4">
      <div class="flex items-center gap-2.5 font-extrabold text-lg"><span class="w-9 h-9 rounded-xl bg-indigo-600 text-white grid place-items-center text-base"><i class="fa-solid fa-graduation-cap"></i></span><span>CampusGigs</span></div>
      <nav class="hidden md:flex gap-1">${NAV[u.role].map(([id, l, i]) => `<button class="nav" data-v="${id}" onclick="go('${id}')"><i class="fa-solid ${i}"></i>${l}</button>`).join('')}</nav>
      <div class="flex items-center gap-3 shrink-0">
        <div class="text-right hidden md:block leading-tight"><div class="text-sm font-semibold">${esc(u.name)}</div><div class="mt-0.5">${pill(u.role)}</div></div>
        <button class="btn btn-g btn-sm" onclick="logout()"><i class="fa-solid fa-right-from-bracket"></i><span class="hidden sm:inline">Sign out</span></button>
      </div></div></header>
    <main id="view" class="max-w-7xl mx-auto px-4 py-5 md:py-8 pb-28 md:pb-10"></main>
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 flex px-2 pt-1" style="padding-bottom:max(.35rem,env(safe-area-inset-bottom))">
      ${NAV[u.role].map(([id, l, i]) => `<button class="nav tab" data-v="${id}" onclick="go('${id}')"><i class="fa-solid ${i}"></i>${l.replace('My applications', 'Applications')}</button>`).join('')}</nav>`;
}
async function go(view) {
  S.view = view;
  document.querySelectorAll('[data-v]').forEach(n => n.classList.toggle('on', n.dataset.v === view));
  const v = $('#view'); v.innerHTML = `<div class="text-center text-slate-400 py-20"><i class="fa-solid fa-circle-notch fa-spin text-2xl"></i></div>`;
  try { v.innerHTML = await VIEWS[view](); v.firstElementChild?.classList.add('pop'); } catch (e) { v.innerHTML = empty('fa-triangle-exclamation', esc(e.message)); }
  badge(); window.scrollTo({ top: 0 });
}
/* red count on "My gigs" = bids waiting for your decision */
async function badge() {
  if (!S.user || S.user.role !== 'student') return;
  try {
    const gigs = await api('/my/gigs');
    const n = gigs.filter(g => g.status === 'open').reduce((s, g) => s + g.bids.filter(b => b.status === 'pending').length, 0);
    document.querySelectorAll('[data-v="mygigs"]').forEach(el => {
    el.querySelector('.bdg')?.remove();
    if (n) el.insertAdjacentHTML('beforeend', `<span class="bdg bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[1.1rem] h-[1.1rem] grid place-items-center px-1" title="${n} bid${n === 1 ? '' : 's'} to review">${n}</span>`);
    });
  } catch (e) { /* ignore */ }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
const head = (title, sub, action = '') => `<div class="flex flex-wrap items-end justify-between gap-3 mb-6"><div><h1 class="text-2xl font-extrabold">${title}</h1><p class="text-sm text-slate-500 mt-1">${sub}</p></div>${action}</div>`;
const table = (cols, rows) => `<div class="card overflow-hidden"><div class="overflow-x-auto"><table class="w-full"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
