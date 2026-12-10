# Botrun 2D

Read [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) first before planning or changing gameplay, progression, art, or UI, and follow its **Document Router** to load only the `docs/*.md` files relevant to your task. Follow the project owner's latest decisions when they update the guides. Check [ARCHITECTURE.md](ARCHITECTURE.md) before changing code, rendering, or builds.

Keep responses concise. Show code only when asked.

Always use PixelLab's API or MCP for PixelLab work, and read [docs/PIXELLAB_PROMPTING.md](docs/PIXELLAB_PROMPTING.md) (plus [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md)) before writing any PixelLab prompt. If the MCP connector is unavailable, try the MCP endpoint directly through Node with the project's saved token. Use manual browser interaction only after all applicable API and MCP routes have failed and the user has explicitly approved manual interaction for that task.

Whenever a discussion adds or changes information about Botrun, update [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) (or the owning `docs/*.md` file) in the same turn. Record confirmed decisions as current design; tag unconfirmed items `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`; replace superseded wording instead of stacking contradictions.

## Document Chunk Budget & Anti-Context-Rot Rules

- **Single-chunk ceiling:** Never let any markdown doc exceed **`32 KB` (`~8k tokens`) or `500 lines`** (target `12–24 KB`), and keep lines under **`500 chars`** (one atomic rule per bullet or table row — never multi-KB wall-of-text paragraphs). Every doc must fit comfortably inside one `read_file` call (`46,080 B` / `800 lines`) and prime single-chunk LLM attention.
- **Split as the game scales:** Whenever a doc approaches `28–32 KB` / `450 lines` — or a subsystem/catalog (items, mobs, skills, crafting, zones, music/SFX, lore) grows past `~80–100 lines` — split it into `docs/<TOPIC>.md` and register it in [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md)'s Document Router with a clear *"When to read"* trigger.
- **Single source of truth:** State each rule in **one** owning doc only (`BOTRUN_DESIGN.md` & `docs/*` own design/art specs; `ARCHITECTURE.md` owns code/rendering invariants; `docs/BUILD_LOG.md` owns historical changelogs). Rotate finished work out of `Current work` into `docs/BUILD_LOG.md`.
