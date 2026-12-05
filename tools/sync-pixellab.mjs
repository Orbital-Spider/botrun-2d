import fs from "node:fs/promises";
import path from "node:path";

const root = "game/public/meadow";
await fs.mkdir(root, { recursive: true });
const jobFile = path.join(root, "generation.json");
const token = process.env.PIXELLAB_API_KEY;
if (!token) throw Error("Run Sync PixelLab and preview.cmd from your Windows account.");

async function call(name, args) {
  const response = await fetch("https://api.pixellab.ai/mcp", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, Accept: "application/json, text/event-stream", "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {name, arguments: args} }),
    signal: AbortSignal.timeout(60000)
  });
  const raw = await response.text();
  const data = JSON.parse(raw.split(/\r?\n/).find(line => line.startsWith("data: "))?.slice(6) || raw);
  const result = data.result?.content?.filter(c => c.type === "text").map(c => c.text).join("\n");
  if (!response.ok || data.error || data.result?.isError || !result) throw Error(name + ": " + (result || data.error?.message || response.status));
  return result;
}
async function download(url, file) {
  const res = await fetch(url, {signal: AbortSignal.timeout(60000)});
  if (!res.ok) throw Error("Download failed: " + res.status);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.toString("ascii", 1, 4) !== "PNG") throw Error("Expected a PNG from PixelLab");
  await fs.writeFile(file + ".tmp", buffer);
  await fs.rename(file + ".tmp", file);
}
const exists = file => fs.access(file).then(() => true, () => false);
const animationsOnly = process.argv.includes("--animations-only");
let job;
if (!animationsOnly && !(await exists(path.join(root, "grassland.png")))) {
  if (await exists(jobFile)) job = JSON.parse(await fs.readFile(jobFile));
  else {
    const receipt = await call("create_image_pro_flash", {
      width: 144, height: 256, no_background: false,
      description: "Full bleed top-down low-angle medieval RPG meadow encounter map. No text, characters or UI. Cozy lush short grass in sage and olive, curved warm ochre dirt footpath from bottom center to top middle, groups of tall grass and little ivory and golden wildflowers. Frame the clear playable center with small broadleaf trees, bushes, fallen logs and grey stones. Grounded semi-realistic shapes, low detail pixel clusters, flat shading, lineless, soft light upper left. No horizon. Ground fills all four edges."
    });
    const id = receipt.match(/(?:job[_ ]?id|job)\W+([0-9a-z-]{8,})/i)?.[1] || receipt.match(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/i)?.[0];
    if (!id) { console.log(receipt); throw Error("Check the submitted job in PixelLab before retrying."); }
    job = {id}; await fs.writeFile(jobFile, JSON.stringify(job));
    console.log("Meadow submitted", id);
  }
}
const id = "e4c8a309-ec5d-464e-a370-4436361e1f7d";
const detail = await call("get_character",{character_id:id,include_preview:false});
const dir = path.join(root,id);
await fs.mkdir(dir,{recursive:true});
const clips = [];
let action = "idle", group = "base";
for (const line of detail.split("\n")) {
  const header = line.match(/^\s*(.+?)\s+[—–-]\s+\d+ dir.*?\[group:\s*([^\]]+)/);
  if (header) { action=header[1].trim(); group=header[2].trim(); continue; }
  const match=line.match(/^\s*(south|north|east|west|north-east|north-west|south-east|south-west):\s+(https:\/\/\S+)(?:\s+\(i=0\.\.(\d+)\))?/);
  if (!match) continue;
  const [,direction,url,last]=match;
  const files=[];
  for(let i=0;i<=Number(last||0);i++) {
    const file = group+"-"+direction+"-"+i+".png";
    await download(url.replace("{i}",i),path.join(dir,file));
    files.push("meadow/"+id+"/"+file);
  }
  clips.push({action, direction, files});
}
if (!clips.length) throw Error("No clips found for the meadow character.");
console.log("Imported", id, clips.length, "directional clips");
const manifest = {models:[{id,clips}], background:null};
const save = async () => {
  await fs.writeFile(root+"/catalog.tmp",JSON.stringify(manifest));
  await fs.rename(root+"/catalog.tmp",root+"/catalog.json");
};
await save();
if (job) {
  for(let poll=0;poll<90;poll++) {
    const info=await call("get_image",{job_id:job.id});
    const url=info.match(/https:\/\/[^\s)"]+?\.png(?:\?[^\s)"]*)?/i)?.[0];
    if(url){await download(url,root+"/grassland.png");break;}
    if(/status:\s*(failed|cancelled)/i.test(info)) throw Error(info);
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
}
if(await exists(root+"/grassland.png")) manifest.background="meadow/grassland.png";
else if (!animationsOnly) throw Error("The meadow is pending. Run this launcher again to resume its saved job.");
await save();
