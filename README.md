# Iceman

A first-person 3D flight game. The opening screen asks you to choose a hunter: Soren, Calder, or Vesper. Each one is a rigged character with an idle animation. Then skim a cartoon glacier basin at twilight and shatter the winged demons with that hunter's shot.

A night is five waves. Ashmaw, the crowned brute, waits on the fifth. Clear him and his escort and the night breaks. The next night is faster.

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
- **Nova** — land hits to fill the crystal, then press F or right-click. The ring freezes and damages everything it reaches.
- **Pause** — Esc.

The painted landscape, animated creatures, and first-person staff are built locally with Three.js and rendered with WebGL 2. No model or texture downloads are needed. A browser that cannot start WebGL shows a short message instead of the sky.

Hearts are ice. A fallen crystal mends you. A gold snowflake makes the staff throw faster. Between waves, the cold gives one heart back.

## Tests

```bash
npm test
```
