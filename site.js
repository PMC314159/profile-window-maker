export const pictureHint = "여기에 일러스트를 업로드할 수 있습니다.";
export const defaultTheme = "#586f9d";

export const defaultSections = [
  { id: "home", name: "Home" },
  { id: "about", name: "About", hint: "여기에 성향을 적어주세요." },
  { id: "ng", name: "NG", hint: "여기에 주의 사항을 적어주세요." },
  { id: "loves", name: "Loves", hint: "드림 또는 OC를 적어주세요." },
  { id: "list", name: "List", hint: "여기에 리스트를 적어주세요." },
  { id: "pictures", name: "Pictures", hint: pictureHint },
];

export const defaultCoverPosition = { x: 50, y: 50, zoom: 100 };

export function sectionName(section) {
  return section.name.trim() || defaultSections.find(({ id }) => id === section.id)?.name || "새 카테고리";
}

export function escapeHTML(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function accountTitle(draft) {
  return draft.account.trim();
}

export function themeColor(value) {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : defaultTheme;
}

function listMarkup(value) {
  const lines = value.split("\n");
  const pairs = lines.map((line) => line.match(/^(.+?)\*\*([^*]+)\*\*\s*$/));
  if (!pairs.some(Boolean)) return "";

  const blocks = [];
  let rows = [];
  function appendRows() {
    if (rows.length) blocks.push(`<dl>${rows.join("")}</dl>`);
    rows = [];
  }

  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const pair = pairs[index];
    if (pair) {
      rows.push(`<div class="profile-list-row"><dt>${escapeHTML(pair[1].trim())}</dt><dd>${escapeHTML(pair[2].trim())}</dd></div>`);
    } else {
      appendRows();
      blocks.push(`<p class="profile-copy">${escapeHTML(line)}</p>`);
    }
  }
  appendRows();
  return `<div class="profile-list" role="region" aria-label="작품과 인물 목록" tabindex="0">${blocks.join("")}</div>`;
}

export function profileMarkup(draft, guidance = false) {
  const title = accountTitle(draft);
  const titleText = escapeHTML(title || (guidance ? "@username" : ""));
  const topMenu = draft.menuLayout === "top";
  const { x, y, zoom } = draft.coverPosition;
  const cover = draft.cover ? `<img class="profile-cover" src="${escapeHTML(draft.cover)}" alt="메인 일러스트" draggable="false" style="--cover-x:${x}%;--cover-y:${y}%;--cover-scale:${zoom / 100}">` : "";
  const tab = (section) => {
    const { id } = section;
    return `<button type="button" class="profile-tab${id === "home" ? " home-tab" : ""}" data-page="${id}" aria-controls="page-${id}">${escapeHTML(sectionName(section))}</button>`;
  };
  const home = draft.sections.find(({ id }) => id === "home");
  const categories = draft.sections.filter(({ id }) => id !== "home");
  const menu = (items, style) => items.length
    ? `<nav class="profile-tabs ${style}" aria-label="성향글 카테고리">${items.map(tab).join("")}</nav>` : "";
  const pictures = categories.find(({ id }) => id === "pictures");
  const gallery = (pictures ? draft.pictures : []).map(({ src, credit }, index) => {
    const number = index + 1;
    return `<button type="button" class="picture-tile" data-credit="${escapeHTML(credit.trim())}" aria-label="일러스트 ${number} 크게 보기"><img src="${escapeHTML(src)}" alt="일러스트 ${number}" loading="lazy"></button>`;
  }).join("");
  const emptyGallery = guidance ? pictureHint : "등록된 일러스트가 없습니다.";
  const panels = categories.map((section) => {
    const { id, hint = "" } = section;
    const name = escapeHTML(sectionName(section));
    const value = draft.text[id]?.trim() || "";
    let body = `<p class="profile-copy${value ? "" : " profile-empty"}">${escapeHTML(value || (guidance ? hint : ""))}</p>`;
    if (id === "pictures") body = gallery ? `<div class="gallery">${gallery}</div>` : `<p class="profile-empty">${emptyGallery}</p>`;
    if (id === "list") body = listMarkup(value) || body;
    return `<section class="profile-panel" id="page-${id}" aria-labelledby="heading-${id}" hidden><h2 id="heading-${id}">${name}</h2>${body}</section>`;
  }).join("");

  return `<article class="profile-window" aria-label="${escapeHTML(title || "성향글")}">
    <header class="profile-title"><span class="window-icon" aria-hidden="true"></span><strong${title ? "" : ' class="account-placeholder"'}>${titleText}</strong><span class="window-marks" aria-hidden="true"><i>−</i><i>□</i><i>×</i></span></header>
    ${topMenu ? menu(draft.sections, "profile-tabs-top") : ""}
    <div class="profile-stage${topMenu ? " profile-stage-top" : ""}${cover ? " has-cover" : ""}">
      ${cover ? `<div class="profile-backdrop">${cover}</div>` : ""}
      ${!topMenu && home ? tab(home) : ""}
      ${!topMenu ? menu(categories, "profile-tabs-side") : ""}
      <div class="profile-content">
        ${home ? `<section class="profile-panel profile-home" id="page-home" aria-label="${escapeHTML(sectionName(home))}" hidden></section>` : ""}
        ${panels}
      </div>
    </div>
    <dialog class="picture-dialog" aria-label="일러스트 크게 보기">
      <header><span>${pictures ? escapeHTML(sectionName(pictures)) : ""}</span><form method="dialog"><button type="submit" aria-label="닫기" autofocus>×</button></form></header>
      <figure><img alt=""><figcaption hidden></figcaption></figure>
    </dialog>
  </article>`;
}

export function connectProfile(root, initialPage = "home", onSelect = () => {}) {
  const stage = root.querySelector(".profile-stage");
  const tabs = [...root.querySelectorAll(".profile-tab")];
  const panels = [...root.querySelectorAll(".profile-panel")];
  const dialog = root.querySelector(".picture-dialog");
  const largeImage = dialog.querySelector("img");
  const caption = dialog.querySelector("figcaption");

  function select(page) {
    stage.dataset.view = page || "";
    for (const tab of tabs) {
      if (tab.dataset.page === page) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    for (const panel of panels) panel.hidden = panel.id !== `page-${page}`;
    onSelect(page);
  }

  for (const tab of tabs) tab.addEventListener("click", () => select(tab.dataset.page));
  for (const tile of root.querySelectorAll(".picture-tile")) {
    tile.addEventListener("click", () => {
      const image = tile.querySelector("img");
      largeImage.src = image.src;
      largeImage.alt = image.alt;
      const credit = tile.dataset.credit;
      caption.textContent = credit ? `커미션주 · ${credit}` : "";
      caption.hidden = !credit;
      dialog.showModal();
    });
  }
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  select(tabs.find((tab) => tab.dataset.page === initialPage)?.dataset.page || tabs[0]?.dataset.page);
}

export function exportProfile(draft, css) {
  return `<!doctype html>
<html lang="ko" style="--accent:${themeColor(draft.theme)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHTML(accountTitle(draft) || "Home")}</title><style>${css}</style></head>
<body class="published"><main>${profileMarkup(draft)}</main>
<script>(${connectProfile.toString()})(document.querySelector('.profile-window'));</script></body></html>`;
}
