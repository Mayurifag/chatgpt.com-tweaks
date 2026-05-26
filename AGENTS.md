# AGENTS.md

- Fresh ChatGPT userscript repo copied from the relevant `inex.ge-tweaks` setup.
- Dev install: `npm run dev` -> `http://127.0.0.1:<port>/__vite-plugin-monkey.install.user.js`.
- Live ChatGPT CSP blocks the Vite dev wrapper's localhost module script; for `chatgpt.com` live testing, build and install `dist/chatgpt.com-tweaks.user.js` with `@inject-into content` instead of the `server:` script.
- Browser testing: project `opencode.json` uses `agent-browser` MCP with Helium and project-local `browser-data/`; stop if it opens Chrome/Incognito/Guest.
- Browser audits must keep the normal Helium profile extensions enabled; do not use `--disable-extensions`. If launching manually, use background/no-focus launch such as `open -g`.
- Start OpenCode from this repo so project `opencode.json` disables the global Chrome DevTools MCP.
- Target hosts are `https://chatgpt.com/*` and `https://chat.openai.com/*`.
- First feature is exact composer element preservation during early ChatGPT load/hydration; do not add draft storage/text restore unless explicitly requested. Keep diagnostic console logs until live behavior is verified.
- Keep `optimizeDeps.exclude: ['vite-plugin-monkey/dist/client']`; dev install can break if Vite prebundles the monkey client.
- Do not add Playwright MCP artifacts or speculative ChatGPT selectors/features unless verified against the live site.
