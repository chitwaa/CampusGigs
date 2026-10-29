const fs = require('fs');
const L = require('./load');
const script = L.script;
new Function(script);
const start = script.indexOf('const Local = (() => {'), end = script.indexOf('})();', start) + 5;
const store = {};
const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
const win = { crypto: require('crypto').webcrypto };
const Local = new Function('localStorage', 'window', 'crypto', script.slice(start, end) + '; return Local;')(ls, win, win.crypto);
let pass = 0, fail = 0; const ok = (n, c) => c ? pass++ : (fail++, console.log('FAIL', n));

// fresh seed: only Zambian names
const A = Local.handle('POST', '/auth/login', { email: 'admin@campus.edu', password: 'Admin123!' }).token;
const users = Local.handle('GET', '/admin/users', {}, A);
const banned = /Sarah|Marcus|Emily|Daniel|Natasha|Joseph|Brian|Robert|Jenkins|Chen|Watson/;
ok('no old names (seed)', users.every(u => !banned.test(u.name + u.email)));
ok('admin renamed', users.find(u => u.role === 'admin').name === 'Dr. Mulenga Chilufya');
ok('new demo login works', !!Local.handle('POST', '/auth/login', { email: 'mutinta.h@campus.edu', password: 'Student123!', portal: 'student' }));
const apps = JSON.stringify(Local.handle('GET', '/admin/gigs', {}, A));
ok('gigs fine', apps.length > 1000);

// old-style database from the previous version gets migrated
const old = JSON.parse(Local.exportJSON()).data; delete old.zm; delete old.demo2;
const back = { 'mutinta.h@campus.edu': ['sarah.j@campus.edu', 'Sarah Jenkins'], 'k.zimba@campus.edu': ['m.chen@campus.edu', 'Marcus Chen'],
  'n.sikazwe@campus.edu': ['ewatson@campus.edu', 'Emily Watson'], 'm.kasonde@campus.edu': ['d.mwansa@campus.edu', 'Daniel Mwansa'],
  'bwalya.m@campus.edu': ['n.mulenga@campus.edu', 'Natasha Mulenga'], 'mutale.t@campus.edu': ['j.tembo@campus.edu', 'Joseph Tembo'], 'kabwe.z@campus.edu': ['b.zulu@campus.edu', 'Brian Zulu'] };
old.users.forEach(u => { if (back[u.email]) { u.email = back[u.email][0]; u.name = back[u.email] ? u.name : u.name; } });
old.users.forEach(u => { const k = Object.keys(back).find(n => back[n][0] === u.email); if (k) u.name = back[k][1]; });
old.applications.forEach(a => { a.contact_info = a.contact_info.replace('k.zimba@campus.edu', 'm.chen@campus.edu / Discord: mchen_dev'); });
const nUsers = old.users.length, nGigs = old.gigs.length;
store['campusgigs_db_v1'] = JSON.stringify(old); Local.reload();
const u2 = Local.handle('GET', '/admin/users', {}, A);
ok('migrated: no old names', u2.every(u => !banned.test(u.name + u.email)));
ok('migrated: no duplicate users', u2.length === nUsers);
ok('migrated: nothing lost', Local.handle('GET', '/admin/gigs', {}, A).length >= nGigs);
ok('migrated: login with new email', !!Local.handle('POST', '/auth/login', { email: 'k.zimba@campus.edu', password: 'Student123!', portal: 'student' }));
ok('migrated: old email gone', (() => { try { Local.handle('POST', '/auth/login', { email: 'm.chen@campus.edu', password: 'Student123!' }); return false; } catch { return true; } })());
const t = Local.handle('POST', '/auth/login', { email: 'mutinta.h@campus.edu', password: 'Student123!' }).token;
ok('migrated: contact text updated', !/m\.chen|mchen_dev/.test(JSON.stringify(Local.handle('GET', '/my/gigs', {}, t))));

// every image key referenced exists in the page, every listing resolves to an image
const IM = new Function(script.slice(script.indexOf('const IMGS'), script.indexOf('\n', script.indexOf('const gigImg'))) + 'return {IMGS,GIG_IMG,CAT_IMG,gigImg}')();
ok('7 images', Object.keys(IM.IMGS).length === 7 && Object.values(IM.IMGS).every(v => fs.existsSync(require('path').join(L.root, v)) && fs.statSync(require('path').join(L.root, v)).size > 5000));
ok('mapped keys exist', Object.values(IM.GIG_IMG).concat(Object.values(IM.CAT_IMG)).every(k => IM.IMGS[k]));
Local.reset();
const gigs = Local.handle('GET', '/admin/gigs', {}, A);
ok('all gigs resolve an image', gigs.every(g => IM.gigImg(g).startsWith('assets/img/')));
const byTitle = gigs.filter(g => IM.GIG_IMG[g.title]).length;
ok('most gigs matched by title ('+byTitle+'/'+gigs.length+')', byTitle >= 15);
// ---- project structure: index.html links the css and js files, and nothing is missing or unused
const path = require('path');
const links = [...L.html.matchAll(/(?:src|href)="(?!https?:)([^"]+)"/g)].map(m => m[1]);
ok('index.html links css', links.includes('css/styles.css'));
ok('index.html has no inline <style>/<script> code', !/<style|<script>/.test(L.html));
ok('all linked files exist', links.every(f => fs.existsSync(path.join(L.root, f))));
const onDisk = fs.readdirSync(path.join(L.root, 'js')).map(f => 'js/' + f);
ok('every js file is linked ('+onDisk.join(',')+')', onDisk.every(f => links.includes(f)));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
