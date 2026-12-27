const fs = require('fs');
const c = fs.readFileSync('scripts/verify-phase12.mjs', 'utf8');
let depth = 0;
let inString = false;
let inTemplate = false;
let escape = false;
for (let i = 0; i < c.length; i++) {
  const ch = c[i];
  if (inTemplate) {
    if (escape) { escape = false; continue; }
    if (ch === '\\') { escape = true; continue; }
    if (ch === '`') { inTemplate = false; continue; }
    continue;
  }
  if (inString) {
    if (escape) { escape = false; continue; }
    if (ch === '\\') { escape = true; continue; }
    if (ch === inString) { inString = false; continue; }
    continue;
  }
  if (ch === '`') { inTemplate = true; continue; }
  if (ch === '"' || ch === "'") { inString = ch; continue; }
  if (ch === '{') depth++;
  if (ch === '}') depth--;
  if (depth < 0) {
    console.log('NEGATIVE DEPTH at char', i, 'context:', c.substring(Math.max(0, i - 30), i + 30));
    break;
  }
}
console.log('Final depth:', depth);
