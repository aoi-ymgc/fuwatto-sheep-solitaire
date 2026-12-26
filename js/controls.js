import { face } from "./art.js";
import { loadJSON, saveJSON } from "./storage.js";
import { feedback, moveStack, dropAt, describeHint, react, motionOK } from "./table.js";
import { sound } from "./sound.js";

const board = document.querySelector("#game-board");
const pileOf = el => el?.closest("[data-zone]:not([data-card-id])");
const movable = el => el.closest("button[data-card-id]:not(:disabled)");
const targetOf = el => ({type:el.dataset.zone, pile:Number(el.dataset.pile)});
const sourceOf = el => {
  const {zone:type, pile, cardIndex} = el.dataset;
  if (type === "waste") return {type};
  return type === "tableau" ? {type,pile:Number(pile),cardIndex:Number(cardIndex)} : targetOf(el);
};
function findPile({type,pile}) {
  return board.querySelector('[data-zone="'+type+'"][data-pile="'+pile+'"]:not([data-card-id])');
}
let selected, drag, ignoreClick, hintTimer;
function clearHint() {
  clearTimeout(hintTimer);
  board.querySelector(".hint-path")?.remove();
  board.querySelectorAll(".is-hinted").forEach(el=>el.classList.remove("is-hinted"));
}
export function clearSelection() {
  selected = null;
  board.querySelectorAll(".is-selected,.is-drop-target,.hover-drop").forEach(el=>{
    el.classList.remove("is-selected","is-drop-target","hover-drop");
    if(el.dataset.pendingDrop) {
      el.removeAttribute("tabindex");
      el.removeAttribute("role");
      el.removeAttribute("aria-label");
      delete el.dataset.pendingDrop;
    }
  });
}
function markTargets(game,card,announce) {
  clearSelection();
  clearHint();
  const source = sourceOf(card);
  const targets = game.getValidTargets(source);
  if (!targets.length) {
    if(announce) {
      sound.invalid();
      feedback("この札は今は動かせないよ");
      if(motionOK()) card.animate([{translate:"0"},{translate:"-3px"},{translate:"3px"},{translate:"0"}],{duration:170});
    }
    return;
  }
  selected = {card,source};
  card.classList.add("is-selected");
  targets.forEach(target=>{
    const el=findPile(target);
    el.classList.add("is-drop-target");
    if(!el.childElementCount) {
      el.tabIndex=0;
      el.dataset.pendingDrop="true";
      el.setAttribute("role","button");
      el.setAttribute("aria-label",({tableau:"列",foundation:"組札",freecell:"空きセル"})[target.type]+(target.pile+1)+"に置く");
    }
  });
  if(announce) feedback("光っている場所をタップしてね");
}
export function hintFor(game) {
  clearSelection();
  clearHint();
  const hint = game.getHint();
  react("hint");
  if(!hint) { feedback("いま動かせる札はありません。"); return; }
  feedback(describeHint(hint));
  const start = hint.type==="stock" ? board.querySelector('[data-zone="stock"]') :
    board.querySelector('[data-card-id="'+hint.cardId+'"]');
  if (!start) return;
  start.classList.add("is-hinted");
  const destination=hint.target && findPile(hint.target);
  if(destination) {
    destination.classList.add("is-hinted");
    const box=board.getBoundingClientRect(), a=start.getBoundingClientRect();
    const b=(destination.lastElementChild||destination).getBoundingClientRect();
    const x=a.x+a.width*.64-box.x, y=a.y+Math.min(19,a.height*.29)-box.y;
    const ex=b.x+b.width*.5-box.x, ey=b.y+Math.min(32,b.height*.5)-box.y;
    const bend=Math.min(65,Math.max(20,Math.abs(ex-x)*.25));
    const path=document.createElementNS("http://www.w3.org/2000/svg","svg");
    path.classList.add("hint-path");
    path.setAttribute("aria-hidden","true");
    path.setAttribute("viewBox","0 0 "+box.width+" "+box.height);
    const d="M "+x+" "+y+" Q "+((x+ex)/2)+" "+((y+ey)/2-bend)+" "+ex+" "+ey;
    path.innerHTML = `<defs><marker id="to-here" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1L11 6 1 11 4 6Z" fill="#ffda4f" stroke="#583720" stroke-width="1.1"/></marker></defs>
      <path d="${d}" stroke="#533927" stroke-width="7" fill="none"/>
      <path class="trail" d="${d}" stroke="#ffdf59" stroke-width="4" stroke-dasharray="8 3" fill="none" marker-end="url(#to-here)"/>
      <circle cx="${x}" cy="${y}" r="5" stroke="#533927" stroke-width="2" fill="#ffda4f"/>`;
    board.append(path);
  }
  hintTimer=setTimeout(clearHint,4200);
}

function peek(active) {
  const r=active.card.getBoundingClientRect();
  const preview=document.createElement("div");
  preview.tabIndex=-1;
  preview.setAttribute("aria-hidden","true");
  preview.className="peek";
  face(preview,active.card.dataset.art,true);
  const width=Math.min(144,innerWidth*.35,innerHeight*.25);
  const left = r.left+r.width/2 < innerWidth/2 ? r.right+12 : r.left-width-12;
  Object.assign(preview.style,{width:width+"px",height:width*1.5+"px",
    left:Math.max(8,Math.min(innerWidth-width-8,left))+"px",
    top:Math.max(8,Math.min(innerHeight-width*1.5-8,r.top-width*.8))+"px"});
  document.body.append(preview);
  active.preview=preview;
}

function cancelDrag() {
  if (!drag) return;
  clearTimeout(drag.hold);
  drag.preview?.remove();
  drag.proxy?.remove();
  drag.card.classList.remove("is-dragging");
  document.body.classList.remove("is-dragging-card");
  drag=null;
  clearSelection();
}
export function clearGestures() {
  clearHint();
  clearSelection();
  cancelDrag();
}
export function bindControls(game,locked,onInput) {
  const key = "fuwatto-placement-"+document.body.classList[1];
  let manual = loadJSON(key,document.body.classList.contains("spider"));
  const toggle = document.querySelector("#placement");
  function sync(){
    toggle.textContent=manual?"選んで置く":"自動で置く";
    toggle.setAttribute("aria-label",toggle.textContent+"。タップで置き方を切り替える");
    document.querySelector("#hint-message").dataset.intro=manual?"札と置き場所を順にタップ。長押しで拡大できるよ。":"タップで自動移動。長押しで拡大して選べるよ。";
    toggle.setAttribute("aria-pressed",String(manual));
  }
  sync();
  toggle.onclick=()=>{
    onInput();
    manual=!manual;
    saveJSON(key,manual);
    clearGestures();
    sync();
    feedback(manual?"動かす札、置きたい場所の順にタップ":"札をタップすると自動で置くよ");
  };
  function commit(source,pile) {
    const moved=game.move(source,targetOf(pile));
    if(moved) document.querySelector("#game-announcement").textContent="札を移動しました";
    return moved;
  }
  board.addEventListener("click",e=>{
    if (locked() || drag || (ignoreClick && e.detail)) return;
    const card=movable(e.target), pile=pileOf(e.target);
    if (!pile || pile.dataset.zone==="stock") {
      clearSelection();
      return;
    }
    onInput();
    clearHint();
    if(selected) {
      const previous=selected;
      const legal=pile.classList.contains("is-drop-target");
      clearSelection();
      feedback("");
      if(legal) { commit(previous.source,pile);return; }
      if(previous.card===card || !card) return;
      markTargets(game,card,true);
      return;
    }
    if(!card) return;
    if(!manual && !e.shiftKey && game.autoPlace(sourceOf(card))) {
      document.querySelector("#game-announcement").textContent="札を移動しました";
      return;
    }
    markTargets(game,card,true);
  });
  board.addEventListener("keydown",e=>{
    if(e.target.dataset.pendingDrop && ["Enter"," "].includes(e.key)) {
      e.preventDefault();e.target.click();
    }
  });
  board.addEventListener("contextmenu",e=>{if(movable(e.target))e.preventDefault();});
  board.addEventListener("pointerdown",e=>{
    ignoreClick=false;
    const card=movable(e.target);
    if(!card || drag || !e.isPrimary || e.button!==0 || locked()) return;
    onInput();
    const source=sourceOf(card);
    drag={source,card,id:e.pointerId,origin:{x:e.clientX,y:e.clientY},proxy:null};
    card.setPointerCapture?.(e.pointerId);
    drag.hold=setTimeout(()=>{
      if(!drag || drag.proxy)return;
      markTargets(game,card,true);
      peek(drag);
    },310);
  });
  board.addEventListener("pointermove",e=>{
    if (!drag || e.pointerId!==drag.id) return;
    if (!drag.proxy) {
      if(Math.hypot(e.clientX-drag.origin.x,e.clientY-drag.origin.y)<(e.pointerType==="touch"?9:5))return;
      clearTimeout(drag.hold);
      drag.preview?.remove();
      if(!game.sourceCards(drag.source)) return;
      markTargets(game,drag.card,false);
      feedback("");
    }
    moveStack(drag,e);
    const target=dropAt(e)?.closest(".is-drop-target");
    if(target!==drag.hover) {
      drag.hover?.classList.remove("hover-drop");
      target?.classList.add("hover-drop");
      drag.hover=target;
    }
    e.preventDefault();
  });
  function end(e){
    if(!drag || drag.id!==e.pointerId)return;
    const active=drag;
    drag=null;
    clearTimeout(active.hold);
    active.preview?.remove();
    if (!active.proxy && !active.preview) return;
    ignoreClick=true;
    // Suppress the compatibility click, including delayed clicks after a touch hold.
    if(!active.proxy) return;
    const target=dropAt(e)?.closest(".is-drop-target");
    active.card.classList.remove("is-dragging");
    document.body.classList.remove("is-dragging-card");
    clearSelection();
    if(target && commit(active.source,target)) {active.proxy.remove();return;}
    feedback("元の場所に戻したよ");
    sound.invalid();
    const proxy=active.proxy;
    if(!motionOK()){proxy.remove();return;}
    const from=proxy.getBoundingClientRect(),to=active.card.getBoundingClientRect();
    proxy.className="returning drag-proxy";
    const snap=proxy.animate([{transform:proxy.style.transform},{transform:"translate("+to.left+"px,"+to.top+"px)"}],
      {duration:Math.min(230,110+Math.hypot(to.x-from.x,to.y-from.y)*.2),easing:"ease-out"});
    snap.finished.finally(()=>proxy.remove());
  }
  board.addEventListener("pointerup",end);
  board.addEventListener("pointercancel",cancelDrag);
  board.addEventListener("lostpointercapture",cancelDrag);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")clearGestures();});
  window.addEventListener("resize",clearGestures);
  window.addEventListener("blur",cancelDrag);
  document.addEventListener("pointerdown",e=>{
    if(!board.contains(e.target) && selected) clearSelection();
  },true);
}
