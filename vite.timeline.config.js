import { resolve } from 'path';
import { defineConfig } from 'vite';

// The Timeline builds on its own, after the main entry, into the same dist folder.
export default defineConfig({
    build: {
        emptyOutDir: false,
        // its CSS keeps the /*!rtl:...*/ comments that right-to-left builds read
        cssMinify: false,
        lib: {
            entry: resolve(__dirname, 'src/timeline/index.js'),
            name: 'FrappeGanttTimeline',
            fileName: 'frappe-gantt-timeline',
        },
        rollupOptions: {
            output: {
                assetFileNames: 'frappe-gantt-timeline[extname]',
                entryFileNames: 'frappe-gantt-timeline.[format].js',
            },
        },
    },
});
