// `require` reads a .js file of this package as an ES module: it needs the UMD builds as .cjs.
import { copyFileSync } from 'node:fs';

for (const name of ['frappe-gantt', 'frappe-gantt-timeline']) {
    copyFileSync(`dist/${name}.umd.js`, `dist/${name}.umd.cjs`);
}
