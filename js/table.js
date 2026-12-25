import { showExample } from "./guide.js";
import {loadJSON, saveJSON} from "./storage.js";
import { bindSound } from "./sound.js";

const $ = (s) => document.querySelector(s);
const board = $("#game-board");
const message = $("#hint-message");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const motionOK = () => !reduced.matches && !!Element.prototype.animate;
const cards = () => [...board.querySelectorAll("[data-card-id]")];
const back = (node) => node.matches(".card--back,.spider-card--back");
let messageTimer;

export function feedback(text) {
  clearTimeout(messageTimer);
  message.textContent = text;
  messageTimer = setTimeout(() => { message.textContent = ""; }, 4300);
}

export function describeHint(hint) {
  const target = hint.target;
  if (!target) return hint.text;
  const place = target.type === "tableau" ? "左から"+(target.pile+1)+"列目" :
    target.type === "foundation" ? "組札" : "空きセル";
  return hint.text.replace("を移動できます","を"+place+"へ");
}

// Read both layouts in batches. The game state never waits for an animation.
export function beforeDraw(meta) {
  if (meta.action) {
    board.querySelectorAll(".is-hinted,.is-drop-target").forEach(n => n.classList.remove("is-hinted","is-drop-target"));
    message.textContent = "";
    clearTimeout(messageTimer);
  }
  const focus = document.activeElement.dataset.cardId;
  const old = new Map();
  if (motionOK()) {
    for (const n of cards()) old.set(n.dataset.cardId,{rect:n.getBoundingClientRect(),back:back(n)});
    for (const n of document.querySelectorAll("[class$='drag-proxy'] [data-card-id]"))
      old.set(n.dataset.cardId,{rect:n.getBoundingClientRect(),back:false});
  }
  return () => {
    if (focus) board.querySelector('[data-card-id="'+focus+'"]')?.focus({preventScroll:true});
    if (!motionOK()) return;
    const deal = meta.action === "new-game" || (!old.size && meta.action !== "load");
    const origin = board.querySelector('[data-zone="stock"]')?.getBoundingClientRect() || board.getBoundingClientRect();
    const nodes = cards().map(n => [n, n.getBoundingClientRect()]);
    for (const [n,r] of nodes) {
      const prior = old.get(n.dataset.cardId);
      if (deal && n.dataset.zone !== "tableau") continue;
      if (!prior && !deal && n.dataset.zone !== "waste" && n.dataset.zone !== "tableau") continue;
      const from = deal ? origin : prior?.rect || origin;
      const dx = from.x-r.x, dy = from.y-r.y;
      const flip = !deal && prior?.back && !back(n);
      if (Math.abs(dx)+Math.abs(dy)<1 && !flip && !deal) continue;
      const delay = deal ? 19*Number(n.dataset.pile)+29*Number(n.dataset.cardIndex) :
        (!prior && n.dataset.zone === "tableau" ? 23*Number(n.dataset.pile) : 0);
      const lift = !deal && (Math.abs(dx)>8 || Math.abs(dy)>8);
      const transform = 'translate('+dx+'px,'+dy+'px) rotate('+(deal ? -14 : -3)+'deg)';
      n.animate([
        {transform:transform+(flip ? " rotateY(90deg)" : ""),opacity:deal ? .1 : 1,zIndex:lift ? 200+Number(n.dataset.cardIndex||0) : n.style.zIndex},
        {transform:"none",opacity:1,zIndex:lift ? 200+Number(n.dataset.cardIndex||0) : n.style.zIndex}
      ],{duration:deal ? 290 : 185,delay,easing:"cubic-bezier(.2,.7,.24,1)",fill:"backwards"});
    }
    if (meta.target?.type === "foundation" || meta.removed?.length) {
      $(".buddy").animate([{translate:"0 0"},{translate:"0 -8px",rotate:"-9deg"},{translate:"0 0"}],{duration:400});
      $("#score-display").animate([{color:"#ffdb65",scale:1.24},{color:"white",scale:1}],{duration:400});
    }
  };
}

export function celebrate(dialog) {
  if (!motionOK()) return;
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden","true");
  dialog.append(layer);
  for (let i=0; i<54; i++) {
    const bit = document.createElement("i");
    bit.style.left = Math.random()*100+"%";
    bit.style.background = ["#ffe06b","#ff8172","#8ed4ff","#aa91ec"][i%4];
    layer.append(bit);
    bit.animate([{transform:"translateY(0)"},{transform:"translate("+ (Math.random()-.5)*240 +"px,105vh) rotate(650deg) rotateX(460deg)"}],
      {duration:1200+Math.random()*1000,delay:Math.random()*480,easing:"ease-in"});
  }
  setTimeout(() => layer.remove(),2800);
}

// Keep the grabbed corner under the pointer and lift the stack clear of a finger.
export function moveStack(drag,event) {
  if (!drag.proxy) {
    const rect = drag.card.getBoundingClientRect();
    drag.offset = {x:drag.origin.x-rect.x,y:drag.origin.y-rect.y+(event.pointerType==="touch"?26:0)};
    const proxy = document.createElement("div");
    proxy.className = "drag-proxy";
    proxy.setAttribute("aria-hidden","true");
    for (let n=drag.card; n; n=n.nextElementSibling) {
      const copy = n.cloneNode(true);
      copy.tabIndex = -1;
      copy.className = "drag-proxy__card"+(n.classList.contains("is-red")?" is-red":"");
      copy.style.top = (n.offsetTop-drag.card.offsetTop)+"px";
      proxy.append(copy);
    }
    document.body.append(proxy);
    drag.proxy = proxy;
    drag.card.classList.add("is-dragging");
    document.body.classList.add("is-dragging-card");
  }
  drag.proxy.style.transform = "translate3d("+(event.clientX-drag.offset.x)+"px,"+(event.clientY-drag.offset.y)+"px,0)";
}

export function dropAt(event) {
  const {clientX:x,clientY:y} = event;
  const direct = document.elementFromPoint(x,y);
  if (direct?.closest(".is-drop-target")) return direct;
  // A narrow gutter or a slightly short drop should still hit the outlined column.
  let nearest = null, best = event.pointerType === "touch" ? 21 : 10;
  for (const node of board.querySelectorAll(".is-drop-target")) {
    const r = node.getBoundingClientRect();
    const distance = Math.hypot(Math.max(0,r.left-x,x-r.right),Math.max(0,r.top-y,y-r.bottom));
    if (distance < best) { best = distance; nearest = node; }
  }
  return nearest || direct;
}

export function bindTable({soundToggle, save, intro}) {
  bindSound($("#sound-button"), soundToggle);
  $("#how-to-button").addEventListener("click", () => showExample($("#how-to-modal"),document.body.classList.contains("spider") ? "spider" : "classic"));
  $("#help").onclick = () => $("#how-to-button").click();
  const large = $("#large-type");
  function applySize(enabled) {
    document.body.classList.toggle("large",enabled);
    large.setAttribute("aria-pressed",String(enabled));
    large.textContent = enabled ? "数字を標準サイズに戻す" : "数字を大きく";
  }
  applySize(loadJSON("fuwatto-large",false));
  large.onclick = () => {
    const active = !document.body.classList.contains("large");
    saveJSON("fuwatto-large", active);
    applySize(active);
    $("#menu-modal").close();
  };
  const coach = document.createElement("aside");
  coach.className = "coach";
  coach.append($(".buddy").cloneNode(),message);
  $(".felt").append(coach);
  message.dataset.intro = intro;
  document.addEventListener("keydown", e => {
    if ($("dialog[open]") || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
    const key = e.key.toLowerCase();
    if (key === "h") $("#hint-button").click();
    if (key === "z") $("#undo-button").click();
  });
  document.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("close", () => { dialog.returnValue = ""; });
  });
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
}
