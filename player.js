const synth = window.speechSynthesis;
const segmenter = new Intl.Segmenter("en", {granularity: "sentence"});
let sentences = [];
const works = document.querySelector("#works");
const files = document.querySelector("#files");
const article = document.querySelector("article");
let allBooks = [];
let current;
let finished = false;
let request = 0;
let scrollTimer;
let alignedY = 0;
history.scrollRestoration = "manual";
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const toggle = document.querySelector("#toggle");
const speed = document.querySelector("#speed");
const position = document.querySelector("#position");
const count = document.querySelector("#count");
const notice = document.querySelector("#notice");
const picker = document.querySelector("#voice");
const service = document.querySelector("#service");
let index = 0;
let offset = 0;
let playing = false;
let resumeAfterSeek = false;
let active = null;
let startTimer;
let voice;
let voices = [];
let preference = "";
try { preference = localStorage.getItem("pocketRoom.voice") || ""; } catch {}

function display(follow = false) {
  if (!sentences.length) return;
  clearTimeout(scrollTimer);
  savePosition();
  previous.disabled = index === 0;
  next.disabled = index === sentences.length - 1;
  toggle.setAttribute("aria-pressed", String(playing));
  const label = playing ? "일시정지" : finished ? "다시 듣기" : (index || offset ? "이어 듣기" : "듣기");
  toggle.setAttribute("aria-label", label);
  toggle.querySelector("span").textContent = label;
  position.value = index + 1;
  count.textContent = (index + 1) + " / " + sentences.length;
  article.querySelector(".current")?.classList.remove("current");
  const line = sentences[index];
  line.classList.add("current");
  marksButton.classList.toggle("marked", line.classList.contains("marked"));
  const box = line.getBoundingClientRect();
  if (follow && (box.top < 12 || box.bottom > document.querySelector("footer").getBoundingClientRect().top - 16)) {
    line.scrollIntoView({block: "center"});
    alignedY = scrollY;
  }
}

function stop() {
  clearTimeout(startTimer);
  active = null;
  if (synth) synth.cancel();
  playing = false;
}

function speak() {
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    notice.textContent = "이 브라우저는 웹 낭독을 지원하지 않습니다. 브라우저의 소리 내어 읽기를 사용해 주세요.";
    return;
  }
  const line = sentences[index];
  const text = line.textContent.trim();
  const start = offset;
  const utterance = new SpeechSynthesisUtterance(text.slice(start));
  active = utterance;
  utterance.lang = voice?.lang || "en-US";
  if (voice) utterance.voice = voice;
  utterance.rate = Number(speed.value);
  utterance.onstart = () => {
    if (active === utterance) clearTimeout(startTimer);
  };
  utterance.onboundary = event => {
    if (active === utterance && event.name === "word") offset = start + event.charIndex;
  };
  utterance.onend = () => {
    if (active !== utterance) return;
    clearTimeout(startTimer);
    active = null;
    offset = 0;
    index++;
    if (index === sentences.length) {
      playing = false;
      index--;
      finished = true;
      display();
      notice.textContent = "마지막 문장까지 읽었습니다.";
    } else {
      speak();
    }
  };
  utterance.onerror = event => {
    if (active !== utterance) return;
    stop();
    display();
    if (["language-unavailable", "voice-unavailable"].includes(event?.error)) {
      notice.textContent = "영어 음성을 사용할 수 없습니다. 휴대폰의 텍스트 읽어주기 설정에서 영어 음성 데이터를 확인해 주세요.";
    } else if (!voice || event?.error === "synthesis-unavailable") {
      notice.textContent = "브라우저가 기본 영어 음성을 재생하지 못했습니다. Edge 메뉴의 소리 내어 읽기를 시도해 주세요.";
    } else {
      notice.textContent = "낭독이 중단됐습니다. 다시 시도하거나 다른 목소리를 선택해 주세요.";
    }
  };
  playing = true;
  display(true);
  startTimer = setTimeout(() => utterance.onerror(), 12000);
  try { synth.speak(utterance); } catch { utterance.onerror(); }
}

function online(v) {
  return !v.localService || /Online|온라인/i.test(v.name);
}

function priority(v) {
  if (!online(v)) return 0;
  if (/Brian/i.test(v.name)) return /Multilingual/i.test(v.name) ? 4 : 5;
  if (v.lang === "en-US") return 3;
  return /Natural|자연|Neural/i.test(v.name) ? 2 : 1;
}

function showVoice() {
  picker.value = voice?.name || "";
  picker.disabled = !voice;
  toggle.disabled = !sentences.length;
  if (!voice) {
    service.textContent = "브라우저에 기본 영어 음성으로 읽기를 요청합니다.";
  } else if (online(voice)) {
    service.textContent = "온라인 음성으로 들으면 읽을 문장이 음성 서비스로 전송됩니다.";
  } else {
    service.textContent = "이 기기에서만 읽습니다.";
  }
}

function findVoice() {
  voices = (synth?.getVoices() || [])
    .filter(v => /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => priority(b) - priority(a));
  if (playing && voice && !voices.some(v => v.name === voice.name)) {
    stop();
    display();
    notice.textContent = "사용 중인 음성이 사라졌습니다. 목소리를 확인한 뒤 다시 재생해 주세요.";
  }
  if (!playing) voice = voices.find(v => v.name === preference) || voices[0];
  picker.replaceChildren(...voices.map(v => {
    const name = v.name.replace(/^Microsoft /i, "").split(/ Online| - | 온라인/i)[0];
    const option = new Option(name + " · " + v.lang.split("-").pop() + (online(v) ? " 온라인" : " 기기"), v.name);
    option.title = v.name;
    return option;
  }));
  if (!voice) picker.add(new Option("기본 영어", ""));
  showVoice();
}

picker.onchange = () => {
  const previous = voice;
  const restart = playing;
  if (playing) stop();
  voice = voices.find(v => v.name === picker.value);
  preference = voice.name;
  try { localStorage.setItem("pocketRoom.voice", preference); } catch {}
  notice.textContent = "";
  showVoice();
  if (restart && (online(previous) || !online(voice))) speak();
  else display();
};

function moveTo(target) {
  const restart = playing;
  if (restart) stop();
  notice.textContent = "";
  finished = false;
  index = target;
  offset = 0;
  if (restart) speak();
  else display(true);
}

previous.onclick = () => moveTo(index - 1);
next.onclick = () => moveTo(index + 1);

toggle.onclick = () => {
  captureScroll();
  if (finished) {
    finished = false;
    index = offset = 0;
  }
  notice.textContent = "";
  if (playing) {
    stop();
    display();
  } else {
    if (!voice) findVoice();
    speak();
  }
};
position.oninput = () => {
  if (playing) {
    resumeAfterSeek = true;
    stop();
  }
  moveTo(Number(position.value) - 1);
};
position.onchange = () => {
  if (resumeAfterSeek) {
    resumeAfterSeek = false;
    speak();
  }
};
speed.onchange = () => {
  if (playing) {
    stop();
    speak();
  }
};

synth?.addEventListener("voiceschanged", findVoice);
findVoice();
function recall(key) {
  try { return localStorage.getItem("pocketRoom:" + key); }
  catch { return null; }
}

function store(key, value) {
  try { localStorage.setItem("pocketRoom:" + key, String(value)); return true; }
  catch { notice.textContent = "브라우저에 읽은 위치를 저장할 수 없습니다."; }
}

function savePosition() {
  if (!current || !sentences.length) return;
  store("at:" + current.key, finished ? "done" : index);
  store("file:" + current.book, current.key);
  store("book", current.book);
  notePosition();
}

function captureScroll() {
  clearTimeout(scrollTimer);
  if (playing || !sentences.length || scrollY === alignedY) return;
  alignedY = scrollY;
  const top = scrollY < 5 ? 0 : Math.min(innerHeight * 0.14, 100);
  let start = 0, end = sentences.length - 1;
  while (start < end) {
    const mid = (start + end) >> 1;
    if (sentences[mid].getBoundingClientRect().bottom < top) start = mid + 1;
    else end = mid;
  }
  if (index !== start) {
    finished = false;
    index = start;
    offset = 0;
    display();
  }
}

window.addEventListener("scroll", () => {
  clearTimeout(scrollTimer);
  if (!playing && scrollY !== alignedY) scrollTimer = setTimeout(captureScroll, 220);
}, {passive:true});
window.addEventListener("pagehide", () => {
  captureScroll();
  stop();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) captureScroll();
});
article.onclick = event => {
  if (!event.target.matches("span") || !window.getSelection().isCollapsed) return;
  moveTo(Number(event.target.dataset.n));
};

function renderText(text) {
  const fragment = document.createDocumentFragment();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const p = document.createElement("p");
    for (const part of segmenter.segment(line.trim())) {
      const span = document.createElement("span");
      span.dataset.n = sentences.length;
      span.textContent = part.segment;
      sentences.push(span);
      p.append(span);
    }
    fragment.append(p);
  }
  article.replaceChildren(fragment);
}

function fileLabel(item) {
  const part = item.name.match(/(\d+)-of-(\d+)$/i);
  if (part) return Number(part[1]) + "/" + Number(part[2]);
  const volume = item.name.match(/Vol\.\s*(\d+)/i);
  if (volume) return Number(volume[1]) + "권";
  if (/spin-off/i.test(item.name)) return "외전";
  return (files.selectedIndex + 1) + "/" + files.length;
}

async function openFile(userChoice = true) {
  captureScroll();
  stop();
  resumeAfterSeek = false;
  clearTimeout(scrollTimer);
  const id = ++request;
  current = allBooks.find(item => item.path === files.value);
  sentences = [];
  index = offset = 0;
  article.replaceChildren();
  marksButton.disabled = previous.disabled = next.disabled = toggle.disabled = position.disabled = true;
  const bookName = current.book.replace(/^영문\s+/, "");
  document.querySelector("h1").textContent = bookName;
  document.querySelector("#nowBook").textContent = bookName;
  document.querySelector("#nowPart").textContent = fileLabel(current);
  const fullName = bookName + " · " + current.name;
  document.querySelector("#nowPlaying").textContent = "읽는 중　" + fullName;
  libraryButton.title = fullName;
  libraryButton.setAttribute("aria-label", "작품 선택, 읽는 중 " + fullName);
  document.querySelector(".number").textContent = "파일 " + (files.selectedIndex + 1) + " / " + files.length;
  document.title = "영문 독서실";
  files.title = current.name;
  notice.textContent = "";
  count.textContent = "불러오는 중";
  try {
    const text = await readBook(current);
    if (id !== request) return;
    renderText(text);
    if (!sentences.length) throw Error();
  } catch {
    if (id === request) {
      count.textContent = "";
      notice.textContent = "본문을 읽지 못했습니다. 파일을 확인한 뒤 새로고침해 주세요.";
    }
    return;
  }
  const saved = recall("at:" + current.key);
  finished = saved === "done";
  index = finished ? sentences.length - 1 : Math.min(Number(saved) || 0, sentences.length - 1);
  position.max = sentences.length;
  position.disabled = marksButton.disabled = false;
  paintMarks();
  toggle.disabled = false;
  if (index) sentences[index].scrollIntoView({block:"center"});
  else window.scrollTo(0,0);
  alignedY = scrollY;
  fileOpening = userChoice === false;
  display();
  fileOpening = false;
}

function fillFiles(book, list) {
  const group = allBooks.filter(item => item.book === book);
  const last = recall("file:" + book);
  const selected = group.find(item => item.key === last) ||
    group.find(item => !item.read && recall("at:" + item.key) !== "done") || group[0];
  list.replaceChildren(...group.map(item => {
    const done = item.read || recall("at:" + item.key) === "done";
    return new Option((done ? "✓ " : "") + item.name, item.path);
  }));
  list.value = selected.path;
}

function openWork(userChoice = true) {
  fillFiles(works.value, files);
  return openFile(userChoice);
}


const night = document.querySelector("#night");
function setNight(on) {
  document.documentElement.classList.toggle("night", on);
  night.setAttribute("aria-pressed",String(on));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",on ? "#000000" : "#faf7ef");
}
setNight(recall("night") === "1");
night.onclick = () => {
  const on = !document.documentElement.classList.contains("night");
  setNight(on);
  store("night",on ? "1" : "0");
};

const libraryButton = document.querySelector("#libraryButton");
const libraryDialog = document.querySelector("#libraryDialog");
const pickWork = document.querySelector("#pickWork");
const pickFile = document.querySelector("#pickFile");
libraryButton.onclick = () => {
  pickWork.value = works.value;
  fillFiles(pickWork.value, pickFile);
  pickFile.value = files.value;
  libraryDialog.showModal();
};
pickWork.onchange = () => fillFiles(pickWork.value, pickFile);
document.querySelector("#closeLibrary").onclick = () => libraryDialog.close();
libraryDialog.onclick = event => {
  if (event.target === libraryDialog) libraryDialog.close();
};
document.querySelector("#libraryForm").onsubmit = event => {
  event.preventDefault();
  libraryDialog.close();
  if (pickFile.value === files.value) return;
  works.value = pickWork.value;
  fillFiles(works.value, files);
  files.value = pickFile.value;
  return openFile();
};


const marksButton = document.querySelector("#marksButton");
const marksDialog = document.querySelector("#marks");
const saveMark = document.querySelector("#saveMark");
const marksStatus = document.querySelector("#marksStatus");
const markList = document.querySelector("#markList");
let targetMark;
let marks = JSON.parse(recall("bookmarks") || "[]");

function paintMarks() {
  article.querySelectorAll(".marked").forEach(el => el.classList.remove("marked"));
  for (const mark of marks) {
    if (mark.key === current?.key) sentences[mark.at]?.classList.add("marked");
  }
  marksButton.classList.toggle("marked", !!sentences[index]?.classList.contains("marked"));
}

function updateMarks(nextMarks) {
  if (!store("bookmarks", JSON.stringify(nextMarks))) {
    marksStatus.textContent = "저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.";
    return;
  }
  noteMarks(marks,nextMarks);
  marks = nextMarks;
  paintMarks();
  renderMarks();
}

async function jumpToMark(mark) {
  const item = allBooks.find(book => book.key === mark.key);
  if (!item) {
    marksStatus.textContent = "이 파일이 책장에 없습니다. 같은 파일을 다시 불러와 주세요.";
    return;
  }
  marksDialog.close();
  stop();
  if (current.key !== item.key || !sentences.length) {
    works.value = item.book;
    fillFiles(item.book, files);
    files.value = item.path;
    await openFile();
    if (current.key !== item.key || !sentences.length) return;
  }
  moveTo(Math.min(mark.at, sentences.length - 1));
}

async function fillPreview(mark,text) {
  const item = allBooks.find(b=>b.key === mark.key);
  if (!item) return;
  try {
    let n = 0;
    const body = await readBook(item);
    for (const line of body.split(/\r?\n/)) {
      if (!line.trim()) continue;
      for (const part of segmenter.segment(line.trim())) {
        if (n++ !== mark.at) continue;
        mark.quote = part.segment.trim().slice(0,160);
        text.textContent = mark.quote;
        return;
      }
    }
  } catch { /* 기기에 책이 없어도 북마크는 유지한다. */ }
}

function renderMarks() {
  const saved = marks.some(m => m.key === targetMark.key && m.at === targetMark.at);
  saveMark.disabled = saved;
  saveMark.textContent = saved ? "저장된 문장" : "이 문장 저장";
  marksStatus.textContent = marks.length ? "저장한 문장 " + marks.length + "개" : "아직 저장한 문장이 없습니다.";
  markList.replaceChildren();
  for (const mark of marks) {
    const row = document.createElement("div");
    row.className = "markRow";
    const go = document.createElement("button");
    go.className = "goMark";
    const info = document.createElement("span");
    info.className = "markInfo";
    info.textContent = mark.label + " · " + (mark.at + 1) + "번째 문장";
    const text = document.createElement("span");
    text.className = "markText";
    text.lang = "en";
    text.textContent = mark.quote || "기기에서 문장을 찾는 중…";
    if (!mark.quote) fillPreview(mark,text);
    go.append(info, text);
    go.onclick = () => jumpToMark(mark);
    const remove = document.createElement("button");
    remove.className = "deleteMark";
    remove.textContent = "삭제";
    remove.setAttribute("aria-label", info.textContent + " 북마크 삭제");
    remove.onclick = () => updateMarks(marks.filter(m => m !== mark));
    row.append(go, remove);
    markList.append(row);
  }
}

marksButton.onclick = () => {
  captureScroll();
  targetMark = {
    key:current.key, at:index, quote:sentences[index].textContent.trim().slice(0,160),
    label:document.querySelector("#nowBook").textContent + " " + fileLabel(current)
  };
  document.querySelector("#markPreview").textContent = targetMark.quote;
  renderMarks();
  marksDialog.showModal();
  markList.scrollTop = 0;
};
saveMark.onclick = () => {
  updateMarks([targetMark, ...marks]);
  markList.scrollTop = 0;
};
document.querySelector("#closeMarks").onclick = () => marksDialog.close();
window.addEventListener("storage", event => {
  if (event.key && !event.key.endsWith(":bookmarks")) return;
  marks = JSON.parse(recall("bookmarks") || "[]");
  paintMarks();
  if (marksDialog.open) renderMarks();
});

const syncButton = document.querySelector("#syncButton");
const syncStatus = document.querySelector("#syncStatus");
const pairInput = location.hash.startsWith("#pair=") ? location.hash.slice(6) : "";
if (pairInput) history.replaceState(null, "", location.pathname);
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#pair=")) location.reload();
});
const enc = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
const hash = async bytes => hex(await crypto.subtle.digest("SHA-256", bytes));
const syncFiles = new Map();
let room, syncTimer, pendingSync, syncing = false;
let records = JSON.parse(recall("changes") || "{}");
let version = Number(recall("version")) || 0;
let dirty = !!recall("pending");
let fileOpening = false;
let lastLocal = 0;

function syncLabel(text) {
  syncStatus.textContent = text;
}

async function connect() {
  const link = pairInput || recall("link");
  if (!link) return;
  if (await hash(enc.encode("room:" + link)) !== "7db8e4dab2f5cecd4ab77803d3d3173658698a3fc0d04cebf46de1176e3b2b47") {
    syncLabel("연결 QR을 다시 확인하세요");
    return;
  }
  const [host, secret] = link.split(":");
  const bytes = Uint8Array.from(secret.match(/../g), x => parseInt(x,16));
  const key = await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt","decrypt"]);
  room = {key, url:"https://" + host + "/sync", auth:await hash(bytes)};
  if (pairInput) {
    if (!store("link",link)) throw Error();
    importStatus.textContent = "이 브라우저를 연결했습니다. 같은 소설을 열면 읽던 위치가 이어집니다.";
  }
  syncLabel("연결 중");
}

// 파일명이나 본문 대신 기기끼리 같은 파일을 찾기 위한 식별값만 쓴다.
async function identifyFiles() {
  syncFiles.clear();
  await Promise.all(allBooks.map(async item => {
    const basename = item.key.split("/").pop().normalize("NFC");
    item.syncId = (await hash(enc.encode(basename))).slice(0,24);
    syncFiles.set(item.syncId,item);
  }));
}

function rememberChange(id, value, time = Date.now()) {
  if (!id || (records[id] && records[id][0] >= time)) return;
  records[id] = [time, value];
  dirty = true;
}

function persistChanges() {
  store("changes",JSON.stringify(records));
  store("pending",dirty ? "1" : "");
  store("version",version);
}

function queueSync(immediate = false) {
  persistChanges();
  if (!room) return;
  syncLabel("저장 중");
  if (immediate) return exchange(false);
  if (!syncTimer) syncTimer = setTimeout(() => exchange(false), 4500);
}

function notePosition() {
  if (fileOpening || !current?.syncId) return;
  const id = current.syncId;
  const value = finished ? "done" : index;
  if (records[id]?.[1] === value && records[id][0] === lastLocal) return;
  lastLocal = Math.max(Date.now(), lastLocal + 1, (records[id]?.[0] || 0) + 1);
  rememberChange(id,value,lastLocal);
  queueSync();
}

function markId(mark) {
  const item = allBooks.find(book => book.key === mark.key);
  return item?.syncId ? item.syncId + ":" + mark.at : null;
}

function noteMarks(before, after) {
  const old = new Set(before.map(markId));
  const next = new Set(after.map(markId));
  for (const id of new Set([...old, ...next])) {
    if (id && next.has(id) !== old.has(id)) {
      rememberChange(id,next.has(id) ? 1 : 0,Math.max(Date.now(),(records[id]?.[0] || 0)+1));
    }
  }
  queueSync(true);
}

function seedExisting() {
  for (const file of allBooks) {
    const value = recall("at:" + file.key);
    if (value === null || value === "0" || records[file.syncId]) continue;
    const lastInBook = recall("file:" + file.book) === file.key;
    const latest = lastInBook && recall("book") === file.book;
    rememberChange(file.syncId,value === "done" ? "done" : Number(value),latest ? (pairInput ? 4 : 3) : lastInBook ? 2 : 1);
  }
  for (const mark of marks) {
    const id = markId(mark);
    if (id && !records[id]) rememberChange(id,1,1);
  }
  persistChanges();
}

async function seal(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:"AES-GCM",iv},room.key,enc.encode(text));
  const bytes = new Uint8Array(12+cipher.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(cipher),12);
  let binary = "";
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}

async function unseal(data) {
  const bytes = Uint8Array.from(atob(data), c=>c.charCodeAt(0));
  const clear = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},room.key,bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(clear));
}

function mergeChanges(incoming) {
  dirty = false;
  for (const [id,remote] of Object.entries(incoming)) {
    const local = records[id];
    if (!local || remote[0] >= local[0]) records[id] = remote;
  }
  for (const [id,entry] of Object.entries(records)) {
    if (!incoming[id] || entry[0] > incoming[id][0]) dirty = true;
  }
}

async function applyChanges(follow) {
  const latest = new Map();
  const saved = [];
  for (const [key,[when,value]] of Object.entries(records).sort((a,b)=>b[1][0]-a[1][0])) {
    const [id,at] = key.split(":");
    const item = syncFiles.get(id);
    if (!item) continue;
    if (at !== undefined) {
      if (value) {
        const prior = marks.find(m=>m.key===item.key && m.at===Number(at));
        saved.push(prior || {key:item.key,at:Number(at),label:item.book.replace(/^영문\s+/,"") + " · " + item.name});
      }
    } else {
      store("at:" + item.key,value);
      if (!latest.has(item.book)) latest.set(item.book,{item,when,value});
    }
  }
  for (const old of marks) if (!markId(old)) saved.push(old);
  if (JSON.stringify(marks) !== JSON.stringify(saved)) {
    marks = saved;
    store("bookmarks",JSON.stringify(marks));
    paintMarks();
    if (marksDialog.open) renderMarks();
  }
  for (const [book,{item}] of latest) store("file:" + book,item.key);
  const top = latest.values().next().value;
  if (!top || !current || !follow || playing || marksDialog.open || libraryDialog.open) return;
  const target = top.item;
  store("book",target.book);
  const same = current.key === target.key;
  if (same && (finished ? "done" : index) === top.value) return;
  works.value = target.book;
  fillFiles(target.book, files);
  files.value = target.path;
  await openFile(false);
}

async function exchange(follow = true) {
  clearTimeout(syncTimer);
  syncTimer = null;
  if (!room) return;
  if (syncing) {
    pendingSync = pendingSync || follow;
    return;
  }
  syncing = true;
  const started = lastLocal;
  try {
    for (let attempt=0; attempt<3; attempt++) {
      const snapshot = JSON.stringify(records);
      const data = dirty ? await seal(snapshot) : null;
      const body = JSON.stringify({slot:"main",auth:room.auth,rev:version,data});
      const res = await fetch(room.url,{method:"POST",body,keepalive:body.length<60000,credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      if (!res.ok) throw Error();
      const result = await res.json();
      if (result.saved) dirty = snapshot !== JSON.stringify(records);
      else mergeChanges(result.data ? await unseal(result.data) : {});
      version = result.rev;
      persistChanges();
      if (!dirty) break;
    }
    await applyChanges(follow && started===lastLocal);
    syncLabel(dirty ? "저장 대기" : "동기화 완료");
    if (dirty) queueSync();
  } catch {
    syncLabel("연결 대기 · 다시 시도");
    if (dirty && !document.hidden && navigator.onLine) syncTimer = setTimeout(()=>exchange(true),30000);
  } finally {
    syncing = false;
    if (pendingSync !== undefined) {
      const again = pendingSync;
      pendingSync = undefined;
      exchange(again);
    }
  }
}

async function startSync() {
  try {
    if (!room) await connect();
    await identifyFiles();
    seedExisting();
    await exchange(true);
  } catch { syncLabel("연결 상태 확인"); }
}
syncButton.onclick = () => {
  if (!room) {
    syncLabel("PC의 연결 QR을 열어 주세요");
    return;
  }
  libraryDialog.close();
  exchange(true);
};
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) {
    if (dirty) exchange(false);
  } else exchange(true);
});
window.addEventListener("online",()=>exchange(true));
window.addEventListener("pageshow",event=>{if(event.persisted) exchange(true);});
window.addEventListener("pagehide",()=>{if (dirty) exchange(false)});

async function loadLibrary() {
  previous.disabled = next.disabled = position.disabled = true;
  allBooks = await getShelf();
  const books = [...new Set(allBooks.map(item => item.book))];
  if (!books.length) return startSync();
  document.body.classList.remove("empty");
  for (const list of [works, pickWork]) {
    list.replaceChildren(...books.map(book => new Option(book.replace(/^영문\s+/, ""), book)));
  }
  libraryButton.disabled = false;
  const last = recall("book");
  if (books.includes(last)) works.value = last;
  await openWork(false);
  return startSync();
}
works.onchange = openWork;
files.onchange = openFile;
loadLibrary().catch(() => {
  importStatus.textContent = "책장을 열지 못했습니다. 일반 탭에서 사이트 저장 권한을 확인해 주세요.";
});
