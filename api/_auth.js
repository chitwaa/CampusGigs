/**
 * JWT helpers.
 * Token payload: { userId, role }
 * Signed with JWT_SECRET (set in Vercel env vars).
 */
const jwt = require('jsonwebtoken');

const SECRET = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET env var is not set');
  return process.env.JWT_SECRET;
};

function sign(userId, role) {
  return jwt.sign({ userId, role }, SECRET(), { expiresIn: '30d' });
}

/**
 * Verifies the token from the Authorization header.
 * Returns { userId, role } or throws an error with .status set.
 */
function verify(req) {
  const header = req.headers['authorization'] || '';
  const token  = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    const err = new Error('Please sign in'); err.status = 401; throw err;
  }
  try {
    return jwt.verify(token, SECRET());
  } catch {
    const err = new Error('Session is no longer valid'); err.status = 401; throw err;
  }
}

/**
 * Convenience: verify AND assert role.
 * roles — array of allowed role strings, or null/undefined to allow any.
 */
function requireAuth(req, roles) {
  const payload = verify(req);
  if (roles && !roles.includes(payload.role)) {
    const err = new Error('Your role cannot do this'); err.status = 403; throw err;
  }
  return payload;
}

module.exports = { sign, verify, requireAuth };
