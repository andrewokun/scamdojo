import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve('dist');
const SRC_DIR = path.resolve('src');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');

interface PatternRule {
  label: string;
  regex: RegExp;
}

const FORBIDDEN_BUNDLE_PATTERNS: PatternRule[] = [
  { label: 'GEMINI_API_KEY reference', regex: /\bGEMINI_API_KEY\b/ },
  { label: 'OPENROUTER_API_KEY reference', regex: /\bOPENROUTER_API_KEY\b/ },
  { label: 'ROUND_SIGNING_SECRET reference', regex: /\bROUND_SIGNING_SECRET\b/ },
  { label: 'VITE_ key env reference', regex: /\bVITE_[A-Z0-9_]*(?:KEY|SECRET|TOKEN)\b/ },
  { label: 'NEXT_PUBLIC_ key env reference', regex: /\bNEXT_PUBLIC_[A-Z0-9_]*(?:KEY|SECRET|TOKEN)\b/ },
  { label: 'OpenRouter API key literal', regex: /\bsk-or-v1-[A-Za-z0-9]{16,}\b/ },
  { label: 'Provider key literal (sk-)', regex: /\bsk-[A-Za-z0-9_-]{24,}\b/ },
  { label: 'Google API key literal (AIza)', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: 'OpenRouter upstream endpoint in client', regex: /openrouter\.ai\/api\/v1/ },
];

const FORBIDDEN_SRC_PATTERNS: PatternRule[] = [
  { label: 'dangerouslySetInnerHTML usage', regex: /\bdangerouslySetInnerHTML\b/ },
  { label: 'innerHTML assignment', regex: /\.innerHTML\s*=/ },
  { label: 'outerHTML assignment', regex: /\.outerHTML\s*=/ },
  { label: 'document.write call', regex: /\bdocument\.write\s*\(/ },
  { label: 'eval call', regex: /\beval\s*\(/ },
  { label: 'new Function call', regex: /\bnew\s+Function\s*\(/ },
  { label: 'localStorage access', regex: /\blocalStorage\b/ },
  { label: 'sessionStorage access', regex: /\bsessionStorage\b/ },
  ...FORBIDDEN_BUNDLE_PATTERNS,
];

function collectFiles(dir: string, matcher: RegExp): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, matcher));
    } else if (matcher.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

const distFiles = collectFiles(DIST_DIR, /\.(?:js|mjs|css|html|map)$/);
if (distFiles.length === 0) {
  console.error('security:check failed: dist/ not found. Run npm run build first.');
  process.exit(1);
}

const srcFiles = collectFiles(SRC_DIR, /\.(?:ts|tsx|js|jsx)$/).filter(
  (file) => !file.endsWith('.test.ts') && !file.endsWith('.test.tsx')
);

const findings: string[] = [];

// 1. Verify no source maps were emitted into dist/
for (const file of distFiles) {
  if (file.endsWith('.map')) {
    findings.push(`Source map present in production build: ${path.relative(process.cwd(), file)}`);
  }
}

// 2. Scan production JS and HTML assets for leaked secrets or upstream endpoints
for (const file of distFiles) {
  if (!/\.(?:js|mjs|html)$/.test(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(process.cwd(), file);
  for (const rule of FORBIDDEN_BUNDLE_PATTERNS) {
    if (rule.regex.test(content)) {
      findings.push(`${rule.label} found in ${rel}`);
    }
  }
}

// 3. Scan application source (excluding tests/comments) for unsafe DOM sinks, storage, and secrets
// (Checking src/ avoids false positives from React DOM internals bundled into dist/)
for (const file of srcFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const code = stripComments(raw);
  const rel = path.relative(process.cwd(), file);
  for (const rule of FORBIDDEN_SRC_PATTERNS) {
    if (rule.regex.test(code)) {
      findings.push(`${rule.label} found in ${rel}`);
    }
  }
}

// 4. Verify index.html contains no inline scripts that violate strict CSP
const indexHtmlPath = path.join(DIST_DIR, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const inlineScriptMatches = html.match(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi);
  if (inlineScriptMatches && inlineScriptMatches.length > 0) {
    findings.push('Inline <script> tag found in dist/index.html (conflicts with strict script-src CSP).');
  }
}

if (findings.length > 0) {
  console.error('Security check FAILED:');
  for (const item of findings) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

const assetCount = fs.existsSync(ASSETS_DIR) ? fs.readdirSync(ASSETS_DIR).length : 0;
console.log(
  `Security check passed (${distFiles.length} dist files, ${srcFiles.length} src files, ${assetCount} asset files, 0 source maps, 0 leaks, 0 unsafe sinks).`
);
