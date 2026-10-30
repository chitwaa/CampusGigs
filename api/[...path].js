/**
 * CampusGigs API — single Vercel Serverless Function.
 * All /api/* requests are routed here via vercel.json rewrites.
 *
 * Routes mirror the original Local.handle() surface so the frontend
 * needs only a URL prefix change (localStorage → real HTTP calls).
 */

const bcrypt     = require('bcryptjs');
const { getDb }  = require('./_db');
const { sign, requireAuth } = require('./_auth');

/* ------------------------------------------------------------------ */
/* Tiny helpers                                                         */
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

/* ------------------------------------------------------------------ */
/* Main handler                                                         */
/* ------------------------------------------------------------------ */
module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  // Vercel parses JSON bodies automatically when Content-Type is application/json.
  // For safety, also handle the case where body arrives as a raw string.
  let bodyParsed = req.body || {};
  if (typeof bodyParsed === 'string') {
    try { bodyParsed = JSON.parse(bodyParsed); } catch { bodyParsed = {}; }
  }

  // Vercel catch-all routes ([...path].js) provide the path segments in req.query.path.
  // Fall back to stripping /api from req.url for local `vercel dev`.
  let routePath;
  if (req.query && req.query.path) {
    const segments = Array.isArray(req.query.path) ? req.query.path : [req.query.path];
    routePath = '/' + segments.join('/');
  } else {
    // Fallback: parse from req.url. Strip /api prefix if present.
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

  // Debug: log the parsed route (visible in Vercel function logs)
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
/* Router                                                               */
/* ------------------------------------------------------------------ */
async function route(method, path, body, req) {
  const sql = getDb();

  /* ---- POST /auth/login ---- */
  if (method === 'POST' && path === '/auth/login') {
    const email = str(body.email).toLowerCase();
    const [user] = await sql`SELECT * FROM users WHERE lower(email) = ${email}`;
    if (!user || !(await bcrypt.compare(str(body.password), user.password_hash)))
      fail(401, 'Incorrect email or password');
    if (user.status !== 'active')
      fail(403, 'This account is suspended. Contact an admin.');
    if (body.portal && body.portal !== user.role) {
      const kind = user.role === 'admin' ? 'an admin' : 'a student';
      fail(403, `This is ${kind} account. Use the ${user.role === 'admin' ? 'Admin' : 'Student'} tab to sign in.`);
    }
    await sql`INSERT INTO logs (user_id, action, details) VALUES (${user.id}, 'LOGIN', ${`${user.email} signed in as ${user.role}`})`;
    return { token: sign(user.id, user.role), user: pub(user) };
  }

  /* ---- POST /auth/register ---- */
  if (method === 'POST' && path === '/auth/register') {
    const name  = str(body.name);
    const email = str(body.email).toLowerCase();
    const pw    = str(body.password);
    if (!name || !email.includes('@') || pw.length < 6)
      fail(400, 'Enter your name, a valid email and a password of 6+ characters');
    const [existing] = await sql`SELECT id FROM users WHERE lower(email) = ${email}`;
    if (existing) fail(409, 'That email is already registered');
    const hash = await bcrypt.hash(pw, 10);
    const [user] = await sql`
      INSERT INTO users (name, email, password_hash, role, status)
      VALUES (${name}, ${email}, ${hash}, 'student', 'active')
      RETURNING *`;
    await sql`INSERT INTO logs (user_id, action, details) VALUES (${user.id}, 'REGISTER', ${`New student ${user.email}`})`;
    return { token: sign(user.id, user.role), user: pub(user) };
  }

  /* ---- GET /me ---- */
  if (method === 'GET' && path === '/me') {
    const { userId } = requireAuth(req);
    const [user] = await sql`SELECT * FROM users WHERE id = ${userId}`;
    if (!user || user.status !== 'active') fail(401, 'Session is no longer valid');
    return pub(user);
  }

  /* ---- GET /categories ---- */
  if (method === 'GET' && path === '/categories') {
    requireAuth(req);
    return sql`SELECT * FROM categories ORDER BY name`;
  }

  /* ---- student: GET /gigs ---- */
  if (method === 'GET' && path === '/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const gigs = await sql`
      SELECT g.*, c.name AS category, c.icon,
             u.name AS poster_name,
             EXISTS(SELECT 1 FROM applications a WHERE a.gig_id = g.id AND a.applicant_id = ${userId}) AS applied
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      JOIN users      u ON u.id = g.poster_id
      WHERE g.status = 'open' AND g.poster_id <> ${userId}
      ORDER BY g.created_at DESC, g.id DESC`;
    return gigs.map(g => ({ ...g, applied: g.applied === true || g.applied === 't' }));
  }

  /* ---- student: POST /gigs ---- */
  if (method === 'POST' && path === '/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const pay = Number(body.pay_amount);
    if (!str(body.title) || !str(body.description) || !(pay > 0) || !body.category_id || !str(body.location) || !str(body.deadline))
      fail(400, 'Fill in every field');
    const [cat] = await sql`SELECT id FROM categories WHERE id = ${+body.category_id}`;
    if (!cat) fail(400, 'Choose a valid category');
    const [gig] = await sql`
      INSERT INTO gigs (poster_id, category_id, title, description, pay_amount, location, deadline, status)
      VALUES (${userId}, ${+body.category_id}, ${str(body.title).slice(0, 150)}, ${str(body.description)},
              ${Math.round(pay * 100) / 100}, ${str(body.location).slice(0, 150)}, ${str(body.deadline)}, 'open')
      RETURNING id`;
    await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'INSERT_GIG', ${`Posted gig #${gig.id} "${str(body.title)}"`})`;
    return { id: gig.id };
  }

  /* ---- student: GET /my/gigs ---- */
  if (method === 'GET' && path === '/my/gigs') {
    const { userId } = requireAuth(req, ['student']);
    const gigs = await sql`
      SELECT g.*, c.name AS category
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      WHERE g.poster_id = ${userId}
      ORDER BY g.created_at DESC, g.id DESC`;
    const bidsAll = await sql`
      SELECT a.*, u.name AS applicant
      FROM applications a
      JOIN users u ON u.id = a.applicant_id
      WHERE a.gig_id = ANY(${gigs.map(g => g.id)})
      ORDER BY a.created_at ASC`;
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
      const [gig] = await sql`UPDATE gigs SET status='completed' WHERE id=${+m[1]} AND poster_id=${userId} AND status='open' RETURNING id`;
      if (!gig) fail(404, 'Gig not found or not yours');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'COMPLETE_GIG', ${`Completed gig #${gig.id}`})`;
      return { ok: true };
    }
  }

  /* ---- student: POST /gigs/:id/apply ---- */
  {
    const m = method === 'POST' && path.match(/^\/gigs\/(\d+)\/apply$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      const [gig] = await sql`SELECT * FROM gigs WHERE id = ${+m[1]}`;
      if (!gig || gig.status !== 'open') fail(404, 'This gig is no longer open');
      if (gig.poster_id === userId) fail(400, 'You cannot apply to your own gig');
      if (!str(body.bid_message) || !str(body.contact_info)) fail(400, 'Fill in every field');
      const [existing] = await sql`SELECT id FROM applications WHERE gig_id=${+m[1]} AND applicant_id=${userId}`;
      if (existing) fail(409, 'You have already applied to this gig');
      await sql`
        INSERT INTO applications (gig_id, applicant_id, bid_message, contact_info, status)
        VALUES (${+m[1]}, ${userId}, ${str(body.bid_message)}, ${str(body.contact_info).slice(0, 150)}, 'pending')`;
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'INSERT_APPLICATION', ${`Applied to gig #${+m[1]}`})`;
      return { ok: true };
    }
  }

  /* ---- student: GET /my/applications ---- */
  if (method === 'GET' && path === '/my/applications') {
    const { userId } = requireAuth(req, ['student']);
    return sql`
      SELECT a.*, g.title, g.pay_amount, u.name AS poster_name
      FROM applications a
      JOIN gigs  g ON g.id = a.gig_id
      JOIN users u ON u.id = g.poster_id
      WHERE a.applicant_id = ${userId}
      ORDER BY a.created_at DESC, a.id DESC`;
  }

  /* ---- student: PATCH /applications/:id ---- (accept/reject a bid on your gig) */
  {
    const m = method === 'PATCH' && path.match(/^\/applications\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      if (!['accepted', 'rejected'].includes(body.status)) fail(400, 'Invalid status');
      const [app] = await sql`
        UPDATE applications a SET status=${body.status}
        FROM gigs g
        WHERE a.id=${+m[1]} AND a.gig_id=g.id AND g.poster_id=${userId}
        RETURNING a.id`;
      if (!app) fail(404, 'Application not found or not on your gig');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'UPDATE_APPLICATION', ${`Application #${+m[1]} ${body.status}`})`;
      return { ok: true };
    }
  }

  /* ---- student: DELETE /gigs/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/gigs\/(\d+)$/);
    if (m && !path.includes('admin')) {
      const { userId } = requireAuth(req, ['student']);
      const [gig] = await sql`DELETE FROM gigs WHERE id=${+m[1]} AND poster_id=${userId} RETURNING id`;
      if (!gig) fail(404, 'Gig not found or not yours');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'DELETE_GIG', ${`Removed own gig #${+m[1]}`})`;
      return { ok: true };
    }
  }

  /* ---- student: DELETE /applications/:id ---- (withdraw bid) */
  {
    const m = method === 'DELETE' && path.match(/^\/applications\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['student']);
      const [app] = await sql`SELECT * FROM applications WHERE id=${+m[1]} AND applicant_id=${userId}`;
      if (!app) fail(404, 'Application not found');
      if (app.status !== 'pending') fail(400, 'Only pending bids can be withdrawn');
      await sql`DELETE FROM applications WHERE id=${+m[1]}`;
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'WITHDRAW_APPLICATION', ${`Withdrew bid on gig #${app.gig_id}`})`;
      return { ok: true };
    }
  }

  /* ------------------------------------------------------------------ */
  /* Admin routes                                                         */
  /* ------------------------------------------------------------------ */

  /* ---- admin: GET /admin/stats ---- */
  if (method === 'GET' && path === '/admin/stats') {
    requireAuth(req, ['admin']);
    const [totals] = await sql`
      SELECT
        (SELECT COUNT(*) FROM gigs)::int                              AS gigs,
        (SELECT COALESCE(SUM(pay_amount),0) FROM gigs)::float        AS volume,
        (SELECT COUNT(*) FROM applications)::int                     AS applications,
        (SELECT COUNT(*) FROM users)::int                            AS users,
        (SELECT COUNT(*) FROM gigs WHERE status='completed')::int    AS completed`;
    const byCategory = await sql`
      SELECT c.name, COUNT(g.id)::int AS n
      FROM categories c LEFT JOIN gigs g ON g.category_id = c.id
      GROUP BY c.name ORDER BY n DESC, c.name`;
    const byStatus = await sql`
      SELECT status AS name, COUNT(*)::int AS n FROM gigs GROUP BY status`;
    const logs = await sql`
      SELECT l.*, u.name AS user_name
      FROM logs l LEFT JOIN users u ON u.id = l.user_id
      ORDER BY l.id DESC LIMIT 25`;
    return { totals, byCategory, byStatus, logs };
  }

  /* ---- admin: GET /admin/gigs ---- */
  if (method === 'GET' && path === '/admin/gigs') {
    requireAuth(req, ['admin']);
    return sql`
      SELECT g.*, c.name AS category, u.name AS poster_name
      FROM gigs g
      JOIN categories c ON c.id = g.category_id
      JOIN users      u ON u.id = g.poster_id
      ORDER BY g.created_at DESC, g.id DESC`;
  }

  /* ---- admin: PATCH /admin/gigs/:id ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/admin\/gigs\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      if (!['open', 'flagged', 'completed'].includes(body.status)) fail(400, 'Invalid status');
      const [gig] = await sql`UPDATE gigs SET status=${body.status} WHERE id=${+m[1]} RETURNING id`;
      if (!gig) fail(404, 'Gig not found');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'MODERATE_GIG', ${`Gig #${+m[1]} set to ${body.status}`})`;
      return { ok: true };
    }
  }

  /* ---- admin: DELETE /admin/gigs/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/admin\/gigs\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      const [gig] = await sql`DELETE FROM gigs WHERE id=${+m[1]} RETURNING id`;
      if (!gig) fail(404, 'Gig not found');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'DELETE_GIG', ${`Deleted gig #${+m[1]}`})`;
      return { ok: true };
    }
  }

  /* ---- admin: GET /admin/users ---- */
  if (method === 'GET' && path === '/admin/users') {
    requireAuth(req, ['admin']);
    return sql`SELECT id, name, email, role, status, created_at FROM users ORDER BY created_at DESC`;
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
    const [existing] = await sql`SELECT id FROM users WHERE lower(email) = ${email}`;
    if (existing) fail(409, 'That email is already registered');
    const hash = await bcrypt.hash(pw, 10);
    await sql`INSERT INTO users (name, email, password_hash, role, status) VALUES (${name}, ${email}, ${hash}, ${role}, 'active')`;
    await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'INSERT_USER', ${`Created ${role} ${email}`})`;
    return { ok: true };
  }

  /* ---- admin: PATCH /admin/users/:id ---- */
  {
    const m = method === 'PATCH' && path.match(/^\/admin\/users\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      if (+m[1] === userId) fail(400, 'You cannot change your own account here');
      if (!['active', 'suspended'].includes(body.status)) fail(400, 'Invalid status');
      const [user] = await sql`UPDATE users SET status=${body.status} WHERE id=${+m[1]} RETURNING id`;
      if (!user) fail(404, 'User not found');
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'UPDATE_USER', ${`User #${+m[1]} set to ${body.status}`})`;
      return { ok: true };
    }
  }

  /* ---- admin: POST /admin/categories ---- */
  if (method === 'POST' && path === '/admin/categories') {
    const { userId } = requireAuth(req, ['admin']);
    const name = str(body.name);
    if (!name) fail(400, 'Enter a category name');
    const [existing] = await sql`SELECT id FROM categories WHERE lower(name) = ${name.toLowerCase()}`;
    if (existing) fail(409, 'That category already exists');
    await sql`INSERT INTO categories (name, icon) VALUES (${name.slice(0, 80)}, ${str(body.icon) || 'fa-tag'})`;
    await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'INSERT_CATEGORY', ${`Added ${name}`})`;
    return { ok: true };
  }

  /* ---- admin: DELETE /admin/categories/:id ---- */
  {
    const m = method === 'DELETE' && path.match(/^\/admin\/categories\/(\d+)$/);
    if (m) {
      const { userId } = requireAuth(req, ['admin']);
      const [inUse] = await sql`SELECT id FROM gigs WHERE category_id = ${+m[1]} LIMIT 1`;
      if (inUse) fail(409, 'This item is still in use');
      await sql`DELETE FROM categories WHERE id = ${+m[1]}`;
      await sql`INSERT INTO logs (user_id, action, details) VALUES (${userId}, 'DELETE_CATEGORY', ${`Deleted category #${+m[1]}`})`;
      return { ok: true };
    }
  }

  fail(404, 'Not found');
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */
function pub(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
