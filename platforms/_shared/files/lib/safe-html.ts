/*
  Turns HTML from a content platform (WordPress, Shopify) into a small tree of allowed tags. The page builds
  React elements from the tree (components/SafeHtml.tsx), so no string is ever put into
  the page as HTML. A tag or attribute that is not on the lists below is dropped. Text is
  kept as text, and React escapes it.

  This file has no imports, so the checks in scripts/fixtures/ can run it with Node.
*/

export type HtmlNode = string | { tag: string; props: Record<string, string | number>; children: HtmlNode[] };

const ALLOWED = new Set([
  "p", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "a", "strong", "b", "em", "i", "u", "s", "del", "ins", "mark", "small",
  "blockquote", "cite", "q", "figure", "figcaption", "img", "br", "hr", "code", "pre", "kbd", "sup", "sub", "span", "div",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "dl", "dt", "dd",
]);
const VOID = new Set(["br", "hr", "img"]);
// Dropped together with everything inside them.
const REMOVED = new Set(["script", "style", "iframe", "noscript", "svg", "math", "form", "object", "embed", "template", "video", "audio", "canvas", "select", "textarea", "button", "head", "title"]);
// The page title is the one h1, so an h1 inside the content becomes an h2.
const RENAMED: Record<string, string> = { h1: "h2" };

const MAX_NODES = 20000;
const MAX_DEPTH = 60;

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", copy: "©",
  reg: "®", trade: "™", times: "×", euro: "€", pound: "£", deg: "°", middot: "·", bull: "•",
};

/** Decodes numeric and the common named entities. An unknown one is left as written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,10});/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
      return String.fromCodePoint(code);
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

/** HTML as plain text: tags removed, entities decoded, white space joined. For titles and excerpts. */
export function plainText(html: string): string {
  // One pass from left to right, so a long piece of broken HTML costs no more than a good one.
  let visible = "";
  let at = 0;
  while (at < html.length) {
    const lt = html.indexOf("<", at);
    if (lt === -1) {
      visible += html.slice(at);
      break;
    }
    visible += html.slice(at, lt) + " ";
    // A comment, script or style that never ends takes the rest with it, as in a browser.
    at = html.length;
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      if (end !== -1) at = end + 3;
      continue;
    }
    const block = /^<(script|style)\b/i.exec(html.slice(lt, lt + 8));
    if (block) {
      const close = new RegExp(`</${block[1]}\\s*>`, "gi");
      close.lastIndex = lt;
      const found = close.exec(html);
      if (found) at = found.index + found[0].length;
      continue;
    }
    const gt = html.indexOf(">", lt + 1);
    if (gt !== -1) at = gt + 1;
    else visible += html.slice(lt); // a "<" with no ">" after it is text: "1 < 2"
  }
  return decodeEntities(visible).replace(/\s+/g, " ").trim();
}

// Control characters and spaces are removed before the check, so "java\nscript:" cannot pass.
// An address that starts "//" or "/\" points at another site, so it is not a local one.
const squeeze = (value: string) => value.replace(/[\u0000- \u007f-\u009f]/g, "");
const safeHref = (value: string) => /^(https?:\/\/|mailto:|tel:|\/(?![\/\\])|#)/i.test(squeeze(value));
const safeSrc = (value: string) => /^(https?:\/\/|\/(?![\/\\]))/i.test(squeeze(value));
// What is written into the page: control characters gone, a space inside the address kept as %20.
const tidy = (value: string) => value.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().replace(/ /g, "%20");
const whole = (value: string, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : null;
};

function readAttributes(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/([a-zA-Z][a-zA-Z0-9:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    const name = m[1].toLowerCase();
    if (!(name in out)) out[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** The attributes a tag may keep. Everything else, with class, id, style and on*, is dropped. */
function allowedProps(tag: string, attrs: Record<string, string>): Record<string, string | number> | null {
  const props: Record<string, string | number> = {};
  if (tag === "a") {
    if (attrs.href && safeHref(attrs.href)) {
      props.href = tidy(attrs.href);
      if (/^https?:\/\//i.test(String(props.href))) props.rel = "noopener noreferrer";
    }
  } else if (tag === "img") {
    // A picture with no usable address is left out.
    if (!attrs.src || !safeSrc(attrs.src)) return null;
    props.src = tidy(attrs.src);
    props.alt = attrs.alt ?? "";
    const width = whole(attrs.width ?? "", 20000);
    const height = whole(attrs.height ?? "", 20000);
    if (width && height) {
      props.width = width;
      props.height = height;
    }
    props.loading = "lazy";
    props.decoding = "async";
  } else if (tag === "td" || tag === "th") {
    const colSpan = whole(attrs.colspan ?? "", 100);
    const rowSpan = whole(attrs.rowspan ?? "", 1000);
    if (colSpan) props.colSpan = colSpan;
    if (rowSpan) props.rowSpan = rowSpan;
  } else if (tag === "ol") {
    const start = whole(attrs.start ?? "", 100000);
    if (start) props.start = start;
  }
  return props;
}

/**
 * The allowed part of a piece of HTML, as a tree. It reads the text once from left to right.
 * Like a browser, it drops what follows a tag or comment that never ends.
 */
export function parseHtml(html: string): HtmlNode[] {
  const rootChildren: HtmlNode[] = [];
  const stack: Array<{ tag: string; children: HtmlNode[] }> = [{ tag: "", children: rootChildren }];
  let count = 0;
  let removing = ""; // the REMOVED tag we are inside, if any
  let removingDepth = 0;
  let last = 0;

  const top = () => stack[stack.length - 1];
  const addText = (raw: string) => {
    if (!raw || removing || count >= MAX_NODES) return;
    const text = decodeEntities(raw);
    if (text) {
      top().children.push(text);
      count++;
    }
  };

  const NAME = /[a-zA-Z][a-zA-Z0-9]*/y;
  let at = 0;
  while (at < html.length) {
    const lt = html.indexOf("<", at);
    if (lt === -1) break;
    if (html.startsWith("<!--", lt)) {
      addText(html.slice(last, lt));
      const end = html.indexOf("-->", lt + 4);
      last = at = end === -1 ? html.length : end + 3;
      continue;
    }
    const closing = html[lt + 1] === "/";
    NAME.lastIndex = lt + (closing ? 2 : 1);
    const named = NAME.exec(html);
    if (!named) {
      at = lt + 1; // a "<" that starts no tag is text
      continue;
    }
    // The tag ends at the first ">" outside quotes.
    const from = NAME.lastIndex;
    let end = -1;
    let quote = "";
    for (let i = from; i < html.length; i++) {
      const c = html[i];
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ">") {
        end = i;
        break;
      }
    }
    addText(html.slice(last, lt));
    if (end === -1) {
      last = html.length;
      break;
    }
    const attributes = html.slice(from, end);
    last = at = end + 1;
    const name = named[0].toLowerCase();

    if (removing) {
      if (name === removing) {
        removingDepth += closing ? -1 : 1;
        if (removingDepth === 0) removing = "";
      }
      continue;
    }
    if (REMOVED.has(name)) {
      if (!closing && !/\/\s*$/.test(attributes)) {
        removing = name;
        removingDepth = 1;
      }
      continue;
    }

    const tag = RENAMED[name] ?? name;
    if (!ALLOWED.has(tag)) continue; // unknown tag: dropped, what is inside it stays

    if (closing) {
      // Close up to the nearest open tag of this name. A stray closing tag is ignored.
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (count >= MAX_NODES) continue;
    const props = allowedProps(tag, readAttributes(attributes));
    if (!props) continue;
    const node = { tag, props, children: [] as HtmlNode[] };
    top().children.push(node);
    count++;
    if (!VOID.has(tag) && stack.length < MAX_DEPTH) stack.push(node);
  }
  addText(html.slice(last));
  return rootChildren;
}
