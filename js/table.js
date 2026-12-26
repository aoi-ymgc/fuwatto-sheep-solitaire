import { artPicker, face, pose, setBack } from "./art.js";
import { showExample } from "./guide.js";
import {loadJSON, saveJSON} from "./storage.js";
import { bindSound } from "./sound.js";

const $ = (s) => document.querySelector(s);
const board = $("#game-board");
const message = $("#hint-message");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const motionOK = () => !reduced.matches && !!Element.prototype.animate;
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

const host = document.body.classList.contains("freecell") ? "C" : document.body.classList.contains("spider") ? "S" : "H";
setBack();
let smileTimer;
export function react(kind) {
  clearTimeout(smileTimer);
  const friends = document.querySelectorAll(".buddy");
  const rank = {hint:"2",move:"3",collect:"5",win:"9"}[kind] || "A";
  for (const friend of friends) {
    friend.src = pose(host+"_"+rank);
    if (motionOK()) {
      friend.getAnimations().forEach(a=>a.cancel());
      friend.animate([{transform:"none"},{transform:"translateY(-8px) rotate(-8deg)",offset:.41},
        {transform:"scale(1.04,.96)",offset:.77},{transform:"none"}],{duration:455,easing:"ease-out"});
    }
  }
  smileTimer=setTimeout(()=>friends.forEach(friend=>friend.src=pose(host+"_A")),kind==="hint"?4200:1550);
}

function sparkle(el) {
  if (!el) return;
  const r=el.getBoundingClientRect();
  const box=board.getBoundingClientRect();
  for (let i=0;i<10;i++) {
    const bit=document.createElement("i");
    bit.className="sparkle";
    const a=i*Math.PI/5, radius=r.width*(.55+.28*(i%2));
    bit.style.left=r.x-box.x+r.width*.5+"px";
    bit.style.top=r.y-box.y+r.height*.5+"px";
    board.append(bit);
    const end="translate("+radius*Math.cos(a)+"px,"+(1.25*radius*Math.sin(a))+"px)";
    bit.animate([{transform:"scale(0)",opacity:0},{opacity:1,offset:.26},
      {transform:end+" rotate(120deg) scale(1.25)",opacity:1,offset:.7},
      {transform:end+" rotate(170deg) scale(.2)",opacity:0}],
      {duration:450+i*13,delay:120,easing:"ease-out",fill:"both"}).finished.then(()=>bit.remove(),()=>bit.remove());
  }
}

// Snapshot the old layout once, then run the motion independently of the rules.
export function beforeDraw(meta,state) {
  if (meta.action) { clearTimeout(messageTimer); message.textContent=""; }
  const stock=board.querySelector(".stock-slot");
  if(stock) {
    stock.dataset.count=state.stock.length;
    stock.setAttribute("aria-label",state.stock.length ? "山札をめくる、残り"+state.stock.length+"枚" : "山札を戻す");
  }
  const focus = document.activeElement.dataset.cardId;
  const old = new Map();
  // Loading replaces the constructor’s temporary deal. Never fly from those random positions.
  const moving = meta.action !== "load" && motionOK();
  if (moving) {
    for (const n of cards()) old.set(n.dataset.cardId,{rect:n.getBoundingClientRect(),back:back(n)});
    for (const n of document.querySelectorAll(".drag-proxy:not(.returning) [data-card-id]"))
      old.set(n.dataset.cardId,{rect:n.getBoundingClientRect(),back:false});
  }
  return () => {
    if (focus) board.querySelector('[data-card-id="'+focus+'"]')?.focus({preventScroll:true});
    const turned = meta.action==="move" && [...board.querySelectorAll("[data-art]")].some(n=>old.get(n.dataset.cardId)?.back);
    const scored = meta.target?.type==="foundation" || meta.removed?.length;
    if (scored || meta.revealed || turned || (host==="C" && meta.action==="move")) react(scored?"collect":"move");
    if (!moving) return;
    const deal = meta.action === "new-game" || !old.size;
    const origin = board.querySelector('[data-zone="stock"]')?.getBoundingClientRect() || board.getBoundingClientRect();
    const nodes = cards().map(n => [n,n.getBoundingClientRect()]);
    for (const [n,r] of nodes) {
      const prior = old.get(n.dataset.cardId);
      const zone = n.dataset.zone;
      if (deal && zone !== "tableau") continue;
      if (!prior && !deal && !(meta.action==="stock" && (zone==="waste" || zone==="tableau"))) continue;
      const from = deal ? origin : prior?.rect || origin;
      const dx = from.x-r.x, dy = from.y-r.y;
      const flip = !back(n) && (deal || prior?.back || (!prior && meta.action==="stock"));
      const distance = Math.hypot(dx,dy);
      if (distance<1 && !flip && !deal) continue;
      const order=Number(n.dataset.cardIndex||0);
      const delay = deal ? 18*Number(n.dataset.pile)+28*order :
        (!prior && zone==="tableau" ? 29*Number(n.dataset.pile) : 0);
      const zIndex=(!deal && distance>8) ? 200+order : n.style.zIndex;
      const lift = Math.min(distance*.13,30);
      const point=(t,y,angle,turn)=>"perspective(760px) translate("+dx*t+"px,"+(dy*t-y)+"px) rotate("+angle+"deg) rotateY("+turn+"deg)";
      if(flip)n.classList.add("turn");
      const motion=n.animate([
        {transform:point(1,0,deal?-12:0,flip?-180:0),opacity:deal ? .05 : 1,zIndex},
        {transform:point(.52,lift,-Math.min(5,lift/5),flip?-88:0),opacity:1,zIndex,offset:.45},
        {transform:point(0,0,0,0),opacity:1,zIndex}
      ],{duration:deal?340:flip?285:Math.min(270,135+distance*.36),delay,easing:"cubic-bezier(.3,.55,.28,1)",fill:"backwards"});
      if(flip) motion.finished.then(()=>n.classList.remove("turn"),()=>n.classList.remove("turn"));
    }
    if (scored) {
      const destination = meta.removed?.length ? [...board.querySelectorAll(".completed-slot.is-complete")].at(-1) :
        board.querySelector('[data-zone="foundation"][data-pile="'+meta.target.pile+'"]:not([data-card-id])');
      sparkle(destination);
      $("#score-display").animate([{color:"#ffdb65",scale:1.24},{color:"white",scale:1}],{duration:400});
    }
  };
}

export function celebrate(dialog) {
  react("win");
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
      copy.className = (n.classList.contains("illustrated")?"illustrated ":"")+"drag-proxy__card"+(n.classList.contains("is-red")?" is-red":"");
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
  const wardrobe = document.createElement("dialog");
  wardrobe.id="wardrobe";
  wardrobe.setAttribute("aria-labelledby","wardrobe-title");
  wardrobe.innerHTML='<form method="dialog"><h2 id="wardrobe-title">カードの着せ替え</h2><button class="modal-close" aria-label="着せ替えを閉じる">×</button><div class="sample"><div></div><div></div></div><section></section><button class="button--primary">ゲームに戻る</button></form>';
  document.body.append(wardrobe);
  function refresh() {
    face(wardrobe.querySelector(".sample div"),host+"_K",true);
    board.querySelectorAll("[data-art]").forEach(n=>face(n,n.dataset.art));
  }
  artPicker(wardrobe.querySelector("section"), refresh);
  $("#art-button").onclick=()=>{
    $("#menu-modal").close();
    refresh();
    wardrobe.showModal();
  };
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
