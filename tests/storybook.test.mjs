import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createStandardDeck } from "../js/cards.js";
import { face, pose } from "../js/art.js";

const deck = createStandardDeck({includeJokers:true});
const artworks = new Set();
globalThis.Image = class {};
for (const card of deck) {
  const id = card.suit === "JOKER" ? "JOKER_"+card.id.slice(-1) : card.suit+"_"+card.rank;
  const node = {
    dataset:{}, style:{}, classList:{toggle(){}},
    querySelector(){ return null; },
    append(img) { this.img=img; }
  };
  face(node,id,true,false);
  assert.equal(node.dataset.art,id);
  assert.equal(node.img.src,pose(id));
  const svg = decodeURIComponent(node.style.background.split('"')[1]);
  assert.ok(svg.includes("<svg") && !/NaN|undefined/.test(svg));
  const file = readFileSync(new URL(node.img.src));
  assert.equal(file.toString("ascii",8,12),"WEBP");
  artworks.add(file.toString("base64"));
  face(node,id,true,true);
  assert.ok(node.style.background.includes(card.image));
  assert.ok(readFileSync(new URL(card.image)).length>0);
}
assert.equal(artworks.size,54);
console.log("54 unique storybook illustrations and 54 classic cards verified");
