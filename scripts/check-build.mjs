import { readFileSync } from 'node:fs';

const js = readFileSync('dist/chatgpt.com-tweaks.user.js', 'utf8');
const userscriptUrl =
  'https://raw.githubusercontent.com/Mayurifag/chatgpt.com-tweaks/dist/chatgpt.com-tweaks.user.js';

const checks = [
  [/^\/\/ @name\s+chatgpt\.com tweaks$/m.test(js), 'userscript name is missing from build'],
  [
    /^\/\/ @match\s+https:\/\/chatgpt\.com\/\*$/m.test(js),
    'chatgpt.com match rule is missing from build',
  ],
  [
    /^\/\/ @match\s+https:\/\/chat\.openai\.com\/\*$/m.test(js),
    'chat.openai.com match rule is missing from build',
  ],
  [js.includes(`// @updateURL    ${userscriptUrl}`), 'userscript update URL is missing from build'],
  [
    js.includes(`// @downloadURL  ${userscriptUrl}`),
    'userscript download URL is missing from build',
  ],
  [js.includes('[chatgpt.com-tweaks]'), 'diagnostic log prefix is missing from build'],
];

for (const [ok, message] of checks) {
  if (ok) continue;
  console.error(message);
  process.exitCode = 1;
}
