const GAME_KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "KeyH",
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
]);

export interface StickCss {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export class Input {
  keys = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  mouseValid = false;
  aimDown = false;
  aimTouch: { x: number; y: number } | null = null;
  touchUsed = false;
  lookX = 0;
  lookY = 0;

  private queueDash = false;
  private queueNova = false;
  private queueFlight = false;
  private stickId: number | null = null;
  private stickOrigin: { x: number; y: number } | null = null;
  private stickNow: { x: number; y: number } | null = null;
  private aimId: number | null = null;
  private lastLeftTap = -10000;
  private canvas: HTMLCanvasElement;
  private playing: () => boolean;

  constructor(canvas: HTMLCanvasElement, playing: () => boolean) {
    this.canvas = canvas;
    this.playing = playing;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    window.addEventListener("pointermove", (e) => this.onMove(e));
    window.addEventListener("pointerup", (e) => this.onUp(e));
    window.addEventListener("pointercancel", (e) => this.onUp(e));
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
    window.addEventListener("blur", () => this.resetPointers());
  }

  consumeDash(): boolean {
    const v = this.queueDash;
    this.queueDash = false;
    return v;
  }

  consumeNova(): boolean {
    const v = this.queueNova;
    this.queueNova = false;
    return v;
  }

  consumeFlight(): boolean {
    const v = this.queueFlight;
    this.queueFlight = false;
    return v;
  }

  requestDash(): void {
    this.queueDash = true;
  }

  requestNova(): void {
    this.queueNova = true;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  consumeLook(): { x: number; y: number } {
    const v = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return v;
  }

  stickVector(): { x: number; y: number } | null {
    if (this.stickId === null || !this.stickOrigin || !this.stickNow) return null;
    const dx = this.stickNow.x - this.stickOrigin.x;
    const dy = this.stickNow.y - this.stickOrigin.y;
    const len = Math.hypot(dx, dy);
    if (len < 6) return { x: 0, y: 0 };
    const max = 58;
    const k = Math.min(len, max) / max;
    return { x: (dx / len) * k, y: (dy / len) * k };
  }

  stickCss(): StickCss | null {
    if (this.stickId === null || !this.stickOrigin || !this.stickNow) return null;
    const max = 58;
    let dx = this.stickNow.x - this.stickOrigin.x;
    let dy = this.stickNow.y - this.stickOrigin.y;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    return { x: this.stickOrigin.x, y: this.stickOrigin.y, dx, dy };
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (GAME_KEYS.has(e.code) && this.playing()) e.preventDefault();
    if (!down) {
      this.keys.delete(e.code);
      return;
    }
    if (e.repeat || !this.playing()) return;
    if (e.code === "ControlLeft" || e.code === "ControlRight") this.queueDash = true;
    if (e.code === "KeyH") this.queueFlight = true;
    if (e.code === "KeyF") this.queueNova = true;
    this.keys.add(e.code);
  }

  private onDown(e: PointerEvent): void {
    if (!this.playing()) return;
    const p = this.rel(e);
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      this.touchUsed = true;
      const left = p.x < window.innerWidth * 0.46;
      if (left) {
        this.stickId = e.pointerId;
        this.stickOrigin = p;
        this.stickNow = p;
        const now = performance.now();
        if (now - this.lastLeftTap < 280) this.queueDash = true;
        this.lastLeftTap = now;
      } else {
        this.aimId = e.pointerId;
        this.aimTouch = p;
        this.aimDown = true;
      }
      this.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    this.mouseX = p.x;
    this.mouseY = p.y;
    this.mouseValid = true;
    if (e.button === 0) this.mouseDown = true;
    if (e.button === 2) {
      e.preventDefault();
      this.queueNova = true;
    }
  }

  private onMove(e: PointerEvent): void {
    const p = this.rel(e);
    if (e.pointerId === this.stickId && this.stickNow) {
      this.stickNow = p;
      return;
    }
    if (e.pointerId === this.aimId && this.aimTouch) {
      this.lookX += p.x - this.aimTouch.x;
      this.lookY += p.y - this.aimTouch.y;
      this.aimTouch = p;
      this.aimDown = true;
      return;
    }
    if (document.pointerLockElement === this.canvas) {
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    }
    if (e.pointerType === "mouse") {
      this.mouseX = p.x;
      this.mouseY = p.y;
      if (this.playing()) this.mouseValid = true;
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.stickOrigin = null;
      this.stickNow = null;
    }
    if (e.pointerId === this.aimId) {
      this.aimId = null;
      this.aimTouch = null;
      this.aimDown = false;
    }
    if (e.pointerType === "mouse" && e.button === 0) this.mouseDown = false;
  }

  private resetPointers(): void {
    this.mouseDown = false;
    this.aimDown = false;
    this.stickId = null;
    this.stickOrigin = null;
    this.stickNow = null;
    this.aimId = null;
    this.aimTouch = null;
    this.keys.clear();
  }

  private rel(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
}
