import path from 'node:path';
import type { WalkedFile } from '../utils/fs.ts';

/** File-name patterns that commonly hold credentials. Content is never read. */
const SENSITIVE_FILE_PATTERNS: RegExp[] = [
  /^\.env(\..*)?$/i,
  /^\.npmrc$/i,
  /^\.netrc$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)$/i,
  /\.(pem|key|p12|pfx|jks|keystore)$/i,
  /^secrets?(\..*)?$/i,
  /^credentials?(\..*)?$/i,
  /^service-account.*\.json$/i,
];

/**
 * Detect potentially sensitive files by name only. Values are never read,
 * printed or copied; callers only receive paths and reasons.
 */
export function detectSensitiveFiles(files: WalkedFile[]): Array<{ path: string; reason: string }> {
  const found: Array<{ path: string; reason: string }> = [];
  for (const file of files) {
    const base = path.basename(file.relativePath);
    const pattern = SENSITIVE_FILE_PATTERNS.find((candidate) => candidate.test(base));
    if (pattern) {
      found.push({ path: file.relativePath, reason: `filename matches ${pattern.source}` });
    }
  }
  return found;
}

/** Redact obvious secret-looking key/value pairs from arbitrary text. */
export function redactSecrets(text: string): string {
  const patterns: RegExp[] = [
    /(api[_-]?key|secret|token|password|passwd|pwd)(\s*[=:]\s*)["']?[^"'\s]{6,}/gi,
    /(postgres(?:ql)?:\/\/)[^\s"']+/gi,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  ];
  let output = text;
  for (const pattern of patterns) {
    output = output.replace(pattern, (match, prefix) => `${prefix}<redacted>`);
  }
  return output;
}
