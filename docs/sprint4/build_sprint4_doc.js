"use strict";
// Builds the Sprint 4 learning-lab manual with docx-js.
// Usage: node docs/sprint4/build_sprint4_doc.js [--output <file.docx>]
// Run docs/sprint4/Build-Sprint4Doc.ps1 instead to render the diagrams first and update the table of contents in Word.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Header, Footer, PageNumber, AlignmentType, BorderStyle,
  LevelFormat, PageOrientation,
} = require("docx");

const SRC = path.join(__dirname, "src");
const { C, state } = require(path.join(SRC, "helpers"));
const front = require(path.join(SRC, "front"));
const { architecture } = require(path.join(SRC, "architecture"));
const { requirements } = require(path.join(SRC, "requirements"));
const { setup } = require(path.join(SRC, "setup"));
const { validation } = require(path.join(SRC, "validation"));
const { appendices } = require(path.join(SRC, "appendices"));

const TITLE = "A365 Sprint 4 - SDK and agent identity";
const argOut = process.argv.indexOf("--output");
const OUT = path.resolve(argOut > -1 ? process.argv[argOut + 1] : path.join(__dirname, "build", `${TITLE}.docx`));

// Build the content first: each stepper() registers a numbering reference that the Document needs up front.
const part1 = [front.cover(), front.contents(), front.execSummary(), front.howToUse()].flat(Infinity);
const part2 = [architecture()].flat(Infinity);
const part3 = [requirements(), setup(), validation(), appendices()].flat(Infinity);

const A4 = { width: 11906, height: 16838 };
const margin = { top: 1134, right: 1134, bottom: 1134, left: 1134, header: 520, footer: 520 };
const portrait = { size: A4, margin };
const landscape = { size: { ...A4, orientation: PageOrientation.LANDSCAPE }, margin };

const header = () => new Header({
  children: [new Paragraph({
    children: [new TextRun({ text: "AGENT 365  |  SPRINT 4 · SDK AND AGENT IDENTITY", bold: true, color: C.teal, size: 17 })],
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 4, color: C.teal } },
    spacing: { after: 0 },
  })],
});
const footer = () => new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.RIGHT, spacing: { after: 0 },
    children: [
      new TextRun({ text: "Learning lab  |  v0.1  |  Page ", color: C.grey, size: 17 }),
      new TextRun({ children: [PageNumber.CURRENT], color: C.grey, size: 17 }),
    ],
  })],
});
const blank = (Kind) => new Kind({ children: [new Paragraph({ children: [] })] });

const heading = (size, before, after, level) => ({
  run: { font: "Arial", bold: true, size, color: C.text },
  paragraph: { spacing: { before, after }, keepNext: true, keepLines: true, outlineLevel: level },
});

const indent = (left, hanging) => ({ paragraph: { indent: { left, hanging } } });

const doc = new Document({
  creator: "Lighthouse PoV",
  lastModifiedBy: "Lighthouse PoV",
  title: TITLE,
  subject: "Agent 365 learning lab: register, observe and protect a customer-built agent",
  description: "Lighthouse PoV Sprint 4 walkthrough for the Local-Agent-Playground reference agent.",
  styles: {
    default: {
      document: { run: { font: "Arial", size: 22, color: C.text }, paragraph: { spacing: { after: 110, line: 270 } } },
      heading1: heading(36, 100, 220, 0),
      heading2: heading(27, 220, 110, 1),
      heading3: heading(23, 150, 80, 2),
      hyperlink: { run: { color: C.link, underline: { type: "single" } } },
    },
  },
  numbering: {
    config: [
      {
        reference: "bullets",
        levels: [
          { level: 0, format: LevelFormat.BULLET, text: "\u2022", alignment: AlignmentType.LEFT, style: indent(350, 220) },
          { level: 1, format: LevelFormat.BULLET, text: "\u2013", alignment: AlignmentType.LEFT, style: indent(700, 220) },
        ],
      },
      ...state.numRefs.map((reference) => ({
        reference,
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: indent(350, 280) }],
      })),
    ],
  },
  sections: [
    {
      properties: { page: portrait, titlePage: true },
      headers: { default: header(), first: blank(Header) },
      footers: { default: footer(), first: blank(Footer) },
      children: part1,
    },
    { properties: { page: landscape }, headers: { default: header() }, footers: { default: footer() }, children: part2 },
    { properties: { page: portrait }, headers: { default: header() }, footers: { default: footer() }, children: part3 },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, buf);
  console.log(`Wrote ${OUT} (${Math.round(buf.length / 1024)} KB, ${state.figures} figures, ${state.numRefs.length} numbered lists)`);
});
