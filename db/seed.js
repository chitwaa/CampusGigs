/**
 * Seed the database with demo data.
 * Usage: node db/seed.js
 * Requires DATABASE_URL in environment (or .env.local).
 * Safe to re-run: skips rows that already exist (by email / name).
 */
require('./env');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

const day  = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago  = n => new Date(Date.now() - n * 864e5).toISOString();
const hash = pw => bcrypt.hashSync(pw, 10);

async function seed() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  console.log('Seeding…');

  const q = (text, params) => client.query(text, params || []);

  /* ---- users ---- */
  const users = [
    { name: 'Dr. Mulenga Chilufya',  email: 'admin@campus.edu',       pw: 'Admin123!',   role: 'admin',   status: 'active',    d: 40 },
    { name: 'Mutinta Hachamba',      email: 'mutinta.h@campus.edu',   pw: 'Student123!', role: 'student', status: 'active',    d: 27 },
    { name: 'Kondwani Zimba',        email: 'k.zimba@campus.edu',     pw: 'Student123!', role: 'student', status: 'active',    d: 25 },
    { name: 'Namukolo Sikazwe',      email: 'n.sikazwe@campus.edu',   pw: 'Student123!', role: 'student', status: 'active',    d: 18 },
    { name: 'Mwansa Kasonde',        email: 'm.kasonde@campus.edu',   pw: 'Student123!', role: 'student', status: 'active',    d: 22 },
    { name: 'Chanda Phiri',          email: 'chanda.p@campus.edu',    pw: 'Student123!', role: 'student', status: 'active',    d: 20 },
    { name: 'Thandiwe Banda',        email: 't.banda@campus.edu',     pw: 'Student123!', role: 'student', status: 'active',    d: 16 },
    { name: 'Mutale Tembo',          email: 'mutale.t@campus.edu',    pw: 'Student123!', role: 'student', status: 'active',    d: 14 },
    { name: 'Bwalya Mulenga',        email: 'bwalya.m@campus.edu',    pw: 'Student123!', role: 'student', status: 'active',    d:  9 },
    { name: 'Kabwe Zulu',            email: 'kabwe.z@campus.edu',     pw: 'Student123!', role: 'student', status: 'suspended', d: 30 },
  ];

  const userIds = {};
  for (const u of users) {
    const res = await q(
      `INSERT INTO users (name, email, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, email`,
      [u.name, u.email, hash(u.pw), u.role, u.status, ago(u.d)]);
    userIds[u.email] = res.rows[0].id;
  }
  console.log('  Users done');

  /* ---- categories ---- */
  const cats = [
    ['Tutoring',                 'fa-book-open'],
    ['Tech & Coding',            'fa-code'],
    ['Event Assistance',         'fa-calendar-check'],
    ['Design & Media',           'fa-palette'],
    ['Manual Labor / Moving',    'fa-truck-ramp-box'],
    ['Delivery / Errands',       'fa-person-biking'],
    ['Writing & Proofreading',   'fa-pen-nib'],
  ];
  const catIds = {};
  for (const [name, icon] of cats) {
    const res = await q(
      `INSERT INTO categories (name, icon) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET icon = EXCLUDED.icon
       RETURNING id, name`,
      [name, icon]);
    catIds[name] = res.rows[0].id;
  }
  console.log('  Categories done');

  /* ---- gigs ---- */
  const me = e => userIds[e];
  const cat = n => catIds[n];

  const gigDefs = [
    [me('mutinta.h@campus.edu'), cat('Tech & Coding'),         'Python Data Structures Homework Help',        'Need guidance with binary trees and linked lists assignment. About 2 hours.',                        150, 'Science & Tech Building, Lab 3',  day(5),   'open',      4],
    [me('k.zimba@campus.edu'),   cat('Manual Labor / Moving'), 'Dorm Move-Out Heavy Lifting',                 'Help moving 4 large boxes and a mini fridge to my car outside West Hall.',                          100, 'West Residence Hall',             day(2),   'open',      3],
    [me('n.sikazwe@campus.edu'), cat('Design & Media'),        'Event Photographer for Student Club Gala',    'Looking for someone with a DSLR camera to shoot our annual evening reception.',                    600, 'Student Union Ballroom',          day(8),   'completed', 13],
    [me('chanda.p@campus.edu'),  cat('Tutoring'),              'Calculus II Exam Prep Sessions',              'Three one-hour sessions before finals: integration techniques, series and past paper practice.',    200, 'Main Library, Study Room 4',      day(6),   'open',      6],
    [me('bwalya.m@campus.edu'),  cat('Tutoring'),              'Conversational French Practice Partner',      'Looking for a fluent speaker for relaxed weekly conversation practice over coffee.',                120, 'Humanities Cafe',                 day(10),  'open',      5],
    [me('mutale.t@campus.edu'),  cat('Tutoring'),              'Organic Chemistry Revision Group Leader',     'Lead a small revision group of 5 students through reaction mechanisms. Two sessions.',              250, 'Science Block, Room 12',          day(4),   'open',      5],
    [me('m.kasonde@campus.edu'), cat('Tech & Coding'),         "Fix My Laptop That Won't Boot",               'Laptop stuck on a black screen after an update. Need someone who has reinstalled Windows before.',  180, 'Hostel B, Room 214',              day(3),   'open',      4],
    [me('t.banda@campus.edu'),   cat('Tech & Coding'),         'Build a Portfolio Website',                   'Simple 4-page personal portfolio for my architecture work. Design provided in Figma.',              750, 'Remote / Zoom',                   day(14),  'open',      3],
    [me('mutinta.h@campus.edu'), cat('Tech & Coding'),         'Excel Dashboard for Society Budget',          'Turn our messy income and expense sheet into a clean dashboard with monthly charts.',               300, 'Student Union Office',            day(7),   'open',      3],
    [me('n.sikazwe@campus.edu'), cat('Event Assistance'),      'Registration Desk Helpers for Career Fair',   'Four helpers to check in employers and students, hand out badges and answer questions.',            220, 'Sports Hall',                     day(9),   'open',      7],
    [me('m.kasonde@campus.edu'), cat('Event Assistance'),      'DJ and Sound Setup for Freshers Party',       'Bring your own speakers and mixer. Four hours of music, evening event.',                            900, 'Student Union Lawn',              day(12),  'open',      6],
    [me('bwalya.m@campus.edu'),  cat('Event Assistance'),      'Ushers for Graduation Rehearsal',             'Guide families to their seats during the rehearsal morning. Smart casual dress.',                    160, 'Great Hall',                      day(1),   'open',      2],
    [me('k.zimba@campus.edu'),   cat('Design & Media'),        'Logo for New Debate Society',                 'We need a bold, simple logo in two colours plus a square version for social media.',               350, 'Remote',                          day(11),  'open',      4],
    [me('chanda.p@campus.edu'),  cat('Design & Media'),        'Poster Design for Charity Fun Run',           'A3 poster and one Instagram story graphic. Text and sponsor logos supplied.',                       250, 'Remote',                          day(5),   'open',      2],
    [me('mutale.t@campus.edu'),  cat('Design & Media'),        'Video Editing for Club Promo',                'Edit 3 minutes of raw footage into a 60 second promo with music and captions.',                     500, 'Media Lab',                       day(15),  'open',      8],
    [me('t.banda@campus.edu'),   cat('Manual Labor / Moving'), 'Help Carry Furniture to Off-Campus Flat',    'Move a desk, a bookshelf and a single mattress. Pick-up truck provided.',                           200, 'Hostel A',                        day(2),   'open',      2],
    [me('n.sikazwe@campus.edu'), cat('Manual Labor / Moving'), 'Set Up Chairs for Society Meeting',           'Arrange 80 chairs in rows and pack them away afterwards. About 90 minutes in total.',               80,  'Lecture Theatre 2',               day(1),   'open',      1],
    [me('k.zimba@campus.edu'),   cat('Delivery / Errands'),    'Pick Up Printed Thesis from Print Shop',      'Collect two bound copies and drop them at the Faculty Office before 4pm.',                          60,  'Campus Print Shop',               day(2),   'open',      1],
    [me('mutinta.h@campus.edu'), cat('Delivery / Errands'),    'Weekly Grocery Run to the Market',            'Buy a short list of groceries and deliver them to my hostel. Receipts reimbursed.',                 90,  'Hostel C',                        day(3),   'open',      2],
    [me('m.kasonde@campus.edu'), cat('Delivery / Errands'),    'Deliver Lunch to the Library',                'Collect a pre-paid meal from the cafeteria and bring it to the second floor.',                       40,  'Main Library',                    day(-2),  'completed', 9],
    [me('bwalya.m@campus.edu'),  cat('Writing & Proofreading'),'Proofread 20-Page Dissertation Chapter',     'Check grammar, clarity and referencing style (APA). Track changes please.',                        180, 'Remote',                          day(6),   'open',      3],
    [me('mutale.t@campus.edu'),  cat('Writing & Proofreading'),'CV and Cover Letter Review',                  'Give feedback and polish my CV and a cover letter for a graduate programme.',                       100, 'Remote',                          day(4),   'open',      2],
    [me('n.sikazwe@campus.edu'), cat('Tutoring'),              'Statistics Revision Tutor',                   'One-to-one help with hypothesis testing and regression before the module test.',                    140, 'Science & Tech Building, Lab 1',  day(-6),  'completed', 20],
    [me('k.zimba@campus.edu'),   cat('Manual Labor / Moving'), 'Clean Up After Society Bake Sale',            'Wipe tables, pack leftovers and carry boxes back to the storeroom.',                               70,  'Student Union Courtyard',         day(-4),  'completed', 11],
    [me('m.kasonde@campus.edu'), cat('Writing & Proofreading'),'Write My Essay, No Questions Asked',          'Need a full 3000-word essay written from scratch. Will pay extra for speed.',                       500, 'Anywhere',                        day(3),   'flagged',   3],
  ];

  const gigIds = {};
  for (const [poster_id, category_id, title, description, pay_amount, location, deadline, status, daysAgo] of gigDefs) {
    const res = await q(
      `INSERT INTO gigs (poster_id, category_id, title, description, pay_amount, location, deadline, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT DO NOTHING
       RETURNING id, title`,
      [poster_id, category_id, title, description, pay_amount, location, deadline, status, ago(daysAgo)]);
    if (res.rows.length) gigIds[res.rows[0].title] = res.rows[0].id;
  }
  console.log('  Gigs done');

  /* ---- applications ---- */
  const appDefs = [
    ['Python Data Structures Homework Help',      'k.zimba@campus.edu',   'Hi! I am a senior CS major and TA for CS201. I can walk you through binary trees today.', 'k.zimba@campus.edu / Discord: kzimba_dev', 'pending',  4],
    ['Calculus II Exam Prep Sessions',            'k.zimba@campus.edu',   'I scored an A in Calc II and tutor first years. Happy to start this week.',                'k.zimba@campus.edu',                      'pending',  5],
    ['Calculus II Exam Prep Sessions',            'n.sikazwe@campus.edu', 'I have my old notes and past papers ready. Can meet any afternoon.',                       '+260 97 000 1122',                         'pending',  4],
    ["Fix My Laptop That Won't Boot",             'mutale.t@campus.edu',  'I fix laptops for friends all the time and own a bootable USB. Can come today.',           'WhatsApp +260 96 555 0101',                'pending',  3],
    ['Build a Portfolio Website',                 'k.zimba@campus.edu',   'Front-end is my thing. I can ship the 4 pages in a week using HTML and Tailwind.',         'k.zimba@campus.edu / Discord: kzimba_dev', 'pending',  2],
    ['Build a Portfolio Website',                 'm.kasonde@campus.edu', 'I built my own portfolio last year, link on request. Open to your Figma file.',            'm.kasonde@campus.edu',                     'rejected', 3],
    ['Registration Desk Helpers for Career Fair', 'chanda.p@campus.edu',  'I volunteered at last years fair and know the flow. I can bring a friend too.',            'chanda.p@campus.edu',                      'accepted', 6],
    ['Registration Desk Helpers for Career Fair', 'bwalya.m@campus.edu',  'Available all day. Friendly, organised and good with name badges.',                        '+260 95 777 0303',                         'pending',  5],
    ['Logo for New Debate Society',               't.banda@campus.edu',   'Design student here. I will send three rough concepts within two days.',                   't.banda@campus.edu',                       'pending',  3],
    ['Help Carry Furniture to Off-Campus Flat',   'mutale.t@campus.edu',  'I can lift and I have a free afternoon. Can help with loading the truck.',                 '+260 97 888 0404',                         'pending',  1],
    ['Proofread 20-Page Dissertation Chapter',    'mutinta.h@campus.edu', 'English minor with experience editing APA papers. Turnaround in 3 days.',                 'mutinta.h@campus.edu',                     'pending',  2],
    ['Pick Up Printed Thesis from Print Shop',    'n.sikazwe@campus.edu', 'I pass the print shop every morning, so this is easy for me.',                            'n.sikazwe@campus.edu',                     'pending',  1],
    ['Deliver Lunch to the Library',              'k.zimba@campus.edu',   'Done! Delivered the meal in under 15 minutes.',                                            'k.zimba@campus.edu',                       'accepted', 9],
    ['Statistics Revision Tutor',                 'mutinta.h@campus.edu', 'I teach statistics labs and can explain regression step by step.',                         'mutinta.h@campus.edu',                     'accepted', 19],
    ['Clean Up After Society Bake Sale',          'm.kasonde@campus.edu', 'I can be there straight after class.',                                                     'm.kasonde@campus.edu',                     'accepted', 10],
    ['Video Editing for Club Promo',              'bwalya.m@campus.edu',  'I edit with DaVinci Resolve and can send a sample reel.',                                  'bwalya.m@campus.edu',                      'pending',  7],
    ['DJ and Sound Setup for Freshers Party',     'mutale.t@campus.edu',  'I have a 2-speaker setup and a controller. Have DJed three campus parties.',              'Instagram @mutale.beats',                  'pending',  5],
  ];

  for (const [gigTitle, appEmail, bid_message, contact_info, status, daysAgo] of appDefs) {
    const gig_id = gigIds[gigTitle];
    const applicant_id = userIds[appEmail];
    if (!gig_id || !applicant_id) continue;
    await q(
      `INSERT INTO applications (gig_id, applicant_id, bid_message, contact_info, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (gig_id, applicant_id) DO NOTHING`,
      [gig_id, applicant_id, bid_message, contact_info, status, ago(daysAgo)]);
  }
  console.log('  Applications done');

  /* ---- logs ---- */
  await q('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [userIds['admin@campus.edu'], 'INITIALIZE_DATABASE', 'Demo data seeded']);
  console.log('  Logs done');

  await client.end();
  console.log('Seed complete ✓');
}

seed().catch(err => { console.error(err); process.exit(1); });
