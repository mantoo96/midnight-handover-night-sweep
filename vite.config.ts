import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const workerTemplate = fileURLToPath(new URL('./build/service-worker.js', import.meta.url));
const noticesPath = fileURLToPath(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url));
const integrity = (source: string) => 'sha256-' + createHash('sha256').update(source).digest('base64');

function gameEditions(): Plugin {
  return {
    name: 'midnight-game-editions',
    apply: 'build',
    buildStart() { this.addWatchFile(workerTemplate); this.addWatchFile(noticesPath); },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset' || typeof page.source !== 'string') this.error('Missing index.html');
        const localName = (url: string) => url.replace(/^(\.\/|\/)/, '');
        const files: Record<string, string> = { 'index.html': integrity(page.source) };
        // Keep the hosted HTML and its external assets intact for script-src 'self'.
        const standalone = page.source
          .replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/script>/g, (_, url: string) => {
            const name = localName(url);
            const script = bundle[name];
            if (script?.type !== 'chunk') return this.error(`Cannot embed script: ${url}`);
            files[name] = integrity(script.code);
            return `<script type="module">${script.code.replace(/<\/script/gi, '<\\/script')}</script>`;
          })
          .replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, url: string) => {
            const name = localName(url);
            const css = bundle[name];
            if (css?.type !== 'asset' || typeof css.source !== 'string') return this.error(`Cannot embed stylesheet: ${url}`);
            files[name] = integrity(css.source);
            return `<style>${css.source.replace(/<\/style/gi, '<\\/style')}</style>`;
          });
        const notices = readFileSync(noticesPath, 'utf8');
        this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.md', source: notices });
        this.emitFile({ type: 'asset', fileName: 'offline.html', source: standalone.replace('</html>', () =>
          `<!--\n${notices.replaceAll('--', '—')}-->\n</html>`) });
        const worker = readFileSync(workerTemplate, 'utf8');
        const version = createHash('sha256').update(JSON.stringify(files)).update(worker).digest('hex').slice(0, 24);
        this.emitFile({
          type: 'asset', fileName: 'sw.js',
          source: `const BUILD = ${JSON.stringify({ version, files })};\n${worker}`,
        });
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), gameEditions()],
  build: { copyPublicDir: false, modulePreload: false, cssCodeSplit: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
