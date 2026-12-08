# Iceman

A first-person 3D flight game. Skim a cartoon glacier basin at twilight, aim your snowglass staff, and shatter the winged demons with snow.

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
- **Snow** — hold the left mouse button or Space. Snow leaves the crystal at the end of the staff. On a touch screen, holding the right half throws as you look.
- **Dash** — Shift, or a double-tap on the left side. You slip through demons while dashing.
- **Nova** — land hits to fill the crystal, then press F or right-click. The ring freezes and damages everything it reaches.
- **Pause** — Esc.

The painted landscape, animated creatures, and first-person staff are built locally with Three.js and rendered with WebGL 2. No model or texture downloads are needed. A browser that cannot start WebGL shows a short message instead of the sky.

Hearts are ice. A fallen crystal mends you. A gold snowflake makes the staff throw faster. Between waves, the cold gives one heart back.

## Tests

```bash
npm test
```
