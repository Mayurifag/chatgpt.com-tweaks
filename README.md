# chatgpt.com tweaks

Userscript tweaks for `chatgpt.com` and `chat.openai.com`.

Install with Violentmonkey: [chatgpt.com-tweaks.user.js](https://raw.githubusercontent.com/Mayurifag/chatgpt.com-tweaks/dist/chatgpt.com-tweaks.user.js)

Working features:

- Keeps the exact ChatGPT composer element attached while it is focused or contains text, so early page hydration does not replace the element being typed into.
- Releases composer protection on submit and does not use draft storage or text restore.
- Logs composer detection, protection, DOM replacement, reattach attempts, release events, and route changes with the `[chatgpt.com-tweaks]` prefix.
