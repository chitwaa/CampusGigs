const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path'); const L = require('./load');
// inline our own script files (same order as index.html) and drop the CDN tags, so the test needs no network
let html = L.html.replace(/<script src="https?:[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(L.root, f), 'utf8').replace(/<\/script>/g, '<\\/script>') + '</script>');
const errs=[]; const dom = new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true,
 beforeParse(w){w.confirm=()=>true; w.scrollTo=()=>{}; w.addEventListener('error',e=>errs.push(e.message)); w.Request=undefined;}});
const w=dom.window, SS={get sort(){return 0},set sort(v){w.eval('S.sort='+JSON.stringify(v))},set q(v){w.eval('S.q='+JSON.stringify(v))},set mf(v){w.eval('S.mf='+JSON.stringify(v))},set uq(v){w.eval('S.uq='+JSON.stringify(v))},set portal(v){w.eval('S.portal='+JSON.stringify(v))}}, d=w.document, wait=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0; const ok=(n,c)=>{c?pass++:(fail++,console.log('FAIL',n))};
(async()=>{
 await wait(100);
 // student login
 ok('no on-device note', !/this device only|saved in this browser/i.test(d.getElementById('app').textContent));
 d.querySelector('button[onclick*="fillDemo"]').click();
 d.getElementById('aEmail').value='mutinta.h@campus.edu'; d.getElementById('aPass').value='Student123!';
 await w.eval('submitAuth')({preventDefault(){}}); await wait(100);
 ok('market cards', d.querySelectorAll('#grid article').length>=15);
 ok('card images', d.querySelectorAll('#grid article img').length===d.querySelectorAll('#grid article').length);
 ok('count text', /gigs/.test(d.getElementById('count').textContent));
 ok('welcome hero', /ready to discover/.test(d.getElementById('view').textContent));
 ok('chips', d.querySelectorAll('#chips .chip').length===8);
 w.eval('setCat')('Tutoring'); ok('chip filters', d.querySelectorAll('#grid article').length>=3 && d.querySelectorAll('#grid article').length<=8 && d.querySelector('#chips .chip.on').dataset.c==='Tutoring'); w.eval('setCat')('ALL');
 ok('mobile tab bar', d.querySelectorAll('nav.md\\:hidden .tab').length===3 && d.querySelectorAll('[data-v].on').length===2);
 ok('card has offer button', !!d.querySelector('#grid button[onclick^="applyModal"]'));
 SS.sort='pay'; w.eval('drawGrid')(); ok('sort pay', d.querySelector('#grid article span.bg-emerald-600').textContent.includes('900'));
 SS.q='french'; w.eval('drawGrid')(); ok('search', d.querySelectorAll('#grid article').length===1); SS.q=''; w.eval('drawGrid')();
 await w.eval('go')('mygigs'); await wait(50); ok('my gigs rendered', d.querySelectorAll('#view .card').length>=3);
 ok('mygigs thumbs', d.querySelectorAll('#view .card img').length>=3);
 ok('badge', !!d.querySelector('[data-v="mygigs"] .bdg'));
 await w.eval('go')('apps'); await wait(50); ok('withdraw btn', !!d.querySelector('#view button[onclick^="withdrawBid"]'));
 await w.eval('withdrawBid')(+d.querySelector('#view button[onclick^="withdrawBid"]').getAttribute('onclick').match(/\d+/)[0]); await wait(50);
 w.eval('postGigModal')(); ok('modal open', !!d.querySelector('#modal > *'));
 d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'})); ok('esc closes', !d.querySelector('#modal > *'));
 w.eval('logout')();
 // admin
 SS.portal='admin'; w.eval('renderAuth')();
 d.getElementById('aEmail').value='admin@campus.edu'; d.getElementById('aPass').value='Admin123!';
 await w.eval('submitAuth')({preventDefault(){}}); await wait(100);
 ok('overview', /Admin overview/.test(d.getElementById('view').textContent));
 await w.eval('go')('gigs'); await wait(50); ok('mod thumbs', d.querySelectorAll('#agrid tbody img').length>=20);
 ok('mod rows', d.querySelectorAll('#agrid tbody tr').length>=20);
 SS.mf='flagged'; w.eval('drawAdminGigs')(); ok('flag filter', d.querySelectorAll('#agrid tbody tr').length===1);
 await w.eval('go')('users'); await wait(50); ok('user rows', d.querySelectorAll('#ugrid tbody tr').length>=9);
 SS.uq='zulu'; w.eval('drawUsers')(); ok('user search', d.querySelectorAll('#ugrid tbody tr').length===1);
 await w.eval('go')('cats'); await wait(50); ok('cats', d.querySelectorAll('#view .card').length>=8);
 ok('no js errors '+errs.join('|'), errs.length===0);
 console.log(pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
})();
