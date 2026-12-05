import Phaser from "phaser";
import { Meadow } from "./meadow.js";

class Preview extends Phaser.Scene {
  preload() {
    this.load.json("models", "walks/models.json");
    this.load.once("filecomplete-json-models", (_key, _type, models) => {
      for (const { key, frames } of models) {
        for (let frame = 0; frame < frames; frame++) {
          this.load.image(`${key}-${frame}`, `walks/${key}/${frame}.png`);
        }
      }
    });
  }

  create() {
    const ground = this.add.graphics();
    const drawRoad = () => {
    const { width, height } = this.scale.gameSize;
    ground.clear().fillStyle(0x293b34).fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 4) {
      const x = Math.round(width / 2 - 40 + 19 * Math.sin(y / 70));
      ground.fillStyle(0x524c3c).fillRect(x, y, 76, 4);
      ground.fillStyle(0x625742).fillRect(x + 4, y, 68, 4);
    }
    };
    drawRoad();
    const models = this.cache.json.get("models");
    for (const { key, frames } of models) {
      this.anims.create({
        key,
        frames: Array.from({ length: frames }, (_, i) => ({ key: `${key}-${i}` })),
        frameRate: 8,
        repeat: -1,
      });
    }
    let index = 0;
    const marker = this.add.sprite(120, 240, `${models[0].key}-0`);
    const style = { fontFamily: "monospace", fontSize: "11px", color: "#f5ecd6" };
    const label = this.add.text(12, 14, "", style);
    const show = () => {
      const model = models[index];
      marker.play(model.key);
      label.setText(`Walk ${index + 1}/${models.length}   ${model.size}px   ${model.key}`);
    };
    show();
    const hint = this.add.text(0, 0, "Tap road to move", style);
    const previous = this.add.text(0, 0, "< Previous", style);
    const next = this.add.text(0, 0, "Next >", style).setOrigin(1, 0);
    const layout = () => {
      const { width, height } = this.scale.gameSize;
      drawRoad();
      marker.setPosition(width / 2, height / 2);
      hint.setPosition(12, height - 54);
      previous.setPosition(12, height - 28);
      next.setPosition(width - 12, height - 28);
    };
    layout();
    this.scale.on("resize", layout);
    this.input.on("pointerdown", (pointer) => {
      if (pointer.worldY >= this.scale.height - 36) {
        index = Phaser.Math.Wrap(index + (pointer.worldX < this.scale.width / 2 ? -1 : 1), 0, models.length);
        show();
        return;
      }
      this.tweens.killTweensOf(marker);
      this.tweens.add({ targets: marker, x: pointer.worldX, y: pointer.worldY, duration: 220 });
    });
  }
}

const fullscreenButton = document.getElementById("fullscreen");
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.onclick = async () => {
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    fullscreenButton.textContent = "Open in Chrome for fullscreen";
  }
};

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: "game", width: 240, height: 480, pixelArt: true,
  scale: { mode: Phaser.Scale.NONE },
  scene: new URLSearchParams(location.search).has("walks") ? Preview : Meadow
});

function fitCanvas() {
  const host = document.getElementById("game");
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(host.clientWidth * ratio);
  const height = Math.round(host.clientHeight * ratio);
  const zoom = Math.floor(Math.min(width / 240, height / 480));
  const scale = zoom || Math.min(width / 240, height / 480);
  if (!scale) return;
  const cols = Math.ceil(width / scale);
  const rows = Math.ceil(height / scale);
  game.scale.resize(cols, rows);
  Object.assign(game.canvas.style, {
    position: "absolute",
    width: `${cols * scale / ratio}px`,
    height: `${rows * scale / ratio}px`,
    left: "0",
    top: "0",
  });
  game.scale.updateBounds();
  game.scale.displayScale.set(cols / game.scale.canvasBounds.width, rows / game.scale.canvasBounds.height);
}

game.events.once("ready", () => {
  new ResizeObserver(fitCanvas).observe(document.getElementById("game"));
  window.addEventListener("resize", fitCanvas);
});
