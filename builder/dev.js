// Builds both entries into dist, and builds each again when its files change.
import { build } from 'vite';

for (const configFile of ['vite.config.js', 'vite.timeline.config.js']) {
    // a rebuild of one entry must not empty dist and remove the other's files
    await build({ configFile, build: { watch: {}, emptyOutDir: false } });
}
