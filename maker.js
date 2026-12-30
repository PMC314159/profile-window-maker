import { defaultSections, defaultCoverPosition, sectionName, pictureHint, defaultTheme, themeColor, accountTitle, profileMarkup, connectProfile, exportProfile } from "./site.js?v=6";

const $ = (id) => document.getElementById(id);
const starterList = [
  "MCU**토니 스타크**",
  "괴담에 떨어져도 출근을 해야 하는구나**브라운**",
  "닌자고**콜**",
  "순정철학논고**프로이트**",
  "오사카 환상선**백산**",
  "원피스**샹크스**",
  "은혼**오키타 소고**",
  "전지적 독자 시점**한수영**",
  "주술회전**고죠 사토루**",
  "포켓몬스터 스칼렛 · 바이올렛**시유**",
  "하이큐!!**코즈메 켄마**",
  "해리 포터**톰 마볼로 리들**",
  "화산귀환**당보**",
].join("\n");
const draft = {
  account: "", theme: defaultTheme, publishFolder: "", cover: "", text: { list: starterList }, pictures: [],
  sections: defaultSections.map((section) => ({ ...section })), coverPosition: { ...defaultCoverPosition }, menuLayout: "side",
};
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
      const {
        title, account = title === "성향글" ? "" : (title || ""), text,
        target: previousFolder, publishFolder = previousFolder === "profile" ? "" : (previousFolder || ""),
        ...fields
      } = saved;
      Object.assign(draft, fields, { account, publishFolder, text: { ...draft.text, ...text } });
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
  const list = $("picture-settings");
  if (!list) return;
  list.replaceChildren(...draft.pictures.map((picture, index) => {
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

function buildSections(openIds = new Set(["home"])) {
  const container = $("sections");
  container.replaceChildren();
  for (const category of draft.sections) {
    const { id, hint } = category;
    const section = document.createElement("details");
    section.dataset.page = id;
    section.open = openIds.has(id);
    section.innerHTML = `<summary></summary><div class="section-body"><div class="category-heading">
      <input type="text" aria-label="카테고리 제목" maxlength="60">
      <button type="button" class="text-control remove-section">카테고리 삭제</button>
    </div></div>`;
    const summary = section.firstElementChild;
    const body = section.lastElementChild;
    const heading = body.querySelector("input");
    const remove = body.querySelector(".remove-section");
    summary.textContent = sectionName(category);
    heading.value = category.name;
    heading.addEventListener("input", () => {
      category.name = heading.value;
      summary.textContent = sectionName(category);
      body.querySelector("textarea")?.setAttribute("aria-label", `${sectionName(category)} 본문`);
      update(id);
    });
    remove.addEventListener("click", () => {
      if (preparingImages) return;
      if (draft.text[id]?.trim() && !confirm(`‘${sectionName(category)}’ 카테고리와 본문을 삭제할까요?`)) return;
      const opened = openSections();
      draft.sections.splice(draft.sections.indexOf(category), 1);
      delete draft.text[id];
      buildSections(opened);
      $("add-section").focus();
      update();
    });
    if (id === "pictures") {
      body.insertAdjacentHTML("beforeend", `<p class="help">${pictureHint}</p>
        <div class="upload-row"><label class="control file-control" for="picture-input">일러스트 추가</label><input id="picture-input" class="visually-hidden" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif"></div>
        <div id="picture-settings" class="picture-settings"></div>`);
    } else if (id !== "home") {
      const input = document.createElement("textarea");
      input.setAttribute("aria-label", `${sectionName(category)} 본문`);
      input.placeholder = hint || "여기에 내용을 적어주세요.";
      input.maxLength = 20000;
      input.value = draft.text[id] || "";
      input.addEventListener("input", () => {
        draft.text[id] = input.value;
        update(id);
      });
      if (id === "list") {
        const guide = document.createElement("p");
        guide.id = "list-format-help";
        guide.className = "help";
        guide.textContent = "한 줄에 작품명**인물명** 형식으로 적으면 작품명과 인물명이 두 줄로 표시돼요.";
        input.setAttribute("aria-describedby", guide.id);
        body.append(guide);
      }
      body.append(input);
    }
    summary.addEventListener("click", () => {
      if (!section.open && activePage !== id) {
        activePage = id;
        drawPreview();
      }
    });
    container.append(section);
  }
  const options = [new Option("글", "text")];
  for (const [id, label] of [["home", "메인 일러스트"], ["pictures", "사진 갤러리"]]) {
    if (!draft.sections.some((section) => section.id === id)) options.push(new Option(label, id));
  }
  $("section-type").replaceChildren(...options);
  $("section-type").hidden = options.length === 1;
  drawPictureSettings();
  $("picture-input")?.addEventListener("change", (event) => { void importImages(event.target, false); });
}

function openSections() {
  return new Set([...$("sections").querySelectorAll("details[open]")].map((section) => section.dataset.page));
}

function showCoverControls() {
  $("cover-position").hidden = !draft.cover;
  $("remove-cover").hidden = !draft.cover;
  for (const key of ["x", "y", "zoom"]) $(`cover-${key}`).value = draft.coverPosition[key];
}

function paintCoverPosition(image) {
  const { x, y, zoom } = draft.coverPosition;
  image.style.setProperty("--cover-x", `${x}%`);
  image.style.setProperty("--cover-y", `${y}%`);
  image.style.setProperty("--cover-scale", zoom / 100);
}

function connectImageEditor() {
  $("cover-input").addEventListener("change", (event) => { void importImages(event.target, true); });
  $("remove-cover").addEventListener("click", () => {
    if (preparingImages) return;
    draft.cover = "";
    draft.coverPosition = { ...defaultCoverPosition };
    showCoverControls();
    $("cover-input").focus();
    update();
  });
  for (const key of ["x", "y", "zoom"]) {
    $(`cover-${key}`).addEventListener("input", (event) => {
      draft.coverPosition[key] = event.target.valueAsNumber;
      paintCoverPosition($("preview").querySelector(".profile-cover"));
      void saveDraft();
    });
  }
  showCoverControls();
}

async function importImages(input, isCover) {
  const files = Array.from(input.files);
  input.value = "";
  if (!files.length) return;
  preparingImages = true;
  const uploadInputs = [$("cover-input"), $("picture-input")].filter(Boolean);
  for (const field of uploadInputs) field.disabled = true;
  notice("이미지를 읽고 있어요.");
  const failures = [];
  try {
    for (const file of files) {
      try {
        const src = await readImage(file);
        if (isCover) {
          draft.cover = src;
          draft.coverPosition = { ...defaultCoverPosition };
        } else draft.pictures.push({ src, credit: "" });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : "이미지를 읽지 못했어요.");
      }
    }
    showCoverControls();
    drawPictureSettings();
    update(isCover ? activePage : "pictures");
    notice(failures.length ? `${failures.length}개 이미지를 추가하지 못했어요. ${failures[0]}` : "");
  } finally {
    preparingImages = false;
    for (const field of uploadInputs) field.disabled = false;
  }
}

async function readAsset(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response;
}

async function loadExportCSS() {
  const [css, font, legal] = await Promise.all([
    readAsset("./site.css?v=6").then((response) => response.text()),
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
    const target = draft.publishFolder.trim();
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
connectImageEditor();
$("account-name").value = draft.account;
$("theme-color").value = themeColor(draft.theme);
document.documentElement.style.setProperty("--accent", $("theme-color").value);
$("target").value = draft.publishFolder;
$("menu-layout").value = draft.menuLayout;
$("menu-layout").addEventListener("change", (event) => {
  draft.menuLayout = event.target.value;
  update();
});
$("add-section").addEventListener("click", () => {
  if (preparingImages) return;
  const kind = $("section-type").value;
  const special = defaultSections.find(({ id }) => id === kind);
  const category = special ? { ...special } : { id: crypto.randomUUID(), name: "새 카테고리" };
  const opened = openSections();
  opened.add(category.id);
  if (category.id === "home") draft.sections.unshift(category);
  else draft.sections.push(category);
  buildSections(opened);
  const title = $("sections").querySelector(`[data-page="${category.id}"] input`);
  title.focus();
  title.select();
  update(category.id);
});
$("account-name").addEventListener("input", (event) => { draft.account = event.target.value; update(); });
$("theme-color").addEventListener("input", (event) => {
  draft.theme = themeColor(event.target.value);
  document.documentElement.style.setProperty("--accent", draft.theme);
  void saveDraft();
});
$("target").addEventListener("input", (event) => { draft.publishFolder = event.target.value; void saveDraft(); });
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
