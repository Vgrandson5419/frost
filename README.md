# Iceman

A 3D night hunt. A short story introduces Jake Frost, Sandy, and Pitch Black, then the lobby puts them on a lit dais with a fourth hunter who wears a Fortnite outfit. Only the hunter you choose walks and fights.

A level is five hunt rounds, then Ashmaw. Ordinary shots glance off him. Shatter ten demons and the superpower wakes; the burst is the only thing that breaks the warden. Clear the level and the next one is faster. Each level changes the ground — a night lake, a sleeping town, then a green undercroft — and the demons change color with it. The level number sits in the top right. You start on the ground in first person. H lifts you into flight.

## Play

```bash
npm install
npm run dev
```

Open the local address Vite prints. Build a static version with `npm run build` and preview it with `npm run preview`.

## Controls

- **Look** — move the mouse. Click the sky to capture the view. On a touch screen, drag the right half.
- **Walk** — W A S D or the arrow keys move on the ground. They do not turn you. On a touch screen, drag the left half.
- **Fly** — H lifts off. Space climbs and Shift descends. H again, or touching the ground, lands you.
- **Choose** — skip the story, then click a hunter or press 1, 2, 3, or 4. Jake Frost throws snow, Sandy throws burning dust, and Pitch Black throws shards of night. The fourth hunter takes a name, rarity, and colors from one Fortnite outfit. Reroll skin cycles the next outfit. If the request fails, the last saved outfit is used, or a built-in Fortnite Hunter. Play starts level 1.
- **Shot** — hold the left mouse button. The shot leaves the camera you see. On a touch screen, holding the right half throws as you look.
- **Dash** — Ctrl, the Dash button, or a double-tap on the left side. You slip through demons while dashing.
- **Camera** — the hunt starts in first person. Settings, or Esc, pauses and can switch to third person. The choice is remembered.
- **Superpower** — shatter ten demons. The crystal fills with the count, then F, right-click, or Super spends it. The ring is the only way to kill the warden, and it has to be earned again afterward.
- **Stop** — Esc, or the corner Settings button, while you are hunting. The sky freezes until you resume.

The painted landscape, animated creatures, and first-person staff are built locally with Three.js and rendered with WebGL 2. The fourth hunter downloads one outfit icon when the network allows. A browser that cannot start WebGL shows a short message instead of the sky.

Hearts are ice. A fallen crystal mends you. A gold snowflake makes the staff throw faster. Between waves, the cold gives one heart back.

## Tests

```bash
npm test
```
