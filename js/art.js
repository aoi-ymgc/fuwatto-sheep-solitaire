import { loadJSON, saveJSON } from "./storage.js";
import { RANKS } from "./cards.js";

// The saved game stores only card identity. Art choices can change during a deal.
const palette = {
  H: ["#bc243a","#ee7869","#ffe4d7","#fff5ef"],
  S: ["#202647","#8d77ba","#e5def9","#f6f4ff"],
  D: ["#bc243a","#da8a32","#ffe3a7","#fffae9"],
  C: ["#102c48","#4b94bc","#cfeaff","#f2faff"],
};
const symbol = {
  H:"M0 9 C-4 5-10 1-10-4A5.4 5.4 0 0 1 0-6A5.4 5.4 0 0 1 10-4C10 1 4 5 0 9Z",
  D:"M0 -11L8 0 0 11-8 0Z",
  S:"M0-11C-3-7-10-3-10 1C-10 7-4 8-1 4Q-1 8-5 10H5Q1 8 1 4C4 8 10 7 10 1C10-3 3-7 0-11Z",
  C:"M-3-1A5.4 5.4 0 1 1 3-1A5.2 5.2 0 1 1 1 5Q1 8 5 10H-5Q-1 8-1 5A5.2 5.2 0 1 1-3-1Z",
};
const backThemes = [
  ["星あかり","#28385d","#516795","#ffdc82","H_6"],
  ["いちご","#a6374b","#db6b6a","#ffdb9a","D_10"],
  ["すみれ","#4d376b","#866aa3","#fdd78c","S_5"],
  ["波しぶき","#1e5679","#539bc1","#fff2ac","C_4"],
];
const saved = loadJSON("fuwatto-art-v2");
export const style = {
  classic: saved?.classic === true,
  back: Number.isInteger(saved?.back) && backThemes[saved.back] ? saved.back : 0,
};
export const pose = id => new URL("../assets/poses/"+id+".webp",import.meta.url).href;
const classic = id => new URL("../assets/card-images/"+id+".webp",import.meta.url).href;
const star = "M0 -11Q1 -1 8 0Q1 1 0 11Q-1 1-8 0Q-1-1 0-11Z";
const asset = body => 'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300">'+body+'</svg>')+'")';
const path = (shape,x,y,scale,color) => '<path d="'+shape+'" transform="translate('+x+' '+y+') scale('+scale+')" fill="'+color+'"/>';
const mirror = part => part+'<g transform="rotate(180 100 150)">'+part+'</g>';
const rim = (inset, width, color, fill="none") =>
  `<rect x="${inset}" y="${inset}" width="${200-2*inset}" height="${300-2*inset}" rx="${Math.max(4,16-inset)}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
function backArt([,base,light,gold]) {
  const band = `<g stroke="${gold}" fill="none" stroke-width="2">
    <path d="M14 42Q41 41 42 14M158 14Q159 41 186 42M14 78Q100 -10 186 78M14 84Q100 -4 186 84"/>
    <path d="M19 97V128M181 97V128"/><circle cx="100" cy="26" r="4"/>
    </g>` + path(star,100,67,1.3,gold) + path(star,72,61,.6,gold) + path(star,128,61,.6,gold) +
    path(symbol.H,28,28,.6,gold)+path(symbol.S,172,28,.6,gold)+path(star,24,76,.54,gold)+path(star,176,76,.54,gold);
  return asset(`<defs><pattern id="p" width="22" height="22" patternUnits="userSpaceOnUse">
    <path d="M0 11L11 0 22 11 11 22Z" fill="${light}"/><circle cx="11" cy="11" r="1.8" fill="${gold}"/></pattern></defs>
    ${rim(1,2,"#44364a","#fffcf2")}${rim(7,1,base,base)}${rim(12,2,gold,"url(#p)")}
    ${mirror(band)}<circle cx="100" cy="150" r="76" fill="${base}" stroke="${gold}" stroke-width="3"/>
    <circle cx="100" cy="150" r="70" stroke-dasharray="2 5" stroke-linecap="round" fill="${light}" stroke="${gold}" stroke-width="2"/>`);
}
const backs = backThemes.map(backArt);
export function setBack() {
  document.documentElement.style.setProperty("--back",
    'url("'+pose(backThemes[style.back][4])+'") center / 62% auto no-repeat,'+backs[style.back]+' center / cover no-repeat');
}

const frames = new Map();
function faceFrame(suit,rank,full) {
  const key = [suit,rank,full].join(".");
  if (frames.has(key)) return frames.get(key);
  const joker = suit === "JOKER";
  const s = joker ? (rank==="1"?"H":"S") : suit;
  const [ink,line,fill,tint] = palette[s];
  const royal = joker || ["J","Q","K","A"].includes(rank);
  const accent = royal ? "#c38c32" : line;
  const ornament = `<g stroke="${accent}" fill="none" stroke-width="1.8">
    <path d="M82 9H174Q174 26 191 26V106 M9 74V116"/>
    <path d="M100 15H163Q168 33 185 35V80"/>
    <circle cx="177" cy="23" r="2" fill="${accent}"/>
    </g>`+path(star,181,17,.66,accent)+path(star,23,82,.82,accent)+path(star,164,72,.54,accent);
  const corner = joker ? `<text fill="${ink}" x="12" y="34" font-size="22" font-family="Georgia,serif" font-weight="bold">JOKER</text>` :
    `<text x="13" y="43" font-family="Arial,sans-serif" font-weight="900" font-size="39" letter-spacing="-2" fill="${ink}">${rank}</text>`+
    path(symbol[s],rank==="10"?71:52,29,1.3,ink);
  const pipRow = (n,y) => Array.from({length:n},(_,i) => path(symbol[s],100+(i-(n-1)/2)*21,y,.78,ink)).join("");
  const pips = royal ? mirror(path(symbol[s],100,53,1.02,ink)+path(star,78,53,.58,accent)+path(star,122,53,.58,accent)) :
    pipRow(Math.ceil(+rank/2),55)+pipRow(Math.floor(+rank/2),245);
  const frame = asset(rim(1.5,3,"#413340","#fffdf6")+rim(6,1.6,accent,tint)+
    `<circle cx="100" cy="150" r="85" fill="${fill}"/>
     <circle cx="100" cy="150" r="81" stroke="#fffef5" stroke-width="2.4" stroke-dasharray="4 5" fill="none"/>
     <ellipse cx="100" cy="219" rx="41" ry="6" opacity=".19" fill="${line}"/>`+
    mirror(ornament)+pips+(full?mirror(corner):""));
  frames.set(key,frame);
  return frame;
}

const valid = new Set([...Object.keys(symbol).flatMap(s=>RANKS.map(r=>s+"_"+r)),"JOKER_1","JOKER_2"]);
export function face(node,id,full=false,original=style.classic) {
  if(!valid.has(id)) return;
  node.dataset.art = id;
  node.classList.toggle("illustrated",!original);
  const [s,r] = id.split("_");
  node.querySelector(".character")?.remove();
  node.style.background = (original ? 'url("'+classic(id)+'")' : faceFrame(s,r,full))+' center / 100% 100% no-repeat';
  if (!original) {
    const illustration = new Image();
    illustration.className = "character";
    illustration.draggable = false;
    illustration.alt = "";
    illustration.src = pose(id);
    node.append(illustration);
  }
}
export function preloadArt(cards) {
  const seen = new Set();
  for(const {suit,rank} of cards){
    const id = suit+"_"+rank;
    if (!valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    const img = new Image();
    img.fetchPriority="low";
    img.src = style.classic ? classic(id) : pose(id);
  }
}
export function artPicker(container,onChange) {
  const fields = document.createElement("div");
  fields.className = "art-picker";
  fields.innerHTML = '<div class="faces" role="group" aria-label="表の絵柄"><button type="button">おはなし柄</button><button type="button">初代柄</button></div>'+
    '<div class="backs" role="group" aria-label="裏の絵柄">'+backThemes.map(([title])=>'<button type="button"><span></span>'+title+'</button>').join("")+'</div>';
  const faces = [...fields.querySelectorAll(".faces button")];
  const options = [...fields.querySelectorAll(".backs button")];
  function update(write=true) {
    faces.forEach((btn,i) => btn.setAttribute("aria-pressed",String(Boolean(i)===style.classic)));
    options.forEach((btn,i) => btn.setAttribute("aria-pressed",String(i===style.back)));
    setBack();
    if (write) {
      saveJSON("fuwatto-art-v2", style);
      onChange();
    }
  }
  options.forEach((btn,i)=>{
    btn.firstChild.style.background='url("'+pose(backThemes[i][4])+'") center/62% auto no-repeat,'+backs[i]+' center/cover';
    btn.onclick=()=>{style.back=i;update();};
  });
  faces.forEach((btn,i)=>btn.onclick=()=>{style.classic=Boolean(i);update();});
  // The gallery and each game can be restored from the browser back-forward cache.
  window.addEventListener("pageshow",event=>{
    if(!event.persisted) return;
    const current=loadJSON("fuwatto-art-v2");
    if(!current || !Number.isInteger(current.back) || !backThemes[current.back]) return;
    style.classic=current.classic===true;
    style.back=current.back;
    update(false);
    onChange();
  });
  container.append(fields);
  update(false);
}
