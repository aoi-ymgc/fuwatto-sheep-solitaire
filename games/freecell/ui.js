import { beforeDraw, bindTable, feedback, celebrate } from "../../js/table.js";
import { bindControls, clearGestures, clearSelection, hintFor } from "../../js/controls.js";
import { face, preloadArt } from "../../js/art.js";
import { formatTime } from "./rules.js";
import { FREECELL_DIFFICULTIES, FreeCellSolitaire } from "./freecell.js";
import { FREECELL_GAME_KEY, createAudioToggleSequence, loadJSON, noteFreecellClear, noteFreecellPlay, removeStored, savePosition } from "../../js/storage.js";
import { sound } from "../../js/sound.js";
import { cleanRankingName, createAnonymousRankingName, fetchRankings, getRankingName, saveRankingName, submitRanking } from "../../js/rankings.js";

const $ = (selector) => document.querySelector(selector);
const piles = {
  freecells: [...document.querySelectorAll(".freecell-slot")],
  foundations: [...document.querySelectorAll(".foundation-slot")],
  tableau: [...document.querySelectorAll(".freecell-pile")],
};
const ui = {
  time: $("#time-display"), moves: $("#moves-display"), score: $("#score-display"), difficulty: $("#difficulty-label"), streak: $("#clear-streak-display"), undo: $("#undo-button"), hint: $("#hint-button"), sound: $("#sound-button"), message: $("#hint-message"), announcement: $("#game-announcement"), clear: $("#clear-modal"), confirm: $("#confirm-modal"), menu: $("#menu-modal"), howTo: $("#how-to-modal"), stuck: $("#stuck-modal"), ranking: $("#ranking-modal"), rankingEntry: $("#ranking-entry-modal"), rankingList: $("#ranking-list"), rankingMessage: $("#ranking-message"), rankingName: $("#ranking-name"), rankingEntrySummary: $("#ranking-entry-summary"), rankingSubmitMessage: $("#ranking-submit-message"), rankingSubmit: $("#ranking-submit"), rankingContinue: $("#ranking-continue-button"),
};
const RANKING_GAME = "freecell";
const RANKING_DIFFICULTY = "standard";
const audioToggleSequence = createAudioToggleSequence();
let game;
let state;
let playRecorded = false;
let pendingRanking = null;
let awaitingContinuation = false;
let autoCompleting = false;
let autoCompletionTimer = null;
let autoCompletionRun = 0;

function difficultyLabel(difficulty) {
  return FREECELL_DIFFICULTIES?.[difficulty]?.label || "STANDARD";
}
function resetAudioToggleSequence() { audioToggleSequence.reset(); }
function announce(message) {
  if (/ありません|置けません|戻りました|使い切り/.test(message)) feedback(message);
  else ui.announcement.textContent = message;
}
function saveGame() { savePosition(FREECELL_GAME_KEY, state); }
function tableauTop(pile, index) { return `calc(${index} * var(--card-step))`; }
function tableauHeight(pile) { return `calc(var(--card-h) + ${Math.max(0, pile.length - 1)} * var(--card-step))`; }
function createIndex(card, position) {
  const index = document.createElement("span");
  index.className = `freecell-card-index freecell-card-index--${position}`;
  index.setAttribute("aria-hidden", "true");
  const rank = document.createElement("b"); rank.textContent = card.rank;
  const symbol = document.createElement("i"); symbol.textContent = card.symbol;
  index.append(rank, symbol);
  return index;
}
function createCard(card, source, { top = "0" } = {}) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = `card${card.color === "red" ? " is-red" : ""}`;
  node.dataset.zone = source.type;
  node.dataset.pile = String(source.pile);
  if (source.cardIndex !== undefined) node.dataset.cardIndex = String(source.cardIndex);
  node.dataset.cardId = card.id;
  node.style.top = top;
  node.style.zIndex = String((source.cardIndex ?? 0) + 1);
  face(node,card.suit+"_"+card.rank);
  node.setAttribute("aria-label", card.label);
  node.append(createIndex(card, "top"), createIndex(card, "bottom"));
  return node;
}
function clearPile(node) { node.replaceChildren(); node.classList.remove("is-drop-target"); }
function renderTableau(pile, index) {
  const node = piles.tableau[index];
  clearPile(node);
  node.style.minHeight = pile.length ? tableauHeight(pile) : "";
  const fragment = document.createDocumentFragment();
  pile.forEach((card, cardIndex) => fragment.append(createCard(card, { type: "tableau", pile: index, cardIndex }, { top: tableauTop(pile, cardIndex) })));
  node.append(fragment);
}
function renderSingle(node, card, type, pile) {
  clearPile(node);
  if (card) node.append(createCard(card, { type, pile }));
}
function render(nextState, meta = {}) {
  state = nextState;
  ui.time.textContent = formatTime(state.elapsedTime);
  if (meta.action === "tick") return;
  clearGestures();
  const finishDraw = beforeDraw(meta,state);
  ui.moves.textContent = String(state.moves);
  ui.score.textContent = String(state.score);
  ui.streak.hidden = !state.clearStreak;
  ui.streak.textContent = `${state.clearStreak}連続クリア中`;
  ui.difficulty.textContent = difficultyLabel(state.difficulty);
  ui.undo.disabled = !state.history?.length || state.gameStatus === "completed";
  state.freeCells.forEach((card, index) => renderSingle(piles.freecells[index], card, "freecell", index));
  state.foundations.forEach((pile, index) => renderSingle(piles.foundations[index], pile.at(-1), "foundation", index));
  state.tableau.forEach(renderTableau);
  if (meta.stuck && !ui.stuck.open) ui.stuck.showModal();
  if ((meta.autoCompleteReady || game?.isAutoCompleteReady?.()) && !autoCompleting && state.gameStatus === "playing") startAutoCompletion();
  finishDraw();
}
function playForAction({ action, state: actionState, target }) {
  if (action !== "load" && action !== "tick" && action !== "new-game" && actionState?.playRecorded && !playRecorded) { noteFreecellPlay(); playRecorded = true; }
  if (action === "move") sound[target?.type === "foundation" ? "foundation" : "card"]();
  else if (action === "new-game") sound.click();
  if (action !== "tick" && action !== "new-game" && actionState?.gameStatus !== "completed") saveGame();
}
function showHint() {
  if (autoCompleting) return;
  resetAudioToggleSequence();
  hintFor(game);
}
function complete(result) {
  stopAutoCompletion();
  sound.clear();
  const records = noteFreecellClear(result);
  $("#clear-time").textContent = formatTime(result.elapsedTime);
  $("#clear-moves").textContent = result.moves;
  $("#clear-score").textContent = result.score;
  $("#record-message").textContent = records.bestTime === result.elapsedTime || records.fewestMoves === result.moves || records.highScore === result.score ? "NEW RECORD!" : "また遊んでね。";
  removeStored(FREECELL_GAME_KEY);
  pendingRanking = { game: RANKING_GAME, difficulty: RANKING_DIFFICULTY, score: result.score, elapsedTime: result.elapsedTime, moves: result.moves };
  awaitingContinuation = true;
  ui.rankingContinue.hidden = true;
  ui.clear.showModal();
  celebrate(ui.clear);
}
function fillRankingRows(entries) {
  ui.rankingList.replaceChildren();
  if (!entries.length) { const row = document.createElement("tr"); const cell = document.createElement("td"); cell.colSpan = 5; cell.className = "ranking-empty"; cell.textContent = "まだ登録された記録はありません。"; row.append(cell); ui.rankingList.append(row); return; }
  entries.forEach((entry, index) => { const row = document.createElement("tr"); [entry.rank || index + 1, entry.name, entry.score, formatTime(entry.elapsedTime), entry.moves].forEach((value) => { const cell = document.createElement("td"); cell.textContent = String(value); row.append(cell); }); ui.rankingList.append(row); });
}
async function loadRankings() {
  ui.rankingMessage.textContent = "読み込み中…";
  ui.rankingList.replaceChildren();
  try { const entries = await fetchRankings(RANKING_GAME, RANKING_DIFFICULTY); fillRankingRows(entries); ui.rankingMessage.textContent = entries.length ? `上位${entries.length}件を表示しています。` : ""; }
  catch (error) { ui.rankingMessage.textContent = error.message || "ランキングを読み込めませんでした。"; }
}
function openRankingEntry() {
  if (!pendingRanking) return;
  if (ui.clear.open) { ui.clear.returnValue = ""; ui.clear.close(); }
  const savedName = cleanRankingName(getRankingName());
  ui.rankingName.value = savedName || createAnonymousRankingName();
  ui.rankingName.dataset.autoName = String(!savedName);
  ui.rankingEntrySummary.textContent = `${pendingRanking.score}点 · ${formatTime(pendingRanking.elapsedTime)} · ${pendingRanking.moves}手`;
  ui.rankingSubmitMessage.textContent = "";
  ui.rankingEntry.showModal();
  window.setTimeout(() => ui.rankingName.focus(), 0);
}
async function submitPendingRanking(event) {
  event.preventDefault();
  if (!pendingRanking) return;
  const enteredName = cleanRankingName(ui.rankingName.value);
  const isAutoName = !enteredName || ui.rankingName.dataset.autoName === "true";
  const name = enteredName || createAnonymousRankingName();
  ui.rankingSubmit.disabled = true;
  ui.rankingSubmitMessage.textContent = "登録中…";
  try {
    await submitRanking({ ...pendingRanking, name });
    saveRankingName(isAutoName ? "" : name);
    pendingRanking = null;
    ui.rankingEntry.close();
    ui.rankingContinue.hidden = !awaitingContinuation;
    ui.ranking.showModal();
    loadRankings();
    announce("ランキングに登録しました");
  } catch (error) { ui.rankingSubmitMessage.textContent = error.message || "ランキングを登録できませんでした。"; }
  finally { ui.rankingSubmit.disabled = false; }
}
function startNewGame({ continueStreak = false } = {}) {
  stopAutoCompletion();
  playRecorded = false;
  clearSelection();
  ui.message.textContent = "";
  if (!continueStreak) { awaitingContinuation = false; pendingRanking = null; ui.rankingContinue.hidden = true; }
  const clearStreak = continueStreak ? (state.clearStreak || 0) + 1 : audioToggleSequence.consumeNewGame();
  game.newGame({ clearStreak });
  saveGame();
}
function startAutoCompletion() {
  stopAutoCompletion();
  autoCompleting = true;
  const run = autoCompletionRun;
  ui.message.textContent = "クリアまでカードを自動で揃えます。";
  const step = () => {
    if (!autoCompleting || run !== autoCompletionRun || !game.autoCompleteStep()) { stopAutoCompletion(); return; }
    autoCompletionTimer = window.setTimeout(step, 115);
  };
  autoCompletionTimer = window.setTimeout(step, 180);
}
function stopAutoCompletion() {
  autoCompleting = false;
  autoCompletionRun += 1;
  if (autoCompletionTimer !== null) window.clearTimeout(autoCompletionTimer);
  autoCompletionTimer = null;
}
function continueAfterClear() {
  if (!awaitingContinuation) return;
  awaitingContinuation = false;
  pendingRanking = null;
  ui.rankingContinue.hidden = true;
  if (ui.ranking.open) ui.ranking.close();
  startNewGame({ continueStreak: true });
}
function restoreClearChoices() { if (awaitingContinuation && pendingRanking && !ui.clear.open) { ui.clear.returnValue = ""; ui.clear.showModal(); } }
function wireUI() {
  ui.undo.addEventListener("click", () => { resetAudioToggleSequence(); stopAutoCompletion(); clearSelection(); if (game.undo()) { sound.click(); saveGame(); } });
  ui.hint.addEventListener("click", showHint);
  $("#new-game-button").addEventListener("click", () => { if (state.moves || state.gameStatus === "playing") ui.confirm.showModal(); else startNewGame(); });
  ui.confirm.addEventListener("close", () => { if (ui.confirm.returnValue === "confirm") startNewGame(); });
  $("#menu-button").addEventListener("click", () => ui.menu.showModal());
  $("#how-to-button").addEventListener("click", () => { resetAudioToggleSequence(); ui.menu.close(); ui.howTo.showModal(); });
  $("#ranking-button").addEventListener("click", () => { resetAudioToggleSequence(); ui.menu.close(); ui.rankingContinue.hidden = true; ui.ranking.showModal(); loadRankings(); });
  $("#submit-ranking-button").addEventListener("click", () => { resetAudioToggleSequence(); openRankingEntry(); });
  $("#ranking-entry-form").addEventListener("submit", submitPendingRanking);
  ui.rankingName.addEventListener("input", () => { ui.rankingName.dataset.autoName = "false"; });
  $("#ranking-entry-cancel").addEventListener("click", () => ui.rankingEntry.close());
  $("#ranking-entry-close").addEventListener("click", () => ui.rankingEntry.close());
  ui.rankingEntry.addEventListener("close", restoreClearChoices);
  ui.rankingContinue.addEventListener("click", continueAfterClear);
  $("#menu-new-game").addEventListener("click", () => { ui.menu.close(); ui.confirm.showModal(); });
  ui.clear.addEventListener("close", () => { if (ui.clear.returnValue === "new-game") continueAfterClear(); });
  $("#stuck-undo").addEventListener("click", () => { resetAudioToggleSequence(); ui.stuck.close(); game.undo(); });
  ui.stuck.addEventListener("close", () => { if (ui.stuck.returnValue === "new-game") startNewGame(); });
}

game = new FreeCellSolitaire({ onChange: render, onComplete: complete, onAction: playForAction });
const saved = loadJSON(FREECELL_GAME_KEY, null);
if (saved && saved.gameStatus !== "completed" && game.loadState(saved)) playRecorded = Boolean(saved.playRecorded);

wireUI();
bindTable({
  soundToggle: () => audioToggleSequence.recordToggle(),
  save: () => { if (state.gameStatus === "playing") saveGame(); },
  intro: "長押しで拡大。置き場所も選べるよ。"
});
bindControls(game, () => autoCompleting, resetAudioToggleSequence);
const preload = () => preloadArt([...state.freeCells.filter(Boolean), ...state.tableau.flat(), ...state.foundations.flat()]);
if ("requestIdleCallback" in window) window.requestIdleCallback(preload, { timeout: 1800 });
else window.setTimeout(preload, 400);
