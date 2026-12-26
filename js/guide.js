import { face } from "./art.js";
// A real three-card run from the deck makes the colour rule visible before play.
export function showExample(dialog, game) {
  dialog.querySelector(".example")?.remove();
  const isSpider = game === "spider";
  const example = document.createElement("figure");
  example.className = "example";
  const caption = document.createElement("figcaption");
  caption.textContent = isSpider ? "同じマークなら、まとめて移動" : "赤と黒を交互に、数字はひとつずつ小さく";
  const sequence = isSpider ? ["S_K","S_Q","S_J"] : ["H_K","S_Q","D_J"];
  for (const id of sequence) {
    const card = document.createElement("div");
    card.setAttribute("role","img");
    card.setAttribute("aria-label",id.replace("S_","スペードの").replace("H_","ハートの").replace("D_","ダイヤの"));
    face(card,id,true);
    example.append(card);
  }
  example.append(caption);
  dialog.querySelector("h2").after(example);
}
