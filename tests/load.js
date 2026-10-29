// Reads index.html, finds the local <script src> files in order, and returns them joined as one script (what the browser runs).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/<script src="(?!https?:)([^"]+)"/g)].map(m => m[1]);
module.exports = { root, html, srcs, script: srcs.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n') };
