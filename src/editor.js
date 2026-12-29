"use strict";

// The WYSIWYG editor for a task's description and a wiki page. What it saves is Markdown, the
// same text the board always kept, so search, export and agents are untouched: it shows the text
// as it will read, turns it back into Markdown as you type, and has a button for the raw text.
// Loaded before app.js; it uses markdown(), tr(), el() and the like only when called.

// True while the mouse button is down. What moves the page (the toolbar showing, the text turning
// into its read view) waits for the release: moved under a held button, a click never lands.
let pressed = false;
let onRelease = [];
function released() {
  pressed = false;
  const waiting = onRelease;
  onRelease = [];
  waiting.forEach((fn) => fn());
}
function afterPress(fn) {
  if (pressed) onRelease.push(fn); else fn();
}
// Mouse events too: a touch sends them after its pointer events are over.
for (const type of ["pointerdown", "mousedown"]) window.addEventListener(type, (e) => { if (!e.button) pressed = true; }, true);
// The click comes right after the release, so what waits runs after it.
for (const type of ["pointerup", "mouseup", "pointercancel"]) window.addEventListener(type, () => setTimeout(released), true);
window.addEventListener("blur", (e) => { if (e.target === window) released(); });

// Whether keys typed at `node` write text, in a field or in the editor.
function isTyping(node) {
  return !!node && (node.isContentEditable || !!(node.closest && node.closest("input, textarea, select")));
}

function scrollerOf(node) {
  for (let n = node.parentElement; n; n = n.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(n).overflowY)) return n;
  }
  return document.scrollingElement;
}

// How much of `root`'s text comes before a point on the screen; null when the point isn't in it.
function textOffsetAt(root, x, y) {
  let node, offset;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) [node, offset] = [p.offsetNode, p.offset];
  } else if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (r) [node, offset] = [r.startContainer, r.startOffset];
  }
  if (!node || !root.contains(node)) return null;
  const before = document.createRange();
  before.setStart(root, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}

const MD_ESCAPE = /([*~`[\]])/g;
const MD_LINE_START = /^(\s*)(#{1,6}\s|>|[-+]\s|\d+[.)]\s|:::|\||-{3,}\s*$)/;

// A plain text node as Markdown that reads back the same: a mark in it gets a backslash.
function mdText(text) {
  let s = text.replace(/ /g, " ").replace(MD_ESCAPE, "\\$1");
  // An underscore inside a word is plain; any other one could start emphasis. (No lookbehind: older browsers.)
  s = s.replace(/_/g, (m, at) => (/\w/.test(s[at - 1] || "") && /\w/.test(s[at + 1] || "") ? m : "\\_"));
  return s;
}

const MD_BLOCKS = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "HR", "TABLE", "DETAILS"]);

function mdWrap(mark, inner) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
  return m[2] ? m[1] + mark + m[2] + mark + m[3] : inner;
}

function mdInline(node) {
  if (node.nodeType === 3) return mdText(node.nodeValue);
  if (node.nodeType !== 1) return "";
  const kids = () => [...node.childNodes].map(mdInline).join("");
  switch (node.tagName) {
    case "BR": return "\n";
    case "STRONG": case "B": return mdWrap("**", kids());
    case "EM": case "I": return mdWrap("_", kids());
    case "DEL": case "S": case "STRIKE": return mdWrap("~~", kids());
    case "CODE": return node.textContent ? "`" + node.textContent.replace(/ /g, " ") + "`" : "";
    case "INPUT": return "";
    case "IMG": {
      const m = /(?:^|\/)(images\/[0-9a-f]{16}\.(?:png|jpg|gif|webp))$/.exec(node.getAttribute("src") || "");
      return m ? `![${(node.getAttribute("alt") || "").replace(/[[\]]/g, "")}](${m[1]})` : "";
    }
    case "A": {
      const href = node.getAttribute("href") || "";
      const text = kids();
      if (!/^(https?:\/\/|mailto:|file:\/\/\/)\S+$/.test(href) || /[\s()]/.test(href)) return text;
      return !text.trim() || text === mdText(href) || text === href ? href : `[${text}](${href})`;
    }
    default: return kids();
  }
}

// Text for one block of inline content: its lines, with a mark at a line's start made plain.
function mdParagraph(nodes, plain) {
  const text = nodes.map(mdInline).join("").replace(/[ \t]+\n/g, "\n").replace(/^\s+|\s+$/g, "");
  if (plain) return text;
  return text.split("\n").map((l) => l.replace(MD_LINE_START, (m, space, mark) => `${space}\\${mark}`)).join("\n");
}

function mdBlocks(parent) {
  const blocks = [];
  let run = [];
  const flush = () => {
    const text = mdParagraph(run);
    if (text) blocks.push(text);
    run = [];
  };
  for (const node of parent.childNodes) {
    if (node.nodeType === 1 && MD_BLOCKS.has(node.tagName)) { flush(); blocks.push(...mdBlock(node)); }
    else if (node.nodeType === 1 && node.classList.contains("collapse")) { flush(); blocks.push(...mdBlock(node)); }
    else run.push(node);
  }
  flush();
  return blocks;
}

function mdList(list, depth, lines) {
  const ordered = list.tagName === "OL";
  let n = 1;
  for (const child of list.children) {
    if (child.tagName === "UL" || child.tagName === "OL") { mdList(child, depth + 1, lines); continue; }
    if (child.tagName !== "LI") continue;
    const own = [], nested = [];
    let box = null;
    for (const node of child.childNodes) {
      if (node.nodeType === 1 && (node.tagName === "UL" || node.tagName === "OL")) nested.push(node);
      else if (node.nodeType === 1 && node.tagName === "INPUT") box = node;
      else if (node.nodeType === 1 && (node.tagName === "P" || node.tagName === "DIV")) own.push(...node.childNodes, document.createTextNode(" "));
      else own.push(node);
    }
    const text = own.map(mdInline).join("").replace(/\s*\n\s*/g, " ").trim();
    const mark = box && box.type === "checkbox" ? (box.checked ? "[x] " : "[ ] ") : "";
    lines.push("  ".repeat(depth) + (ordered ? `${n++}. ` : "- ") + mark + text);
    for (const sub of nested) mdList(sub, depth + 1, lines);
  }
}

function mdTable(table) {
  const rows = [...table.rows].map((tr) => [...tr.cells]);
  if (!rows.length) return [];
  const cell = (c) => mdParagraph([...c.childNodes], true).replace(/\n/g, " ").replace(/\|/g, "\\|") || " ";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r) => "| " + Array.from({ length: width }, (_, i) => (r[i] ? cell(r[i]) : " ")).join(" | ") + " |";
  const align = Array.from({ length: width }, (_, i) => {
    const a = (rows[0][i] && rows[0][i].style.textAlign) || "";
    return a === "center" ? ":---:" : a === "right" ? "---:" : a === "left" ? ":---" : "---";
  });
  return [[line(rows[0]), "| " + align.join(" | ") + " |", ...rows.slice(1).map(line)].join("\n")];
}

function mdBlock(node) {
  const tag = node.tagName;
  if (node.classList && node.classList.contains("collapse") || tag === "DETAILS") {
    const head = node.querySelector(":scope > summary, :scope > .collapse-title");
    const body = node.querySelector(":scope > .collapse-body");
    const inner = body ? mdBlocks(body) : mdBlocks({ childNodes: [...node.childNodes].filter((c) => c !== head) });
    const title = head ? mdParagraph([...head.childNodes], true).replace(/\n/g, " ") : "";
    return [`:::collapse${title ? " " + title : ""}\n${inner.join("\n\n")}${inner.length ? "\n" : ""}:::`];
  }
  if (/^H[1-6]$/.test(tag)) {
    const text = mdParagraph([...node.childNodes], true).replace(/\n/g, " ");
    return text ? ["#".repeat(Math.min(Number(tag[1]), 4)) + " " + text] : [];
  }
  if (tag === "UL" || tag === "OL") { const lines = []; mdList(node, 0, lines); return lines.length ? [lines.join("\n")] : []; }
  if (tag === "LI") return mdBlocks(node);
  if (tag === "BLOCKQUOTE") {
    const text = mdBlocks(node).join("\n\n");
    return text ? [text.split("\n").map((l) => (l ? "> " + l : ">")).join("\n")] : [];
  }
  if (tag === "PRE") return ["```\n" + node.textContent.replace(/ /g, " ").replace(/\n$/, "") + "\n```"];
  if (tag === "HR") return ["---"];
  if (tag === "TABLE") return mdTable(node);
  return mdBlocks(node);
}

// The Markdown for what the editor shows.
function htmlToMarkdown(root) {
  return mdBlocks(root).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Markdown as the editor shows it: a collapsible block is a plain box, open, so its title and
// its text can both be typed in; a checkbox can be ticked.
function markdownToEditable(markdown_) {
  const box = document.createElement("div");
  box.innerHTML = markdown(markdown_);
  for (const d of box.querySelectorAll("details.collapse")) {
    const div = document.createElement("div");
    div.className = "collapse";
    const title = document.createElement("div");
    title.className = "collapse-title";
    title.append(...d.querySelector("summary").childNodes);
    div.append(title, d.querySelector(".collapse-body"));
    d.replaceWith(div);
  }
  for (const c of box.querySelectorAll("input[type=checkbox]")) { c.disabled = false; c.contentEditable = "false"; }
  return box.innerHTML;
}

// The toolbar: [label, tooltip, action]. null is a gap.
function editorTools(ed) {
  const cmd = (name, value) => () => { document.execCommand(name, false, value); };
  const block = (tag) => () => {
    const inside = ed.closest(tag);
    document.execCommand("formatBlock", false, inside ? "<p>" : `<${tag}>`);
  };
  return [
    ["B", "Bold (Ctrl+B)", cmd("bold"), "b"],
    ["I", "Italic (Ctrl+I)", cmd("italic"), "i"],
    ["S", "Strikethrough", cmd("strikeThrough"), "s"],
    ["<>", "Inline code", () => ed.inlineCode()],
    null,
    ["H2", "Heading", block("h2")],
    ["H3", "Subheading", block("h3")],
    null,
    ["•", "Bulleted list", cmd("insertUnorderedList")],
    ["1.", "Numbered list", cmd("insertOrderedList")],
    ["☑", "Checklist", () => ed.checklist()],
    ["⇥", "Indent (Tab)", () => ed.indent(false)],
    ["⇤", "Outdent (Shift+Tab)", () => ed.indent(true)],
    null,
    ["❝", "Quote", block("blockquote")],
    ["{ }", "Code block", block("pre")],
    ["🔗", "Link", () => ed.link(), "link", true],
    ["▦", "Table", () => ed.table(), "table", true],
    ["―", "Divider", cmd("insertHorizontalRule")],
    ["▸", "Collapsible block", () => ed.collapsible(), "▸", true],
    null,
    ["MD", "Show the Markdown text", () => ed.toggleRaw(), "raw"],
  ];
}

// Wraps `textarea` (which keeps the Markdown, so code that reads it still works) in the editor.
// options: placeholder, onBlur(), onKeydown(event), onImages(files), imagesInText
function mdEditor(textarea, options = {}) {
  const root = document.createElement("div");
  root.className = "md-editor";
  const bar = document.createElement("div");
  bar.className = "md-toolbar";
  bar.setAttribute("role", "toolbar");
  const surface = document.createElement("div");
  surface.className = "md md-surface";
  surface.contentEditable = "true";
  surface.spellcheck = true;
  surface.setAttribute("role", "textbox");
  surface.setAttribute("aria-multiline", "true");
  surface.dataset.placeholder = options.placeholder || "";
  textarea.before(root);
  root.append(bar, surface, textarea);
  textarea.hidden = true;
  document.execCommand("defaultParagraphSeparator", false, "p");
  let raw = false, dirty = false, busy = false, composing = false;

  const selection = () => window.getSelection();
  const inSurface = () => { const s = selection(); return s.rangeCount && surface.contains(s.anchorNode); };
  const closest = (selector) => {
    if (!inSurface()) return null;
    let n = selection().anchorNode;
    if (n.nodeType === 3) n = n.parentNode;
    const found = n.closest(selector);
    return found && surface.contains(found) ? found : null;
  };
  const changed = () => { dirty = true; textarea.value = htmlToMarkdown(surface); empty(); };
  const empty = () => surface.classList.toggle("is-empty", !surface.textContent.trim() && !surface.querySelector("img, hr, table, input, li, pre, blockquote, .collapse"));
  // The text under the editor: what was loaded until something is typed, then the typing.
  const value = () => {
    if (raw) return textarea.value;
    if (dirty) textarea.value = htmlToMarkdown(surface);
    return textarea.value;
  };
  // A command can leave the caret at the start of its block; this puts it back where it was.
  const keepCaret = (fn) => {
    const sel = selection();
    if (!inSurface() || !sel.isCollapsed) { fn(); return; }
    const mark = document.createElement("span");
    mark.dataset.caret = "";
    sel.getRangeAt(0).insertNode(mark);
    try { fn(); } finally {
      const found = surface.querySelector("[data-caret]");
      if (found) {
        const r = document.createRange();
        r.setStartBefore(found);
        r.collapse(true);
        found.remove();
        surface.normalize();
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
  };
  const insertHtml = (html) => document.execCommand("insertHTML", false, html);
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // A block that is last would leave no place under it to type.
  const tail = () => {
    const last = surface.lastElementChild;
    if (last && (last.matches(".collapse, table, pre, hr, blockquote") || last.tagName === "IMG")) {
      const p = document.createElement("p");
      p.append(document.createElement("br"));
      surface.append(p);
    }
  };
  // Text always goes in a paragraph: straight in the surface, each browser breaks its lines its own way.
  const seed = () => {
    if (surface.textContent || surface.querySelector(":scope > :not(br)")) return;
    const p = document.createElement("p");
    p.append(document.createElement("br"));
    surface.replaceChildren(p);
    if (document.activeElement === surface) caret(null);
  };
  const tidy = () => {
    seed();
    for (const li of surface.querySelectorAll("li.check")) {
      if (!li.querySelector(":scope > input[type=checkbox]")) li.prepend(checkbox());
    }
    tail();
  };
  const checkbox = () => {
    const c = document.createElement("input");
    c.type = "checkbox";
    c.contentEditable = "false";
    return c;
  };
  const load = (markdown_) => {
    textarea.value = markdown_;
    dirty = false;
    surface.innerHTML = raw ? "" : markdownToEditable(markdown_);
    if (!raw) { seed(); tail(); }
    empty();
    if (raw) options.fit && options.fit(textarea);
  };
  // Puts the caret after `offset` characters of text, or at the end.
  const caret = (offset) => {
    const r = document.createRange();
    let left = offset, set = false;
    if (offset != null) {
      const texts = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      for (let n = texts.nextNode(); n && !set; n = texts.nextNode()) {
        if (left <= n.length) { r.setStart(n, left); set = true; } else left -= n.length;
      }
    }
    if (!set) {
      // Inside the last block, not after it.
      let n = surface;
      while (n.lastChild && n.lastChild.nodeType === 1 && !/^(BR|IMG|HR|INPUT)$/.test(n.lastChild.tagName)) n = n.lastChild;
      const last = n.lastChild;
      if (last && last.nodeType === 3) r.setStart(last, last.length);
      else if (last && last.tagName === "BR") r.setStartBefore(last);
      else r.setStart(n, n.childNodes.length);
    }
    r.collapse(true);
    selection().removeAllRanges();
    selection().addRange(r);
    return r;
  };
  const focus = (offset) => {
    (raw ? textarea : surface).focus({ preventScroll: true });
    return raw ? null : caret(offset);
  };
  const focused = () => root.contains(document.activeElement);

  const api = {
    root, surface, textarea, closest, load, value, focus, focused,
    // Takes the place of `view`, which shows the same text, without the page moving: the caret
    // goes where `at`, a click, points, and stays under the pointer.
    open(view, text, at) {
      const scroller = scrollerOf(view), top = scroller.scrollTop;
      const offset = at ? textOffsetAt(view, at.clientX, at.clientY) : null;
      view.hidden = true;
      root.hidden = false;
      root.classList.add("is-active");
      load(text);
      const range = focus(offset);
      if (!at) return;
      scroller.scrollTop = top;
      const box = range && range.getClientRects()[0];
      if (box && offset != null) scroller.scrollTop += box.top + box.height / 2 - at.clientY;
    },
    blur() { if (focused()) document.activeElement.blur(); },
    get raw() { return raw; },
    toggleRaw() {
      const text = value();
      raw = !raw;
      textarea.hidden = !raw;
      surface.hidden = raw;
      root.classList.toggle("is-raw", raw);
      if (raw) { textarea.value = text; options.fit && options.fit(textarea); }
      else { surface.innerHTML = markdownToEditable(textarea.value); seed(); tail(); empty(); dirty = false; }
      bar.querySelector("[data-tool=raw]").setAttribute("aria-pressed", String(raw));
      for (const b of bar.querySelectorAll("button:not([data-tool=raw])")) b.disabled = raw;
      focus();
    },
    inlineCode() {
      const code = closest("code");
      if (code) { code.replaceWith(...code.childNodes); changed(); return; }
      const text = selection().toString();
      if (text) insertHtml(`<code>${esc(text)}</code>`);
    },
    checklist() {
      let li = closest("li");
      if (!li) { document.execCommand("insertUnorderedList"); li = closest("li"); }
      if (!li) return;
      li.classList.toggle("check");
      const box = li.querySelector(":scope > input[type=checkbox]");
      if (li.classList.contains("check")) { if (!box) li.prepend(checkbox()); } else if (box) box.remove();
    },
    // In a list, an item goes one level in (under the item above it) or out. Done by hand: the
    // browsers' own indent leaves lists inside list items, or items inside items.
    indent(back) {
      const li = closest("li");
      if (!li) { document.execCommand(back ? "outdent" : "indent"); return; }
      const sel = selection();
      const at = sel.anchorNode, offset = sel.anchorOffset;
      const list = li.parentNode;
      if (!back) {
        const above = li.previousElementSibling;
        if (!above) return;
        let inner = above.lastElementChild;
        if (!inner || (inner.tagName !== "UL" && inner.tagName !== "OL")) {
          inner = document.createElement(list.tagName.toLowerCase());
          above.append(inner);
        }
        inner.append(li);
      } else {
        const parent = list.parentNode;
        if (!parent || parent.tagName !== "LI") {
          // Out of the top list: the item becomes a paragraph.
          document.execCommand(list.tagName === "OL" ? "insertOrderedList" : "insertUnorderedList");
          return;
        }
        // The items after it go under it, so they keep their place.
        const after = [];
        for (let n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
        if (after.length) {
          let inner = li.lastElementChild;
          if (!inner || (inner.tagName !== "UL" && inner.tagName !== "OL")) {
            inner = document.createElement(list.tagName.toLowerCase());
            li.append(inner);
          }
          inner.append(...after);
        }
        parent.after(li);
        if (!list.children.length) list.remove();
      }
      const r = document.createRange();
      r.setStart(at, offset);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    },
    link() {
      const text = selection().toString();
      busy = true;
      const saved = inSurface() ? selection().getRangeAt(0).cloneRange() : null;
      const url = (window.prompt(tr("Link address"), "https://") || "").trim();
      busy = false;
      if (saved) { selection().removeAllRanges(); selection().addRange(saved); }
      if (!/^(https?:\/\/|mailto:)\S+$/.test(url)) return;
      if (text) document.execCommand("createLink", false, url);
      else insertHtml(`<a href="${esc(url).replace(/"/g, "&quot;")}">${esc(url)}</a>`);
    },
    table() {
      const cell = (tag, text) => `<${tag}>${text}</${tag}>`;
      const head = [1, 2, 3].map((i) => cell("th", esc(tr("Column {0}", i)))).join("");
      const row = `<tr>${"<td><br></td>".repeat(3)}</tr>`;
      insertHtml(`<div class="table"><table><thead><tr>${head}</tr></thead><tbody>${row}${row}</tbody></table></div><p><br></p>`);
    },
    // A box around the selected text, or an empty one, with its title ready to type over.
    collapsible() {
      const box = closest(".collapse");
      if (box) {
        const title = box.querySelector(":scope > .collapse-title");
        const body = box.querySelector(":scope > .collapse-body");
        const p = document.createElement("p");
        p.append(...title.childNodes);
        box.replaceWith(p, ...(body ? body.childNodes : []));
        changed();
        return;
      }
      const text = selection().toString();
      insertHtml(`<div class="collapse"><div class="collapse-title">${esc(tr("Details"))}</div><div class="collapse-body"><p>${text ? esc(text) : "<br>"}</p></div></div><p><br></p>`);
      const title = surface.querySelector(".collapse-title:not([data-seen])");
      for (const t of surface.querySelectorAll(".collapse-title")) t.dataset.seen = "";
      if (title) { const r = document.createRange(); r.selectNodeContents(title); selection().removeAllRanges(); selection().addRange(r); }
    },
    // An image Kanzo saved, in the text where the caret is.
    insertImage(file) {
      if (raw) {
        const at = textarea.selectionStart == null ? textarea.value.length : textarea.selectionStart;
        const text = `![image](images/${file})`;
        textarea.value = textarea.value.slice(0, at) + (at && textarea.value[at - 1] !== "\n" ? "\n" : "") + text + "\n" + textarea.value.slice(textarea.selectionEnd == null ? at : textarea.selectionEnd);
        options.fit && options.fit(textarea);
        return;
      }
      surface.focus();
      insertHtml(`<img src="./images/${file}" alt="image">`);
    },
  };

  for (const tool of editorTools(api)) {
    if (!tool) { bar.append(Object.assign(document.createElement("span"), { className: "md-gap" })); continue; }
    const [label, tip, run, name, own] = tool;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "md-tool";
    b.dataset.tool = name || label;
    b.textContent = label;
    b.title = tr(tip);
    b.setAttribute("aria-label", tr(tip));
    // The press must not take the focus from the text, or leaving it would save first.
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      if (!raw || name === "raw") {
        if (!raw) surface.focus();
        if (own || raw) run(); else keepCaret(run);
      }
      if (!raw) { tidy(); changed(); }
    });
    bar.append(b);
  }

  // An input method (Vietnamese, Chinese…) owns the text it is composing: changing the page under
  // it drops or doubles letters, so that waits until the word is done.
  surface.addEventListener("compositionstart", () => { composing = true; });
  surface.addEventListener("compositionend", () => { composing = false; tidy(); changed(); });
  surface.addEventListener("input", (e) => {
    if (composing || e.isComposing) { dirty = true; empty(); return; }
    tidy();
    changed();
  });
  textarea.addEventListener("input", () => { dirty = false; if (options.fit) options.fit(textarea); });
  // A checkbox ticked changes the text too.
  surface.addEventListener("change", changed);
  surface.addEventListener("keydown", (e) => {
    if (options.onKeydown) { options.onKeydown(e); if (e.defaultPrevented) return; }
    if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const cell = closest("td, th");
      if (closest("li")) { e.preventDefault(); api.indent(e.shiftKey); tidy(); changed(); }
      else if (cell) {
        e.preventDefault();
        const cells = [...cell.closest("table").querySelectorAll("th, td")];
        let next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
        if (!next && !e.shiftKey) {
          const row = cell.parentNode.cloneNode(true);
          for (const c of row.cells) c.innerHTML = "<br>";
          (cell.closest("tbody") || cell.closest("table")).append(row);
          next = row.cells[0];
          changed();
        }
        if (next) { const r = document.createRange(); r.selectNodeContents(next); r.collapse(false); selection().removeAllRanges(); selection().addRange(r); }
      }
    }
  });
  // Pasted text is read as Markdown; anything with a mark-up of its own comes in as plain text.
  surface.addEventListener("paste", (e) => {
    const images = options.onImages && typeof imagesIn === "function" ? imagesIn(e.clipboardData) : [];
    if (images.length) { e.preventDefault(); options.onImages(images); return; }
    const text = e.clipboardData && e.clipboardData.getData("text/plain");
    if (text == null) return;
    e.preventDefault();
    if (/\n/.test(text.trim()) || /^(#|>|[-*+]\s|\d+\.\s|```|:::)/.test(text)) insertHtml(markdownToEditable(text));
    else document.execCommand("insertText", false, text);
  });
  // A link is opened with Ctrl or a middle click, and a click in the text only edits.
  surface.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a");
    if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, "_blank", "noopener");
  });
  textarea.addEventListener("keydown", (e) => { if (options.onKeydown) options.onKeydown(e); });
  const active = () => afterPress(() => root.classList.toggle("is-active", focused()));
  root.addEventListener("focusin", active);
  root.addEventListener("focusout", (e) => {
    active();
    if (busy || root.contains(e.relatedTarget)) return;
    if (options.onBlur) options.onBlur();
  });
  seed();
  empty();
  return api;
}
