import { Fragment, type ReactNode } from "react";
import type { PerseusRenderer } from "@/api/khan";
import { renderTex } from "./tex";

type Images = PerseusRenderer["images"];

export type MarkdownProps = {
  content: string;
  /** Renders a [[☃ id]] placeholder. Alone on its line it becomes a block, otherwise it is inline. */
  renderWidget?: (id: string) => ReactNode;
  images?: Images;
};

type Ctx = { renderWidget?: (id: string) => ReactNode; images: Images };
type Read = [ReactNode, number];

// Private-use characters stand in for math and widgets while inline markdown runs,
// so `*` or `_` inside TeX, and bold spans around math, behave.
const SLOT_OPEN = "";
const SLOT_CLOSE = "";
const SLOT_SPLIT_RE = /(\d+)/;
const SLOT_RE = /^(\d+)$/;
const WIDGET_RE = /\[\[☃ ([^\]]+?)\]\]/g;
const BLOCK_WIDGET_RE = /^\[\[☃ ([^\]]+?)\]\]$/;
const INLINE_RE = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|\*(?!\s)([^*\n]+?)\*/g;
const HEADING_RE = /^(#{1,6})\s*(.*)$/;
const LIST_ITEM_RE = /^\s*([-*]|\d+\.)\s+(.*)$/;
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const DISPLAY_MATH_RE = /^\$([^$]+)\$$/;
const GRAPHIE_PREFIX = "web+graphie://";

/** Khan's `web+graphie://` image links point at SVGs on its S3 bucket. */
export function resolveImageUrl(url: string): string {
  return url.startsWith(GRAPHIE_PREFIX) ? `https://${url.slice(GRAPHIE_PREFIX.length)}.svg` : url;
}

export function Markdown({ content, renderWidget, images = {} }: MarkdownProps) {
  return <>{blocks(content, { renderWidget, images })}</>;
}

// ---------------------------------------------------------------- blocks

function blocks(src: string, ctx: Ctx): ReactNode[] {
  const lines = src.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!at(lines, i).trim()) {
      i++;
      continue;
    }
    const [node, next] = readBlock(lines, i, ctx);
    out.push(keyed(node, out.length));
    i = next;
  }
  return out;
}

function readBlock(lines: string[], i: number, ctx: Ctx): Read {
  return (
    readHeading(lines, i, ctx) ??
    readBlockWidget(lines, i, ctx) ??
    readQuote(lines, i, ctx) ??
    readList(lines, i, ctx) ??
    readTable(lines, i, ctx) ??
    readParagraph(lines, i, ctx)
  );
}

function readHeading(lines: string[], i: number, ctx: Ctx): Read | null {
  const m = HEADING_RE.exec(at(lines, i));
  if (!m) return null;
  const level = m[1]?.length ?? 1;
  const Tag = level === 1 ? "h2" : level === 2 ? "h3" : "h4";
  return [<Tag className="perseus-heading">{renderInline(m[2] ?? "", ctx)}</Tag>, i + 1];
}

function readBlockWidget(lines: string[], i: number, ctx: Ctx): Read | null {
  const id = BLOCK_WIDGET_RE.exec(at(lines, i).trim())?.[1];
  if (id === undefined) return null;
  return [<div className="perseus-block">{ctx.renderWidget?.(id)}</div>, i + 1];
}

function readQuote(lines: string[], i: number, ctx: Ctx): Read | null {
  if (!at(lines, i).trimStart().startsWith(">")) return null;
  let end = i;
  while (end < lines.length && at(lines, end).trimStart().startsWith(">")) end++;
  const inner = lines
    .slice(i, end)
    .map((line) => line.replace(/^\s*>\s?/, ""))
    .join("\n");
  return [<blockquote className="perseus-quote">{blocks(inner, ctx)}</blockquote>, end];
}

function readList(lines: string[], i: number, ctx: Ctx): Read | null {
  if (!LIST_ITEM_RE.test(at(lines, i))) return null;
  const ordered = /^\s*\d/.test(at(lines, i));
  const items: string[] = [];
  let end = i;
  for (; end < lines.length; end++) {
    const line = at(lines, end);
    const item = LIST_ITEM_RE.exec(line);
    if (item) {
      items.push(item[2] ?? "");
    } else if (/^\s/.test(line) && line.trim() && items.length > 0) {
      // Indented continuation line belongs to the previous item.
      const last = items.length - 1;
      items[last] = `${items[last] ?? ""}\n${line.trim()}`;
    } else {
      break;
    }
  }
  const Tag = ordered ? "ol" : "ul";
  return [
    <Tag className="perseus-list">
      {items.map((text, k) => (
        <li key={k}>{renderInline(text, ctx)}</li>
      ))}
    </Tag>,
    end,
  ];
}

function readTable(lines: string[], i: number, ctx: Ctx): Read | null {
  const header = at(lines, i);
  if (!header.includes("|") || !TABLE_SEPARATOR_RE.test(at(lines, i + 1))) return null;
  let end = i + 2;
  while (end < lines.length && at(lines, end).includes("|")) end++;
  const head = splitRow(header);
  const rows = lines.slice(i + 2, end).map(splitRow);
  return [
    <div className="perseus-table-wrap">
      <table className="perseus-table">
        <thead>
          <tr>
            {head.map((cell, k) => (
              <th key={k}>{renderInline(cell, ctx)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, k) => (
                <td key={k}>{renderInline(cell, ctx)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    end,
  ];
}

/** Splits a table row on pipes, ignoring pipes inside $...$ (for |x|) and escaped \|. */
function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let inMath = false;
  for (let k = 0; k < line.length; k++) {
    const ch = line.charAt(k);
    if (ch === "\\") {
      cell += ch + line.charAt(k + 1);
      k++;
      continue;
    }
    if (ch === "$") inMath = !inMath;
    if (ch === "|" && !inMath) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  if (cells[0] === "") cells.shift();
  if (cells[cells.length - 1] === "") cells.pop();
  return cells;
}

function readParagraph(lines: string[], i: number, ctx: Ctx): Read {
  let end = i + 1;
  while (end < lines.length && at(lines, end).trim() && !startsBlock(at(lines, end))) end++;
  const text = lines.slice(i, end).join("\n").trim();
  // A lone $...$ on its own line is display math.
  const display = DISPLAY_MATH_RE.exec(text)?.[1];
  if (display !== undefined) {
    return [<div className="perseus-block"><Tex tex={display} display /></div>, end];
  }
  return [<div className="perseus-p">{renderInline(text, ctx)}</div>, end];
}

function startsBlock(line: string): boolean {
  return (
    HEADING_RE.test(line) ||
    BLOCK_WIDGET_RE.test(line.trim()) ||
    line.trimStart().startsWith(">") ||
    LIST_ITEM_RE.test(line)
  );
}

// ---------------------------------------------------------------- inline

function renderInline(text: string, ctx: Ctx): ReactNode[] {
  const slots: ReactNode[] = [];
  return inline(extractWidgets(extractMath(text, slots), ctx, slots), ctx, slots);
}

/** Replaces each $...$ span with a slot. `\$` is a literal dollar sign. */
function extractMath(text: string, slots: ReactNode[]): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const end = text.charAt(i) === "$" ? mathEnd(text, i + 1) : -1;
    if (text.startsWith("\\$", i)) {
      out += "$";
      i += 2;
    } else if (end !== -1) {
      const tex = text.slice(i + 1, end);
      out += slot(slots, <Tex tex={tex} display={tex.includes("\\begin{align}")} />);
      i = end + 1;
    } else {
      out += text.charAt(i);
      i++;
    }
  }
  return out;
}

/** Index of the `$` closing a math span whose body starts at `from`, or -1. */
function mathEnd(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    if (text.startsWith("\\$", j)) {
      j++;
      continue;
    }
    if (text.charAt(j) === "$") return j === from ? -1 : j;
  }
  return -1;
}

function extractWidgets(text: string, ctx: Ctx, slots: ReactNode[]): string {
  return text.replace(WIDGET_RE, (_match: string, id: string) => slot(slots, ctx.renderWidget?.(id) ?? null));
}

function slot(slots: ReactNode[], node: ReactNode): string {
  slots.push(node);
  return `${SLOT_OPEN}${slots.length - 1}${SLOT_CLOSE}`;
}

function inline(text: string, ctx: Ctx, slots: ReactNode[]): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const start = m.index ?? 0;
    pushText(nodes, text.slice(last, start), slots);
    nodes.push(keyed(inlineToken(m, ctx, slots), nodes.length));
    last = start + m[0].length;
  }
  pushText(nodes, text.slice(last), slots);
  return nodes;
}

function inlineToken(m: RegExpMatchArray, ctx: Ctx, slots: ReactNode[]): ReactNode {
  const [, imageAlt, imageSrc, linkText, linkHref, bold, italic] = m;
  if (imageSrc !== undefined) return <Image src={imageSrc} alt={imageAlt ?? ""} images={ctx.images} />;
  if (linkHref !== undefined) return <Link href={linkHref}>{inline(linkText ?? "", ctx, slots)}</Link>;
  if (bold !== undefined) return <strong>{inline(bold, ctx, slots)}</strong>;
  return <em>{inline(italic ?? "", ctx, slots)}</em>;
}

/** Plain text, with slot placeholders swapped for their nodes and newlines turned into line breaks. */
function pushText(nodes: ReactNode[], text: string, slots: ReactNode[]): void {
  for (const part of text.split(SLOT_SPLIT_RE)) {
    const slotIndex = SLOT_RE.exec(part)?.[1];
    if (slotIndex !== undefined) {
      nodes.push(keyed(slots[Number(slotIndex)], nodes.length));
      continue;
    }
    part.split("\n").forEach((line, k) => {
      if (k > 0) nodes.push(keyed(<br />, nodes.length));
      if (line) nodes.push(keyed(line, nodes.length));
    });
  }
}

function Tex({ tex, display }: { tex: string; display: boolean }) {
  const html = renderTex(tex, display);
  return display ? (
    <div className="perseus-display-math" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}

function Image({ src, alt, images }: { src: string; alt: string; images: Images }) {
  const size = images[src];
  return (
    <img className="perseus-img" src={resolveImageUrl(src)} alt={alt} width={size?.width} height={size?.height} />
  );
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  if (!/^https?:\/\//i.test(href)) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

// ---------------------------------------------------------------- helpers

function at(lines: string[], k: number): string {
  return lines[k] ?? "";
}

function keyed(node: ReactNode, key: number): ReactNode {
  return <Fragment key={key}>{node}</Fragment>;
}
