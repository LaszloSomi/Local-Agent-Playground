"use strict";
// Shared docx-js building blocks for the Sprint 4 manual.
const fs = require("fs");
const path = require("path");
const {
  Paragraph, TextRun, ExternalHyperlink, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, AlignmentType, ImageRun, HeadingLevel, TableLayoutType,
} = require("docx");

const C = {
  text: "202020", teal: "12666F", blue: "005A9E", grey: "595959", border: "CBD5DB",
  headFill: "EEF5F8", phBorder: "7F9AA5", phFill: "F4F8FA", link: "0563C1",
};
// Usable text width in DXA for A4 with 1134 DXA margins.
const WIDTH = { portrait: 9638, landscape: 14570 };
const BUILD_DIR = path.join(__dirname, "..", "build");
const state = { numRefs: [], figures: 0 };

// Inline markup: **bold**, ~~italic~~, `code`, [text](url)
const TOKEN = /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function run(text, o = {}) {
  return new TextRun({ text, bold: o.bold, italics: o.italics, size: o.size, color: o.color });
}

function rich(text, o = {}) {
  const out = [];
  for (const s of String(text).split(TOKEN)) {
    if (!s) continue;
    if (/^\*\*[^*]+\*\*$/.test(s)) { out.push(run(s.slice(2, -2), { ...o, bold: true })); continue; }
    if (/^~~[^~]+~~$/.test(s)) { out.push(run(s.slice(2, -2), { ...o, italics: true })); continue; }
    if (/^`[^`]+`$/.test(s)) {
      out.push(new TextRun({ text: s.slice(1, -1), font: "Consolas", size: o.codeSize || 20, color: o.color }));
      continue;
    }
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s);
    if (m) {
      out.push(new ExternalHyperlink({ link: m[2], children: [new TextRun({ text: m[1], style: "Hyperlink", size: o.size })] }));
      continue;
    }
    out.push(run(s, o));
  }
  return out;
}

function P(text, o = {}) {
  return new Paragraph({
    children: rich(text, o), alignment: o.align, keepNext: o.keepNext, keepLines: o.keepLines,
    spacing: o.spacing, indent: o.indent, pageBreakBefore: o.pageBreakBefore || undefined,
    border: o.border, shading: o.shading,
  });
}

const H1 = (t, o = {}) => new Paragraph({
  heading: HeadingLevel.HEADING_1, pageBreakBefore: o.pageBreak === false ? undefined : true,
  children: [new TextRun(t)],
});
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });

// Bold-lead paragraph, e.g. "Delivery rule: ..."
function lead(l, text, o = {}) {
  return new Paragraph({
    children: [run(`${l}: `, { bold: true, size: o.size }), ...rich(text, { size: o.size })],
    spacing: o.spacing || { after: 110 }, keepNext: o.keepNext, keepLines: true, indent: o.indent,
  });
}

function callout(l, text, o = {}) {
  return new Paragraph({
    children: [run(`${l}: `, { bold: true, color: C.teal }), ...rich(text)],
    border: { left: { style: BorderStyle.SINGLE, size: 10, space: 10, color: C.teal } },
    spacing: { before: 120, after: 160 }, indent: { left: 140 }, keepLines: true, keepNext: o.keepNext,
  });
}

// Activity label line, e.g. "LIVE BUILD  |  Lab administrator"
function label(kind, who) {
  return new Paragraph({
    children: [run(who ? `${kind}  |  ${who}` : kind, { bold: true, color: C.teal, size: 20 })],
    keepNext: true, spacing: { before: 160, after: 80 },
  });
}

// Consolas characters that fit one portrait code line, by font size in half-points.
const CODE_CHARS = { 19: 88, 18: 93, 17: 99, 16: 105 };

function code(src, o = {}) {
  const lines = Array.isArray(src) ? src : String(src).replace(/^\n+|\s+$/g, "").split("\n");
  const size = o.size || 19;
  const max = CODE_CHARS[size] || Math.floor(1672 / size);
  for (const ln of lines) if (ln.length > max) console.warn(`code(): ${ln.length} > ${max} chars at size ${size}: ${ln.slice(0, 60)}…`);
  return new Paragraph({
    children: lines.map((ln, i) => new TextRun({ text: ln, font: "Consolas", size, break: i ? 1 : undefined })),
    border: { left: { style: BorderStyle.SINGLE, size: 12, space: 10, color: C.blue } },
    shading: { type: ShadingType.CLEAR, color: "auto", fill: C.headFill },
    spacing: { before: 80, after: 140, line: 240 }, indent: { left: 160, right: 160 }, keepLines: true,
  });
}

function bullets(items, o = {}) {
  return items.map((it) => {
    const [t, level] = Array.isArray(it) ? it : [it, 0];
    return new Paragraph({ numbering: { reference: "bullets", level }, children: rich(t, o), spacing: { after: 70 }, keepNext: o.keepNext });
  });
}

// Returns a function that emits numbered items on one list; call it repeatedly to continue numbering
// across code boxes, tables and callouts. A step ending in ":" stays on the page with what follows it.
function stepper() {
  const ref = `num-${state.numRefs.length + 1}`;
  state.numRefs.push(ref);
  return (items) => {
    const out = [];
    for (const it of items) {
      // A string has a built-in .sub() method, so read sub-items from objects only.
      const [t, sub] = typeof it === "string" ? [it, []] : [it.t, it.sub || []];
      out.push(new Paragraph({
        numbering: { reference: ref, level: 0 }, children: rich(t), spacing: { after: 70 },
        keepNext: /:\s*$/.test(t) || undefined,
      }));
      for (const s of sub) {
        out.push(new Paragraph({ numbering: { reference: "bullets", level: 1 }, children: rich(s), spacing: { after: 50 } }));
      }
    }
    return out;
  };
}
const steps = (items) => stepper()(items);

// o.keep keeps a short table on one page: every row but the last is kept with the next.
function table(headers, rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  if (total !== WIDTH.portrait && total !== WIDTH.landscape) throw new Error(`Table widths sum to ${total} (headers: ${headers})`);
  for (const r of rows) if (r.length !== widths.length) throw new Error(`Row has ${r.length} cells, expected ${widths.length}: ${r[0]}`);
  const line = { style: BorderStyle.SINGLE, size: 4, color: C.border };
  const cell = (txt, i, head, keepNext) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: C.headFill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 90, bottom: 90, left: 100, right: 100 },
    children: String(txt ?? "").split("\n").map((ln) => new Paragraph({
      children: rich(ln, { size: 19, codeSize: 18, bold: head || (o.firstBold && i === 0) || undefined }),
      spacing: { before: 0, after: 35, line: 240 }, keepNext: keepNext || undefined,
    })),
  });
  const trs = [];
  if (headers) trs.push(new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, i, true, o.keep)) }));
  rows.forEach((r, ri) => trs.push(new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false, o.keep && ri < rows.length - 1)) })));
  return [
    new Table({
      width: { size: total, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED,
      borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
      rows: trs,
    }),
    new Paragraph({ children: [], spacing: { before: 0, after: 120 } }),
  ];
}

// Embeds a rendered diagram from docs/sprint4/build, scaled to fit maxW x maxH pixels.
function figure(file, maxW, maxH, title, o = {}) {
  const buf = fs.readFileSync(path.join(BUILD_DIR, file));
  const pw = buf.readUInt32BE(16), ph = buf.readUInt32BE(20);
  const s = Math.min(maxW / pw, maxH / ph);
  const width = Math.round(pw * s), height = Math.round(ph * s);
  const n = ++state.figures;
  const anchor = path.basename(file, ".png");
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, keepLines: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({
        type: "png", data: buf, transformation: { width, height },
        altText: { name: `Figure ${n}`, title: `Figure ${n}. ${title}`, description: o.alt || title },
      })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, keepLines: true, spacing: { before: 0, after: 200 },
      children: [run(`Figure ${n}. ${title}. Source: docs/00-diagrams.html#${anchor}`, { italics: true, color: C.grey, size: 18 })],
    }),
  ];
}

// Screenshot placeholder block with reading guidance.
function visual(v) {
  const dash = { style: BorderStyle.DASHED, size: 8, space: 8, color: C.phBorder };
  const box = (children, line = 260) => new Paragraph({
    children, alignment: AlignmentType.CENTER, keepNext: true, keepLines: true,
    border: { top: dash, bottom: dash, left: dash, right: dash },
    shading: { type: ShadingType.CLEAR, color: "auto", fill: C.phFill },
    spacing: { before: 0, after: 0, line }, indent: { left: 120, right: 120 },
  });
  const out = [new Paragraph({
    children: [run(`Visual checkpoint  |  ${v.title}`, { bold: true, color: C.teal, size: 24 })],
    spacing: { before: 240, after: 100, line: 240 }, keepNext: true, keepLines: true,
  })];
  if (v.route) {
    out.push(new Paragraph({
      children: [run("Live route: ", { bold: true, size: 18 }), ...rich(v.route, { size: 18, codeSize: 17 })],
      keepNext: true, spacing: { after: 100 },
    }));
  }
  out.push(
    box([run("", { size: 18 })], 600),
    box([run(`SCREENSHOT PLACEHOLDER  |  ${v.title}`, { bold: true, color: C.grey, size: 20 })]),
    box([run("Capture: ", { bold: true, color: C.grey, size: 18 }), ...rich(v.capture, { color: C.grey, size: 18, codeSize: 17 })]),
    box([run("Suggested file name: ", { bold: true, color: C.grey, size: 18 }), new TextRun({ text: v.file, font: "Consolas", size: 17, color: C.grey })]),
    box([run("", { size: 18 })], 600),
  );
  let first = true;
  for (const [k, t] of [["Read the screen", v.read], ["Verify in your tenant", v.verify], ["Evidence limit", v.limit], ["Discuss", v.discuss]]) {
    if (!t) continue;
    out.push(new Paragraph({
      children: [run(`${k}: `, { bold: true, size: 20 }), ...rich(t, { size: 20, codeSize: 18 })],
      spacing: { before: first ? 140 : 0, after: 70 }, keepLines: true,
    }));
    first = false;
  }
  return out;
}

// Borderless two-column layout (figure beside text). Add a spacer paragraph after it.
function twoCol(left, right, widths) {
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const sides = { top: none, bottom: none, left: none, right: none };
  const cell = (children, w) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: sides, margins: { top: 0, bottom: 0, left: 80, right: 80 }, children });
  return new Table({
    width: { size: widths[0] + widths[1], type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED,
    borders: { ...sides, insideHorizontal: none, insideVertical: none },
    rows: [new TableRow({ cantSplit: true, children: [cell(left.flat(Infinity), widths[0]), cell(right.flat(Infinity), widths[1])] })],
  });
}

const spacer = (after = 120) => new Paragraph({ children: [], spacing: { before: 0, after } });

module.exports = {
  C, WIDTH, state, run, rich, P, H1, H2, H3, lead, callout, label, code, bullets,
  stepper, steps, table, figure, visual, twoCol, spacer,
};
