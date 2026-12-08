import "./style.css";
import { AudioBus } from "./game/audio.ts";
import { SkyHunt } from "./game/game.ts";
import { HEROES, HERO_IDS, isHeroId } from "./game/heroes.ts";
import { Input } from "./game/input.ts";
import type { Metrics, Mode } from "./game/types.ts";

function must<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}

const canvas = must<HTMLCanvasElement>("#game");
const overlay = must<HTMLDivElement>("#overlay");
const kicker = must<HTMLParagraphElement>("#kicker");
const heading = must<HTMLHeadingElement>("#heading");
const lead = must<HTMLParagraphElement>("#lead");
const primary = must<HTMLButtonElement>("#primary");
const secondary = must<HTMLButtonElement>("#secondary");
const stats = must<HTMLParagraphElement>("#stats");
const mute = must<HTMLButtonElement>("#mute");
const dashBtn = must<HTMLButtonElement>("#dash");
const novaBtn = must<HTMLButtonElement>("#nova");
const live = must<HTMLDivElement>("#live");
const hud = must<HTMLDivElement>("#hud");
const hearts = must<HTMLDivElement>("#hearts");
const scoreline = must<HTMLParagraphElement>("#scoreline");
const waveline = must<HTMLParagraphElement>("#waveline");
const crystal = must<HTMLDivElement>("#crystal");
const crystalFill = must<HTMLElement>("#crystal-fill");
const crystalLabel = must<HTMLParagraphElement>("#crystal-label");
const banner = must<HTMLDivElement>("#banner");
const bannerTitle = must<HTMLElement>("#banner-title");
const bannerSub = must<HTMLElement>("#banner-sub");
const hint = must<HTMLParagraphElement>("#hint");
const hurt = must<HTMLDivElement>("#hurt");
const flash = must<HTMLDivElement>("#flash");
const hitmark = must<HTMLSpanElement>("#hitmark");
const stick = must<HTMLDivElement>("#stick");
const stickKnob = must<HTMLElement>("#stick i");
const roster = must<HTMLDivElement>("#roster");
const controls = must<HTMLParagraphElement>("#controls");
const picks = [...roster.querySelectorAll<HTMLButtonElement>(".pick")];

const audio = new AudioBus();
let game: SkyHunt;
try {
  game = new SkyHunt(canvas, audio);
} catch {
  lead.textContent = "This browser can't open the sky.";
  throw new Error("WebGL unsupported");
}

const input = new Input(canvas, () => game.mode === "play" || game.mode === "break");
const coarse = window.matchMedia("(pointer: coarse)").matches;

for (let i = 0; i < 5; i++) {
  const bit = document.createElement("i");
  hearts.appendChild(bit);
}

let lastSpoken = "";

function metrics(): Metrics {
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return { cssW, cssH, dpr };
}

function formatScore(n: number): string {
  return Math.floor(n).toLocaleString("en-US");
}

function bestLine(): string {
  if (game.bestScore <= 0 && game.bestWave <= 0) return "Five waves. One night. You see it through his eyes.";
  const night = game.bestNight > 0 ? game.bestNight : 1;
  const wave = game.bestWave > 0 ? game.bestWave : 1;
  return `Best score ${formatScore(game.bestScore)} · night ${night}, wave ${wave}`;
}

function lockLook(): void {
  if (coarse || input.touchUsed) return;
  if (document.pointerLockElement === canvas) return;
  const lock = canvas.requestPointerLock?.();
  void Promise.resolve(lock).catch(() => {});
}

function showCard(mode: Mode): void {
  const open = mode === "title" || mode === "pause" || mode === "over" || mode === "victory";
  const choosing = mode === "title";
  overlay.hidden = !open;
  overlay.classList.toggle("center", !choosing);
  overlay.classList.toggle("choosing", choosing);
  controls.hidden = !choosing;
  roster.hidden = !choosing;
  secondary.hidden = choosing;
  const hunting = mode === "play" || mode === "break";
  document.body.classList.toggle("playing", hunting);
  document.body.dataset.hero = game.hero;
  hud.hidden = !hunting;

  if (choosing) {
    const hero = HEROES[game.hero];
    kicker.textContent = "Choose a hunter";
    heading.textContent = "Iceman";
    lead.textContent = hero.blurb;
    primary.textContent = `Fly as ${hero.name}`;
    stats.textContent = bestLine();
    for (const btn of picks) {
      const on = btn.dataset.hero === hero.id;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    }
  } else if (mode === "pause") {
    kicker.textContent = "Still";
    heading.textContent = "Holding";
    lead.textContent = "The host waits where you left it.";
    primary.textContent = "Resume";
    secondary.textContent = "Leave the sky";
    stats.textContent = `Score ${formatScore(game.score)} · night ${game.night}, wave ${game.wave}`;
  } else if (mode === "over") {
    kicker.textContent = "Fallen";
    heading.textContent = "Fallen";
    lead.textContent = "The cold wasn't enough that time. The sky will take you back.";
    primary.textContent = "Rise again";
    secondary.textContent = "Title";
    stats.textContent = `Score ${formatScore(game.score)} · ${game.shattered} shattered · night ${game.night}, wave ${game.wave}`;
  } else if (mode === "victory") {
    kicker.textContent = "Night broken";
    heading.textContent = "Unbroken";
    lead.textContent = "Every demon of this night is shattered ice. Another night is already gathering.";
    primary.textContent = "One more night";
    secondary.textContent = "Title";
    stats.textContent = `Score ${formatScore(game.score)} · ${game.shattered} demons shattered`;
  }

  const say = game.announce ? `${game.announce.title}. ${game.announce.sub}` : "";
  if (say && say !== lastSpoken) {
    live.textContent = say;
    lastSpoken = say;
  }

  if (hunting && game.announce) {
    banner.hidden = false;
    bannerTitle.textContent = game.announce.title;
    bannerSub.textContent = game.announce.sub;
  } else {
    banner.hidden = true;
  }

  hint.hidden = !(hunting && game.lesson > 0 && game.wave === 1 && game.night === 1);
  hint.textContent =
    coarse || input.touchUsed
      ? "Drag the right side to look and throw snow. Drag the left side to fly."
      : "Move the mouse to look. W A S D flies the way you face. Hold click to throw snow.";
  const bits = hearts.children;
  for (let i = 0; i < bits.length; i++) {
    bits[i]?.classList.toggle("on", i < game.hp);
  }
  const combo = game.combo > 1 ? `  ×${game.combo}` : "";
  scoreline.textContent = `Score ${formatScore(game.score)}${combo}`;
  waveline.textContent = `Night ${game.night} · Wave ${game.wave} · Host ${game.host}`;
  crystalFill.style.width = `${Math.round(game.frost * 100)}%`;
  crystal.classList.toggle("ready", game.frost >= 1);
  crystalLabel.textContent = game.frost >= 1 ? "Nova ready" : HEROES[game.hero].meter;

  hurt.style.opacity = String(Math.min(1, game.hurt * 1.6));
  flash.style.opacity = String(Math.min(0.7, game.flash * 2.2));
  hitmark.style.opacity = String(Math.min(1, game.hitFeedback * 8));

  document.body.classList.toggle("touch", coarse || input.touchUsed);
  dashBtn.classList.toggle("ready", hunting && game.dashCd <= 0);
  novaBtn.disabled = !(hunting && game.frost >= 1);
  novaBtn.classList.toggle("ready", !novaBtn.disabled);

  const stickCss = hunting ? input.stickCss() : null;
  if (stickCss) {
    stick.hidden = false;
    stick.style.left = `${stickCss.x}px`;
    stick.style.top = `${stickCss.y}px`;
    stickKnob.style.left = `${58 + stickCss.dx}px`;
    stickKnob.style.top = `${58 + stickCss.dy}px`;
  } else {
    stick.hidden = true;
  }

  if (!hunting && document.pointerLockElement === canvas) document.exitPointerLock();
}

for (const btn of picks) {
  btn.addEventListener("click", () => {
    const id = btn.dataset.hero;
    if (isHeroId(id)) game.setHero(id);
  });
}

primary.addEventListener("click", () => {
  audio.unlock();
  primary.blur();
  if (game.mode === "title") game.start(1);
  else if (game.mode === "pause") game.resume();
  else if (game.mode === "over") game.start(game.night);
  else if (game.mode === "victory") game.start(game.night + 1);
  if (game.mode === "play" || game.mode === "break") lockLook();
});

secondary.addEventListener("click", () => {
  secondary.blur();
  if (game.mode === "pause" || game.mode === "over" || game.mode === "victory") game.toTitle();
});

mute.addEventListener("click", () => {
  audio.unlock();
  const muted = audio.toggle();
  mute.textContent = muted ? "Muted" : "Sound on";
  mute.setAttribute("aria-pressed", muted ? "true" : "false");
});

dashBtn.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (game.mode === "play" || game.mode === "break") input.requestDash();
});

novaBtn.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  event.stopPropagation();
  if ((game.mode === "play" || game.mode === "break") && game.frost >= 1) input.requestNova();
});

canvas.addEventListener("pointerdown", (event) => {
  if (game.mode === "title") {
    const picked = game.pickHero(event.clientX, event.clientY);
    if (picked) game.setHero(picked);
    return;
  }
  if (event.pointerType === "mouse" && (game.mode === "play" || game.mode === "break")) lockLook();
});

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.code === "Escape") {
    if (game.mode === "play" || game.mode === "break") game.pause();
    else if (game.mode === "pause") game.resume();
  }
  if (game.mode === "title" && (event.code === "ArrowLeft" || event.code === "ArrowRight" || event.code === "Digit1" || event.code === "Digit2" || event.code === "Digit3")) {
    event.preventDefault();
    if (event.code.startsWith("Digit")) {
      const id = HERO_IDS[Number(event.code.slice(5)) - 1];
      if (id) game.setHero(id);
    } else {
      const index = HERO_IDS.indexOf(game.hero);
      const step = event.code === "ArrowRight" ? 1 : -1;
      const id = HERO_IDS[(index + step + HERO_IDS.length) % HERO_IDS.length];
      if (id) game.setHero(id);
    }
  }
  if (event.code === "Enter" && !(event.target instanceof HTMLButtonElement)) {
    if (game.mode === "title") {
      audio.unlock();
      game.start(1);
      lockLook();
    } else if (game.mode === "over") game.start(game.night);
  }
});

window.addEventListener("pointerdown", () => audio.unlock());

let last = performance.now();
function frame(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  const m = metrics();
  game.resize(m.cssW, m.cssH, m.dpr);
  if (!document.hidden) game.update(dt, input, m);
  game.render();
  showCard(game.mode);
  requestAnimationFrame(frame);
}

showCard(game.mode);
requestAnimationFrame(frame);
