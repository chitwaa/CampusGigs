/* Page views: marketplace, my gigs, my applications, and the admin pages */
const VIEWS = {
  async market() {
    const gigs = await api('/gigs'); S.gigs = gigs;
    setTimeout(drawGrid, 0);
    const total = gigs.reduce((t, g) => t + Number(g.pay_amount), 0), mine = gigs.filter(g => g.applied).length;
    return `<div>
      <section class="relative overflow-hidden rounded-2xl mb-5 text-white" style="background:linear-gradient(100deg,rgba(55,48,163,.94) 15%,rgba(91,33,182,.55)),url(${IMGS.campus}) center/cover">
        <div class="p-4 sm:p-6 max-w-2xl">
          <h1 class="text-xl sm:text-2xl font-extrabold leading-tight">Hi ${esc(S.user.name.split(' ')[0])}, ready to discover your next gig?</h1>
          <p class="mt-1.5 text-indigo-100 text-sm leading-relaxed hidden sm:block">Browse friendly jobs from students around you, earn a little, and lend a hand where you enjoy it most.</p>
          <div class="mt-3 sm:mt-4 flex flex-wrap items-center gap-2">
            <button class="btn btn-sm bg-white text-indigo-700 hover:bg-indigo-50 py-2" onclick="postGigModal()"><i class="fa-solid fa-plus"></i>Post a gig</button>
            <span class="text-xs sm:text-sm bg-white/15 rounded-full px-3 py-1.5 font-semibold">${gigs.length} open</span>
            <span class="text-xs sm:text-sm bg-white/15 rounded-full px-3 py-1.5 font-semibold">${money(total)} on offer</span>
            ${mine ? `<span class="text-xs sm:text-sm bg-white/15 rounded-full px-3 py-1.5 font-semibold">${mine} offered</span>` : ''}</div></div></section>
      <div class="flex gap-3 mb-3">
        <div class="relative flex-1 min-w-0 md:max-w-md"><i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
          <input class="inp" style="padding-left:2.4rem" placeholder="Search gigs, places or skills" value="${esc(S.q)}" oninput="S.q=this.value;drawGrid()" aria-label="Search gigs"></div>
        <select class="inp" style="width:auto;max-width:44%" onchange="S.sort=this.value;drawGrid()" aria-label="Sort gigs">
          ${[['mix', 'Discover mix'], ['new', 'Newest first'], ['pay', 'Highest pay'], ['due', 'Due soonest']].map(([v, l]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div id="chips" class="flex gap-2 overflow-x-auto no-sb pb-2 mb-2 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">${chipsHTML()}</div>
      <div id="count" class="text-xs sm:text-sm text-slate-500 mb-4"></div>
      <div id="grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6">${gridHTML()}</div></div>`;
  },
  async mygigs() {
    const gigs = await api('/my/gigs');
    return `<div>${head('My gigs', 'Gigs you posted, and the offers people sent you.', `<button class="btn btn-p" onclick="postGigModal()"><i class="fa-solid fa-plus"></i>Post a gig</button>`)}
      <div class="space-y-4">${gigs.length ? gigs.map(g => `<div class="card p-5">
        <div class="flex flex-wrap justify-between gap-3">
          <div class="flex gap-3"><img src="${gigImg(g)}" alt="" loading="lazy" class="w-20 h-20 sm:w-28 sm:h-24 rounded-xl object-cover shrink-0 bg-slate-100"><div><div class="flex items-center gap-2 flex-wrap"><h3 class="font-bold">${esc(g.title)}</h3>${pill(g.status)}</div>
          <p class="text-xs text-slate-500 mt-1">${esc(g.category || 'Uncategorised')} · ${esc(g.location)} · <span class="${g.status === 'open' ? dueInfo(g.deadline).c : ''}">${g.status === 'open' ? dueInfo(g.deadline).t : 'Due ' + fmt(g.deadline)}</span></p></div></div>
          <div class="flex items-center gap-3"><span class="font-extrabold text-emerald-600 text-lg">${money(g.pay_amount)}</span>
          ${g.status === 'open' ? `<button class="btn btn-ok btn-sm" onclick="completeGig(${g.id})"><i class="fa-solid fa-check"></i>Mark completed</button>` : ''}
          <button class="btn btn-no btn-sm" onclick="removeGig(${g.id})" aria-label="Delete gig"><i class="fa-solid fa-trash-can"></i></button></div></div>
        ${g.status === 'flagged' ? `<div class="mt-3 text-xs rounded-lg bg-red-50 text-red-700 px-3 py-2"><i class="fa-solid fa-flag mr-1.5"></i>An admin flagged this gig, so it is hidden from the marketplace until it is approved.</div>` : ''}
        <div class="mt-4 border-t border-slate-100 pt-3"><div class="text-xs font-semibold text-slate-500 mb-2">${g.bids.length} bid${g.bids.length === 1 ? '' : 's'}</div>
        ${g.bids.map(b => `<div class="rounded-xl bg-slate-50 p-3 mb-2 flex flex-wrap justify-between gap-3">
          <div class="min-w-0 flex-1"><div class="text-sm font-semibold">${esc(b.applicant)} ${pill(b.status)}</div>
          <p class="text-xs text-slate-600 mt-1">${esc(b.bid_message)}</p><p class="text-xs text-slate-400 mt-1"><i class="fa-solid fa-address-card mr-1"></i>${esc(b.contact_info)}</p></div>
          ${b.status === 'pending' ? `<div class="flex gap-2 items-start"><button class="btn btn-ok btn-sm" onclick="setBid(${b.id},'accepted')">Accept</button><button class="btn btn-no btn-sm" onclick="setBid(${b.id},'rejected')">Reject</button></div>` : ''}</div>`).join('')}</div></div>`).join('') : empty('fa-folder-open', 'Nothing posted yet. Share a task you need a hand with and students will offer to help.')}</div></div>`;
  },
  async apps() {
    const apps = await api('/my/applications');
    return `<div>${head('My applications', 'Every bid you have sent and where it stands.')}
      ${apps.length ? table(['Gig', 'Your message', 'Pay', 'Status', 'Sent', ''], apps.map(a => `<tr><td><div class="font-semibold">${esc(a.title)}</div><div class="text-xs text-slate-400">by ${esc(a.poster_name)}</div></td>
        <td class="max-w-xs text-slate-600">${esc(a.bid_message)}</td><td class="font-bold text-emerald-600">${money(a.pay_amount)}</td><td>${pill(a.status)}</td><td class="text-slate-400 whitespace-nowrap">${fmt(a.created_at)}</td>
        <td class="text-right">${a.status === 'pending' ? `<button class="btn btn-g btn-sm" onclick="withdrawBid(${a.id})">Withdraw</button>` : ''}</td></tr>`))
        : empty('fa-paper-plane', 'No offers sent yet. Browse the marketplace and say hello to a gig that suits you.')}</div>`;
  },

  async overview() {
    const { totals: t, byCategory, byStatus, logs } = await api('/admin/stats');
    const stat = (l, v, c) => `<div class="card p-4"><div class="text-xs font-semibold text-slate-500">${l}</div><div class="text-2xl font-extrabold mt-1 ${c}">${v}</div></div>`;
    const bars = (rows, color) => rows.map(r => { const p = t.gigs ? Math.round(r.n / t.gigs * 100) : 0;
      return `<div class="mb-3"><div class="flex justify-between text-xs font-semibold mb-1"><span class="capitalize">${esc(r.name)}</span><span class="text-slate-500">${r.n} (${p}%)</span></div>
      <div class="h-2 rounded-full bg-slate-100"><div class="h-2 rounded-full ${color}" style="width:${p}%"></div></div></div>`; }).join('');
    return `<div>${head('Admin overview', 'A live look at gigs, bids and people on campus.', `<div class="flex gap-2 flex-wrap"><button class="btn btn-g btn-sm" onclick="exportData()"><i class="fa-solid fa-download"></i>Export backup</button><button class="btn btn-g btn-sm" onclick="importData()"><i class="fa-solid fa-upload"></i>Restore backup</button><button class="btn btn-no btn-sm" onclick="resetData()"><i class="fa-solid fa-rotate-left"></i>Reset demo data</button></div>`)}
      <div class="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">${stat('Total gigs', t.gigs, '')}${stat('Market volume', money(t.volume), 'text-emerald-600')}${stat('Applications', t.applications, 'text-indigo-600')}${stat('Users', t.users, 'text-violet-600')}${stat('Completed', t.completed, 'text-sky-600')}</div>
      <div class="grid md:grid-cols-2 gap-5 mb-6"><div class="card p-5"><h3 class="font-bold text-sm mb-4">Gigs by category</h3>${bars(byCategory, 'bg-indigo-500')}</div>
      <div class="card p-5"><h3 class="font-bold text-sm mb-4">Gigs by status</h3>${bars(byStatus, 'bg-emerald-500')}</div></div>
      <h3 class="font-bold mb-3">Recent activity</h3>${table(['When', 'User', 'Action', 'Details'], logs.map(l => `<tr><td class="text-slate-400 whitespace-nowrap">${new Date(l.created_at).toLocaleString()}</td><td>${esc(l.user_name || 'System')}</td><td class="font-semibold text-indigo-700">${esc(l.action)}</td><td class="text-slate-600">${esc(l.details)}</td></tr>`))}</div>`;
  },
  async gigs() {
    S.agigs = await api('/admin/gigs');
    const n = s => S.agigs.filter(g => g.status === s).length;
    setTimeout(drawAdminGigs, 0);
    return `<div>${head('Gig moderation', `${S.agigs.length} listings across campus · ${n('flagged')} flagged.`)}
      <div class="flex flex-wrap gap-3 mb-4">
        <input class="inp max-w-xs" placeholder="Search title, poster or category" value="${esc(S.mq)}" oninput="S.mq=this.value;drawAdminGigs()" aria-label="Search gigs">
        <select class="inp max-w-[12rem]" onchange="S.mf=this.value;drawAdminGigs()" aria-label="Filter by status">
          ${[['all', 'All statuses'], ['open', 'Open'], ['flagged', 'Flagged'], ['completed', 'Completed']].map(([v, l]) => `<option value="${v}" ${S.mf === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div id="agrid"></div></div>`;
  },
  async users() {
    S.users = await api('/admin/users');
    setTimeout(drawUsers, 0);
    return `<div>${head('Users', `${S.users.length} accounts · ${S.users.filter(u => u.status === 'suspended').length} suspended.`, `<button class="btn btn-p" onclick="addUserModal()"><i class="fa-solid fa-user-plus"></i>Add user</button>`)}
      <input class="inp max-w-xs mb-4" placeholder="Search name or email" value="${esc(S.uq)}" oninput="S.uq=this.value;drawUsers()" aria-label="Search users">
      <div id="ugrid"></div></div>`;
  },
  async cats() {
    S.cats = await api('/categories');
    return `<div>${head('Categories', 'Choose what students can post under.')}
      <div class="grid md:grid-cols-3 gap-5"><form class="card p-5 space-y-4 self-start" onsubmit="addCat(event)">
        <div><label class="lbl" for="cName">Name</label><input id="cName" class="inp" required placeholder="Photography"></div>
        <div><label class="lbl" for="cIcon">Font Awesome icon</label><input id="cIcon" class="inp" placeholder="fa-camera"></div>
        <button class="btn btn-p w-full">Add category</button></form>
      <div class="md:col-span-2 grid sm:grid-cols-2 gap-3 content-start">${S.cats.map(c => `<div class="card p-3 flex items-center justify-between">
        <div class="flex items-center gap-3"><span class="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 grid place-items-center"><i class="fa-solid ${esc(c.icon)}"></i></span><span class="font-semibold text-sm">${esc(c.name)}</span></div>
        <button class="text-slate-400 hover:text-red-600" onclick="delCat(${c.id})" aria-label="Delete ${esc(c.name)}"><i class="fa-solid fa-trash-can"></i></button></div>`).join('')}</div></div></div>`;
  }
};
