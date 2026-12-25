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
    const card = new Image();
    card.alt = id.replace("S_","スペードの").replace("H_","ハートの").replace("D_","ダイヤの");
    card.src = new URL("../assets/card-images/"+id+".webp",import.meta.url);
    example.append(card);
  }
  example.append(caption);
  dialog.querySelector("h2").after(example);
}
