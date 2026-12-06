import fs from 'node:fs';
import path from 'node:path';
import { exists, readJsonFile, writeJson } from '../utils/fs.ts';
import { sha256File } from '../utils/hash.ts';

export interface BundleFile {
  path: string;
  sha256: string;
  bytes: number;
}

/** Every regular file in a bundle except the manifest itself, sorted by path. */
export function collectBundleFiles(root: string): BundleFile[] {
  const results: BundleFile[] = [];
  const visit = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(absolute);
      } else if (entry.isFile() && entry.name !== 'bundle-manifest.json') {
        results.push({
          path: path.relative(root, absolute).split(path.sep).join('/'),
          sha256: sha256File(absolute),
          bytes: fs.statSync(absolute).size,
        });
      }
    }
  };
  visit(path.resolve(root));
  return results;
}

/** Recompute bundle-manifest.json after validation/repeatability update files. */
export function refreshBundleManifest(bundleDir: string): void {
  const manifestPath = path.join(bundleDir, 'bundle-manifest.json');
  const existing = exists(manifestPath) ? readJsonFile<Record<string, any>>(manifestPath) : {};
  writeJson(manifestPath, {
    ...existing,
    files: collectBundleFiles(bundleDir),
    refreshedAt: new Date().toISOString(),
  });
}
