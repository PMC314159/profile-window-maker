import { sections, pictureHint, defaultTheme, themeColor, accountTitle, profileMarkup, connectProfile, exportProfile } from "./site.js?v=2";

const $ = (id) => document.getElementById(id);
const draft = { account: "", theme: defaultTheme, target: "profile", cover: "", text: {}, pictures: [] };
const fontPath = "./assets/pixelify-sans.woff2";
const legalPath = "./assets/OFL-Pixelify-Sans.txt";
const naruSDK = import("https://sdk.naru.pub/sdk/1.2.0/handoff.js").catch(() => null);
const acceptedImages = /^image\/(jpeg|png|webp|gif)$/;
let db;
let revision = 0;
let activePage = "home";
let exportCSS;
let preparingImages = false;

function notice(message, url) {
  const element = $("notice");
  element.hidden = !message;
  element.textContent = message;
  if (url) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "게시된 페이지 열기";
    element.append(" ", link);
  }
}

function transaction(mode, run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", mode);
    const request = run(tx.objectStore("drafts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

async function restoreDraft() {
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("profile-window-maker", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("drafts");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const saved = await transaction("readonly", (store) => store.get("current"));
    if (saved) {
      const { title, account = title === "성향글" ? "" : (title || ""), ...fields } = saved;
      Object.assign(draft, fields, { account });
    }
    $("save-status").textContent = saved ? "이 브라우저에 저장됨" : "자동 저장";
  } catch {
    $("save-status").textContent = "자동 저장을 사용할 수 없어요";
  }
}

async function saveDraft() {
  const currentRevision = ++revision;
  if (!db) return;
  try {
    await transaction("readwrite", (store) => store.put(draft, "current"));
    if (revision === currentRevision) $("save-status").textContent = "이 브라우저에 저장됨";
  } catch {
    if (revision === currentRevision) $("save-status").textContent = "자동 저장 실패";
  }
}

function drawPreview() {
  const preview = $("preview");
  preview.innerHTML = profileMarkup(draft, true);
  connectProfile(preview, activePage, (page) => { activePage = page; });
}

function update(page = activePage) {
  activePage = page;
  drawPreview();
  void saveDraft();
}

function dataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function readImage(file) {
  if (!acceptedImages.test(file.type)) throw new Error("JPG, PNG, WebP, GIF 이미지를 골라 주세요.");
  if (file.size > 20_000_000) throw new Error("20MB 이하의 이미지를 골라 주세요.");
  const objectURL = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectURL;
    await image.decode();
    if (file.type === "image/gif") return await dataURL(file);
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const resized = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", .9));
    return await dataURL(resized || file);
  } finally {
    URL.revokeObjectURL(objectURL);
  }
}

function drawPictureSettings() {
  $("picture-settings").replaceChildren(...draft.pictures.map((picture, index) => {
    const row = document.createElement("div");
    row.className = "picture-setting";
    const thumb = new Image();
    thumb.src = picture.src;
    thumb.alt = "";
    const credit = document.createElement("input");
    credit.placeholder = "커미션주";
    credit.setAttribute("aria-label", `일러스트 ${index + 1} 커미션주`);
    credit.maxLength = 160;
    credit.value = picture.credit;
    credit.addEventListener("input", () => {
      picture.credit = credit.value;
      update("pictures");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-control";
    remove.textContent = "삭제";
    remove.setAttribute("aria-label", `일러스트 ${index + 1} 삭제`);
    remove.addEventListener("click", () => {
      draft.pictures.splice(draft.pictures.indexOf(picture), 1);
      drawPictureSettings();
      $("picture-input").focus();
      update("pictures");
    });
    row.append(thumb, credit, remove);
    return row;
  }));
}

function buildSections() {
  for (const { id, name, hint } of sections) {
    const section = document.createElement("details");
    section.open = id === "home";
    section.innerHTML = `<summary lang="en">${name}</summary><div class="section-body"></div>`;
    const body = section.lastElementChild;
    if (id === "home") {
      body.innerHTML = `<div class="cover-controls">
        <span>메인 일러스트</span>
        <div><label class="control file-control" for="cover-input">이미지 선택</label>
          <input id="cover-input" type="file" class="visually-hidden" accept="image/jpeg,image/png,image/webp,image/gif">
          <button type="button" id="remove-cover" class="text-control">제거</button></div>
      </div>`;
    } else if (id === "pictures") {
      body.innerHTML = `<p class="help">${pictureHint}</p>
        <div class="upload-row"><label class="control file-control" for="picture-input">일러스트 추가</label><input id="picture-input" class="visually-hidden" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif"></div>
        <div id="picture-settings" class="picture-settings"></div>`;
    } else {
      const input = document.createElement("textarea");
      input.setAttribute("aria-label", `${name} 본문`);
      input.placeholder = hint;
      input.maxLength = 20000;
      input.value = draft.text[id] || "";
      input.addEventListener("input", () => {
        draft.text[id] = input.value;
        update(id);
      });
      body.append(input);
    }
    section.addEventListener("toggle", () => {
      if (section.open && activePage !== id) {
        activePage = id;
        drawPreview();
      }
    });
    $("sections").append(section);
  }
  drawPictureSettings();
}

async function importImages(input, isCover) {
  const files = Array.from(input.files);
  input.value = "";
  if (!files.length) return;
  preparingImages = true;
  $("cover-input").disabled = true;
  $("picture-input").disabled = true;
  notice("이미지를 읽고 있어요.");
  const failures = [];
  try {
    for (const file of files) {
      try {
        const src = await readImage(file);
        if (isCover) draft.cover = src;
        else draft.pictures.push({ src, credit: "" });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : "이미지를 읽지 못했어요.");
      }
    }
    $("remove-cover").hidden = !draft.cover;
    drawPictureSettings();
    update(isCover ? "home" : "pictures");
    notice(failures.length ? `${failures.length}개 이미지를 추가하지 못했어요. ${failures[0]}` : "");
  } finally {
    preparingImages = false;
    $("cover-input").disabled = false;
    $("picture-input").disabled = false;
  }
}

async function readAsset(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response;
}

async function loadExportCSS() {
  const [css, font, legal] = await Promise.all([
    readAsset("./site.css?v=2").then((response) => response.text()),
    readAsset(fontPath).then((response) => response.blob()).then(dataURL),
    readAsset(legalPath).then((response) => response.text()),
  ]);
  return `/*\n${legal}\n*/\n${css.replace(fontPath, font)}`;
}

function outputHTML() {
  if (preparingImages) throw new Error("이미지를 다 읽은 뒤 다시 눌러 주세요.");
  return exportProfile(draft, exportCSS);
}

function downloadPage() {
  try {
    const url = URL.createObjectURL(new Blob([outputHTML()], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.download = "index.html";
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice("완성 페이지를 index.html로 저장했어요.");
  } catch (error) {
    notice(error.message);
  }
}

function connectPublish(sdk) {
  const button = $("publish");
  button.disabled = false;
  button.addEventListener("click", async () => {
    if (!sdk) {
      notice("나루에 연결하지 못했어요. 새로고침하거나 HTML을 저장해 나루에 올려 주세요.");
      return;
    }
    const folder = $("target");
    const target = draft.target.trim();
    if (!/^(?:[a-zA-Z0-9][a-zA-Z0-9_-]{0,39})?$/.test(target)) {
      folder.closest("details").open = true;
      folder.focus();
      notice("폴더 이름은 영문·숫자로 시작하고, 영문·숫자·하이픈·밑줄만 써 주세요.");
      return;
    }
    button.disabled = true;
    try {
      const html = outputHTML();
      if (new Blob([html]).size > 10_000_000) throw new Error("나루에 보낼 페이지가 10MB를 넘어요. 이미지 수나 용량을 줄여 주세요.");
      notice("나루 창에서 로그인하고, 적용할 내용을 확인해 주세요.");
      const result = await sdk.propose({
        maker: "profile-window-maker",
        title: accountTitle(draft) || "Home",
        ...(target ? { target: `${target}/` } : {}),
        files: [{ path: "index.html", data: html }],
      });
      if (result.applied) notice("나루에 게시했어요.", result.url);
      else notice("게시를 취소했어요.");
    } catch (error) {
      notice(error.message || "나루에 연결하지 못했어요.");
    } finally {
      button.disabled = false;
    }
  });
}

const exportLoading = loadExportCSS().catch(() => null);
await restoreDraft();
buildSections();
$("account-name").value = draft.account;
$("theme-color").value = themeColor(draft.theme);
document.documentElement.style.setProperty("--accent", $("theme-color").value);
$("target").value = draft.target;
$("remove-cover").hidden = !draft.cover;
$("account-name").addEventListener("input", (event) => { draft.account = event.target.value; update(); });
$("theme-color").addEventListener("input", (event) => {
  draft.theme = themeColor(event.target.value);
  document.documentElement.style.setProperty("--accent", draft.theme);
  void saveDraft();
});
$("target").addEventListener("input", (event) => { draft.target = event.target.value; void saveDraft(); });
$("cover-input").addEventListener("change", (event) => { void importImages(event.target, true); });
$("picture-input").addEventListener("change", (event) => { void importImages(event.target, false); });
$("remove-cover").addEventListener("click", () => {
  draft.cover = "";
  $("remove-cover").hidden = true;
  $("cover-input").focus();
  update("home");
});
$("editor-fields").disabled = false;
$("preview").removeAttribute("aria-busy");
drawPreview();

exportCSS = await exportLoading;
if (exportCSS) {
  $("download").disabled = false;
  $("download").addEventListener("click", downloadPage);
  connectPublish(await naruSDK);
} else {
  notice("내보내기에 필요한 파일을 불러오지 못했어요. 새로고침해 주세요.");
}
