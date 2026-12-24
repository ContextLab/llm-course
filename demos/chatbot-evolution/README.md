# Chatbot evolution

Five chatbots on one page: ELIZA (1966), PARRY (1972), A.L.I.C.E. (1995), BlenderBot (2020), and SmolLM2 (2024). Send one message to all of them, then open any reply to see how it came about.

Used in Lecture 4 (PARRY and A.L.I.C.E.). To run it, serve the `demos/` folder (`python3 -m http.server`) and open `/chatbot-evolution/`.

## What is real

| Bot | What runs here |
|-|-|
| ELIZA | The engine and rules of `../eliza/` |
| PARRY | A small reconstruction: 25 topics and three feelings. The numbers were chosen for this demo. Lines that start with `*` in `js/parry-rules.js` are PARRY's own, from [RFC 439](https://www.rfc-editor.org/rfc/rfc439) |
| A.L.I.C.E. | An AIML 1.0 interpreter running 41,357 original rules from the A.L.I.C.E. A.I. Foundation (0.7 MB compressed), under the GNU General Public License |
| BlenderBot | `Xenova/blenderbot_small-90M`, 118 MB, on the CPU |
| SmolLM2 | `HuggingFaceTB/SmolLM2-135M-Instruct`, 118 MB on a GPU or 137 MB on the CPU |

The neural models load through `../shared/js/model-loader.js`, only when asked for. Replies always take the most probable token, with a repetition penalty of 1.1 for SmolLM2.

## Links to a bot

`?bot=parry&tab=breakdown&say=Do+you+like+horses%3F` opens a tab and sends a message. Bots: `eliza`, `parry`, `alice`, `blenderbot`, `smollm`. Tabs: `chat`, `breakdown`, `rules` (A.L.I.C.E.), `model` (neural bots). `?ask=...` asks all five. Add `device=wasm` to use the CPU.

## Files

- `js/app.js`: page logic. `js/bots.js`: texts and examples. `js/views.js`: breakdowns. `js/rules-viewer.js`: rule search
- `js/eliza.js`, `js/parry.js`, `js/parry-rules.js`, `js/alice.js`, `js/neural-bot.js`: the chatbots. `js/worker.js` runs the neural ones off the page's thread; `js/remote.js` is the page's side of it
- `convert-aiml-to-json.py`: builds `data/alice-rules.json` from `alice-aiml-original/`. It skips six offensive answers (`OFFENSIVE` in the script), the Mindpixel files (`mp0` to `mp6`) and `badanswer.aiml`, which needs AIML's `<learn>`

Tests: `npm run test:chatbot`
