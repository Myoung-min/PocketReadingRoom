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
  try { localStorage.setItem("pocketRoom:" + key, String(value)); }
  catch { notice.textContent = "브라우저에 읽은 위치를 저장할 수 없습니다."; }
}

function savePosition() {
  if (!current || !sentences.length) return;
  store("at:" + current.key, finished ? "done" : index);
  store("file:" + current.book, current.key);
  store("book", current.book);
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

async function openFile() {
  captureScroll();
  stop();
  resumeAfterSeek = false;
  clearTimeout(scrollTimer);
  const id = ++request;
  current = allBooks.find(item => item.path === files.value);
  sentences = [];
  index = offset = 0;
  article.replaceChildren();
  previous.disabled = next.disabled = toggle.disabled = position.disabled = true;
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
  position.disabled = false;
  toggle.disabled = false;
  if (index) sentences[index].scrollIntoView({block:"center"});
  else window.scrollTo(0,0);
  alignedY = scrollY;
  display();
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

function openWork() {
  fillFiles(works.value, files);
  return openFile();
}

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

async function loadLibrary() {
  previous.disabled = next.disabled = position.disabled = true;
  allBooks = await getShelf();
  const books = [...new Set(allBooks.map(item => item.book))];
  if (!books.length) return;
  document.body.classList.remove("empty");
  for (const list of [works, pickWork]) {
    list.replaceChildren(...books.map(book => new Option(book.replace(/^영문\s+/, ""), book)));
  }
  libraryButton.disabled = false;
  const last = recall("book");
  if (books.includes(last)) works.value = last;
  return openWork();
}
works.onchange = openWork;
files.onchange = openFile;
loadLibrary().catch(() => {
  importStatus.textContent = "책장을 열지 못했습니다. 일반 탭에서 사이트 저장 권한을 확인해 주세요.";
});
