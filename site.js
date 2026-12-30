export const pictureHint = "여기에 일러스트를 업로드할 수 있습니다.";

export const sections = [
  { id: "about", name: "About", hint: "여기에 성향을 적어주세요." },
  { id: "ng", name: "NG", hint: "여기에 주의 사항을 적어주세요." },
  { id: "loves", name: "Loves", hint: "드림 또는 OC를 적어주세요." },
  { id: "list", name: "List", hint: "여기에 리스트를 적어주세요." },
  { id: "pictures", name: "Pictures", hint: pictureHint },
];

export function escapeHTML(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function profileMarkup(draft, guidance = false) {
  const title = escapeHTML(draft.title.trim() || "성향글");
  const cover = draft.cover ? `<aside class="profile-sidebar"><img src="${escapeHTML(draft.cover)}" alt="프로필 표지"></aside>` : "";
  const tabs = sections.map(({ id, name }) =>
    `<button type="button" class="profile-tab" data-page="${id}" lang="en" aria-controls="page-${id}">${name}</button>`).join("");
  const gallery = draft.pictures.map(({ src, credit }, index) => {
    const number = index + 1;
    return `<button type="button" class="picture-tile" data-credit="${escapeHTML(credit.trim())}" aria-label="일러스트 ${number} 크게 보기"><img src="${escapeHTML(src)}" alt="일러스트 ${number}" loading="lazy"></button>`;
  }).join("");
  const emptyGallery = guidance ? pictureHint : "등록된 일러스트가 없습니다.";
  const panels = sections.map(({ id, name, hint }) => {
    const value = draft.text[id]?.trim() || "";
    const body = id === "pictures"
      ? (gallery ? `<div class="gallery">${gallery}</div>` : `<p class="profile-empty">${emptyGallery}</p>`)
      : `<p class="profile-copy${value ? "" : " profile-empty"}">${escapeHTML(value || (guidance ? hint : ""))}</p>`;
    return `<section class="profile-panel" id="page-${id}" aria-labelledby="heading-${id}" hidden><h2 lang="en" id="heading-${id}">${name}</h2>${body}</section>`;
  }).join("");

  return `<article class="profile-window" aria-label="${title}">
    <header class="profile-title"><span class="window-icon" aria-hidden="true"></span><strong>${title}</strong><span class="window-marks" aria-hidden="true"><i>−</i><i>□</i><i>×</i></span></header>
    <nav class="profile-tabs" aria-label="성향글 카테고리">${tabs}</nav>
    <div class="profile-body${cover ? " has-cover" : ""}">${cover}<div class="profile-content">${panels}</div></div>
    <dialog class="picture-dialog" aria-label="일러스트 크게 보기">
      <header><span lang="en">Pictures</span><form method="dialog"><button type="submit" aria-label="닫기" autofocus>×</button></form></header>
      <figure><img alt=""><figcaption hidden></figcaption></figure>
    </dialog>
  </article>`;
}

export function connectProfile(root, initialPage = "about", onSelect = () => {}) {
  const tabs = [...root.querySelectorAll(".profile-tab")];
  const panels = [...root.querySelectorAll(".profile-panel")];
  const dialog = root.querySelector(".picture-dialog");
  const largeImage = dialog.querySelector("img");
  const caption = dialog.querySelector("figcaption");

  function select(page) {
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
  select(initialPage);
}

export function exportProfile(draft, css) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHTML(draft.title.trim() || "성향글")}</title><style>${css}</style></head>
<body class="published"><main>${profileMarkup(draft)}</main>
<script>(${connectProfile.toString()})(document.querySelector('.profile-window'));</script></body></html>`;
}
