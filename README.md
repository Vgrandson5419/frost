# Iceman

A first-person 3D flight game. The opening screen asks you to choose a hunter: Soren, Calder, or Vesper. Each one is a rigged character with an idle animation. Then skim a cartoon glacier basin at twilight and shatter the winged demons with that hunter's shot.

A level is five hunt rounds, then Ashmaw. Ordinary shots glance off him. Shatter ten demons and the superpower wakes; the burst is the only thing that breaks the warden. Clear the level and the next one is faster. Each level changes the ground — a night lake, a sleeping town, then a green undercroft — and the demons change color with it. All three hunters stand on the opening dais. Only the one you choose flies and fights. The level number sits in the top right.

## Play

```bash
npm install
npm run dev
```

Open the local address Vite prints. Build a static version with `npm run build` and preview it with `npm run preview`.

## Controls

- **Look** — move the mouse. Click the sky to capture the view. On a touch screen, drag the right half.
- **Fly** — W A S D or the arrow keys. You travel the way you are looking, so look up to climb. On a touch screen, drag the left half.
- **Choose** — on the opening screen, click a hunter or press 1, 2, or 3. Soren throws snow, Calder throws burning dust, and Vesper throws shards of night.
- **Shot** — hold the left mouse button or Space. The shot leaves the tip of the staff. On a touch screen, holding the right half throws as you look.
- **Dash** — Shift, or a double-tap on the left side. You slip through demons while dashing.
- **Superpower** — shatter ten demons. The crystal fills with the count, then F, right-click, or Super spends it. The ring is the only way to kill the warden, and it has to be earned again afterward.
- **Stop** — Esc while you are hunting. The sky freezes until you resume.

The painted landscape, animated creatures, and first-person staff are built locally with Three.js and rendered with WebGL 2. No model or texture downloads are needed. A browser that cannot start WebGL shows a short message instead of the sky.

Hearts are ice. A fallen crystal mends you. A gold snowflake makes the staff throw faster. Between waves, the cold gives one heart back.

## Tests

```bash
npm test
```
