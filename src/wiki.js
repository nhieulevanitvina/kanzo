"use strict";
// The wiki: categories in the sidebar under the projects, a category's pages as a list, and a
// page on its own, full width. It lives on this computer's board only and has nothing to do
// with projects. Loaded after app.js, whose helpers it uses.

const WIKI_STATUSES = ["draft", "review", "published", "archived"];

const wiki = {
  on: false,
  // "all", or a category's id.
  category: "all",
  page: null,
  categories: [],
  pages: [],
  // The page on screen with its comments, while one is.
  data: null,
  // A category being named in the sidebar: { parent, id, input }.
  naming: null,
  moving: null,
  drafts: new Map(),
};

const wikiApi = (method, path, body) => api(method, "/wiki" + path, body, "local");

function wikiCollapsed() {
  try { return new Set(JSON.parse(localStorageGet("kanzo.wikiCollapsed")) || []); } catch { return new Set(); }
}

function setWikiCollapsed(id, collapsed) {
  const set = wikiCollapsed();
  if (collapsed) set.add(id); else set.delete(id);
  localStorageSet("kanzo.wikiCollapsed", JSON.stringify([...set]));
  renderNav();
}

const childrenOf = (parent) => wiki.categories.filter((c) => (c.parent_id ?? null) === parent);
const categoryById = (id) => wiki.categories.find((c) => c.id === id) || null;

// A category and every one inside it.
function descendants(id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) out.push(...childrenOf(out[i]).map((c) => c.id));
  return out;
}

const totalPages = (id) => descendants(id).reduce((n, d) => n + (categoryById(d)?.pages || 0), 0);

// From the top down to the category.
function trail(id) {
  const out = [];
  for (let c = categoryById(id); c; c = categoryById(c.parent_id)) out.unshift(c);
  return out;
}

function wikiHash() {
  return wiki.page ? `#~wiki/p${wiki.page}` : wiki.category === "all" ? "#~wiki" : `#~wiki/c${wiki.category}`;
}

function setWikiHash() {
  if (location.hash !== wikiHash()) history.replaceState(null, "", wikiHash());
  document.title = wiki.data ? `${wiki.data.page.title} · ITVINA` : "Wiki · ITVINA";
}

// The sidebar's part: a heading, All pages, then the tree.
function wikiNav() {
  const collapsed = wikiCollapsed();
  const naming = (parent) => wiki.naming && wiki.naming.parent === parent && !wiki.naming.id
    ? [el("div", { class: "item renaming wiki-item", style: `--depth:${parent == null ? 0 : trail(parent).length}` }, icon("folder"), wiki.naming.input)]
    : [];
  const row = (c, depth) => {
    const kids = childrenOf(c.id);
    const open = !collapsed.has(c.id);
    if (wiki.naming && wiki.naming.id === c.id) {
      return [el("div", { class: "item renaming wiki-item", style: `--depth:${depth}` }, icon("folder"), wiki.naming.input)];
    }
    const active = wiki.on && !wiki.page && wiki.category === c.id;
    const item = el("div", { class: "item wiki-item" + (state.menu === `$wiki-${c.id}` ? " menu-open" : ""), style: `--depth:${depth}`,
                             draggable: "true", "data-wiki": c.id },
      el("a", { href: `#~wiki/c${c.id}`, title: c.name, draggable: "false", class: active ? "active" : null,
                onclick: (e) => { e.preventDefault(); openWikiCategory(c.id); } },
        el("span", { class: "caret" + (kids.length ? "" : " empty") + (open ? " open" : ""), role: kids.length ? "button" : null,
                     "aria-label": kids.length ? (open ? tr("Collapse {0}", c.name) : tr("Show {0}", c.name)) : null,
                     onclick: (e) => { if (!kids.length) return; e.preventDefault(); e.stopPropagation(); setWikiCollapsed(c.id, open); } },
          kids.length ? icon("chevron") : null),
        icon("folder"),
        el("span", { class: "name" }, c.name),
        el("span", { class: "count" }, String(totalPages(c.id)))),
      el("button", { class: "more wiki-more", title: tr("More"), "aria-label": tr("More for {0}", c.name), "aria-haspopup": "menu",
                     onclick: (e) => toggleWikiMenu(c, e.currentTarget) }, icon("more")));
    return [item, ...(open ? [...kids.flatMap((k) => row(k, depth + 1)), ...naming(c.id)] : [])];
  };
  const all = wiki.categories.reduce((n, c) => n + c.pages, 0);
  return [
    el("div", { class: "label wiki-label", "data-wiki-top": "" }, el("span", {}, tr("Wiki")),
      el("button", { class: "wiki-add", title: tr("New category"), "aria-label": tr("New category"), onclick: () => startNaming(null) }, icon("plus"))),
    el("a", { href: "#~wiki", class: wiki.on && !wiki.page && wiki.category === "all" ? "active" : null, draggable: "false",
              onclick: (e) => { e.preventDefault(); openWikiCategory("all"); } },
      icon("book"), el("span", { class: "name" }, tr("All pages")), el("span", { class: "count" }, String(all))),
    ...childrenOf(null).flatMap((c) => row(c, 0)),
    ...naming(null),
  ];
}

function wikiNavBusy() {
  return Boolean(wiki.naming && document.contains(wiki.naming.input)) || wiki.moving !== null;
}

// Names a new category under `parent`, or renames `category`, in a field in the sidebar.
function startNaming(parent, category = null) {
  closeMenu();
  if (parent != null) setWikiCollapsedQuiet(parent, false);
  const input = el("input", { class: "field", "aria-label": category ? tr("Rename {0}", category.name) : tr("New category"),
                              placeholder: tr("Category name"), spellcheck: "false", autocomplete: "off" });
  input.value = category ? category.name : "";
  wiki.naming = { parent, id: category ? category.id : null, input };
  let finished = false;
  const finish = async (save) => {
    if (finished) return;
    finished = true;
    const name = input.value.trim();
    wiki.naming = null;
    if (save && name && name !== category?.name) {
      try {
        if (category) await wikiApi("PATCH", `/categories/${category.id}`, { name });
        else {
          const made = await wikiApi("POST", "/categories", { name, parent_id: parent });
          await loadWikiCategories();
          openWikiCategory(made.id);
          return;
        }
      } catch (err) { toast(err.message); }
    }
    await loadWikiCategories();
    renderNav();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    else if (e.key === "Escape") { e.stopPropagation(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
  renderNav();
  input.focus();
  input.select();
}

function setWikiCollapsedQuiet(id, collapsed) {
  const set = wikiCollapsed();
  if (collapsed) set.add(id); else set.delete(id);
  localStorageSet("kanzo.wikiCollapsed", JSON.stringify([...set]));
}

function toggleWikiMenu(c, button) {
  if (!toggleMenu(`$wiki-${c.id}`)) return;
  button.closest(".item").classList.add("menu-open");
  const menu = el("div", { class: "menu", role: "menu", tabindex: "-1" },
    el("button", { onclick: () => { closeMenu(); openWikiCategory(c.id); newWikiPage(); } }, icon("page"), tr("New page")),
    el("button", { onclick: () => startNaming(c.id) }, icon("newProject"), tr("New subcategory")),
    el("button", { onclick: () => startNaming(c.parent_id ?? null, c) }, icon("rename"), tr("Rename")),
    c.parent_id != null ? el("button", { onclick: () => { closeMenu(); moveCategory(c.id, null, null); } }, icon("collapse"), tr("Move to the top")) : null,
    el("div", { class: "sep" }),
    el("button", { class: "danger", onclick: () => { closeMenu(); deleteCategory(c); } }, icon("trash"), tr("Delete category")));
  document.body.append(menu);
  const r = button.getBoundingClientRect();
  const below = r.bottom + 4 + menu.offsetHeight <= innerHeight;
  menu.style.top = `${below ? r.bottom + 4 : r.top - 4 - menu.offsetHeight}px`;
  menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8))}px`;
  menu.focus();
}

async function deleteCategory(c) {
  const inside = descendants(c.id);
  const pages = totalPages(c.id);
  const subs = inside.length - 1;
  const parts = [subs ? `${subs} ${subs === 1 ? "subcategory" : "subcategories"}` : "",
                 pages ? plural(pages, "page") : ""].filter(Boolean);
  const what = parts.length ? tr(" and its {0}, with their comments", parts.join(" and ")) : "";
  if (!(await ask(tr("Delete the category {0}{1}? This cannot be undone.", c.name, what)))) return;
  try {
    await wikiApi("DELETE", `/categories/${c.id}`);
    if (wiki.on && (inside.includes(wiki.category) || (wiki.data && inside.includes(wiki.data.page.category_id)))) {
      wiki.page = null;
      wiki.data = null;
      wiki.category = c.parent_id ?? "all";
    }
    await loadWikiCategories();
    renderNav();
    if (wiki.on) renderWiki();
  } catch (err) { toast(err.message); }
}

async function moveCategory(id, parent, before) {
  try { await wikiApi("PATCH", `/categories/${id}`, { move: true, parent_id: parent, before }); } catch (err) { toast(err.message); }
  await loadWikiCategories();
  renderNav();
}

// Dragging a category: onto the top of another, it goes before it; onto the rest, inside it;
// onto the Wiki heading, to the top level.
{
  const nav = $("#nav");
  const target = (e) => e.target.closest?.("[data-wiki], [data-wiki-top]");
  const where = (e, node) => {
    if (node.hasAttribute("data-wiki-top")) return { parent: null, before: childrenOf(null)[0]?.id ?? null };
    const c = categoryById(Number(node.dataset.wiki));
    const r = node.getBoundingClientRect();
    return e.clientY < r.top + r.height * 0.3 ? { parent: c.parent_id ?? null, before: c.id } : { parent: c.id, before: null };
  };
  nav.addEventListener("dragstart", (e) => {
    const id = e.target.dataset?.wiki;
    if (!id) return;
    wiki.moving = Number(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  });
  nav.addEventListener("dragover", (e) => {
    if (wiki.moving === null) return;
    const node = target(e);
    nav.querySelectorAll(".wiki-drop-before, .wiki-drop-into").forEach((n) => n.classList.remove("wiki-drop-before", "wiki-drop-into"));
    if (!node || Number(node.dataset.wiki) === wiki.moving) return;
    e.preventDefault();
    const spot = where(e, node);
    node.classList.add(spot.before === Number(node.dataset.wiki) || node.hasAttribute("data-wiki-top") ? "wiki-drop-before" : "wiki-drop-into");
  });
  nav.addEventListener("drop", (e) => {
    if (wiki.moving === null) return;
    const node = target(e);
    if (!node) return;
    e.preventDefault();
    const id = wiki.moving;
    const spot = where(e, node);
    wiki.moving = null;
    if (spot.parent === id || descendants(id).includes(spot.parent)) { toast(tr("A category can't go inside itself")); renderNav(); return; }
    moveCategory(id, spot.parent, spot.before);
  });
  nav.addEventListener("dragend", () => {
    if (wiki.moving === null) return;
    wiki.moving = null;
    renderNav();
  });
}

let wikiCategoriesRequest = 0;

async function loadWikiCategories() {
  const request = ++wikiCategoriesRequest;
  try {
    const categories = await wikiApi("GET", "/categories");
    if (request === wikiCategoriesRequest) wiki.categories = categories;
  } catch {}
}

// After every board load. Not while someone types in the wiki, which a redraw would undo.
let wikiTimer = 0;
function wikiChanged() {
  clearTimeout(wikiTimer);
  wikiTimer = setTimeout(async () => {
    const before = JSON.stringify(wiki.categories);
    await loadWikiCategories();
    if (JSON.stringify(wiki.categories) !== before) renderNav();
    if (wiki.on && !$("#wiki").contains(document.activeElement)) refreshWiki();
  }, 50);
}

function showWiki() {
  if (state.task) closeTask();
  if (state.on !== "local") setProject("all", "local");
  wiki.on = true;
  document.body.classList.add("wiki-on");
  $("#wiki").hidden = false;
}

function leaveWiki() {
  if (!wiki.on) return;
  wiki.on = false;
  wiki.page = null;
  wiki.data = null;
  document.body.classList.remove("wiki-on");
  $("#wiki").hidden = true;
  document.title = "ITVINA";
}

function openWikiCategory(id) {
  showWiki();
  wiki.category = id;
  wiki.page = null;
  wiki.data = null;
  setWikiHash();
  renderNav();
  refreshWiki();
}

function openWikiPage(id) {
  showWiki();
  wiki.page = id;
  setWikiHash();
  renderNav();
  refreshWiki();
}

function showWikiFromHash() {
  const m = /^#~wiki(?:\/([cp])(\d+))?/.exec(location.hash);
  if (!m) return;
  if (m[1] === "p") openWikiPage(Number(m[2]));
  else openWikiCategory(m[1] === "c" ? Number(m[2]) : "all");
}

let wikiRequest = 0;

async function refreshWiki() {
  const request = ++wikiRequest;
  if (!wiki.categories.length) {
    await loadWikiCategories();
    renderNav();
  }
  try {
    if (wiki.page) {
      const data = await wikiApi("GET", `/pages/${wiki.page}`);
      if (request !== wikiRequest) return;
      // Drawing the page again would take away the field being typed in, so only what it knows changes.
      const old = wiki.data;
      const at = document.activeElement;
      if (old && old.page.id === data.page.id && at.closest("#wiki .wiki-page .inline, #wiki .md-editor")) {
        Object.assign(old.page, data.page);
        old.comments = data.comments;
        return;
      }
      wiki.data = data;
      wiki.category = data.page.category_id;
    } else {
      const nested = localStorageGet("kanzo.wikiNested") === "1";
      const query = wiki.category === "all" ? "" : `?category=${wiki.category}${nested ? "&nested=true" : ""}`;
      const pages = await wikiApi("GET", "/pages" + query);
      if (request !== wikiRequest) return;
      wiki.pages = pages;
    }
  } catch (err) {
    if (request !== wikiRequest) return;
    if (/no wiki/.test(err.message)) { toast(err.message); openWikiCategory("all"); return; }
    toast(err.message);
    return;
  }
  setWikiHash();
  afterPress(renderWiki);
}

function renderWiki() {
  if (!wiki.on) return;
  if (wiki.page && wiki.data) renderWikiPage(); else if (!wiki.page) renderWikiList();
}

// Wiki › Parent › Category, each a link but the last, which is where you are.
function crumbs(id, last) {
  const path = id === "all" ? [] : trail(id);
  const link = (text, onclick, href) => el("a", { href, onclick: (e) => { e.preventDefault(); onclick(); } }, text);
  const parts = [id === "all" && !last ? el("span", { class: "here" }, tr("All pages")) : link(tr("Wiki"), () => openWikiCategory("all"), "#~wiki")];
  path.forEach((c, i) => parts.push(el("span", { class: "sep" }, "›"),
    i === path.length - 1 && !last ? el("span", { class: "here" }, c.name) : link(c.name, () => openWikiCategory(c.id), `#~wiki/c${c.id}`)));
  if (last) parts.push(el("span", { class: "sep" }, "›"), el("span", { class: "here" }, last));
  return el("nav", { class: "wiki-crumbs", "aria-label": tr("Wiki") }, parts);
}

function wikiStatusChip(status) {
  return el("span", { class: `wiki-status ${status}` }, tr(status));
}

function prioChip(priority) {
  return priority == null ? null : el("span", { class: `prio p${priority}` }, `P${priority}`);
}

// The pages of a category, like a project's tasks in the list.
function renderWikiList() {
  const id = wiki.category;
  const category = id === "all" ? null : categoryById(id);
  if (id !== "all" && !category) { openWikiCategory("all"); return; }
  const filter = localStorageGet("kanzo.wikiFilter") || "";
  const status = localStorageGet("kanzo.wikiStatus") || "";
  const sort = localStorageGet("kanzo.wikiSort") || "";
  const pages = shownPages();
  const nested = localStorageGet("kanzo.wikiNested") === "1";
  const select = (name, value, options, label) => {
    const s = el("select", { class: "field", "aria-label": label, onchange: (e) => { localStorageSet(name, e.target.value); renderWikiList(); } },
      ...options.map(([v, text]) => el("option", { value: v }, text)));
    s.value = value;
    return s;
  };
  const search = el("input", { class: "field wiki-filter", type: "search", placeholder: tr("Filter pages"), "aria-label": tr("Filter pages"),
                               autocomplete: "off", spellcheck: "false",
                               oninput: (e) => {
                                 localStorageSet("kanzo.wikiFilter", e.target.value);
                                 renderWikiRows();
                                 $("#wiki .wiki-head .sub").textContent = plural(shownPages().length, "page");
                               } });
  search.value = filter;
  const kids = category ? childrenOf(category.id) : childrenOf(null);
  const head = el("header", { class: "wiki-head" },
    el("div", { class: "info" }, crumbs(id), el("span", { class: "sub" }, plural(pages.length, "page"))),
    search,
    select("kanzo.wikiStatus", status, [["", tr("Any status")], ...WIKI_STATUSES.map((s) => [s, tr(s)])], tr("Status")),
    select("kanzo.wikiSort", sort, [["", tr("Updated")], ["title", tr("Title")], ["priority", tr("Priority")], ["status", tr("Status")]], tr("Sort by")),
    category ? el("label", { class: "wiki-nested", title: tr("Show the pages of its subcategories too") },
      el("span", { class: "switch" }, el("input", { type: "checkbox", checked: nested, "aria-label": tr("With subcategories"),
        onchange: (e) => { localStorageSet("kanzo.wikiNested", e.target.checked ? "1" : "0"); refreshWiki(); } }), el("span")),
      tr("With subcategories")) : null,
    category ? el("button", { class: "btn", onclick: () => startNaming(category.id) }, tr("New subcategory")) : null,
    el("button", { class: "btn primary", title: tr("New page (n)"), onclick: newWikiPage, disabled: !wiki.categories.length }, icon("plus"), tr("New page")));
  const body = el("div", { class: "wiki-body" },
    kids.length ? el("div", { class: "wiki-subcats" }, kids.map((k) =>
      el("button", { class: "wiki-subcat", onclick: () => openWikiCategory(k.id) }, icon("folder"), el("span", {}, k.name),
        el("span", { class: "count" }, String(totalPages(k.id)))))) : null,
    el("div", { class: "wiki-table", id: "wiki-rows" }));
  $("#wiki").replaceChildren(head, body);
  renderWikiRows();
  if (!wiki.categories.length) {
    $("#wiki-rows").replaceChildren(el("div", { class: "empty" }, el("h1", {}, tr("Your wiki")),
      el("p", {}, tr("Make a category, then write pages in it: notes, guides, decisions. Agents don't see them.")),
      el("button", { class: "btn primary", onclick: () => startNaming(null) }, tr("New category"))));
  }
}

// The category's pages that pass the filter and the status, in the chosen order.
function shownPages() {
  const words = (localStorageGet("kanzo.wikiFilter") || "").toLowerCase().split(/\s+/).filter(Boolean);
  const status = localStorageGet("kanzo.wikiStatus") || "";
  const sort = localStorageGet("kanzo.wikiSort") || "";
  const pages = wiki.pages.filter((p) => (!status || p.status === status)
    && words.every((w) => (p.title + " " + p.tags.join(" ")).toLowerCase().includes(w)));
  const rank = (p) => p.priority ?? 4;
  if (sort === "title") pages.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === "priority") pages.sort((a, b) => rank(a) - rank(b));
  else if (sort === "status") pages.sort((a, b) => WIKI_STATUSES.indexOf(a.status) - WIKI_STATUSES.indexOf(b.status));
  return pages;
}

// Only the rows, so typing in the filter keeps its field.
function renderWikiRows() {
  const rows = $("#wiki-rows");
  if (!rows) return;
  const pages = shownPages();
  const all = wiki.category === "all" || localStorageGet("kanzo.wikiNested") === "1";
  rows.replaceChildren(...[
    pages.length ? el("div", { class: "wiki-row wiki-row-head" },
      el("span", {}, tr("Title")), el("span", {}, tr("Status")), el("span", {}, tr("Priority")), el("span", {}, tr("Tags")),
      el("span", { class: "num" }, icon("comment")), el("span", {}, tr("Updated"))) : null,
    ...pages.map((p) => el("a", { class: "wiki-row", href: `#~wiki/p${p.id}`, onclick: (e) => { e.preventDefault(); openWikiPage(p.id); } },
      el("span", { class: "title" }, icon("page"), el("span", {}, p.title),
        all && categoryById(p.category_id) ? el("span", { class: "in" }, categoryById(p.category_id).name) : null),
      el("span", {}, wikiStatusChip(p.status)),
      el("span", {}, prioChip(p.priority)),
      el("span", { class: "tags" }, p.tags.map((t) => el("span", { class: "tag" }, t))),
      el("span", { class: "num" }, p.comments ? String(p.comments) : ""),
      el("span", { class: "when" }, timeEl(p.updated_at)))),
    !pages.length && wiki.categories.length ? el("p", { class: "note" }, wiki.pages.length ? tr("No pages match.") : tr("No pages here yet.")) : null,
  ].filter(Boolean));
}

async function newWikiPage() {
  if (!wiki.on) return;
  let category = wiki.page && wiki.data ? wiki.data.page.category_id : wiki.category;
  if (category === "all") category = childrenOf(null)[0]?.id ?? null;
  if (category == null) { startNaming(null); return; }
  try {
    const page = await wikiApi("POST", "/pages", { category_id: category, title: tr("Untitled") });
    wiki.fresh = page.id;
    await loadWikiCategories();
    openWikiPage(page.id);
  } catch (err) { toast(err.message); }
}

// Page text the server doesn't have yet, by page: kept when saving it fails.
const wikiUnsaved = new Map();

// A page on its own, full width: what it says reads better than in the side panel.
function renderWikiPage() {
  const { page, comments } = wiki.data;
  const save = async (fields) => {
    const text = fields.description;
    if (text !== undefined) wikiUnsaved.set(page.id, text);
    try {
      await wikiApi("PATCH", `/pages/${page.id}`, fields);
      if (wikiUnsaved.get(page.id) === text) wikiUnsaved.delete(page.id);
      await loadWikiCategories();
      renderNav();
      await refreshWiki();
    } catch (err) { toast(err.message); refreshWiki(); }
  };
  const title = el("textarea", { class: "inline title-input", rows: "1", spellcheck: "false", placeholder: tr("Page title"), "aria-label": tr("Page title") });
  title.value = page.title;
  title.addEventListener("input", () => fit(title));
  title.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); editDescription(); }
    else if (e.key === "Escape") { e.stopPropagation(); title.value = page.title; title.blur(); }
  });
  title.addEventListener("blur", () => {
    const v = title.value.trim();
    if (v && v !== page.title) save({ title: v }); else { title.value = page.title; fit(title); }
  });

  const status = el("select", { class: "field", "aria-label": tr("Status"), onchange: (e) => save({ status: e.target.value }) },
    ...WIKI_STATUSES.map((s) => el("option", { value: s }, tr(s))));
  status.value = page.status;
  const priority = el("select", { class: "field", "aria-label": tr("Priority"), onchange: (e) => save({ priority: e.target.value }) },
    el("option", { value: "" }, tr("No priority")), ...["P0", "P1", "P2", "P3"].map((p) => el("option", { value: p }, p)));
  priority.value = page.priority == null ? "" : `P${page.priority}`;
  const indent = (c) => " ".repeat(trail(c.id).length - 1) + c.name;
  const ordered = [];
  const walk = (parent) => childrenOf(parent).forEach((c) => { ordered.push(c); walk(c.id); });
  walk(null);
  const category = el("select", { class: "field category", "aria-label": tr("Category"), onchange: (e) => save({ category_id: Number(e.target.value) }) },
    ...ordered.map((c) => el("option", { value: String(c.id) }, indent(c))));
  category.value = String(page.category_id);
  const tags = el("input", { class: "inline", placeholder: tr("Add tags, like guide, api"), "aria-label": tr("Tags"), autocomplete: "off", spellcheck: "false" });
  tags.value = page.tags.join(", ");
  tags.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); tags.blur(); }
    else if (e.key === "Escape") { e.stopPropagation(); tags.value = page.tags.join(", "); tags.blur(); }
  });
  tags.addEventListener("blur", () => {
    const now = cleanTags(tags.value);
    if (now.join(",") !== page.tags.join(",")) save({ tags: now.join(", ") }); else tags.value = page.tags.join(", ");
  });

  const desc = el("textarea", { class: "inline desc-input", rows: "6", "aria-label": tr("Page text") });
  desc.value = wikiUnsaved.get(page.id) ?? page.description;
  const editor = mdEditor(desc, {
    placeholder: tr("Write the page. Paste or drop images."),
    fit,
    onKeydown: (e) => {
      if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.stopPropagation(); editor.blur(); }
    },
    onBlur: () => {
      const text = editor.value();
      if (text.trim() !== page.description) save({ description: text }); else wikiUnsaved.delete(page.id);
      afterPress(show);
    },
    onImages: (images) => insertImages(images),
  });
  // Reading is plain: a click or a selection never edits, so the text can be copied. The Edit
  // button, or a double click on the text, starts editing; an empty page starts in it.
  const view = el("div", { class: "md desc-view wiki-read", title: tr("Double-click to edit") });
  const editButton = el("button", { type: "button", class: "btn wiki-edit-toggle" });
  const copyButton = el("button", { type: "button", class: "btn", title: tr("Copy the page as text") }, icon("copy"), tr("Copy"));
  const show = () => {
    const editing = editor.focused() || !desc.value.trim();
    editor.root.hidden = !editing;
    view.hidden = editing;
    editButton.replaceChildren(icon(editing ? "check" : "rename"), editing ? tr("Done") : tr("Edit"));
    if (editing) { if (!editor.focused()) editor.load(desc.value); } else view.innerHTML = markdown(desc.value);
  };
  function editDescription(at) { editor.open(view, desc.value, at); show(); }
  // Pressing a button must not take the focus from the text, or leaving it would save first and then reopen.
  for (const b of [editButton, copyButton]) b.addEventListener("mousedown", (e) => e.preventDefault());
  editButton.addEventListener("click", () => { if (editor.focused()) editor.blur(); else editDescription(); });
  copyButton.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(editor.value()); toast(tr("Copied")); } catch { toast(tr("Can't copy here; select the text and copy it")); }
  });
  view.addEventListener("dblclick", (e) => { if (!e.target.closest("a, summary")) editDescription(e); });
  // An image goes in the text where the caret is, as Markdown the page shows.
  const insertImages = async (images) => {
    for (const image of images) {
      try { editor.insertImage(await uploadImage(image)); } catch (err) { toast(err.message); }
    }
    editor.focus();
  };
  const section = el("div", { class: "section wiki-text" }, el("div", { class: "wiki-text-bar" }, editButton, copyButton), editor.root, view);
  section.addEventListener("dragover", (e) => {
    if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    section.classList.add("dropping");
  });
  section.addEventListener("dragleave", (e) => { if (!section.contains(e.relatedTarget)) section.classList.remove("dropping"); });
  section.addEventListener("drop", (e) => {
    section.classList.remove("dropping");
    const images = imagesIn(e.dataTransfer);
    if (!images.length) return;
    e.preventDefault();
    editDescription();
    insertImages(images);
  });

  const comment = el("textarea", { rows: "2", placeholder: tr("Add a comment"), "aria-label": tr("Add a comment") });
  comment.value = wiki.drafts.get(page.id) || "";
  const send = el("button", { class: "send", type: "submit", title: tr("Send (⌘↵)"), "aria-label": tr("Send comment"), disabled: !comment.value.trim() }, icon("send"));
  comment.addEventListener("input", () => {
    if (comment.value) wiki.drafts.set(page.id, comment.value); else wiki.drafts.delete(page.id);
    send.disabled = !comment.value.trim();
    fit(comment);
  });
  const form = el("form", { class: "composer" }, comment, send);
  comment.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = comment.value.trim();
    if (!body) return;
    try {
      await wikiApi("POST", `/pages/${page.id}/comments`, { body });
      wiki.drafts.delete(page.id);
      await refreshWiki();
    } catch (err) { toast(err.message); }
  });

  const remove = el("button", { class: "ghost danger", title: tr("Delete page"), "aria-label": tr("Delete page"), onclick: async () => {
    const extra = page.comments ? tr(" and its {0}", plural(page.comments, "comment")) : "";
    if (!(await ask(tr("Delete the page {0}{1}? This cannot be undone.", page.title, extra)))) return;
    try {
      await wikiApi("DELETE", `/pages/${page.id}`);
      await loadWikiCategories();
      openWikiCategory(page.category_id);
    } catch (err) { toast(err.message); }
  } }, icon("trash"));

  $("#wiki").replaceChildren(
    el("header", { class: "wiki-head" }, el("div", { class: "info" }, crumbs(page.category_id, page.title)), remove),
    el("div", { class: "wiki-body" }, el("article", { class: "wiki-page" },
      title,
      el("div", { class: "props" },
        tr("Status"), el("span", {}, status),
        tr("Priority"), el("span", {}, priority),
        tr("Category"), el("span", {}, category),
        tr("Tags"), el("span", {}, tags),
        tr("Updated"), el("span", {}, timeEl(page.updated_at), " · ", tr("created"), " ", timeEl(page.created_at))),
      section,
      el("div", { class: "section" },
        el("h3", {}, tr("Comments"), el("span", { class: "count" }, comments.length ? String(comments.length) : "")),
        el("div", {}, comments.map((c) => {
          const md = el("div", { class: "md" });
          md.innerHTML = markdown(c.body);
          return el("div", { class: "comment" },
            el("div", { class: "who" }, el("b", {}, c.author), " · ", timeEl(c.created_at),
              el("button", { class: "remove", title: tr("Delete comment"), "aria-label": tr("Delete comment"), onclick: async () => {
                if (!(await ask(tr("Delete this comment? This cannot be undone.")))) return;
                try { await wikiApi("DELETE", `/comments/${c.id}`); await refreshWiki(); } catch (err) { toast(err.message); }
              } }, icon("trash"))),
            md);
        })),
        form))));
  fit(title);
  show();
  fit(comment);
  // A new page starts with its title chosen, ready to type over.
  if (wiki.fresh === page.id) {
    wiki.fresh = null;
    title.focus();
    title.select();
  }
}
