const fs = require('fs');
const L = require('./load');
const script = L.script;

// 1) syntax check of the whole page script
new Function(script);

// 2) run the data layer on its own
const start = script.indexOf('const Local = (() => {');
const end = script.indexOf('})();', start) + 5;
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
global.window = { crypto: require('crypto').webcrypto };
const Local = new Function('localStorage', 'window', 'crypto', script.slice(start, end) + '; return Local;')(global.localStorage, global.window, global.window.crypto);

let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL:', name)); };
const call = (m, p, b, t) => { try { return { r: Local.handle(m, p, b, t) }; } catch (e) { return { e }; } };
const must = (name, m, p, b, t) => { const x = call(m, p, b, t); ok(name + (x.e ? ' -> ' + x.e.message : ''), !x.e); return x.r; };
const bad = (name, status, m, p, b, t) => { const x = call(m, p, b, t); ok(name + ' (expected ' + status + ', got ' + (x.e ? x.e.status : 'success') + ')', x.e && x.e.status === status); };

// sha256 sanity
ok('sha256 abc', Local._sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

// ---- logins
const adm = must('admin login', 'POST', '/auth/login', { email: 'admin@campus.edu', password: 'Admin123!', portal: 'admin' });
const sar = must('student login', 'POST', '/auth/login', { email: 'mutinta.h@campus.edu', password: 'Student123!', portal: 'student' });
bad('wrong password', 401, 'POST', '/auth/login', { email: 'mutinta.h@campus.edu', password: 'nope' });
bad('student on admin tab', 403, 'POST', '/auth/login', { email: 'mutinta.h@campus.edu', password: 'Student123!', portal: 'admin' });
bad('admin on student tab', 403, 'POST', '/auth/login', { email: 'admin@campus.edu', password: 'Admin123!', portal: 'student' });
bad('suspended login', 403, 'POST', '/auth/login', { email: 'kabwe.z@campus.edu', password: 'Student123!', portal: 'student' });
const A = adm.token, S1 = sar.token;

// ---- register
const reg = must('register', 'POST', '/auth/register', { name: 'Test Kid', email: 'test@campus.edu', password: 'abcdef' });
bad('register dup', 409, 'POST', '/auth/register', { name: 'x', email: 'TEST@campus.edu', password: 'abcdef' });
bad('register short pw', 400, 'POST', '/auth/register', { name: 'x', email: 'a@b.c', password: '123' });
const T = reg.token;
ok('me', must('me', 'GET', '/me', {}, T).name === 'Test Kid');
bad('no token', 401, 'GET', '/me', {});

// ---- categories + marketplace
const cats = must('categories', 'GET', '/categories', {}, T);
ok('7 categories', cats.length === 7);
const market = must('market', 'GET', '/gigs', {}, T);
ok('market has many listings', market.length >= 20);
ok('market only open', market.every(g => g.status === 'open'));
ok('market hides flagged', !market.some(g => g.title.startsWith('Write My Essay')));
ok('market excludes own', !must('market sarah', 'GET', '/gigs', {}, S1).some(g => g.poster_id === 2));
bad('admin cannot browse as student', 403, 'GET', '/gigs', {}, A);

// ---- post / apply / accept / reject / complete
const g = must('post gig', 'POST', '/gigs', { title: 'Test gig', description: 'd', pay_amount: 50, category_id: cats[0].id, location: 'x', deadline: '2030-01-01' }, T);
bad('post gig invalid', 400, 'POST', '/gigs', { title: '' }, T);
bad('apply own', 400, 'POST', `/gigs/${g.id}/apply`, { bid_message: 'm', contact_info: 'c' }, T);
must('apply', 'POST', `/gigs/${g.id}/apply`, { bid_message: 'pick me', contact_info: 'c' }, S1);
bad('apply twice', 409, 'POST', `/gigs/${g.id}/apply`, { bid_message: 'm', contact_info: 'c' }, S1);
const mine = must('my gigs', 'GET', '/my/gigs', {}, T);
const mg = mine.find(x => x.id === g.id);
ok('bid visible to poster', mg.bids.length === 1);
bad('other user cannot accept', 404, 'PATCH', `/applications/${mg.bids[0].id}`, { status: 'accepted' }, S1);
must('accept', 'PATCH', `/applications/${mg.bids[0].id}`, { status: 'accepted' }, T);
bad('bad status', 400, 'PATCH', `/applications/${mg.bids[0].id}`, { status: 'weird' }, T);
const apps = must('my apps', 'GET', '/my/applications', {}, S1);
ok('application accepted', apps.some(a => a.title === 'Test gig' && a.status === 'accepted'));
bad('withdraw accepted fails', 400, 'DELETE', `/applications/${apps.find(a => a.title === 'Test gig').id}`, {}, S1);

// withdraw a pending bid
const g2 = market.find(x => !x.applied);
must('apply 2', 'POST', `/gigs/${g2.id}/apply`, { bid_message: 'hi', contact_info: 'c' }, T);
const myApp = must('my apps T', 'GET', '/my/applications', {}, T).find(a => a.gig_id === g2.id);
bad('cannot withdraw others', 404, 'DELETE', `/applications/${myApp.id}`, {}, S1);
must('withdraw', 'DELETE', `/applications/${myApp.id}`, {}, T);
ok('withdrawn gone', !must('my apps T2', 'GET', '/my/applications', {}, T).some(a => a.id === myApp.id));

must('complete', 'PATCH', `/gigs/${g.id}/complete`, {}, T);
bad('complete again', 404, 'PATCH', `/gigs/${g.id}/complete`, {}, T);
bad('apply to completed', 404, 'POST', `/gigs/${g.id}/apply`, { bid_message: 'm', contact_info: 'c' }, S1);

// delete own gig
const g3 = must('post gig 3', 'POST', '/gigs', { title: 'Delete me', description: 'd', pay_amount: 10, category_id: cats[0].id, location: 'x', deadline: '2030-01-01' }, T);
bad('delete not owner', 404, 'DELETE', `/gigs/${g3.id}`, {}, S1);
must('delete own gig', 'DELETE', `/gigs/${g3.id}`, {}, T);
ok('gone', !must('my gigs 2', 'GET', '/my/gigs', {}, T).some(x => x.id === g3.id));

// ---- role guards
bad('student cannot admin stats', 403, 'GET', '/admin/stats', {}, T);
bad('student cannot admin users', 403, 'GET', '/admin/users', {}, T);
bad('student cannot admin gigs', 403, 'GET', '/admin/gigs', {}, T);
bad('admin cannot post gig', 403, 'POST', '/gigs', { title: 'x' }, A);

// ---- admin
const st = must('stats', 'GET', '/admin/stats', {}, A);
ok('stats totals', st.totals.gigs >= 23 && st.totals.users >= 9 && st.logs.length > 0);
const ag = must('admin gigs', 'GET', '/admin/gigs', {}, A);
const flagged = ag.find(x => x.status === 'flagged');
ok('flagged exists', !!flagged);
must('approve flagged', 'PATCH', `/admin/gigs/${flagged.id}`, { status: 'open' }, A);
must('flag again', 'PATCH', `/admin/gigs/${flagged.id}`, { status: 'flagged' }, A);
must('reopen completed', 'PATCH', `/admin/gigs/${ag.find(x => x.status === 'completed').id}`, { status: 'open' }, A);
bad('invalid gig status', 400, 'PATCH', `/admin/gigs/${flagged.id}`, { status: 'x' }, A);
const before = must('gigs before', 'GET', '/admin/gigs', {}, A).length;
must('delete gig', 'DELETE', `/admin/gigs/${flagged.id}`, {}, A);
ok('deleted', must('gigs after', 'GET', '/admin/gigs', {}, A).length === before - 1);

const users = must('users', 'GET', '/admin/users', {}, A);
ok('no password hash leaked', users.every(u => !('password_hash' in u)));
must('add user', 'POST', '/admin/users', { name: 'New Admin', email: 'na@campus.edu', password: 'secret1', role: 'admin' }, A);
bad('add dup user', 409, 'POST', '/admin/users', { name: 'x', email: 'na@campus.edu', password: 'secret1', role: 'admin' }, A);
bad('add invalid user', 400, 'POST', '/admin/users', { name: 'x', email: 'bad', password: '1' }, A);
const tid = users.find(u => u.email === 'test@campus.edu').id;
must('suspend', 'PATCH', `/admin/users/${tid}`, { status: 'suspended' }, A);
bad('suspended token dead', 401, 'GET', '/me', {}, T);
bad('suspended cannot login', 403, 'POST', '/auth/login', { email: 'test@campus.edu', password: 'abcdef' });
must('activate', 'PATCH', `/admin/users/${tid}`, { status: 'active' }, A);
ok('works again', must('me again', 'GET', '/me', {}, T).id === tid);
bad('admin cannot suspend self', 400, 'PATCH', '/admin/users/1', { status: 'suspended' }, A);
ok('new admin can log in', !!must('new admin login', 'POST', '/auth/login', { email: 'na@campus.edu', password: 'secret1', portal: 'admin' }));

must('add category', 'POST', '/admin/categories', { name: 'Photography', icon: 'fa-camera' }, A);
bad('dup category', 409, 'POST', '/admin/categories', { name: 'photography' }, A);
const newCat = must('cats', 'GET', '/categories', {}, A).find(c => c.name === 'Photography');
bad('delete category in use', 409, 'DELETE', `/admin/categories/${cats[0].id}`, {}, A);
must('delete category', 'DELETE', `/admin/categories/${newCat.id}`, {}, A);

// ---- backup / restore / reset / persistence
const dump = Local.exportJSON();
Local.reset();
ok('reset gives demo data', must('stats reset', 'GET', '/admin/stats', {}, A).totals.gigs >= 23);
Local.importJSON(dump);
ok('restore brings back extra user', must('users 2', 'GET', '/admin/users', {}, A).some(u => u.email === 'na@campus.edu'));
Local.reload();
ok('persisted in storage', must('users 3', 'GET', '/admin/users', {}, A).some(u => u.email === 'na@campus.edu'));
try { Local.importJSON('garbage'); ok('bad import rejected', false); } catch { ok('bad import rejected', true); }

// ---- migration of an old (v1-style) database
const old = JSON.parse(Local.exportJSON()).data; delete old.demo2;
old.gigs = old.gigs.slice(0, 3); old.applications = []; old.users = old.users.slice(0, 4);
store['campusgigs_db_v1'] = JSON.stringify(old); Local.reload();
const mig = must('migrated market', 'GET', '/gigs', {}, S1);
ok('migration adds listings', mig.length > 5);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
