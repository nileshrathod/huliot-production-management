#!/usr/bin/env node
/**
 * Huliot Production Management — Production Bundle (`dist/`) Security & Asset Hygiene Scanner
 *
 * Enforces strict release gates without false-positiving on legitimate Supabase SDK
 * prefix checks (e.g. `startsWith("sb_secret_")`) or public `sb_publishable_*` keys:
 *   1. Blocks any sensitive uploaded scans (`dist/assets/aistudio` or unapproved image assets).
 *   2. Blocks any leaked `.env`, `.sql`, `.dump`, `.pem`, or `.key` files in `dist/`.
 *   3. Blocks real `sb_secret_*` tokens (prefix + secret payload), while allowing bare prefix checks.
 *   4. Decodes every JWT in `dist/` and blocks any token with `role: "service_role"` or `"supabase_admin"`.
 *   5. Blocks PostgreSQL connection URIs with embedded passwords, PEM private keys, and legacy demo passwords.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APPROVED_DIST_IMAGES = new Set([
  'assets/huliot/huliot-logo.png',
  'assets/huliot/favicon.png',
]);

const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.json',
  '.txt',
  '.svg',
  '.map',
  '.xml',
]);

const IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.tif',
  '.tiff',
]);

const FORBIDDEN_FILE_EXTENSIONS = new Set([
  '.sql',
  '.dump',
  '.pem',
  '.key',
  '.p12',
  '.pfx',
]);

function decodeJwtPayload(jwt) {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

/**
 * Pure scanner for a single text buffer. Returns an array of human-readable finding strings
 * (never prints raw secret values to CI logs).
 */
export function scanTextForSecrets(text, label = 'bundle') {
  const findings = [];

  // 1. Real Supabase secret API keys (`sb_secret_` followed by >= 8 token characters).
  //    Distinguishes real keys from bare SDK/validator prefix checks like `startsWith('sb_secret_')`.
  const sbSecretMatches = text.match(/sb_secret_[A-Za-z0-9_-]{8,}/g);
  if (sbSecretMatches && sbSecretMatches.length > 0) {
    findings.push(
      `${label}: detected ${sbSecretMatches.length} Supabase secret key token(s) matching sb_secret_<token>`
    );
  }

  // 2. Inspect every JWT token in the bundle and reject privileged service_role / supabase_admin tokens
  const jwtMatches = text.match(/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g) ?? [];
  for (const jwt of jwtMatches) {
    const payload = decodeJwtPayload(jwt);
    if (
      payload &&
      typeof payload === 'object' &&
      (payload.role === 'service_role' || payload.role === 'supabase_admin')
    ) {
      findings.push(
        `${label}: detected privileged Supabase JWT with role="${payload.role}"`
      );
      break;
    }
    if (jwt.includes('c2VydmljZV9yb2xl')) {
      findings.push(`${label}: detected base64url service_role claim inside a JWT`);
      break;
    }
  }

  // 3. Database URLs with embedded credentials (e.g. postgresql://user:pass@host)
  if (/postgres(?:ql)?:\/\/[^/\s"'`]+:[^@\s"'`]+@[^\s"'`]+/i.test(text)) {
    findings.push(`${label}: detected PostgreSQL connection URI with embedded password`);
  }

  // 4. Hardcoded SUPABASE_SERVICE_ROLE_KEY or SUPABASE_DB_URL value assignments
  if (
    /(?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_DB_URL)\s*[:=]\s*["'`][^"'`\s]{10,}["'`]/i.test(text)
  ) {
    findings.push(`${label}: detected hardcoded privileged Supabase server secret assignment`);
  }

  // 5. Private key material
  if (/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/.test(text)) {
    findings.push(`${label}: detected private key block`);
  }

  // 6. Legacy demo passwords / credentials
  if (/\b(?:huliot123|operator123|supervisor123)\b/i.test(text)) {
    findings.push(`${label}: detected legacy demo password string`);
  }

  return findings;
}

function walkFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      results.push({ fullPath, relPath });
    }
  }
  return results;
}

export function verifyDistDirectory(distDir) {
  const findings = [];

  if (!fs.existsSync(distDir)) {
    return [`Build output directory not found: ${distDir}`];
  }

  const scanDir = path.join(distDir, 'assets', 'aistudio');
  if (fs.existsSync(scanDir)) {
    findings.push('Forbidden sensitive scan directory found in dist: dist/assets/aistudio');
  }

  const files = walkFiles(distDir);
  for (const { fullPath, relPath } of files) {
    const baseName = path.basename(relPath);
    const ext = path.extname(relPath).toLowerCase();

    if (baseName === '.env' || (baseName.startsWith('.env.') && baseName !== '.env.example')) {
      findings.push(`dist/${relPath}: environment file must never be bundled in dist`);
      continue;
    }

    if (FORBIDDEN_FILE_EXTENSIONS.has(ext)) {
      findings.push(`dist/${relPath}: forbidden file type (${ext}) in public dist output`);
      continue;
    }

    if (IMAGE_EXTENSIONS.has(ext) && !APPROVED_DIST_IMAGES.has(relPath)) {
      findings.push(
        `dist/${relPath}: unapproved image asset in public dist output (only official Huliot logo & favicon are permitted)`
      );
      continue;
    }

    if (TEXT_EXTENSIONS.has(ext)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      findings.push(...scanTextForSecrets(content, `dist/${relPath}`));
    }
  }

  return findings;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const targetDir = path.resolve(process.argv[2] || 'dist');
  const findings = verifyDistDirectory(targetDir);
  if (findings.length > 0) {
    console.error('Security & hygiene verification FAILED for dist/:');
    for (const f of findings) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }
  console.log('Verified dist/: zero sensitive scans, zero secret keys, zero privileged JWTs, zero demo credentials.');
}
