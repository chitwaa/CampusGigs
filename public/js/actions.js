/* Button and form actions for students and admins, plus backup / restore / reset */
/* ---------------- STUDENT ACTIONS ---------------- */
function gridHTML() {
  const q = S.q.toLowerCase();
  const list = (S.gigs || []).filter(g => (S.filter === 'ALL' || g.category === S.filter) && (g.title + ' ' + g.description + ' ' + g.location).toLowerCase().includes(q));
  list.sort(S.sort === 'pay' ? (a, b) => b.pay_amount - a.pay_amount : S.sort === 'due' ? (a, b) => a.deadline.localeCompare(b.deadline) : (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  if (S.sort === 'mix') {  // round-robin across photos so the first screen shows variety
    const groups = {}; list.forEach(g => { const k = gigImg(g); (groups[k] = groups[k] || []).push(g); });
    const cols = Object.values(groups), mixed = [];
    for (let i = 0; cols.some(c => i < c.length); i++) cols.forEach(c => { if (c[i]) mixed.push(c[i]); });
    list.splice(0, list.length, ...mixed);
  }
  S.shown = list.length;
  if (!list.length) return `<div class="col-span-full">${empty('fa-magnifying-glass', 'Nothing here just yet. Try another category, or post your own gig and let people come to you.')}</div>`;
  return list.map(g => { const due = dueInfo(g.deadline), who = String(g.poster_name || '?').split(' ').map(w => w[0]).slice(0, 2).join('');
    return `<article class="card overflow-hidden flex flex-col group hover:shadow-lg hover:-translate-y-0.5 transition">
    <div class="relative aspect-[4/3] bg-slate-100 overflow-hidden">
      <img src="${gigImg(g)}" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover transition duration-500 group-hover:scale-105">
      <div class="absolute inset-x-0 top-0 p-3 flex justify-between items-start gap-2">
        <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-white/95 rounded-full px-2.5 py-1 shadow-sm"><i class="fa-solid ${esc(g.icon || 'fa-tag')}"></i>${esc(g.category || 'Other')}</span>
        <span class="text-sm font-extrabold text-white bg-emerald-600 rounded-full px-3 py-1 shadow-sm">${money(g.pay_amount)}</span></div>
      <div class="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-10 bg-gradient-to-t from-black/60 to-transparent text-white text-xs font-semibold flex items-center justify-between gap-2">
        <span class="truncate"><i class="fa-solid fa-location-dot mr-1"></i>${esc(g.location)}</span><span class="shrink-0">${due.t.split(' · ')[0]}</span></div></div>
    <div class="p-4 flex flex-col flex-1">
      <h3 class="font-bold leading-snug">${esc(g.title)}</h3>
      <p class="text-sm text-slate-500 mt-1 line-clamp-2">${esc(g.description)}</p>
      <div class="flex items-center gap-2 text-xs text-slate-500 mt-3"><span class="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 grid place-items-center text-[10px] font-bold">${esc(who)}</span>Posted by ${esc(g.poster_name)}</div>
      ${g.applied ? `<div class="mt-4 text-sm font-semibold text-emerald-600"><i class="fa-solid fa-circle-check mr-1"></i>You offered to help</div>` : `<button class="btn btn-p mt-4" onclick="applyModal(${g.id})"><i class="fa-solid fa-hand-holding-heart"></i>Offer to help</button>`}</div></article>`; }).join('');
}
const chipsHTML = () => [['ALL', 'fa-compass', 'Discover all'], ...S.cats.map(c => [c.name, c.icon, c.name])].map(([v, i, l]) =>
  `<button class="chip ${S.filter === v ? 'on' : ''}" onclick="setCat(this.dataset.c)" data-c="${esc(v)}"><i class="fa-solid ${esc(i)}"></i>${esc(l)}</button>`).join('');
const setCat = v => { S.filter = v; const c = $('#chips'); if (c) c.innerHTML = chipsHTML(); drawGrid(); };
const drawGrid = () => {
  $('#grid').innerHTML = gridHTML();
  const c = $('#count'); if (c) c.textContent = S.shown === (S.gigs || []).length ? `${S.shown} gigs waiting for a helping hand` : `${S.shown} of ${(S.gigs || []).length} gigs match`;
};

function postGigModal() {
  const today = new Date().toISOString().split('T')[0];
  openModal('Post a gig', `<form class="space-y-3" onsubmit="postGig(event)">
    <div><label class="lbl" for="gTitle">Title</label><input id="gTitle" class="inp" required placeholder="Need a calculus tutor for midterms"></div>
    <div class="grid grid-cols-2 gap-3"><div><label class="lbl" for="gCat">Category</label><select id="gCat" class="inp">${S.cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
    <div><label class="lbl" for="gPay">Pay (ZMW)</label><input id="gPay" type="number" min="1" step="0.5" class="inp" required placeholder="150"></div></div>
    <div class="grid grid-cols-2 gap-3"><div><label class="lbl" for="gLoc">Location</label><input id="gLoc" class="inp" required placeholder="Main Library, 3rd floor"></div>
    <div><label class="lbl" for="gDue">Deadline</label><input id="gDue" type="date" min="${today}" class="inp" required></div></div>
    <div><label class="lbl" for="gDesc">Description</label><textarea id="gDesc" rows="3" class="inp" required placeholder="What needs to be done?"></textarea></div>
    <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn btn-g" onclick="closeModal()">Cancel</button><button class="btn btn-p">Post gig</button></div></form>`);
}
async function postGig(e) {
  e.preventDefault();
  clearFieldErrors();
  const title = formVal('gTitle'), pay = formVal('gPay'), loc = formVal('gLoc'), due = formVal('gDue'), desc = formVal('gDesc');
  let bad = false;
  if (!validLen(title, 5, 150)) { showFieldError('gTitle', 'Title must be 5 to 150 characters'); bad = true; }
  if (!validNum(pay, 1, 100000)) { showFieldError('gPay', 'Pay must be between 1 and 100,000'); bad = true; }
  if (!validLen(loc, 2, 150)) { showFieldError('gLoc', 'Enter a location'); bad = true; }
  if (!validDate(due)) { showFieldError('gDue', 'Deadline must be today or later'); bad = true; }
  if (!validLen(desc, 10, 2000)) { showFieldError('gDesc', 'Description must be at least 10 characters'); bad = true; }
  if (bad) return;
  const r = await run(() => api('/gigs', { method: 'POST', body: { title: title.trim(), category_id: +formVal('gCat'), pay_amount: +pay, location: loc.trim(), deadline: due, description: desc.trim() } }), 'Gig posted');
  if (r) { closeModal(); go('mygigs'); }
}
function applyModal(id) {
  const g = S.gigs.find(x => x.id === id);
  openModal('Offer to help', `<div class="rounded-xl overflow-hidden mb-4 bg-slate-50"><img src="${gigImg(g)}" alt="" class="h-40 sm:h-52 w-full object-cover"><div class="p-3"><div class="font-semibold text-sm">${esc(g.title)}</div><div class="text-xs text-emerald-600 font-semibold mt-0.5">${money(g.pay_amount)} · ${esc(g.location)}</div></div></div>
    <form class="space-y-3" onsubmit="applyGig(event,${id})">
    <div><label class="lbl" for="bMsg">Say hello and tell them why you would be great</label><textarea id="bMsg" rows="3" class="inp" required></textarea></div>
    <div><label class="lbl" for="bContact">How can they reach you?</label><input id="bContact" class="inp" required placeholder="@handle on Discord or phone number"></div>
    <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn btn-g" onclick="closeModal()">Cancel</button><button class="btn btn-p">Send offer</button></div></form>`);
}
async function applyGig(e, id) {
  e.preventDefault();
  clearFieldErrors();
  const msg = formVal('bMsg'), contact = formVal('bContact');
  let bad = false;
  if (!validLen(msg, 10, 1000)) { showFieldError('bMsg', 'Message must be at least 10 characters'); bad = true; }
  if (!validLen(contact, 3, 150)) { showFieldError('bContact', 'Enter a valid phone or handle'); bad = true; }
  if (bad) return;
  const r = await run(() => api(`/gigs/${id}/apply`, { method: 'POST', body: { bid_message: msg.trim(), contact_info: contact.trim() } }), 'Offer sent. Good luck!');
  if (r) { closeModal(); go('apps'); }
}
const completeGig = async id => { if (confirm('Mark this gig as completed?') && await run(() => api(`/gigs/${id}/complete`, { method: 'PATCH' }), 'Gig marked completed')) go('mygigs'); };
const removeGig = async id => { if (confirm('Delete this gig and all its bids?') && await run(() => api(`/gigs/${id}`, { method: 'DELETE' }), 'Gig deleted')) go('mygigs'); };
const withdrawBid = async id => { if (confirm('Withdraw this bid?') && await run(() => api(`/applications/${id}`, { method: 'DELETE' }), 'Bid withdrawn')) go('apps'); };
const setBid = async (id, status) => { const act = status === 'accepted' ? 'Accept' : 'Reject'; if (confirm(`${act} this bid?`) && await run(() => api(`/applications/${id}`, { method: 'PATCH', body: { status } }), `Bid ${status}`)) go('mygigs'); };

/* ---------------- ADMIN ACTIONS ---------------- */
function drawAdminGigs() {
  const el = $('#agrid'); if (!el) return;
  const thumb = g => `<img src="${gigImg(g)}" alt="" loading="lazy" class="w-12 h-12 rounded-lg object-cover shrink-0 bg-slate-100">`;
  const q = S.mq.toLowerCase();
  const gigs = (S.agigs || []).filter(g => (S.mf === 'all' || g.status === S.mf) && (g.title + ' ' + g.poster_name + ' ' + (g.category || '')).toLowerCase().includes(q));
  el.innerHTML = gigs.length ? table(['Gig', 'Poster', 'Pay', 'Status', 'Posted', ''], gigs.map(g => `<tr><td><div class="flex gap-3 items-center">${thumb(g)}<div><div class="font-semibold">${esc(g.title)}</div><div class="text-xs text-slate-400">#${g.id} · ${esc(g.category || '')}</div></div></div></td>
        <td>${esc(g.poster_name)}</td><td class="font-bold text-emerald-600">${money(g.pay_amount)}</td><td>${pill(g.status)}</td><td class="text-slate-400 whitespace-nowrap">${fmt(g.created_at)}</td>
        <td class="text-right whitespace-nowrap">${g.status === 'flagged' ? `<button class="btn btn-ok btn-sm" onclick="modGig(${g.id},'open')">Approve</button>` : g.status === 'completed' ? `<button class="btn btn-g btn-sm" onclick="modGig(${g.id},'open')">Reopen</button>` : `<button class="btn btn-wn btn-sm" onclick="modGig(${g.id},'flagged')">Flag</button>`}
        <button class="btn btn-no btn-sm ml-1" onclick="delGig(${g.id})">Delete</button></td></tr>`)) : empty('fa-magnifying-glass', 'No gigs match your filters.');
}
function drawUsers() {
  const el = $('#ugrid'); if (!el) return;
  const q = S.uq.toLowerCase();
  const users = (S.users || []).filter(u => (u.name + ' ' + u.email).toLowerCase().includes(q));
  el.innerHTML = users.length ? table(['Name', 'Role', 'Status', 'Joined', ''], users.map(u => `<tr><td><div class="font-semibold">${esc(u.name)}</div><div class="text-xs text-slate-400">${esc(u.email)}</div></td>
        <td>${pill(u.role)}</td><td>${pill(u.status)}</td><td class="text-slate-400 whitespace-nowrap">${fmt(u.created_at)}</td>
        <td class="text-right">${u.id === S.user.id ? '<span class="text-xs text-slate-400">You</span>' : u.status === 'active'
          ? `<button class="btn btn-no btn-sm" onclick="setUser(${u.id},'suspended')">Suspend</button>` : `<button class="btn btn-ok btn-sm" onclick="setUser(${u.id},'active')">Activate</button>`}</td></tr>`)) : empty('fa-user-slash', 'No users match your search.');
}
const modGig = async (id, status) => { const act = status === 'open' ? 'Approve this gig?' : status === 'flagged' ? 'Flag this gig?' : 'Reopen this gig?'; if (confirm(act) && await run(() => api(`/admin/gigs/${id}`, { method: 'PATCH', body: { status } }), status === 'open' ? 'Gig approved' : 'Gig flagged')) go('gigs'); };
const delGig = async id => { if (confirm('Delete this gig and its bids permanently?') && await run(() => api(`/admin/gigs/${id}`, { method: 'DELETE' }), 'Gig deleted')) go('gigs'); };
const setUser = async (id, status) => { const act = status === 'suspended' ? 'Suspend this user?' : 'Reactivate this user?'; if (confirm(act) && await run(() => api(`/admin/users/${id}`, { method: 'PATCH', body: { status } }), `User ${status}`)) go('users'); };
const delCat = async id => { if (confirm('Delete this category?') && await run(() => api(`/admin/categories/${id}`, { method: 'DELETE' }), 'Category deleted')) go('cats'); };
async function addCat(e) {
  e.preventDefault();
  clearFieldErrors();
  const name = formVal('cName'), icon = formVal('cIcon');
  let bad = false;
  if (!validLen(name, 2, 80)) { showFieldError('cName', 'Category name must be 2 to 80 characters'); bad = true; }
  if (icon && !faIcon(icon)) { showFieldError('cIcon', 'Enter a valid Font Awesome icon name (e.g. fa-camera)'); bad = true; }
  if (bad) return;
  if (await run(() => api('/admin/categories', { method: 'POST', body: { name: name.trim(), icon: icon.trim() } }), 'Category added')) go('cats');
}
function addUserModal() {
  openModal('Add user', `<form class="space-y-3" onsubmit="addUser(event)">
    <div><label class="lbl" for="uName">Full name</label><input id="uName" class="inp" required></div>
    <div><label class="lbl" for="uEmail">Email</label><input id="uEmail" type="email" class="inp" required></div>
    <div class="grid grid-cols-2 gap-3"><div><label class="lbl" for="uPass">Temporary password</label><input id="uPass" type="password" minlength="6" class="inp" required></div>
    <div><label class="lbl" for="uRole">Role</label><select id="uRole" class="inp"><option value="student">Student</option><option value="admin">Admin</option></select></div></div>
    <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn btn-g" onclick="closeModal()">Cancel</button><button class="btn btn-p">Create user</button></div></form>`);
}
async function addUser(e) {
  e.preventDefault();
  clearFieldErrors();
  const name = formVal('uName'), email = formVal('uEmail'), pw = formVal('uPass');
  let bad = false;
  if (!validLen(name, 2, 80)) { showFieldError('uName', 'Enter a full name'); bad = true; }
  if (!validEmail(email)) { showFieldError('uEmail', 'Enter a valid email address'); bad = true; }
  if (!validLen(pw, 6, 100)) { showFieldError('uPass', 'Password must be at least 6 characters'); bad = true; }
  if (bad) return;
  const r = await run(() => api('/admin/users', { method: 'POST', body: { name: name.trim(), email: email.trim(), password: pw, role: formVal('uRole') } }), 'User created');
  if (r) { closeModal(); go('users'); }
}

/* ---------------- DATA TOOLS (removed — data now lives in the database) ---------------- */
// Export, import, and reset were localStorage-only features.
// Database backups are managed via Neon's dashboard or pg_dump.
