import "./style.css";
import { AudioBus } from "./game/audio.ts";
import { SkyHunt } from "./game/game.ts";
import { Input } from "./game/input.ts";
import { clamp } from "./game/logic.ts";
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
const help = must<HTMLUListElement>("#help");
const stats = must<HTMLParagraphElement>("#stats");
const mute = must<HTMLButtonElement>("#mute");
const dashBtn = must<HTMLButtonElement>("#dash");
const novaBtn = must<HTMLButtonElement>("#nova");
const live = must<HTMLDivElement>("#live");

const ctx = canvas.getContext("2d", { alpha: false });
if (!ctx) {
  lead.textContent = "This browser can't open the sky.";
  throw new Error("Canvas unsupported");
}
const surface = ctx;

const audio = new AudioBus();
const game = new SkyHunt(audio);
const input = new Input(canvas, () => game.mode === "play" || game.mode === "break");
const coarse = window.matchMedia("(pointer: coarse)").matches;

let lastSpoken = "";

function metrics(): Metrics {
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = clamp(Math.min(cssW / 1180, cssH / 760), 0.78, 1.4);
  return { cssW, cssH, dpr, scale, viewW: cssW / scale, viewH: cssH / scale };
}

function formatScore(n: number): string {
  return Math.floor(n).toLocaleString("en-US");
}

function bestLine(): string {
  if (game.bestScore <= 0 && game.bestWave <= 0) return "Five waves. One night. Clear every demon.";
  const night = game.bestNight > 0 ? game.bestNight : 1;
  const wave = game.bestWave > 0 ? game.bestWave : 1;
  return `Best score ${formatScore(game.bestScore)} · night ${night}, wave ${wave}`;
}

function showCard(mode: Mode): void {
  const open = mode === "title" || mode === "pause" || mode === "over" || mode === "victory";
  overlay.hidden = !open;
  overlay.classList.toggle("center", mode !== "title");
  help.hidden = mode !== "title";
  secondary.hidden = mode === "title";

  if (mode === "title") {
    kicker.textContent = "Night hunt";
    heading.textContent = "Iceman";
    lead.textContent = "Fly the open sky and break the black host. Snow from your staff is the only thing they fear.";
    primary.textContent = "Take the sky";
    stats.textContent = bestLine();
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

  document.body.classList.toggle("touch", coarse || input.touchUsed);
  const hunting = mode === "play" || mode === "break";
  dashBtn.classList.toggle("ready", hunting && game.dashCd <= 0);
  novaBtn.disabled = !(hunting && game.frost >= 1);
  novaBtn.classList.toggle("ready", !novaBtn.disabled);
}

primary.addEventListener("click", () => {
  audio.unlock();
  primary.blur();
  if (game.mode === "title") game.start(1);
  else if (game.mode === "pause") game.resume();
  else if (game.mode === "over") game.start(game.night);
  else if (game.mode === "victory") game.start(game.night + 1);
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

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.code === "Escape") {
    if (game.mode === "play" || game.mode === "break") game.pause();
    else if (game.mode === "pause") game.resume();
  }
  if (event.code === "Enter" && !(event.target instanceof HTMLButtonElement)) {
    if (game.mode === "title") {
      audio.unlock();
      game.start(1);
    } else if (game.mode === "over") game.start(game.night);
  }
});

window.addEventListener("pointerdown", () => audio.unlock(), { once: false });

let last = performance.now();
function frame(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  const m = metrics();
  const pw = Math.max(1, Math.floor(m.cssW * m.dpr));
  const ph = Math.max(1, Math.floor(m.cssH * m.dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  if (!document.hidden) game.update(dt, input, m);
  game.render(surface, m);
  showCard(game.mode);
  requestAnimationFrame(frame);
}

showCard(game.mode);
requestAnimationFrame(frame);
