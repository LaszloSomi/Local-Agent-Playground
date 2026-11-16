// Build current slides from slides.json. Use Build-Deck.ps1 to preserve existing appendix slides.
// Usage: node docs/deck/build_deck.js [--output file.pptx] [--appendix]
const fs = require("fs");
const path = require("path");
const { parseArgs } = require("node:util");
const pptxgen = require("pptxgenjs");

const here = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(here, "build", "slides.json"), "utf8"));
const { values } = parseArgs({ options: { output: { type: "string" }, appendix: { type: "boolean" } } });
const out = values.output ? path.resolve(values.output) : path.join(here, "build", "current-slides.pptx");

// Light palette shared with export_diagrams.py so rebuilds preserve the deck styling.
const C = {
  bg: "F7F4EF", panel: "FCFBF8", surface: "FFFFFF", text: "242424", muted: "5C5C5C",
  soft: "6F6F6F", accent: "B11F4B", accentFg: "FFFFFF", purview: "0078D4", otel: "666666",
};
const FONT = "Segoe UI";
const W = 13.333, H = 7.5, M = 0.5;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Agent 365 Demo";
pres.title = "Agent 365 third-party agent registry demo: diagrams";
pres.addSection({ title: "Current walkthrough" });

function fit(imgW, imgH, boxW, boxH) {
  const s = Math.min(boxW / imgW, boxH / imgH);
  return { w: imgW * s, h: imgH * s };
}

function header(slide, num, title) {
  slide.background = { color: C.bg };
  slide.addShape(pres.shapes.OVAL, { x: M, y: 0.38, w: 0.56, h: 0.56, fill: { color: C.accent }, line: { color: C.accent } });
  slide.addText(String(num), { x: M, y: 0.38, w: 0.56, h: 0.56, margin: 0, align: "center", valign: "middle",
    fontFace: FONT, fontSize: 20, bold: true, color: C.accentFg });
  slide.addText(title, { x: M + 0.75, y: 0.3, w: W - 2 * M - 0.75, h: 0.72, margin: 0, valign: "middle",
    fontFace: FONT, fontSize: title.length > 52 ? 24 : 28, bold: true, color: C.text });
}

function footer(slide, src) {
  if (!src) return;
  slide.addText(src, { x: M, y: H - 0.42, w: W - 2 * M, h: 0.3, margin: 0, fontFace: FONT, fontSize: 10, color: C.soft });
}

function legendRuns(legend, inline) {
  return legend.map((t, i) => {
    const isPurview = /purview/i.test(t.split(":")[0]);
    const last = i === legend.length - 1;
    return [
      { text: isPurview ? "\u25A0  " : "\u25A1  ", options: { color: isPurview ? C.purview : C.otel, bold: true } },
      { text: t + (inline && !last ? "        " : ""), options: { color: C.muted, breakLine: !inline && !last } },
    ];
  }).flat();
}

function talkSize(talk, area) {
  // Rough chars-per-square-inch budget so long talk tracks step down instead of overflowing.
  const density = talk.length / area;
  return density > 95 ? 12 : density > 70 ? 13 : 14;
}

function talkPanel(slide, x, y, w, h, talk, legend) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: C.panel }, line: { color: C.panel } });
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w: 0.07, h, fill: { color: C.accent }, line: { color: C.accent } });
  const paras = talk.split(/\n+/).filter(Boolean);
  const legH = legend.length ? 0.32 * legend.length + 0.25 : 0;
  const textH = h - 0.3 - legH;
  const size = talkSize(talk, (w - 0.45) * (textH - 0.3));
  const runs = [{ text: "Talk track", options: { bold: true, color: C.accent, fontSize: 13, breakLine: true } }];
  paras.forEach((p, i) => runs.push({ text: p, options: { color: C.text, fontSize: size, breakLine: i < paras.length - 1 } }));
  slide.addText(runs, { x: x + 0.25, y: y + 0.15, w: w - 0.45, h: textH, valign: "top", margin: 0,
    fontFace: FONT, paraSpaceAfter: 6 });
  if (legend.length) {
    slide.addText(legendRuns(legend, false), { x: x + 0.25, y: y + h - legH - 0.1, w: w - 0.45, h: legH, margin: 0,
      valign: "bottom", fontFace: FONT, fontSize: 11 });
  }
}

// ---- Title slide -----------------------------------------------------------
{
  const s = pres.addSlide({ sectionTitle: "Current walkthrough" });
  s.background = { color: C.bg };
  s.addText("Agent 365", { x: M + 0.3, y: 1.3, w: 8, h: 0.6, margin: 0, fontFace: FONT, fontSize: 22, bold: true, color: C.accent });
  s.addText("Third-party agent registry demo", { x: M + 0.3, y: 1.9, w: 11, h: 1.0, margin: 0, fontFace: FONT, fontSize: 44, bold: true, color: C.text });
  s.addText("A local LangGraph agent registered in Microsoft Entra Agent ID, instrumented with the Agent 365 Observability SDK and protected by the Purview SDK.",
    { x: M + 0.3, y: 2.95, w: 10.5, h: 0.9, margin: 0, fontFace: FONT, fontSize: 18, color: C.muted });
  const steps = [["1", "Entra integration", "Agent 365 skill + MSAL OBO", C.accent],
                 ["2", "Observability SDK", "OpenTelemetry to Agent 365", C.otel],
                 ["3", "Purview SDK", "processContent DLP verdicts", C.purview]];
  const cw = 3.7, gap = 0.35, y = 4.55;
  steps.forEach(([n, t, d, col], i) => {
    const x = M + 0.3 + i * (cw + gap);
    s.addShape(pres.shapes.RECTANGLE, { x, y, w: cw, h: 1.45, fill: { color: C.panel }, line: { color: C.panel } });
    s.addShape(pres.shapes.RECTANGLE, { x, y, w: cw, h: 0.08, fill: { color: col }, line: { color: col } });
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.35, w: 0.62, h: 0.62, fill: { color: col }, line: { color: col } });
    s.addText(n, { x: x + 0.25, y: y + 0.35, w: 0.62, h: 0.62, margin: 0, align: "center", valign: "middle", fontFace: FONT, fontSize: 22, bold: true, color: C.accentFg });
    s.addText(t, { x: x + 1.05, y: y + 0.3, w: cw - 1.2, h: 0.45, margin: 0, fontFace: FONT, fontSize: 17, bold: true, color: C.text });
    s.addText(d, { x: x + 1.05, y: y + 0.75, w: cw - 1.2, h: 0.4, margin: 0, fontFace: FONT, fontSize: 13, color: C.muted });
  });
  s.addText("Agents: {{AGENT_NAME}}-1 (:8000) · {{AGENT_NAME}} (:8001) · {{AGENT_NAME}}-3 (:8002)",
    { x: M + 0.3, y: H - 0.75, w: 11, h: 0.35, margin: 0, fontFace: FONT, fontSize: 12, color: C.soft });
  s.addNotes("Agent 365 third-party agent registry demo. Build order: 1 Entra integration, 2 Observability SDK, 3 Purview SDK.");
}

// ---- Diagram slides -------------------------------------------------------
const orderedSlides = [...data.slides].sort((a, b) => {
  if (a.id === "d11") return -1;
  if (b.id === "d11") return 1;
  return 0;
});
orderedSlides.forEach(d => {
  const s = pres.addSlide({ sectionTitle: "Current walkthrough" });
  const num = Number(d.id.slice(1));
  header(s, num, d.title);
  footer(s, d.src);
  const top = 1.15, bottom = H - 0.6, availH = bottom - top;
  const ratio = d.w / d.h;
  const hasTalk = !!d.talk;
  let deckNotes = "";

  if (d.id === "d11") {
    // The comparison has its own labels and caveats; keep the narration in notes.
    const box = fit(d.w, d.h, W - 2 * M, availH);
    s.addImage({ path: d.png, x: (W - box.w) / 2, y: top + (availH - box.h) / 2,
      w: box.w, h: box.h, altText: d.title });
  } else if (d.id === "d4") {
    // The full setup flowchart is too dense to read at presentation size.
    const steps = [
      ["Run locally", "No tenant required", "setup.ps1 + run.ps1\n\nPython / Ollama / Jaeger\n\n{{AGENT_NAME}}-1 on port 8000\nNo sign-in or cloud export"],
      ["Register", "Microsoft's guided skills", "az login --tenant ...\nRegister-Agent.ps1\n\na365-setup\n> make-a365-agent\n\n{{AGENT_NAME}} on port 8001\nNew-AgentInstance.ps1\nadds {{AGENT_NAME}}-3 (:8002)"],
      ["Wire Entra", "Launcher runs this next", "Configure-Entra.ps1\n\nWeb client + user scope\nTenant-wide consent\nInherited Purview + OTel\nWrite .env\n\nSign in and chat"],
      ["Verify + policy", "Collect evidence first", "Test-Readiness.ps1 -Tenant\n\nEntra Agent ID + registry\nDefender / Purview / MAC\n\nDLP policy applied: {{AGENT_NAME}}-3\n{{AGENT_NAME}}: not targeted\n{{AGENT_NAME}}-1: local-only"],
    ];
    const gap = 0.24, cardW = (W - 2 * M - 3 * gap) / 4, y = 1.4, h = 4.85;
    steps.forEach(([title, subtitle, text], i) => {
      const x = M + i * (cardW + gap);
      s.addShape(pres.shapes.RECTANGLE, { x, y, w: cardW, h, fill: { color: C.panel }, line: { color: C.panel } });
      s.addShape(pres.shapes.OVAL, { x: x + 0.2, y: y + 0.22, w: 0.4, h: 0.4,
        fill: { color: C.accent }, line: { color: C.accent } });
      s.addText(String(i + 1), { x: x + 0.2, y: y + 0.22, w: 0.4, h: 0.4, margin: 0,
        align: "center", valign: "middle", fontFace: FONT, fontSize: 16, bold: true, color: C.accentFg });
      s.addText(title, { x: x + 0.72, y: y + 0.2, w: cardW - 0.9, h: 0.45, margin: 0,
        fontFace: FONT, fontSize: 20, bold: true, color: C.text });
      s.addText(subtitle, { x: x + 0.2, y: y + 0.82, w: cardW - 0.4, h: 0.65, margin: 0,
        fontFace: FONT, fontSize: 14, color: C.muted });
      s.addText(text, { x: x + 0.2, y: y + 1.62, w: cardW - 0.4, h: 2.95, margin: 0,
        valign: "top", fontFace: FONT, fontSize: 15, color: C.text, paraSpaceAfter: 5 });
    });
    s.addText("Skill choices: Register / OBO / Skip hosting. Skip observability and WorkIQ add-ons; this code already integrates the SDKs.",
      { x: M, y: 6.43, w: W - 2 * M, h: 0.45, margin: 0, fontFace: FONT, fontSize: 13, color: C.muted });
    deckNotes = "Sign in with az login --tenant <tenant> --allow-no-subscriptions. Run .\\scripts\\Register-Agent.ps1 -AgentName {{AGENT_NAME}} (port 8001). "
      + "The launcher uses Microsoft's a365-setup and make-a365-agent skills. Choose Register, OBO and Skip hosting; review and approve the dry run. "
      + "Skip the observability and WorkIQ add-ons because this project already contains the SDK integration. Type /exit after provisioning. "
      + "Register-Agent.ps1 then runs Configure-Entra.ps1 -UseAzCli for the web client, consent, inheritable permissions and .env. "
      + "Run .\\scripts\\Test-Readiness.ps1 -Tenant, restart the agent, sign in and send a prompt. Verify cloud delivery separately from local Jaeger. "
      + "Add {{AGENT_NAME}}-3 to the same blueprint with .\\scripts\\New-AgentInstance.ps1 -Name \"{{AGENT_NAME}}-3 Agent\" -Port 8002, then run .\\scripts\\New-PurviewDlpDemo.ps1, which applies the DLP policy to {{AGENT_NAME}}-3 only. "
      + "{{AGENT_NAME}}-1 runs locally from .env.agent1 on port 8000 with no integration. "
      + "The raw CLI remains the manual fallback in docs/02-register.md step 2b.";
  } else if (ratio >= 1.8) {
    // Wide diagram: full width, legend line, talk strip underneath.
    const talkH = !hasTalk ? 0 : d.talk.length < 240 ? 1.15 : 1.5;
    const legH = d.legend.length ? 0.3 : 0;
    const gap = talkH ? 0.12 : 0;
    const imgH = availH - talkH - legH - gap - (legH ? 0.1 : 0);
    const box = fit(d.w, d.h, W - 2 * M, imgH);
    const x = (W - box.w) / 2;
    const y = top + (imgH - box.h) / 2;
    s.addImage({ path: d.png, x, y, w: box.w, h: box.h, altText: d.title });
    if (legH) s.addText(legendRuns(d.legend, true), { x: M, y: top + imgH + 0.05, w: W - 2 * M, h: legH, margin: 0,
      align: "center", valign: "middle", fontFace: FONT, fontSize: 12 });
    if (hasTalk) talkPanel(s, M, bottom - talkH, W - 2 * M, talkH, d.talk, []);
  } else if (hasTalk) {
    // Medium / tall diagram: image left, talk panel right.
    const panelW = ratio < 0.9 ? 5.6 : 3.9;
    const gap = 0.35;
    const imgBoxW = W - 2 * M - panelW - gap;
    const box = fit(d.w, d.h, imgBoxW, availH);
    const x = M + (imgBoxW - box.w) / 2;
    s.addImage({ path: d.png, x, y: top + (availH - box.h) / 2, w: box.w, h: box.h, altText: d.title });
    talkPanel(s, W - M - panelW, top, panelW, availH, d.talk, d.legend);
  } else {
    // No talk text: centre the diagram as large as possible.
    const box = fit(d.w, d.h, W - 2 * M, availH);
    s.addImage({ path: d.png, x: (W - box.w) / 2, y: top + (availH - box.h) / 2, w: box.w, h: box.h, altText: d.title });
  }
  s.addNotes([deckNotes, d.talk, d.preparation, d.legend.join("\n"), d.src].filter(Boolean).join("\n\n"));
});

if (values.appendix) {
  const title = "Appendix - superseded slides";
  pres.addSection({ title });
  const s = pres.addSlide({ sectionTitle: title });
  header(s, "A", "Appendix: superseded slides");
  s.addText("Previous versions,\nkept for reference",
    { x: 0.8, y: 2.0, w: 7.3, h: 1.4, margin: 0, fontFace: FONT, fontSize: 38, bold: true, color: C.text });
  s.addText("The following slides preserve the earlier content and speaker notes. They are historical reference, not the current setup instructions.",
    { x: 0.8, y: 3.65, w: 7.2, h: 1.2, margin: 0, fontFace: FONT, fontSize: 20, color: C.muted });
  [0.4, 0.2, 0].forEach((offset, i) => {
    s.addShape(pres.shapes.RECTANGLE, { x: 9.0 + offset, y: 2.3 - offset, w: 2.65, h: 3.0,
      fill: { color: i === 2 ? C.panel : C.bg }, line: { color: i === 2 ? C.accent : C.soft, width: 1.5 } });
  });
  s.addText("ARCHIVE", { x: 9.15, y: 3.45, w: 2.35, h: 0.5, margin: 0,
    align: "center", fontFace: FONT, fontSize: 22, bold: true, color: C.accent });
  footer(s, "For the current skill-first registration flow and the three-agent setup, use the main walkthrough.");
  s.addNotes("The original versions of the changed slides follow unchanged. Their commands and assumptions may be superseded; use the main walkthrough and docs/02-register.md for the current setup.");
}

pres.writeFile({ fileName: out }).then(f => console.log("wrote " + f));
