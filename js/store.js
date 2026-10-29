/* Local data store: replaces a server and database. Handles every "API" route and keeps the data in the browser's localStorage. */
const Local = (() => {
  const KEY = 'campusgigs_db_v1';
  const TABLES = ['users', 'categories', 'gigs', 'applications', 'logs'];
  let db = null, persistent = true;

  const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e; };
  const copy = o => JSON.parse(JSON.stringify(o));
  const now = () => new Date().toISOString();
  const ago = n => new Date(Date.now() - n * 864e5).toISOString();
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

  /* --- SHA-256 (pure JS so it also works on plain http, where crypto.subtle is unavailable) --- */
  function sha256(str) {
    const bytes = Array.from(new TextEncoder().encode(str));
    const rr = (v, a) => (v >>> a) | (v << (32 - a));
    const K = [], H = [];
    for (let c = 2, n = 0; n < 64; c++) {
      let prime = true;
      for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
      if (!prime) continue;
      if (n < 8) H[n] = (Math.pow(c, 0.5) % 1) * 4294967296 | 0;
      K[n++] = (Math.pow(c, 1 / 3) % 1) * 4294967296 | 0;
    }
    const bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
    let h = H.slice();
    for (let o = 0; o < bytes.length; o += 64) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h = [h[0] + a | 0, h[1] + b | 0, h[2] + c | 0, h[3] + d | 0, h[4] + e | 0, h[5] + f | 0, h[6] + g | 0, h[7] + hh | 0];
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const salt = () => {
    const a = new Uint8Array(8);
    (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256);
    return Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
  };
  const hashPw = (pw, s = salt()) => s + '$' + sha256(s + ':' + pw);
  const checkPw = (pw, stored) => hashPw(pw, String(stored).split('$')[0]) === stored;

  /* --- storage --- */
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); persistent = true; } catch (e) { persistent = false; }
  };
  const valid = d => d && typeof d === 'object' && d.seq && TABLES.every(t => Array.isArray(d[t]));
  const add = (t, row) => { row.id = ++db.seq[t]; db[t].push(row); return row; };
  const log = (uid, action, details) => {
    add('logs', { user_id: uid, action, details, created_at: now() });
    if (db.logs.length > 500) db.logs.splice(0, db.logs.length - 500);
  };

  function seed() {
    db = { users: [], categories: [], gigs: [], applications: [], logs: [], seq: { users: 0, categories: 0, gigs: 0, applications: 0, logs: 0 } };
    const u = (name, email, pw, role, d) => add('users', { name, email, password_hash: hashPw(pw), role, status: 'active', created_at: ago(d) });
    u('Dr. Mulenga Chilufya', 'admin@campus.edu', 'Admin123!', 'admin', 40);
    u('Mutinta Hachamba', 'mutinta.h@campus.edu', 'Student123!', 'student', 27);
    u('Kondwani Zimba', 'k.zimba@campus.edu', 'Student123!', 'student', 25);
    u('Namukolo Sikazwe', 'n.sikazwe@campus.edu', 'Student123!', 'student', 18);
    [['Tutoring', 'fa-book-open'], ['Tech & Coding', 'fa-code'], ['Event Assistance', 'fa-calendar-check'],
     ['Design & Media', 'fa-palette'], ['Manual Labor / Moving', 'fa-truck-ramp-box'], ['Delivery / Errands', 'fa-person-biking']]
      .forEach(([name, icon]) => add('categories', { name, icon }));
    const cid = n => db.categories.find(c => c.name === n).id;
    const g = (poster_id, cat, title, description, pay_amount, location, deadline, status, created) =>
      add('gigs', { poster_id, category_id: cid(cat), title, description, pay_amount, location, deadline, status, created_at: ago(created) });
    g(2, 'Tech & Coding', 'Python Data Structures Homework Help', 'Need guidance with binary trees and linked lists assignment. About 2 hours.', 150, 'Science & Tech Building, Lab 3', day(5), 'open', 4);
    g(3, 'Manual Labor / Moving', 'Dorm Move-Out Heavy Lifting', 'Help moving 4 large boxes and a mini fridge to my car outside West Hall.', 100, 'West Residence Hall', day(2), 'open', 3);
    g(4, 'Design & Media', 'Event Photographer for Student Club Gala', 'Looking for someone with a DSLR camera to shoot our annual evening reception.', 600, 'Student Union Ballroom', day(8), 'completed', 13);
    add('applications', { gig_id: 1, applicant_id: 3, bid_message: 'Hi! I am a senior CS major and TA for CS201. I can walk you through binary trees today.', contact_info: 'k.zimba@campus.edu / Discord: kzimba_dev', status: 'pending', created_at: ago(4) });
    log(1, 'INITIALIZE_DATABASE', 'Demo data loaded');
    seedExtra();
  }

  /* Extra demo listings. Safe to run on an existing database: it only adds what is missing (matched by email / name). */
  function seedExtra() {
    const user = (name, email, role, d, status = 'active') =>
      (db.users.find(x => x.email === email) || add('users', { name, email, password_hash: hashPw('Student123!'), role, status, created_at: ago(d) })).id;
    const ensureCat = (name, icon) => { if (!db.categories.some(c => c.name === name)) add('categories', { name, icon }); };
    ensureCat('Writing & Proofreading', 'fa-pen-nib');
    const cid = n => db.categories.find(c => c.name === n).id;

    const daniel = user('Mwansa Kasonde', 'm.kasonde@campus.edu', 'student', 22);
    const chanda = user('Chanda Phiri', 'chanda.p@campus.edu', 'student', 20);
    const thandi = user('Thandiwe Banda', 't.banda@campus.edu', 'student', 16);
    const joseph = user('Mutale Tembo', 'mutale.t@campus.edu', 'student', 14);
    const natasha = user('Bwalya Mulenga', 'bwalya.m@campus.edu', 'student', 9);
    user('Kabwe Zulu', 'kabwe.z@campus.edu', 'student', 30, 'suspended');
    const id = e => db.users.find(x => x.email === e).id;
    const sarah = id('mutinta.h@campus.edu'), marcus = id('k.zimba@campus.edu'), emily = id('n.sikazwe@campus.edu');

    const g = (poster, cat, title, description, pay, location, deadline, status, created) =>
      add('gigs', { poster_id: poster, category_id: cid(cat), title, description, pay_amount: pay, location, deadline, status, created_at: ago(created) });
    const a = (gig, who, msg, contact, status, d) =>
      add('applications', { gig_id: gig.id, applicant_id: who, bid_message: msg, contact_info: contact, status, created_at: ago(d) });

    const calc = g(chanda, 'Tutoring', 'Calculus II Exam Prep Sessions', 'Three one-hour sessions before finals: integration techniques, series and past paper practice.', 200, 'Main Library, Study Room 4', day(6), 'open', 6);
    const french = g(natasha, 'Tutoring', 'Conversational French Practice Partner', 'Looking for a fluent speaker for relaxed weekly conversation practice over coffee.', 120, 'Humanities Cafe', day(10), 'open', 5);
    const ochem = g(joseph, 'Tutoring', 'Organic Chemistry Revision Group Leader', 'Lead a small revision group of 5 students through reaction mechanisms. Two sessions.', 250, 'Science Block, Room 12', day(4), 'open', 5);
    const laptop = g(daniel, 'Tech & Coding', "Fix My Laptop That Won't Boot", 'Laptop stuck on a black screen after an update. Need someone who has reinstalled Windows before.', 180, 'Hostel B, Room 214', day(3), 'open', 4);
    const site = g(thandi, 'Tech & Coding', 'Build a Portfolio Website', 'Simple 4-page personal portfolio for my architecture work. Design provided in Figma.', 750, 'Remote / Zoom', day(14), 'open', 3);
    const excel = g(sarah, 'Tech & Coding', 'Excel Dashboard for Society Budget', 'Turn our messy income and expense sheet into a clean dashboard with monthly charts.', 300, 'Student Union Office', day(7), 'open', 3);
    const fair = g(emily, 'Event Assistance', 'Registration Desk Helpers for Career Fair', 'Four helpers to check in employers and students, hand out badges and answer questions.', 220, 'Sports Hall', day(9), 'open', 7);
    const dj = g(daniel, 'Event Assistance', 'DJ and Sound Setup for Freshers Party', 'Bring your own speakers and mixer. Four hours of music, evening event.', 900, 'Student Union Lawn', day(12), 'open', 6);
    const usher = g(natasha, 'Event Assistance', 'Ushers for Graduation Rehearsal', 'Guide families to their seats during the rehearsal morning. Smart casual dress.', 160, 'Great Hall', day(1), 'open', 2);
    const logo = g(marcus, 'Design & Media', 'Logo for New Debate Society', 'We need a bold, simple logo in two colours plus a square version for social media.', 350, 'Remote', day(11), 'open', 4);
    const run5k = g(chanda, 'Design & Media', 'Poster Design for Charity Fun Run', 'A3 poster and one Instagram story graphic. Text and sponsor logos supplied.', 250, 'Remote', day(5), 'open', 2);
    const promo = g(joseph, 'Design & Media', 'Video Editing for Club Promo', 'Edit 3 minutes of raw footage into a 60 second promo with music and captions.', 500, 'Media Lab', day(15), 'open', 8);
    const sofa = g(thandi, 'Manual Labor / Moving', 'Help Carry Furniture to Off-Campus Flat', 'Move a desk, a bookshelf and a single mattress. Pick-up truck provided.', 200, 'Hostel A', day(2), 'open', 2);
    g(emily, 'Manual Labor / Moving', 'Set Up Chairs for Society Meeting', 'Arrange 80 chairs in rows and pack them away afterwards. About 90 minutes in total.', 80, 'Lecture Theatre 2', day(1), 'open', 1);
    const print = g(marcus, 'Delivery / Errands', 'Pick Up Printed Thesis from Print Shop', 'Collect two bound copies and drop them at the Faculty Office before 4pm.', 60, 'Campus Print Shop', day(2), 'open', 1);
    g(sarah, 'Delivery / Errands', 'Weekly Grocery Run to the Market', 'Buy a short list of groceries and deliver them to my hostel. Receipts reimbursed.', 90, 'Hostel C', day(3), 'open', 2);
    const lunch = g(daniel, 'Delivery / Errands', 'Deliver Lunch to the Library', 'Collect a pre-paid meal from the cafeteria and bring it to the second floor.', 40, 'Main Library', day(-2), 'completed', 9);
    const proof = g(natasha, 'Writing & Proofreading', 'Proofread 20-Page Dissertation Chapter', 'Check grammar, clarity and referencing style (APA). Track changes please.', 180, 'Remote', day(6), 'open', 3);
    g(joseph, 'Writing & Proofreading', 'CV and Cover Letter Review', 'Give feedback and polish my CV and a cover letter for a graduate programme.', 100, 'Remote', day(4), 'open', 2);
    const stats = g(emily, 'Tutoring', 'Statistics Revision Tutor', 'One-to-one help with hypothesis testing and regression before the module test.', 140, 'Science & Tech Building, Lab 1', day(-6), 'completed', 20);
    const bake = g(marcus, 'Manual Labor / Moving', 'Clean Up After Society Bake Sale', 'Wipe tables, pack leftovers and carry boxes back to the storeroom.', 70, 'Student Union Courtyard', day(-4), 'completed', 11);
    g(daniel, 'Writing & Proofreading', 'Write My Essay, No Questions Asked', 'Need a full 3000-word essay written from scratch. Will pay extra for speed.', 500, 'Anywhere', day(3), 'flagged', 3);

    a(calc, marcus, 'I scored an A in Calc II and tutor first years. Happy to start this week.', 'k.zimba@campus.edu', 'pending', 5);
    a(calc, emily, 'I have my old notes and past papers ready. Can meet any afternoon.', '+260 97 000 1122', 'pending', 4);
    a(laptop, joseph, 'I fix laptops for friends all the time and own a bootable USB. Can come today.', 'WhatsApp +260 96 555 0101', 'pending', 3);
    a(site, marcus, 'Front-end is my thing. I can ship the 4 pages in a week using HTML and Tailwind.', 'k.zimba@campus.edu / Discord: kzimba_dev', 'pending', 2);
    a(site, daniel, 'I built my own portfolio last year, link on request. Open to your Figma file.', 'm.kasonde@campus.edu', 'rejected', 3);
    a(fair, chanda, 'I volunteered at last years fair and know the flow. I can bring a friend too.', 'chanda.p@campus.edu', 'accepted', 6);
    a(fair, natasha, 'Available all day. Friendly, organised and good with name badges.', '+260 95 777 0303', 'pending', 5);
    a(logo, thandi, 'Design student here. I will send three rough concepts within two days.', 't.banda@campus.edu', 'pending', 3);
    a(sofa, joseph, 'I can lift and I have a free afternoon. Can help with loading the truck.', '+260 97 888 0404', 'pending', 1);
    a(proof, sarah, 'English minor with experience editing APA papers. Turnaround in 3 days.', 'mutinta.h@campus.edu', 'pending', 2);
    a(print, emily, 'I pass the print shop every morning, so this is easy for me.', 'n.sikazwe@campus.edu', 'pending', 1);
    a(lunch, marcus, 'Done! Delivered the meal in under 15 minutes.', 'k.zimba@campus.edu', 'accepted', 9);
    a(stats, sarah, 'I teach statistics labs and can explain regression step by step.', 'mutinta.h@campus.edu', 'accepted', 19);
    a(bake, daniel, 'I can be there straight after class.', 'm.kasonde@campus.edu', 'accepted', 10);
    a(promo, natasha, 'I edit with DaVinci Resolve and can send a sample reel.', 'bwalya.m@campus.edu', 'pending', 7);
    a(dj, joseph, 'I have a 2-speaker setup and a controller. Have DJed three campus parties.', 'Instagram @mutale.beats', 'pending', 5);
    void [french, ochem, excel, usher, run5k];
    db.demo2 = true; db.zm = true;
  }

  /* Older saved data used non-Zambian demo names. Rename those demo accounts in place (matched by their old email). */
  const DEMO_RENAMES = [
    ['admin@campus.edu', 'admin@campus.edu', 'Dr. Mulenga Chilufya'],
    ['sarah.j@campus.edu', 'mutinta.h@campus.edu', 'Mutinta Hachamba'],
    ['m.chen@campus.edu', 'k.zimba@campus.edu', 'Kondwani Zimba'],
    ['ewatson@campus.edu', 'n.sikazwe@campus.edu', 'Namukolo Sikazwe'],
    ['d.mwansa@campus.edu', 'm.kasonde@campus.edu', 'Mwansa Kasonde'],
    ['n.mulenga@campus.edu', 'bwalya.m@campus.edu', 'Bwalya Mulenga'],
    ['j.tembo@campus.edu', 'mutale.t@campus.edu', 'Mutale Tembo'],
    ['b.zulu@campus.edu', 'kabwe.z@campus.edu', 'Kabwe Zulu']
  ];
  const DEMO_TEXT = [['m.chen@campus.edu', 'k.zimba@campus.edu'], ['mchen_dev', 'kzimba_dev'], ['sarah.j@campus.edu', 'mutinta.h@campus.edu'],
    ['ewatson@campus.edu', 'n.sikazwe@campus.edu'], ['d.mwansa@campus.edu', 'm.kasonde@campus.edu'], ['n.mulenga@campus.edu', 'bwalya.m@campus.edu'],
    ['j.tembo@campus.edu', 'mutale.t@campus.edu'], ['@jtembo.beats', '@mutale.beats']];
  function renameDemo() {
    DEMO_RENAMES.forEach(([oldE, newE, name]) => {
      const u = db.users.find(x => x.email.toLowerCase() === oldE);
      if (u && !db.users.some(x => x !== u && x.email.toLowerCase() === newE)) { u.email = newE; u.name = name; }
    });
    db.applications.forEach(a => DEMO_TEXT.forEach(([o, n]) => { a.contact_info = String(a.contact_info).split(o).join(n); }));
    db.zm = true;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const d = JSON.parse(raw); if (valid(d)) { db = d; if (!db.zm) { renameDemo(); save(); } if (!db.demo2) { seedExtra(); save(); } return; } }
    } catch (e) { persistent = false; }
    seed(); save();
  }

  /* --- the "API": same routes the old server had, answered locally --- */
  const handle = (method, path, b = {}, token) => {
    if (!db) load();
    let m;
    const R = (mt, re) => method === mt && (m = path.match(re));
    const auth = roles => {
      const me = db.users.find(x => String(x.id) === String(token));
      if (!me || me.status !== 'active') fail(401, token ? 'Session is no longer valid' : 'Please sign in');
      if (roles && !roles.includes(me.role)) fail(403, 'Your role cannot do this');
      return me;
    };
    const pub = x => ({ id: x.id, name: x.name, email: x.email, role: x.role });
    const nameOf = id => (db.users.find(x => x.id === id) || {}).name;
    const cat = id => db.categories.find(c => c.id === id);
    const newest = (a, c) => c.created_at.localeCompare(a.created_at) || c.id - a.id;
    const str = v => String(v ?? '').trim();

    /* ---- auth ---- */
    if (R('POST', /^\/auth\/login$/)) {
      const email = str(b.email).toLowerCase();
      const u = db.users.find(x => x.email.toLowerCase() === email);
      if (!u || !checkPw(String(b.password ?? ''), u.password_hash)) fail(401, 'Incorrect email or password');
      if (u.status !== 'active') fail(403, 'This account is suspended. Contact an admin.');
      if (b.portal && b.portal !== u.role)
        fail(403, `This is ${u.role === 'admin' ? 'an admin' : 'a student'} account. Use the ${u.role === 'admin' ? 'Admin' : 'Student'} tab to sign in.`);
      log(u.id, 'LOGIN', `${u.email} signed in as ${u.role}`); save();
      return { token: String(u.id), user: pub(u) };
    }
    if (R('POST', /^\/auth\/register$/)) {
      const name = str(b.name), email = str(b.email).toLowerCase(), pw = String(b.password ?? '');
      if (!name || !email.includes('@') || pw.length < 6) fail(400, 'Enter your name, a valid email and a password of 6+ characters');
      if (db.users.some(x => x.email.toLowerCase() === email)) fail(409, 'That value already exists');
      const u = add('users', { name, email, password_hash: hashPw(pw), role: 'student', status: 'active', created_at: now() });
      log(u.id, 'REGISTER', `New student ${u.email}`); save();
      return { token: String(u.id), user: pub(u) };
    }
    if (R('GET', /^\/me$/)) return pub(auth());
    if (R('GET', /^\/categories$/)) { auth(); return copy([...db.categories].sort((a, c) => a.name.localeCompare(c.name))); }

    /* ---- student ---- */
    if (R('GET', /^\/gigs$/)) {
      const me = auth(['student']);
      return copy(db.gigs.filter(g => g.status === 'open' && g.poster_id !== me.id).sort(newest).map(g => ({
        ...g, category: cat(g.category_id)?.name ?? null, icon: cat(g.category_id)?.icon ?? null, poster_name: nameOf(g.poster_id),
        applied: db.applications.some(a => a.gig_id === g.id && a.applicant_id === me.id)
      })));
    }
    if (R('POST', /^\/gigs$/)) {
      const me = auth(['student']);
      const pay = Number(b.pay_amount);
      if (!str(b.title) || !str(b.description) || !(pay > 0) || !b.category_id || !str(b.location) || !str(b.deadline)) fail(400, 'Fill in every field');
      if (!cat(+b.category_id)) fail(400, 'Choose a valid category');
      const g = add('gigs', { poster_id: me.id, category_id: +b.category_id, title: str(b.title).slice(0, 150), description: str(b.description),
        pay_amount: Math.round(pay * 100) / 100, location: str(b.location).slice(0, 150), deadline: str(b.deadline), status: 'open', created_at: now() });
      log(me.id, 'INSERT_GIG', `Posted gig #${g.id} "${g.title}"`); save();
      return { id: g.id };
    }
    if (R('GET', /^\/my\/gigs$/)) {
      const me = auth(['student']);
      return copy(db.gigs.filter(g => g.poster_id === me.id).sort(newest).map(g => ({
        ...g, category: cat(g.category_id)?.name ?? null,
        bids: db.applications.filter(a => a.gig_id === g.id).sort((a, c) => a.created_at.localeCompare(c.created_at))
          .map(a => ({ id: a.id, applicant: nameOf(a.applicant_id), bid_message: a.bid_message, contact_info: a.contact_info, status: a.status, created_at: a.created_at }))
      })));
    }
    if (R('PATCH', /^\/gigs\/(\d+)\/complete$/)) {
      const me = auth(['student']);
      const g = db.gigs.find(x => x.id === +m[1] && x.poster_id === me.id && x.status === 'open');
      if (!g) fail(404, 'Gig not found or not yours');
      g.status = 'completed'; log(me.id, 'COMPLETE_GIG', `Completed gig #${g.id}`); save();
      return { ok: true };
    }
    if (R('POST', /^\/gigs\/(\d+)\/apply$/)) {
      const me = auth(['student']);
      const g = db.gigs.find(x => x.id === +m[1]);
      if (!g || g.status !== 'open') fail(404, 'This gig is no longer open');
      if (g.poster_id === me.id) fail(400, 'You cannot apply to your own gig');
      if (!str(b.bid_message) || !str(b.contact_info)) fail(400, 'Fill in every field');
      if (db.applications.some(a => a.gig_id === g.id && a.applicant_id === me.id)) fail(409, 'That value already exists');
      add('applications', { gig_id: g.id, applicant_id: me.id, bid_message: str(b.bid_message), contact_info: str(b.contact_info).slice(0, 150), status: 'pending', created_at: now() });
      log(me.id, 'INSERT_APPLICATION', `Applied to gig #${g.id}`); save();
      return { ok: true };
    }
    if (R('GET', /^\/my\/applications$/)) {
      const me = auth(['student']);
      return copy(db.applications.filter(a => a.applicant_id === me.id).sort(newest).map(a => {
        const g = db.gigs.find(x => x.id === a.gig_id) || {};
        return { ...a, title: g.title, pay_amount: g.pay_amount, poster_name: nameOf(g.poster_id) };
      }));
    }
    if (R('PATCH', /^\/applications\/(\d+)$/)) {
      const me = auth(['student']);
      if (!['accepted', 'rejected'].includes(b.status)) fail(400, 'Invalid status');
      const a = db.applications.find(x => x.id === +m[1]);
      const g = a && db.gigs.find(x => x.id === a.gig_id && x.poster_id === me.id);
      if (!g) fail(404, 'Application not found or not on your gig');
      a.status = b.status; log(me.id, 'UPDATE_APPLICATION', `Application #${a.id} ${b.status}`); save();
      return { ok: true };
    }

    if (R('DELETE', /^\/gigs\/(\d+)$/)) {
      const me = auth(['student']); const id = +m[1];
      const g = db.gigs.find(x => x.id === id && x.poster_id === me.id);
      if (!g) fail(404, 'Gig not found or not yours');
      db.gigs = db.gigs.filter(x => x.id !== id); db.applications = db.applications.filter(a => a.gig_id !== id);
      log(me.id, 'DELETE_GIG', `Removed own gig #${id}`); save();
      return { ok: true };
    }
    if (R('DELETE', /^\/applications\/(\d+)$/)) {
      const me = auth(['student']);
      const a = db.applications.find(x => x.id === +m[1] && x.applicant_id === me.id);
      if (!a) fail(404, 'Application not found');
      if (a.status !== 'pending') fail(400, 'Only pending bids can be withdrawn');
      db.applications = db.applications.filter(x => x.id !== a.id);
      log(me.id, 'WITHDRAW_APPLICATION', `Withdrew bid on gig #${a.gig_id}`); save();
      return { ok: true };
    }

    /* ---- admin ---- */
    if (R('GET', /^\/admin\/stats$/)) {
      auth(['admin']);
      const counts = {}; db.gigs.forEach(g => counts[g.status] = (counts[g.status] || 0) + 1);
      return copy({
        totals: { gigs: db.gigs.length, volume: db.gigs.reduce((s, g) => s + Number(g.pay_amount), 0), applications: db.applications.length,
                  users: db.users.length, completed: db.gigs.filter(g => g.status === 'completed').length },
        byCategory: db.categories.map(c => ({ name: c.name, n: db.gigs.filter(g => g.category_id === c.id).length }))
          .sort((a, c) => c.n - a.n || a.name.localeCompare(c.name)),
        byStatus: Object.entries(counts).map(([name, n]) => ({ name, n })),
        logs: [...db.logs].sort((a, c) => c.id - a.id).slice(0, 25).map(l => ({ ...l, user_name: nameOf(l.user_id) ?? null }))
      });
    }
    if (R('GET', /^\/admin\/gigs$/)) {
      auth(['admin']);
      return copy([...db.gigs].sort(newest).map(g => ({ ...g, category: cat(g.category_id)?.name ?? null, poster_name: nameOf(g.poster_id) })));
    }
    if (R('PATCH', /^\/admin\/gigs\/(\d+)$/)) {
      const me = auth(['admin']);
      if (!['open', 'flagged', 'completed'].includes(b.status)) fail(400, 'Invalid status');
      const g = db.gigs.find(x => x.id === +m[1]); if (!g) fail(404, 'Gig not found');
      g.status = b.status; log(me.id, 'MODERATE_GIG', `Gig #${g.id} set to ${b.status}`); save();
      return { ok: true };
    }
    if (R('DELETE', /^\/admin\/gigs\/(\d+)$/)) {
      const me = auth(['admin']); const id = +m[1];
      db.gigs = db.gigs.filter(g => g.id !== id); db.applications = db.applications.filter(a => a.gig_id !== id);
      log(me.id, 'DELETE_GIG', `Deleted gig #${id}`); save();
      return { ok: true };
    }
    if (R('GET', /^\/admin\/users$/)) {
      auth(['admin']);
      return copy(db.users.map(({ id, name, email, role, status, created_at }) => ({ id, name, email, role, status, created_at })));
    }
    if (R('POST', /^\/admin\/users$/)) {
      const me = auth(['admin']);
      const name = str(b.name), email = str(b.email).toLowerCase(), pw = String(b.password ?? ''), role = b.role || 'student';
      if (!name || !email.includes('@') || pw.length < 6 || !['student', 'admin'].includes(role)) fail(400, 'Enter a name, valid email, role and a 6+ character password');
      if (db.users.some(x => x.email.toLowerCase() === email)) fail(409, 'That value already exists');
      add('users', { name, email, password_hash: hashPw(pw), role, status: 'active', created_at: now() });
      log(me.id, 'INSERT_USER', `Created ${role} ${email}`); save();
      return { ok: true };
    }
    if (R('PATCH', /^\/admin\/users\/(\d+)$/)) {
      const me = auth(['admin']);
      if (+m[1] === me.id) fail(400, 'You cannot change your own account here');
      if (!['active', 'suspended'].includes(b.status)) fail(400, 'Invalid status');
      const u = db.users.find(x => x.id === +m[1]); if (!u) fail(404, 'User not found');
      u.status = b.status; log(me.id, 'UPDATE_USER', `User #${u.id} set to ${b.status}`); save();
      return { ok: true };
    }
    if (R('POST', /^\/admin\/categories$/)) {
      const me = auth(['admin']);
      const name = str(b.name); if (!name) fail(400, 'Enter a category name');
      if (db.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) fail(409, 'That value already exists');
      add('categories', { name: name.slice(0, 80), icon: str(b.icon) || 'fa-tag' });
      log(me.id, 'INSERT_CATEGORY', `Added ${name}`); save();
      return { ok: true };
    }
    if (R('DELETE', /^\/admin\/categories\/(\d+)$/)) {
      const me = auth(['admin']); const id = +m[1];
      if (db.gigs.some(g => g.category_id === id)) fail(409, 'This item is still in use');
      db.categories = db.categories.filter(c => c.id !== id);
      log(me.id, 'DELETE_CATEGORY', `Deleted category #${id}`); save();
      return { ok: true };
    }
    fail(404, 'Not found');
  };

  return {
    handle,
    key: KEY,
    persistent: () => persistent,
    reload: () => { db = null; },
    exportJSON: () => { if (!db) load(); return JSON.stringify({ app: 'campusgigs', version: 1, data: db }, null, 2); },
    importJSON: text => {
      let d; try { d = JSON.parse(text); } catch { fail(400, 'That file is not a valid backup'); }
      d = d && d.data ? d.data : d;
      if (!valid(d)) fail(400, 'That file is not a CampusGigs backup');
      db = d; save(); return true;
    },
    reset: () => { seed(); save(); return true; },
    _sha256: sha256
  };
})();
