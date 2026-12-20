// Writes the files that let https://suba.lk links open the app: Android App Links and iOS Universal Links.
// Run after the web export. Each file is written only when its build setting is given:
//   ANDROID_CERT_SHA256  the app signing certificate's SHA-256 fingerprint(s), comma-separated (Play Console > App integrity)
//   APPLE_TEAM_ID        the Apple developer Team ID
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join(process.argv[2] ?? 'dist', '.well-known');
const app = 'lk.suba.app';
const paths = ['/profile/*', '/chat/*', '/plans', '/legal/*', '/messages'];
mkdirSync(out, { recursive: true });

const sha = process.env.ANDROID_CERT_SHA256?.split(',').map((s) => s.trim()).filter(Boolean);
if (sha?.length) {
  const links = [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: app, sha256_cert_fingerprints: sha } }];
  writeFileSync(join(out, 'assetlinks.json'), JSON.stringify(links, null, 2));
  console.log('[well-known] assetlinks.json');
}

const team = process.env.APPLE_TEAM_ID?.trim();
if (team) {
  const aasa = { applinks: { details: [{ appIDs: [`${team}.${app}`], components: paths.map((p) => ({ '/': p })) }] } };
  writeFileSync(join(out, 'apple-app-site-association'), JSON.stringify(aasa, null, 2));
  console.log('[well-known] apple-app-site-association');
}
