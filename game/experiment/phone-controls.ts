import { getCamMode, setCamMode } from "./dev-persp";
import { setHudVariant } from "./hud-layout";

export function installPhoneControls(view: HTMLElement, fullscreen: () => Promise<void>, changed: () => void) {
  const wide = matchMedia("(orientation: landscape)");
  const stick = view.querySelector<HTMLElement>("#move-stick")!;
  const knob = stick.firstElementChild as HTMLElement;
  const hint = view.querySelector<HTMLButtonElement>("#rotate-hint")!;
  const bag = view.querySelector<HTMLElement>("#bag")!;
  const charMain = bag.parentElement!;
  const groups = view.querySelector<HTMLElement>(".hud-groups")!;
  const fps = view.querySelector<HTMLElement>("#fps-readout")!;
  const topMeta = fps.parentElement!;
  const topRight = view.querySelector<HTMLElement>("#top-right")!;
  const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
  const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private browsing */ } };
  const orientationKey = "botrun.orientation.v1", movementKey = "botrun.movement.v1";
  let horizontal = read(orientationKey) !== "portrait";
  const savedMove = read(movementKey);
  let analog = savedMove ? savedMove === "analog" : horizontal;
  let pointer: number | null = null, x = 0, y = 0, originX = 0, originY = 0;
  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const vr = view.getBoundingClientRect();
    const radius = (stick.offsetWidth || 84) * .35;
    const dx = (e.clientX - vr.left - originX) / radius, dy = (originY - (e.clientY - vr.top)) / radius;
    const length = Math.hypot(dx, dy), scale = length > .13 ? Math.min(1, (length - .13) / .87) / length : 0;
    x = dx * scale; y = dy * scale;
    knob.style.transform = `translate(${x * radius}px,${-y * radius}px)`;
  }
  function onEnd(e: PointerEvent) {
    if (e.pointerId === pointer) release();
  }
  function release() {
    pointer = null;
    x = y = 0;
    knob.style.removeProperty("transform");
    stick.classList.remove("active");
    stick.style.removeProperty("left");
    stick.style.removeProperty("top");
    stick.style.removeProperty("bottom");
    window.removeEventListener("pointermove", drag);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
  }
  function beginDynamic(e: PointerEvent): boolean {
    if (!analog || pointer !== null || (e.pointerType === "mouse" && e.button !== 0)) return false;
    const vr = view.getBoundingClientRect();
    originX = e.clientX - vr.left;
    originY = e.clientY - vr.top;
    stick.style.left = `${originX}px`;
    stick.style.top = `${originY}px`;
    stick.style.bottom = "auto";
    stick.classList.add("active");
    pointer = e.pointerId;
    x = y = 0;
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    drag(e);
    return true;
  }
  function sync(fromToggle = false) {
    release();
    const landscape = horizontal && wide.matches;
    const enteringLandscape = landscape && !view.classList.contains("landscape");
    view.classList.toggle("landscape", landscape);
    view.classList.toggle("analog", analog);
    view.classList.toggle("portrait-pref", !horizontal);
    const bagHost = landscape ? groups : charMain;
    if (bag.parentElement !== bagHost) bagHost.appendChild(bag);
    const fpsHost = landscape ? topRight : topMeta;
    if (fps.parentElement !== fpsHost) fpsHost.appendChild(fps);
    const curCam = getCamMode();
    if (landscape) {
      if (curCam === "cam1" || (enteringLandscape && curCam === "classic" && (fromToggle || read("botrun.camMode.v1") === null))) {
        setCamMode("cam2");
      }
    } else if (curCam === "cam2") {
      setCamMode("cam1");
    }
    setHudVariant(getCamMode() === "classic" ? "classic" : "3d");
    hint.hidden = !horizontal || wide.matches;
    for (const button of view.querySelectorAll("button[data-orientation]")) button.textContent = horizontal ? "View: Landscape" : "View: Portrait";
    for (const button of view.querySelectorAll("button[data-movement]")) button.textContent = analog ? "Move: Analog" : "Move: Tap";
    changed();
  }
  for (const button of view.querySelectorAll("button[data-orientation]")) {
    button.addEventListener("click", async () => {
      horizontal = !horizontal;
      const desired = horizontal ? "landscape" : "portrait";
      save(orientationKey, desired);
      sync(true);
      if (!matchMedia("(pointer: coarse)").matches) return;
      const orientation = screen.orientation as ScreenOrientation & {lock?(o: string): Promise<void>};
      try {
        if (orientation?.lock) {
          if (!document.fullscreenElement) await fullscreen();
          if (horizontal === (desired === "landscape")) await orientation.lock(desired);
        }
      } catch { /* Physical rotation still updates the viewport. */ }
    });
  }
  for (const button of view.querySelectorAll("button[data-movement]")) button.addEventListener("click", () => {
    analog = !analog;
    save(movementKey, analog ? "analog" : "tap");
    sync();
  });
  hint.onclick = () => { hint.hidden = true; };
  wide.addEventListener("change", () => sync());
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);
  sync();
  return { get landscape() { return horizontal && wide.matches; }, get analog() { return analog; }, get x() { return x; }, get y() { return y; }, beginDynamic, release };
}
