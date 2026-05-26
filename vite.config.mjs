import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import { minify as minifyJs } from 'rolldown/utils';

const USERSCRIPT_URL =
  'https://raw.githubusercontent.com/Mayurifag/chatgpt.com-tweaks/dist/chatgpt.com-tweaks.user.js';

function outputFileName() {
  return 'chatgpt.com-tweaks.user.js';
}

async function minifyUserscript(code) {
  const end = '// ==/UserScript==';
  const i = code.indexOf(end);
  if (i < 0) return (await minifyJs(outputFileName(), code, {})).code;

  const headerEnd = i + end.length;
  const header = code.slice(0, headerEnd);
  const body = code.slice(headerEnd).trim();
  const minified = (await minifyJs(outputFileName(), body, {})).code;
  return `${header}\n${minified}`;
}

export default defineConfig({
  plugins: [
    monkey({
      entry: 'src/main.js',
      userscript: {
        name: 'chatgpt.com tweaks',
        namespace: 'https://github.com/Mayurifag/chatgpt.com-tweaks',
        version: '0.1.0',
        description: 'Userscript tweaks for ChatGPT.',
        match: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
        updateURL: USERSCRIPT_URL,
        downloadURL: USERSCRIPT_URL,
        'run-at': 'document-start',
        'inject-into': 'content',
        noframes: true,
      },
      build: {
        fileName: outputFileName(),
      },
      server: {
        open: false,
      },
    }),
    {
      name: 'minify-userscript-output',
      enforce: 'post',
      async generateBundle(_, bundle) {
        const chunk = bundle[outputFileName()];
        if (chunk?.type === 'chunk') chunk.code = await minifyUserscript(chunk.code);
      },
    },
  ],
  build: {
    minify: 'oxc',
  },
  optimizeDeps: {
    exclude: ['vite-plugin-monkey/dist/client'],
  },
});
