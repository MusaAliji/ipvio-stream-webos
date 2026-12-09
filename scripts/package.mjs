// Packages dist/ (the web app) and service/ (the JS service) into
// out/<app id>_<version>_all.ipk with ares-package (from @webos-tools/cli).
import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ipk, root } from './ipk.mjs';

rmSync(join(root, 'out'), { recursive: true, force: true });
// The OFL requires the notices and licence texts to travel with the bundled fonts.
cpSync(join(root, 'THIRD_PARTY_NOTICES.md'), join(root, 'dist', 'THIRD_PARTY_NOTICES.md'));
cpSync(join(root, 'licenses'), join(root, 'dist', 'licenses'), { recursive: true });
// A shell command because ares-* are .cmd shims on Windows.
execSync('ares-package dist service --outdir out', { cwd: root, stdio: 'inherit' });

if (!existsSync(join(root, ipk))) {
  throw new Error(`ares-package did not write ${ipk}`);
}
console.log(`Packaged ${ipk}`);
