const importStatus = document.querySelector("#importStatus");
const imports = document.querySelector("#imports");
const folder = document.querySelector("#folder");
const importDialog = document.querySelector("#importDialog");
const chooseFolder = document.querySelector("#chooseFolder");
const add = document.querySelector("#add");
const choose = document.querySelector("#choose");
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open("PocketReadingRoom", 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore("shelf", {keyPath:"key"});
    req.result.createObjectStore("texts");
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function getData(store, key) {
  const database = await db;
  return new Promise((resolve, reject) => {
    const table = database.transaction(store).objectStore(store);
    const req = key === undefined ? table.getAll() : table.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getShelf() {
  const list = await getData("shelf");
  const order = new Intl.Collator("ko", {numeric:true});
  return list.sort((a,b) => order.compare(a.key,b.key));
}

async function readBook(item) {
  const raw = await getData("texts",item.key);
  if (/\.txt$/i.test(item.key)) return raw;
  const template = document.createElement("template");
  template.innerHTML = raw;
  const content = template.content;
  content.querySelectorAll("script,style,title,noscript,template").forEach(el => el.remove());
  content.querySelectorAll("p,br,div,li,hr,section,h1,h2,h3,pre").forEach(el => {
    el.before("\n");
    el.after("\n");
  });
  return content.textContent.trim();
}

function metadata(path) {
  const dirs = path.replaceAll("\\","/").split("/").filter(Boolean);
  const filename = dirs.pop();
  if (!/\.(txt|html?)$/i.test(filename) || filename.startsWith(".") || dirs.includes("__MACOSX")) return;
  const folders = dirs.filter(dir => dir !== "읽음");
  const book = folders[0] || "개별 파일";
  const key = [...folders,filename].join("/");
  return {key,book,name:filename.replace(/\.[^.]+$/, ""),path:key,read:dirs.includes("읽음")};
}

async function saveBatch(batch) {
  const database = await db;
  await new Promise((resolve, reject) => {
    const tx = database.transaction(["shelf","texts"],"readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    for (const [item, text] of batch) {
      tx.objectStore("shelf").put(item);
      tx.objectStore("texts").put(text,item.key);
    }
  });
}

// 압축 파일 전체를 메모리에 풀지 않고 작은 묶음으로 저장한다.
async function* extract(file) {
  let batch = [];
  const zip = new fflate.Unzip(entry => {
    const item = metadata(entry.name);
    if (!item) return;
    const decoder = new TextDecoder();
    let text = "";
    entry.ondata = (error, bytes, last) => {
      if (error) throw error;
      text += decoder.decode(bytes,{stream:!last});
      if (last && text.trim()) batch.push([item,text]);
    };
    entry.start();
  });
  zip.register(fflate.UnzipInflate);
  const step = 256 * 1024;
  for (let pos = 0; pos < file.size; pos += step) {
    const bytes = new Uint8Array(await file.slice(pos,pos + step).arrayBuffer());
    zip.push(bytes,pos + step >= file.size);
    if (batch.length) {
      yield batch;
      batch = [];
    }
  }
}

async function importFiles(selection, fromFolder = false) {
  stop();
  display();
  add.disabled = choose.disabled = true;
  importStatus.textContent = "책장을 준비하고 있습니다.";
  let total = 0;
  try {
    // 작품 하나만 고른 경우에는 작품 폴더 이름을 남긴다.
    const stripRoot = fromFolder && selection.some(file =>
      /^[^/]+\/(?!읽음\/)[^/]+\//.test(file.webkitRelativePath) || file.webkitRelativePath.startsWith("영문/"));
    for (const file of selection) {
      if (!fromFolder && /\.zip$/i.test(file.name)) {
        for await (const batch of extract(file)) {
          await saveBatch(batch);
          total += batch.length;
          importStatus.textContent = total + "개 파일을 저장했습니다. 잠시만 기다려 주세요.";
        }
      } else {
        let path = fromFolder ? file.webkitRelativePath : file.name;
        if (stripRoot) path = path.replace(/^[^/]+\//, "");
        if (fromFolder && path.startsWith("reader/")) continue;
        const item = metadata(path);
        if (!item) continue;
        const text = await file.text();
        if (!text.trim()) continue;
        await saveBatch([[item,text]]);
        total++;
        if (total % 10 === 0) importStatus.textContent = total + "개 파일을 저장했습니다.";
      }
    }
    if (total) await loadLibrary();
    importStatus.textContent = total ? total + "개 파일을 불러왔습니다." :
      (fromFolder ? "선택한 폴더에서 읽을 수 있는 HTML 또는 TXT 파일을 찾지 못했습니다." :
        "HTML, TXT 또는 이 파일들이 든 ZIP을 선택해 주세요.");
    if (total) navigator.storage?.persist?.().catch(() => {});
  } catch {
    importStatus.textContent = "불러오기를 멈췄습니다. 저장 공간과 압축 파일을 확인한 뒤 다시 선택해 주세요.";
  } finally {
    add.disabled = choose.disabled = false;
  }
}

if (!("webkitdirectory" in folder)) {
  chooseFolder.hidden = true;
  document.querySelector("#folderHelp").textContent = "이 브라우저는 폴더 선택을 지원하지 않습니다. ZIP 파일이나 HTML, TXT 파일을 선택하세요.";
}
add.onclick = choose.onclick = () => importDialog.showModal();
document.querySelector("#moreBooks").onclick = () => {
  libraryDialog.close();
  if (!add.disabled) importDialog.showModal();
};
document.querySelector("#cancelImport").onclick = () => importDialog.close();
for (const [button,input] of [[chooseFolder,folder],[document.querySelector("#chooseFiles"),imports]]) {
  button.onclick = () => {
    importDialog.close();
    input.click();
  };
  input.onchange = async () => {
    if (input.files.length) await importFiles([...input.files], input === folder);
    input.value = "";
  };
}

const offline = document.querySelector("#offline");
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { offline.textContent = "✓ 오프라인 읽기 준비 완료"; })
    .catch(() => { offline.textContent = "오프라인 준비에 실패했습니다. 인터넷 연결 후 다시 열어 주세요."; });
}
