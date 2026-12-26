import { artPicker, face, pose, style } from "./art.js";
import { showExample } from "./guide.js";
import { fetchRankings } from "./rankings.js";

const $ = (selector) => document.querySelector(selector);
const HOW_TO = {
  solitaire: { eyebrow: "KLONDIKE", title: "クロンダイクの遊び方", points: ["赤と黒を交互に、数字がひとつ小さくなるように場札へ重ねます。", "組札は同じスートで A から K まで順に揃えます。", "空いた列には K、または K から続くカード列を置けます。", "長押しで拡大できます。指を離してから、光る場所を選んでください。"] },
  spider: { eyebrow: "SPIDER", title: "スパイダーの遊び方", points: ["場札は、スートに関係なく数字をひとつ小さくして重ねます。", "同じスートで続くカード列だけを、まとめて移動できます。", "同じスートの K から A を揃えると、その組は自動で取り除かれます。", "山札を配るには、すべての列にカードが必要です。"] },
  freecell: { eyebrow: "FREECELL", title: "フリーセルの遊び方", points: ["場札は赤と黒を交互に、数字をひとつずつ下げて重ねます。", "上部の4つの空きセルには、カードを1枚ずつ一時的に置けます。", "空いた列には、どのカードでも置けます。空きセルと空き列が多いほど、まとめて動かせます。", "組札は同じスートで A から K まで順に揃えます。"] },
};
const GAME_OPTIONS = {
  solitaire: { title: "クロンダイク ランキング", difficulties: [["beginner", "BEGINNER"], ["easy", "EASY"], ["normal", "NORMAL"], ["hard", "HARD"]] },
  spider: { title: "スパイダー ランキング", difficulties: [["one", "ONE SUIT"], ["two", "TWO SUITS"], ["four", "FOUR SUITS"]] },
  freecell: { title: "フリーセル ランキング", difficulties: [["standard", "STANDARD"]] },
};

const howTo = $("#how-to-modal");
const ranking = $("#ranking-modal");
const rankingGame = $("#ranking-game");
const rankingDifficulty = $("#ranking-difficulty");
const rankingTitle = $("#ranking-title");
const rankingList = $("#ranking-list");
const rankingMessage = $("#ranking-message");

function formatTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function updateDifficultyOptions() {
  const config = GAME_OPTIONS[rankingGame.value];
  rankingTitle.textContent = config.title;
  rankingDifficulty.replaceChildren(...config.difficulties.map(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
}

function fillRows(entries) {
  rankingList.replaceChildren();
  if (!entries.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "ranking-empty";
    cell.colSpan = 5;
    cell.textContent = "まだ登録された記録はありません。";
    row.append(cell);
    rankingList.append(row);
    return;
  }
  entries.forEach((entry, index) => {
    const row = document.createElement("tr");
    [entry.rank || index + 1, entry.name, entry.score, formatTime(entry.elapsedTime), entry.moves].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    });
    rankingList.append(row);
  });
}

async function loadRankings() {
  rankingMessage.textContent = "読み込み中…";
  rankingList.replaceChildren();
  try {
    const entries = await fetchRankings(rankingGame.value, rankingDifficulty.value);
    fillRows(entries);
    rankingMessage.textContent = entries.length ? `上位${entries.length}件を表示しています。` : "";
  } catch (error) {
    rankingMessage.textContent = error.message || "ランキングを読み込めませんでした。";
  }
}

document.querySelectorAll("[data-how-to]").forEach((button) => button.addEventListener("click", () => {
  const contents = HOW_TO[button.dataset.howTo];
  $("#how-to-eyebrow").textContent = contents.eyebrow;
  $("#how-to-title").textContent = contents.title;
  $("#how-to-list").replaceChildren(...contents.points.map((point) => {
    const item = document.createElement("li");
    item.textContent = point;
    return item;
  }));
  showExample(howTo,button.dataset.howTo);
  howTo.showModal();
}));
document.querySelectorAll("[data-ranking-game]").forEach((button) => button.addEventListener("click", () => {
  rankingGame.value = button.dataset.rankingGame;
  updateDifficultyOptions();
  ranking.showModal();
  loadRankings();
}));
rankingGame.addEventListener("change", () => { updateDifficultyOptions(); loadRankings(); });
rankingDifficulty.addEventListener("change", loadRankings);
$("#ranking-refresh").addEventListener("click", loadRankings);

import { createStandardDeck } from "./cards.js";
import { bindSound, sound } from "./sound.js";
import { loadJSON, getSolitaireRecords, getSpiderRecords, getFreecellRecords } from "./storage.js";

bindSound($("#sound-button"));
const games = [...document.querySelectorAll("[data-game]")];
function refreshLinks() {
  for (const link of games) {
    const saved = loadJSON("fuwatto-sheep-" + link.dataset.game + "-game-v1");
    const resume = saved?.gameStatus === "playing" && saved?.moves > 0;
    link.querySelector(".play span").textContent = resume ? "つづきから" : "あそぶ";
    link.classList.toggle("resume", resume);
  }
}
refreshLinks();
window.addEventListener("pageshow", refreshLinks);
for (const link of games) {
  const card = link.parentElement;
  const host = link.querySelector("[data-host]");
  const greet = () => {
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      host.src=pose(host.dataset.host+"_3");
  };
  const rest = () => {host.src=pose(host.dataset.host+"_A");};
  link.addEventListener("pointerenter", e => { if(e.pointerType==="mouse") greet(); });
  link.addEventListener("pointerleave", rest);
  link.addEventListener("focus", greet);
  link.addEventListener("blur", rest);
  card.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--rx", (0.5 - (e.clientY-r.top)/r.height)*9 + "deg");
    card.style.setProperty("--ry", ((e.clientX-r.left)/r.width - 0.5)*13 + "deg");
  });
  card.addEventListener("pointerleave", () => card.removeAttribute("style"));
}
$("#records").onclick = () => {
  const records = [getSolitaireRecords(), getSpiderRecords(), getFreecellRecords()];
  $("#results").replaceChildren(...games.map((link,i) => {
    const row = document.createElement("article");
    const info = document.createElement("div");
    const title = document.createElement("strong");
    const stats = document.createElement("p");
    const r = records[i];
    title.textContent = link.querySelector("h2").textContent;
    stats.textContent = r.plays ? r.plays+"回中 "+r.clears+"回クリア" : "まだ遊んでいません";
    if (r.clears) stats.append(document.createElement("br"), "最短 "+formatTime(r.bestTime)+" ／ 最高 "+r.highScore+"点");
    info.append(title, stats);
    row.append(link.querySelector("img").cloneNode(), info);
    return row;
  }));
  $("#journal").showModal();
};

const deck = createStandardDeck({includeJokers:true});
const gallery = $("#gallery");
const portrait = $("#portrait");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const titles = ["とっておきのエース","名探偵","ジャンプ！","ひまわり","星をぎゅっ","おひるね","投げキッス","魔法のステッキ","優勝！","お誕生日","お手紙のジャック","バラのクイーン","王さま"];
let current = 0;
function turn(over) {
  portrait.classList.toggle("reverse",over);
  portrait.setAttribute("aria-pressed",String(over));
  $("#flip-caption").textContent=over?"タップで表を見る":"タップで裏を見る";
}
function display(index) {
  const delta = index-current;
  current = (index + deck.length) % deck.length;
  const card = deck[current];
  const joker = card.suit==="JOKER";
  const id = joker ? "JOKER_"+card.id.slice(-1) : card.suit+"_"+card.rank;
  turn(false);
  face(portrait.querySelector(".front"),id,true);
  const name=joker?"ジョーカー "+card.id.slice(-1):card.suitName+"の"+card.rank;
  portrait.setAttribute("aria-label",name+"を裏返す");
  const description=joker?"ぶっきらひつじ":titles[card.value-1];
  $("#position").textContent = name+(style.classic?"":"　"+description)+"　"+(current+1)+" / "+deck.length;
  [...$("#suits").children].forEach((b,i) => b.setAttribute("aria-pressed",String(i === Math.floor(current/13))));
  if (!reduced.matches && portrait.animate && delta) {
    const dir = Math.sign(delta);
    portrait.animate([{transform:"perspective(700px) translateX("+dir*28+"px) rotateY("+dir*56+"deg) rotate("+dir*6+"deg)"},{transform:"none"}],
      {duration:245,easing:"cubic-bezier(.15,.7,.3,1)"});
  }
}
["♠","♥","♦","♣","JOKER"].forEach((suit,i) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = suit;
  btn.setAttribute("aria-label",["スペード","ハート","ダイヤ","クラブ","ジョーカー"][i]);
  if (i === 1 || i === 2) btn.style.color = "var(--red)";
  btn.onclick = () => display(i*13);
  $("#suits").append(btn);
});
let lastBack=style.back;
artPicker($("#art-choices"),()=>{
  display(current);
  if(lastBack!==style.back)turn(true);
  lastBack=style.back;
});
$("#album").onclick = () => { gallery.showModal(); display(current); };
$("#next").onclick = () => display(current+1);
$("#prev").onclick = () => display(current-1);
gallery.onkeydown = e => {
  if (e.key === "ArrowRight") display(current+1);
  if (e.key === "ArrowLeft") display(current-1);
};
let start,swiped;
portrait.onpointerdown = e => { start = e.clientX; swiped=false; portrait.setPointerCapture(e.pointerId); };
portrait.onpointerup = e => {
  if (Math.abs(e.clientX-start)>32) {
    swiped=true;
    display(current+Math.sign(start-e.clientX));
  }
};
portrait.onclick=e=>{
  if(!swiped || !e.detail)turn(!portrait.classList.contains("reverse"));
  swiped=false;
};
document.addEventListener("click", e => {
  if (e.target.closest("button:not(#sound-button),a")) sound.click();
  if (e.target instanceof HTMLDialogElement) e.target.close();
});
