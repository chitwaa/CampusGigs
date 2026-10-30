/**
 * CampusGigs API — single Vercel Serverless Function.
 * All /api/* requests are routed here via vercel.json rewrites.
 * Uses Supabase PostgreSQL via the pg package.
 */

const bcrypt    = require('bcryptjs');
const { query } = require('./_db');
const { sign, requireAuth } = require('./_auth');

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e; };
const str  = v => String(v ?? '').trim();

function send(res, status, body) {
  res.setHeader('Content-Type', 'application/json');
  res.status(status).end(JSON.stringify(body));
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
}

function pub(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/* ------------------------------------------------------------------ */
/* Main handler                                                        */
/* ------------------------------------------------------------------ */
module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  let bodyParsed = req.body || {};
  if (typeof bodyParsed === 'string') {
    try { bodyParsed = JSON.parse(bodyParsed); } catch { bodyParsed = {}; }
  }

  // Vercel rewrites preserve req.url as the original request URL.
  let routePath;
  if (req.query && req.query.path) {
    const segments = Array.isArray(req.query.path) ? req.query.path : [req.query.path];
    routePath = '/' + segments.join('/');
  } else {
    let url = (req.url || '').split('?')[0];
    if (url.startsWith('/api')) {
      routePath = url.slice(4) || '/';
    } else {
      routePath = url || '/';
    }
  }

  const path   = routePath || '/';
  const method = req.method.toUpperCase();
  const body   = bodyParsed;

  console.log(`API ${method} ${path}`);

  try {
    if (!process.env.DATABASE_URL) throw Object.assign(new Error('DATABASE_URL is not set'), { status: 500 });
    const result = await route(method, path, body, req);
    send(res, 200, result);
  } catch (err) {
    console.error(`API ERROR ${method} ${path}:`, err.message);
    send(res, err.status || 500, { error: err.message || 'Internal server error' });
  }
};

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */
async function route(method, path, body, req) {

  /* ---- POST /auth/login ---- */
  if (method === 'POST' && path === '/auth/login') {
    const email = str(body.email).toLowerCase();
    const rows = await query('SELECT * FROM users WHERE lower(email) = $1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(str(body.password), user.password_hash)))
      fail(401, 'Incorrect email or password');
    if (user.status !== 'active')
      fail(403, 'This account is suspended. Contact an admin.');
    if (body.portal && body.portal !== user.role) {
      const kind = user.role === 'admin' ? 'an admin' : 'a student';
      fail(403, `This is ${kind} account. Use the ${user.role === 'admin' ? 'Admin' : 'Student'} tab to sign in.`);
    }
    await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
      [user.id, 'LOGIN', `${user.email} signed in as ${user.role}`]);
    return { token: sign(user.id, user.role), user: pub(user) };
  }

  /* ---- POST /auth/register ---- */
  if (method === 'POST' && path === '/auth/register') {
    const name  = str(body.name);
    const email = str(body.email).toLowerCase();
    const pw    = str(body.password);
    if (!name || !email.includes('@') || pw.length < 6)
      fail(400, 'Enter your name, a valid email and a password of 6+ characters');
    const existing = await query('SELECT id FROM users WHERE lower(email) = $1', [email]);
    if (existing.length) fail(409, 'That email is already registered');
    const hash = await bcrypt.hash(pw, 10);
    const rows = await query(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name, email, hash, 'student', 'active']);
    const user = rows[0];
    await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
      [user.id, 'REGISTER', `New student ${user.email}`]);
    return { token: sign(user.id, user.role), user: pub(user) };
  }

  /* ---- GET /me ---- */
  if (method === 'GET' && path === '/me') {
    const { userId } = requireAuth(req);
    const rows = await query('SELECT * FROM users WHERE id = $1', [userId]);
    const user = rows[0];
    if (!user || user.status !== 'active') fail(401, 'Session is no longer valid');
    return pub(user);
  }

  /* ---- GET /categories ---- */
  if (method === 'GET' && path === '/categories') {
    requireAuth(req);
    return query('SELECT * FROM categories ORDER BY name');
  }

  /* ---- student: GET /gigs ---- */
  if (method === 'GET' && path === '/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const gigs = await query(`
      SELECT g.*, c.name AS category, c.icon,
             u.name AS poster_name,
             EXISTS(SELECT 1 FROM applications a WHERE a.gig_id = g.id AND a.applicant_id = $1) AS applied
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      JOIN users      u ON u.id = g.poster_id
      WHERE g.status = 'open' AND g.poster_id <> $1
      ORDER BY g.created_at DESC, g.id DESC`, [userId]);
    return gigs.map(g => ({ ...g, applied: g.applied === true || g.applied === 't' }));
  }

  /* ---- student: POST /gigs ---- */
  if (method === 'POST' && path === '/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const pay = Number(body.pay_amount);
    if (!str(body.title) || !str(body.description) || !(pay > 0) || !body.category_id || !str(body.location) || !str(body.deadline))
      fail(400, 'Fill in every field');
    const cats = await query('SELECT id FROM categories WHERE id = $1', [+body.category_id]);
    if (!cats.length) fail(400, 'Choose a valid category');
    const rows = await query(`
      INSERT INTO gigs (poster_id, category_id, title, description, pay_amount, location, deadline, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')
      RETURNING id`,
      [userId, +body.category_id, str(body.title).slice(0, 150), str(body.description),
       Math.round(pay * 100) / 100, str(body.location).slice(0, 150), str(body.deadline)]);
    const gigId = rows[0].id;
    await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
      [userId, 'INSERT_GIG', `Posted gig #${gigId} "${str(body.title)}"`]);
    return { id: gigId };
  }

  /* ---- student: GET /my/gigs ---- */
  if (method === 'GET' && path === '/my/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const gigs = await query(`
      SELECT g.*, c.name AS category
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      WHERE g.poster_id = $1
      ORDER BY g.created_at DESC, g.id DESC`, [userId]);

    if (!gigs.length) return [];

    const gigIds = gigs.map(g => g.id);
    const bidsAll = await query(`
      SELECT a.*, u.name AS applicant
      FROM applications a
      JOIN users u ON u.id = a.applicant_id
      WHERE a.gig_id = ANY($1::int[])
      ORDER BY a.created_at ASC`, [gigIds]);

    return gigs.map(g => ({
      ...g,
      bids: bidsAll.filter(b => b.gig_id === g.id).map(b => ({
        id: b.id, applicant: b.applicant, bid_message: b.bid_message,
        contact_info: b.contact_info, status: b.status, created_at: b.created_at
      }))
    }));
  }

  /* ---- student: PATCH /gigs/:id/complete ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/gigs\/(\d+)\/complete$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      const rows = await query(
        `UPDATE gigs SET status='completed' WHERE id=$1 AND poster_id=$2 AND status='open' RETURNING id`,
        [+m[1], userId]);
      if (!rows.length) fail(404, 'Gig not found or not yours');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'COMPLETE_GIG', `Completed gig #${rows[0].id}`]);
      return { ok: true };
    }
  }

  /* ---- student: POST /gigs/:id/apply ---- */
  {
    const m = method === 'POST' && path.match(/^\/gigs\/(\d+)\/apply$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      const gigs = await query('SELECT * FROM gigs WHERE id = $1', [+m[1]]);
      const gig = gigs[0];
      if (!gig || gig.status !== 'open') fail(404, 'This gig is no longer open');
      if (gig.poster_id === userId) fail(400, 'You cannot apply to your own gig');
      if (!str(body.bid_message) || !str(body.contact_info)) fail(400, 'Fill in every field');
      const existing = await query('SELECT id FROM applications WHERE gig_id=$1 AND applicant_id=$2', [+m[1], userId]);
      if (existing.length) fail(409, 'You have already applied to this gig');
      await query(`
        INSERT INTO applications (gig_id, applicant_id, bid_message, contact_info, status)
        VALUES ($1, $2, $3, $4, 'pending')`,
        [+m[1], userId, str(body.bid_message), str(body.contact_info).slice(0, 150)]);
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'INSERT_APPLICATION', `Applied to gig #${+m[1]}`]);
      return { ok: true };
    }
  }

  /* ---- student: GET /my/applications ---- */
  if (method === 'GET' && path === '/my/applications') {
    const { userId } = requireAuth(req, ['student']);
    return query(`
      SELECT a.*, g.title, g.pay_amount, u.name AS poster_name
      FROM applications a
      JOIN gigs  g ON g.id = a.gig_id
      JOIN users u ON u.id = g.poster_id
      WHERE a.applicant_id = $1
      ORDER BY a.created_at DESC, a.id DESC`, [userId]);
  }

  /* ---- student: PATCH /applications/:id (accept/reject) ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/applications\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      if (!['accepted', 'rejected'].includes(body.status)) fail(400, 'Invalid status');
      const rows = await query(`
        UPDATE applications a SET status=$1
        FROM gigs g
        WHERE a.id=$2 AND a.gig_id=g.id AND g.poster_id=$3
        RETURNING a.id`, [body.status, +m[1], userId]);
      if (!rows.length) fail(404, 'Application not found or not on your gig');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'UPDATE_APPLICATION', `Application #${+m[1]} ${body.status}`]);
      return { ok: true };
    }
  }

  /* ---- student: DELETE /gigs/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/gigs\/(\d+)$/);
    if (m && !path.includes('admin')) {
      const { userId } = requireAuth(req, ['student']);
      const rows = await query('DELETE FROM gigs WHERE id=$1 AND poster_id=$2 RETURNING id', [+m[1], userId]);
      if (!rows.length) fail(404, 'Gig not found or not yours');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'DELETE_GIG', `Removed own gig #${+m[1]}`]);
      return { ok: true };
    }
  }

  /* ---- student: DELETE /applications/:id (withdraw) ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/applications\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      const rows = await query('SELECT * FROM applications WHERE id=$1 AND applicant_id=$2', [+m[1], userId]);
      const app = rows[0];
      if (!app) fail(404, 'Application not found');
      if (app.status !== 'pending') fail(400, 'Only pending bids can be withdrawn');
      await query('DELETE FROM applications WHERE id=$1', [+m[1]]);
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'WITHDRAW_APPLICATION', `Withdrew bid on gig #${app.gig_id}`]);
      return { ok: true };
    }
  }

  /* ------------------------------------------------------------------ */
  /* Admin routes                                                         */
  /* ------------------------------------------------------------------ */

  /* ---- admin: GET /admin/stats ---- */
  if (method === 'GET' && path === '/admin/stats') {
    requireAuth(req, ['admin']);
    const totalsRows = await query(`
      SELECT
        (SELECT COUNT(*) FROM gigs)::int                              AS gigs,
        (SELECT COALESCE(SUM(pay_amount),0) FROM gigs)::float         AS volume,
        (SELECT COUNT(*) FROM applications)::int                     AS applications,
        (SELECT COUNT(*) FROM users)::int                            AS users,
        (SELECT COUNT(*) FROM gigs WHERE status='completed')::int    AS completed`);
    const totals = totalsRows[0];
    const byCategory = await query(`
      SELECT c.name, COUNT(g.id)::int AS n
      FROM categories c LEFT JOIN gigs g ON g.category_id = c.id
      GROUP BY c.name ORDER BY n DESC, c.name`);
    const byStatus = await query(`SELECT status AS name, COUNT(*)::int AS n FROM gigs GROUP BY status`);
    const logs = await query(`
      SELECT l.*, u.name AS user_name
      FROM logs l LEFT JOIN users u ON u.id = l.user_id
      ORDER BY l.id DESC LIMIT 25`);
    return { totals, byCategory, byStatus, logs };
  }

  /* ---- admin: GET /admin/gigs ---- */
  if (method === 'GET' && path === '/admin/gigs') {
    requireAuth(req, ['admin']);
    return query(`
      SELECT g.*, c.name AS category, u.name AS poster_name
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      JOIN users      u ON u.id = g.poster_id
      ORDER BY g.created_at DESC, g.id DESC`);
  }

  /* ---- admin: PATCH /admin/gigs/:id ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/admin\/gigs\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      if (!['open', 'flagged', 'completed'].includes(body.status)) fail(400, 'Invalid status');
      const rows = await query('UPDATE gigs SET status=$1 WHERE id=$2 RETURNING id', [body.status, +m[1]]);
      if (!rows.length) fail(404, 'Gig not found');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'MODERATE_GIG', `Gig #${+m[1]} set to ${body.status}`]);
      return { ok: true };
    }
  }

  /* ---- admin: DELETE /admin/gigs/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/admin\/gigs\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      const rows = await query('DELETE FROM gigs WHERE id=$1 RETURNING id', [+m[1]]);
      if (!rows.length) fail(404, 'Gig not found');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'DELETE_GIG', `Deleted gig #${+m[1]}`]);
      return { ok: true };
    }
  }

  /* ---- admin: GET /admin/users ---- */
  if (method === 'GET' && path === '/admin/users') {
    requireAuth(req, ['admin']);
    return query('SELECT id, name, email, role, status, created_at FROM users ORDER BY created_at DESC');
  }

  /* ---- admin: POST /admin/users ---- */
  if (method === 'POST' && path === '/admin/users') {
    const { userId } = requireAuth(req, ['admin']);
    const name  = str(body.name);
    const email = str(body.email).toLowerCase();
    const pw    = str(body.password);
    const role  = body.role || 'student';
    if (!name || !email.includes('@') || pw.length < 6 || !['student', 'admin'].includes(role))
      fail(400, 'Enter a name, valid email, role and a 6+ character password');
    const existing = await query('SELECT id FROM users WHERE lower(email) = $1', [email]);
    if (existing.length) fail(409, 'That email is already registered');
    const hash = await bcrypt.hash(pw, 10);
    await query('INSERT INTO users (name, email, password_hash, role, status) VALUES ($1, $2, $3, $4, $5)',
      [name, email, hash, role, 'active']);
    await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
      [userId, 'INSERT_USER', `Created ${role} ${email}`]);
    return { ok: true };
  }

  /* ---- admin: PATCH /admin/users/:id ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/admin\/users\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      if (+m[1] === userId) fail(400, 'You cannot change your own account here');
      if (!['active', 'suspended'].includes(body.status)) fail(400, 'Invalid status');
      const rows = await query('UPDATE users SET status=$1 WHERE id=$2 RETURNING id', [body.status, +m[1]]);
      if (!rows.length) fail(404, 'User not found');
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'UPDATE_USER', `User #${+m[1]} set to ${body.status}`]);
      return { ok: true };
    }
  }

  /* ---- admin: POST /admin/categories ---- */
  if (method === 'POST' && path === '/admin/categories') {
    const { userId } = requireAuth(req, ['admin']);
    const name = str(body.name);
    if (!name) fail(400, 'Enter a category name');
    const existing = await query('SELECT id FROM categories WHERE lower(name) = $1', [name.toLowerCase()]);
    if (existing.length) fail(409, 'That category already exists');
    await query('INSERT INTO categories (name, icon) VALUES ($1, $2)',
      [name.slice(0, 80), str(body.icon) || 'fa-tag']);
    await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
      [userId, 'INSERT_CATEGORY', `Added ${name}`]);
    return { ok: true };
  }

  /* ---- admin: DELETE /admin/categories/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/admin\/categories\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      const inUse = await query('SELECT id FROM gigs WHERE category_id = $1 LIMIT 1', [+m[1]]);
      if (inUse.length) fail(409, 'This item is still in use');
      await query('DELETE FROM categories WHERE id = $1', [+m[1]]);
      await query('INSERT INTO logs (user_id, action, details) VALUES ($1, $2, $3)',
        [userId, 'DELETE_CATEGORY', `Deleted category #${+m[1]}`]);
      return { ok: true };
    }
  }

  fail(404, 'Not found');
}
