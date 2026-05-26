# chatgpt.com tweaks

A tiny userscript for one ChatGPT annoyance: during early page load, ChatGPT hydration can replace the composer you are already typing into. This script protects that exact input element so your text stays put.

It does not save drafts or restore text later. It just keeps the live composer node alive until you submit or clear it.

Install with Violentmonkey: [chatgpt.com-tweaks.user.js](https://raw.githubusercontent.com/Mayurifag/chatgpt.com-tweaks/dist/chatgpt.com-tweaks.user.js)

Tiny roast: for frontier-model salaries, the text box should probably survive hydration without a userscript bodyguard.
