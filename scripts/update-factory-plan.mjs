import fs from 'fs';
import path from 'path';
import {
  PDFDocument,
  rgb,
  degrees,
  moveTo,
  lineTo,
  closePath,
  fill,
  setFillingRgbColor,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

// Technical CAD Paper-Space Palette (ISO 128 / AutoCAD White-Sheet Standard)
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const INK = rgb(24 / 255, 32 / 255, 44 / 255);
const FLOOR_BG = rgb(249 / 255, 250 / 255, 252 / 255);
const ROOM_BG = rgb(240 / 255, 243 / 255, 247 / 255);
const WALL_COLOR = rgb(28 / 255, 36 / 255, 48 / 255);
const PILLAR_COLOR = rgb(44 / 255, 54 / 255, 68 / 255);
const AXIS_COLOR = rgb(156 / 255, 166 / 255, 180 / 255);
const MACH_FILL = rgb(230 / 255, 238 / 255, 248 / 255);
const MACH_DARK = rgb(196 / 255, 212 / 255, 230 / 255);
const MACH_ACCENT = rgb(216 / 255, 226 / 255, 238 / 255);
const MACH_STROKE = rgb(48 / 255, 68 / 255, 92 / 255);
const MACH_DETAIL = rgb(88 / 255, 108 / 255, 132 / 255);
const COFFRET_RED = rgb(217 / 255, 56 / 255, 30 / 255);
const LEADER_BLUE = rgb(30 / 255, 86 / 255, 168 / 255);
const ACCESS_BG = rgb(235 / 255, 242 / 255, 252 / 255);
const ACCESS_BORDER = rgb(36 / 255, 78 / 255, 138 / 255);
const DOOR_COLOR = rgb(36 / 255, 78 / 255, 138 / 255);
const FRAME_BORDER = rgb(40 / 255, 46 / 255, 56 / 255);
const SUB_GRAY = rgb(90 / 255, 98 / 255, 110 / 255);
const HEADER_NAVY = rgb(28 / 255, 39 / 255, 56 / 255);
const ORANGE = rgb(217 / 255, 107 / 255, 39 / 255);

// ===========================================================================
// EXACT 26 MEASURED STRUCTURAL PILLAR ROWS FROM ORIGINAL USINE 1 AUTOCAD PLAN
// (Normalized ny: 0.000 = top exterior wall, 1.000 = bottom exterior wall)
// ===========================================================================
const EXACT_ROWS = [
  0.0000, // r=0  Top wall
  0.0188, // r=1  CP-17 (C1), CP-07 (C2), CP-01 (C3)
  0.0411, // r=2
  0.0752, // r=3
  0.1100, // r=4
  0.1453, // r=5  CP-18 (C1), CP-08 (C2)
  0.1837, // r=6
  0.2165, // r=7  CP-19 (C1), CP-09 (C2), CP-02 (C3)
  0.2523, // r=8
  0.2890, // r=9  CP-10 (C2)
  0.3212, // r=10 CP-20 (C1), CP-11 (C2), CP-03 (C3)
  0.3608, // r=11
  0.4005, // r=12 (north side of central transverse aisle)
  0.4661, // r=13 CP-12 (C2), CP-04 (C3) (south side of central aisle)
  0.5030, // r=14
  0.5466, // r=15 CP-21 (C1)
  0.5958, // r=16
  0.6377, // r=17 CP-22 (C1), CP-05 (C3)
  0.6815, // r=18 CP-13 (C2)
  0.7180, // r=19
  0.7641, // r=20 CP-14 (C2)
  0.8065, // r=21 CP-15 (C2), CP-06 (C3)
  0.8491, // r=22
  0.8915, // r=23
  0.9316, // r=24 CP-16 (C2) (north side of bottom access aisle A6/A7)
  1.0000, // r=25 Bottom wall
];

// ===========================================================================
// BASIC VECTOR CAD PRIMITIVES
// ===========================================================================
function drawDashedLine(page, x1, y1, x2, y2, dash = 6, gap = 4, thickness = 0.5, color = AXIS_COLOR) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len <= 0) return;
  const ux = dx / len;
  const uy = dy / len;
  let dist = 0;
  while (dist < len) {
    const seg = Math.min(dash, len - dist);
    page.drawLine({
      start: { x: x1 + ux * dist, y: y1 + uy * dist },
      end: { x: x1 + ux * (dist + seg), y: y1 + uy * (dist + seg) },
      thickness,
      color,
    });
    dist += dash + gap;
  }
}

function drawPolygon(page, points, rgbArr) {
  const [r, g, b] = rgbArr;
  const ops = [setFillingRgbColor(r, g, b), moveTo(points[0][0], points[0][1])];
  for (let i = 1; i < points.length; i++) ops.push(lineTo(points[i][0], points[i][1]));
  ops.push(closePath(), fill());
  page.pushOperators(...ops);
}

function drawArrowhead(page, tipX, tipY, dirX, dirY, size = 4.0, rgbArr = [30 / 255, 86 / 255, 168 / 255]) {
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  const px = -uy;
  const py = ux;
  const baseX = tipX - ux * size;
  const baseY = tipY - uy * size;
  drawPolygon(
    page,
    [
      [tipX, tipY],
      [baseX + px * (size * 0.45), baseY + py * (size * 0.45)],
      [baseX - px * (size * 0.45), baseY - py * (size * 0.45)],
    ],
    rgbArr
  );
}

function drawArc(page, cx, cy, r, startDeg, endDeg, thickness = 0.55, color = DOOR_COLOR) {
  const steps = Math.max(10, Math.ceil(Math.abs(endDeg - startDeg) / 6));
  for (let i = 0; i < steps; i++) {
    const a1 = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    const a2 = ((startDeg + ((endDeg - startDeg) * (i + 1)) / steps) * Math.PI) / 180;
    page.drawLine({
      start: { x: cx + r * Math.cos(a1), y: cy + r * Math.sin(a1) },
      end: { x: cx + r * Math.cos(a2), y: cy + r * Math.sin(a2) },
      thickness,
      color,
    });
  }
}

// ===========================================================================
// UNIFIED ISO LOADING BAYS (QUAIS A1–A7) + MAGASIN SWING DOOR
// ===========================================================================
// Horizontal loading bay quai on Top Wall (A1..A4)
function drawTopQuai(page, xStart, xEnd, wallY) {
  const w = xEnd - xStart;
  page.drawRectangle({ x: xStart, y: wallY - 2.5, width: w, height: 5, color: FLOOR_BG });
  page.drawLine({ start: { x: xStart, y: wallY - 2.4 }, end: { x: xStart, y: wallY + 2.4 }, thickness: 1.6, color: WALL_COLOR });
  page.drawLine({ start: { x: xEnd, y: wallY - 2.4 }, end: { x: xEnd, y: wallY + 2.4 }, thickness: 1.6, color: WALL_COLOR });
  page.drawLine({ start: { x: xStart, y: wallY + 1.2 }, end: { x: xEnd, y: wallY + 1.2 }, thickness: 0.75, color: DOOR_COLOR });
  page.drawLine({ start: { x: xStart, y: wallY - 1.2 }, end: { x: xEnd, y: wallY - 1.2 }, thickness: 0.75, color: DOOR_COLOR });
  const mid = (xStart + xEnd) / 2;
  page.drawLine({ start: { x: mid, y: wallY - 1.2 }, end: { x: mid, y: wallY + 1.2 }, thickness: 0.75, color: DOOR_COLOR });
  // Dashed interior loading bay clearance apron
  drawDashedLine(page, xStart + 2, wallY - 8.5, xEnd - 2, wallY - 8.5, 3, 2.5, 0.45, AXIS_COLOR);
  drawDashedLine(page, xStart + 2, wallY - 2, xStart + 2, wallY - 8.5, 2.5, 2, 0.45, AXIS_COLOR);
  drawDashedLine(page, xEnd - 2, wallY - 2, xEnd - 2, wallY - 8.5, 2.5, 2, 0.45, AXIS_COLOR);
}

// Vertical loading bay quai on Left or Right Wall (A5, A6, A7 — EXACT same ISO quai symbol!)
function drawSideQuai(page, wallX, yBot, yTop, inwardDir) {
  // inwardDir: +1 for Left Wall (apron extends right into hall), -1 for Right Wall (apron extends left)
  const h = yTop - yBot;
  page.drawRectangle({ x: wallX - 2.5, y: yBot, width: 5, height: h, color: FLOOR_BG });
  // Square jamb end-caps
  page.drawLine({ start: { x: wallX - 2.4, y: yBot }, end: { x: wallX + 2.4, y: yBot }, thickness: 1.6, color: WALL_COLOR });
  page.drawLine({ start: { x: wallX - 2.4, y: yTop }, end: { x: wallX + 2.4, y: yTop }, thickness: 1.6, color: WALL_COLOR });
  // Double parallel sectional door lines flush in wall thickness
  page.drawLine({ start: { x: wallX - 1.2, y: yBot }, end: { x: wallX - 1.2, y: yTop }, thickness: 0.75, color: DOOR_COLOR });
  page.drawLine({ start: { x: wallX + 1.2, y: yBot }, end: { x: wallX + 1.2, y: yTop }, thickness: 0.75, color: DOOR_COLOR });
  const midY = (yBot + yTop) / 2;
  page.drawLine({ start: { x: wallX - 1.2, y: midY }, end: { x: wallX + 1.2, y: midY }, thickness: 0.75, color: DOOR_COLOR });
  // Dashed interior quai apron (8.5pt inward)
  const apX = wallX + inwardDir * 8.5;
  drawDashedLine(page, apX, yBot + 2, apX, yTop - 2, 3, 2.5, 0.45, AXIS_COLOR);
  drawDashedLine(page, wallX + inwardDir * 2, yBot + 2, apX, yBot + 2, 2.5, 2, 0.45, AXIS_COLOR);
  drawDashedLine(page, wallX + inwardDir * 2, yTop - 2, apX, yTop - 2, 2.5, 2, 0.45, AXIS_COLOR);
}

// Interior 90° personnel swinging door (used exclusively for Magasin room!)
function drawSwingDoor(page, hingeX, hingeY, radius, closedDeg, openDeg, clearWall = true) {
  const cRad = (closedDeg * Math.PI) / 180;
  const oRad = (openDeg * Math.PI) / 180;
  const endX = hingeX + radius * Math.cos(cRad);
  const endY = hingeY + radius * Math.sin(cRad);
  const openX = hingeX + radius * Math.cos(oRad);
  const openY = hingeY + radius * Math.sin(oRad);

  if (clearWall) {
    page.drawLine({ start: { x: hingeX, y: hingeY }, end: { x: endX, y: endY }, thickness: 3.4, color: FLOOR_BG });
  }
  page.drawCircle({ x: hingeX, y: hingeY, size: 0.95, color: WALL_COLOR });
  page.drawCircle({ x: endX, y: endY, size: 0.95, color: WALL_COLOR });
  page.drawLine({ start: { x: hingeX, y: hingeY }, end: { x: openX, y: openY }, thickness: 1.1, color: DOOR_COLOR });
  drawArc(page, hingeX, hingeY, radius, closedDeg, openDeg, 0.55, DOOR_COLOR);
}

// ===========================================================================
// DISTINCT REAL-WORLD TOP-VIEW CAD SILHOUETTES PER MACHINE FAMILY
// ===========================================================================

// 1. DEM 3 & DEM 5 — Laminoirs à froid DEM (4 heavy square rolling cassettes + vertical capstan)
function drawDemColdMill(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.8 });
  const cx = x + w / 2;
  const capR = Math.min(w * 0.42, 6.2);
  const capY = y + h - capR - 3.5;
  page.drawCircle({ x: cx, y: capY, size: capR, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.7 });
  page.drawCircle({ x: cx, y: capY, size: capR * 0.45, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
  page.drawLine({ start: { x: cx - capR * 0.7, y: capY }, end: { x: cx + capR * 0.7, y: capY }, thickness: 0.4, color: MACH_STROKE });
  page.drawLine({ start: { x: cx, y: capY - capR * 0.7 }, end: { x: cx, y: capY + capR * 0.7 }, thickness: 0.4, color: MACH_STROKE });

  const casTop = capY - capR - 3.5;
  const casAreaH = casTop - (y + 5);
  const nCassettes = 4;
  const gap = 3.0;
  const casH = (casAreaH - gap * (nCassettes - 1)) / nCassettes;
  for (let i = 0; i < nCassettes; i++) {
    const cy = casTop - casH - i * (casH + gap);
    page.drawRectangle({ x: x + 2, y: cy, width: w - 4, height: casH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
    page.drawRectangle({ x: x + 4.2, y: cy + 2.2, width: w - 8.4, height: casH - 4.4, color: WHITE, borderColor: MACH_DETAIL, borderWidth: 0.45 });
    page.drawLine({ start: { x: cx, y: cy }, end: { x: cx, y: cy + casH }, thickness: 0.5, color: MACH_STROKE });
  }
}

// 2. SCHINELL 1 & SCHINELL 2 — Dresseuses-coupeuses automatiques Schnell (Rebar Straightening & Cutting)
function drawSchnellMachine(page, x, y, w, h) {
  const cx = x + w / 2;
  const benchH = h * 0.48;
  page.drawRectangle({ x: x + 1.5, y, width: w - 3, height: benchH, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.65 });
  for (const f of [0.28, 0.44, 0.56, 0.72]) {
    page.drawLine({ start: { x: x + 1.5 + (w - 3) * f, y: y + 2.5 }, end: { x: x + 1.5 + (w - 3) * f, y: y + benchH - 2.5 }, thickness: 0.55, color: MACH_STROKE });
  }
  for (let c = 1; c <= 3; c++) {
    const ry = y + (c * benchH) / 4;
    page.drawLine({ start: { x: x + 1.5, y: ry }, end: { x: x + w - 1.5, y: ry }, thickness: 0.4, color: MACH_DETAIL });
  }

  const headY = y + benchH;
  const headH = h * 0.30;
  page.drawRectangle({ x, y: headY, width: w, height: headH, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
  for (let r = 0; r < 4; r++) {
    const ry = headY + 4 + (r * (headH - 8)) / 3;
    const rx = r % 2 === 0 ? cx - 2.2 : cx + 2.2;
    page.drawCircle({ x: rx, y: ry, size: 1.35, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.45 });
  }
  page.drawRectangle({ x: x + w, y: headY + headH * 0.25, width: 3.5, height: 8, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });

  const reelAreaY = headY + headH + 1.5;
  const reelR = Math.min(w * 0.24, 3.2);
  const reelY = Math.min(y + h - reelR - 1, reelAreaY + reelR + 2);
  page.drawCircle({ x: cx - reelR - 0.8, y: reelY, size: reelR, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  page.drawCircle({ x: cx + reelR + 0.8, y: reelY, size: reelR, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  page.drawLine({ start: { x: cx - reelR - 0.8, y: reelY - reelR }, end: { x: cx - 1.5, y: headY + headH }, thickness: 0.45, color: MACH_STROKE });
  page.drawLine({ start: { x: cx + reelR + 0.8, y: reelY - reelR }, end: { x: cx + 1.5, y: headY + headH }, thickness: 0.45, color: MACH_STROKE });
}

// 3. BAC ALU 2, BAC ALU 3, BAC 2 — Profileuses de tôles bacs nervurés
function drawBacRollFormer(page, x, y, w, h) {
  const cx = x + w / 2;
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.7 });
  const decH = Math.min(12, h * 0.13);
  const decY = y + h - decH - 2;
  page.drawRectangle({ x: x + 1, y: decY, width: w - 2, height: decH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  page.drawLine({ start: { x: x + 2.4, y: decY }, end: { x: x + 2.4, y: decY + decH }, thickness: 0.5, color: MACH_STROKE });
  page.drawLine({ start: { x: x + w - 2.4, y: decY }, end: { x: x + w - 2.4, y: decY + decH }, thickness: 0.5, color: MACH_STROKE });

  const trainTop = decY - 3;
  const trainBot = y + h * 0.28;
  const nStands = Math.max(5, Math.floor((trainTop - trainBot) / 7.5));
  for (let i = 0; i < nStands; i++) {
    const sy = trainTop - 3 - (i * (trainTop - trainBot - 6)) / Math.max(1, nStands - 1);
    page.drawLine({ start: { x: x + 1, y: sy }, end: { x: x + w - 1, y: sy }, thickness: 0.55, color: MACH_STROKE });
    page.drawRectangle({ x: x + 0.5, y: sy - 1.1, width: 1.6, height: 2.2, color: MACH_STROKE });
    page.drawRectangle({ x: x + w - 2.1, y: sy - 1.1, width: 1.6, height: 2.2, color: MACH_STROKE });
  }
  drawDashedLine(page, cx, y + 2, cx, decY, 3, 2, 0.35, MACH_DETAIL);

  const shH = 7.5;
  const shY = trainBot - shH - 2;
  page.drawRectangle({ x: x + 0.8, y: shY, width: w - 1.6, height: shH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.6 });
  page.drawLine({ start: { x: x + 1, y: shY }, end: { x: x + w - 1, y: shY + shH }, thickness: 0.45, color: MACH_STROKE });
  page.drawRectangle({ x: x + 1.5, y: y + 2.5, width: w - 3, height: Math.max(8, shY - y - 5), color: WHITE, borderColor: MACH_DETAIL, borderWidth: 0.45 });
}

// 4. MWM — Unité de profilage à entraînement latéral
function drawMwmMachine(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
  page.drawRectangle({ x: x + w - 3.2, y: y + h * 0.22, width: 3.2, height: h * 0.56, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.5 });
  const cx = x + (w - 3.2) / 2;
  page.drawCircle({ x: cx, y: y + h - 8, size: 3.0, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  const stTop = y + h - 16;
  const stBot = y + 18;
  const stH = (stTop - stBot - 8) / 3;
  for (let i = 0; i < 3; i++) {
    const sy = stTop - stH - i * (stH + 4);
    page.drawRectangle({ x: x + 1.2, y: sy, width: w - 5.2, height: stH, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
    page.drawLine({ start: { x: x + 1.2, y: sy + stH / 2 }, end: { x: x + w - 4.0, y: sy + stH / 2 }, thickness: 0.45, color: MACH_DETAIL });
  }
  for (let r = 0; r < 3; r++) {
    const ry = y + 3.5 + r * 4.5;
    page.drawLine({ start: { x: x + 1.5, y: ry }, end: { x: x + w - 1.5, y: ry }, thickness: 0.45, color: MACH_DETAIL });
  }
}

// 5. PLANCHER COLLABORANT — Ligne lourde de bacs acier collaborants
function drawPlancherCollaborant(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.85 });
  const decH = 14;
  const decY = y + h - decH - 2;
  page.drawRectangle({ x: x + 1.2, y: decY, width: w - 2.4, height: decH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
  page.drawCircle({ x: x + w / 2, y: decY + decH / 2, size: 3.6, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
  const bedBot = y + 14;
  const bedTop = decY - 3;
  for (const f of [0.22, 0.40, 0.60, 0.78]) {
    page.drawLine({ start: { x: x + w * f, y: bedBot }, end: { x: x + w * f, y: bedTop }, thickness: 0.6, color: MACH_STROKE });
  }
  for (let i = 0; i < 6; i++) {
    const sy = bedBot + 4 + (i * (bedTop - bedBot - 8)) / 5;
    page.drawLine({ start: { x: x + 1, y: sy }, end: { x: x + w - 1, y: sy }, thickness: 0.5, color: MACH_DETAIL });
  }
  page.drawRectangle({ x: x + 1, y: y + 2, width: w - 2, height: 10, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
}

// 6. PANNE Z & PANNE C/Z — Profileuses de pannes C/Z avec poinçonneuse hydraulique intégrée
function drawPurlinLine(page, x, y, w, h, { twinUnit = false } = {}) {
  const cx = x + w / 2;
  if (twinUnit) {
    const gap = 9;
    const hUp = h * 0.36;
    const hLo = h - hUp - gap;
    const upY = y + h - hUp;
    page.drawRectangle({ x, y: upY, width: w, height: hUp, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
    page.drawRectangle({ x: x + 1.2, y: upY + hUp - 10, width: w - 2.4, height: 8, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
    const pY = upY + 5;
    page.drawRectangle({ x: x + 1.5, y: pY, width: w - 3, height: hUp - 18, color: MACH_ACCENT, borderColor: MACH_STROKE, borderWidth: 0.55 });
    for (let k = 0; k < 3; k++) {
      page.drawCircle({ x: cx, y: pY + 4 + k * 5.2, size: 1.6, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
    }
    drawDashedLine(page, cx, y + hLo, cx, upY, 2.5, 2, 0.55, MACH_STROKE);
    page.drawRectangle({ x, y, width: w, height: hLo, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
    for (let i = 0; i < 6; i++) {
      const sy = y + 10 + (i * (hLo - 15)) / 5;
      page.drawLine({ start: { x: x + 1.5, y: sy }, end: { x: x + w - 1.5, y: sy }, thickness: 0.55, color: MACH_STROKE });
    }
    page.drawRectangle({ x: x + 1, y: y + 2, width: w - 2, height: 6, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
    return;
  }

  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
  page.drawRectangle({ x: x + 1.2, y: y + h - 10, width: w - 2.4, height: 8, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  const punchY = y + h * 0.60;
  page.drawRectangle({ x: x + 1.2, y: punchY, width: w - 2.4, height: 18, color: MACH_ACCENT, borderColor: MACH_STROKE, borderWidth: 0.55 });
  for (let k = 0; k < 3; k++) {
    page.drawCircle({ x: cx, y: punchY + 3.5 + k * 5.5, size: 1.5, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
  }
  for (let i = 0; i < 6; i++) {
    const sy = y + 11 + (i * (punchY - y - 15)) / 5;
    page.drawLine({ start: { x: x + 1.2, y: sy }, end: { x: x + w - 1.2, y: sy }, thickness: 0.55, color: MACH_STROKE });
  }
  page.drawRectangle({ x: x + 1, y: y + 2, width: w - 2, height: 7, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.6 });
}

// 7. ONDULATION 2 & ONDULATION 3 — Onduleuses de tôles
function drawCorrugator(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.7 });
  const cx = x + w / 2;
  const dH = 10;
  page.drawRectangle({ x: x + 1, y: y + h - dH - 2, width: w - 2, height: dH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  const wTop = y + h - dH - 5;
  const wBot = y + 6;
  const steps = Math.max(8, Math.floor((wTop - wBot) / 4.5));
  for (let i = 0; i < steps; i++) {
    const y1 = wTop - (i * (wTop - wBot)) / steps;
    const y2 = wTop - ((i + 1) * (wTop - wBot)) / steps;
    const x1 = i % 2 === 0 ? x + 2.2 : x + w - 2.2;
    const x2 = i % 2 === 0 ? x + w - 2.2 : x + 2.2;
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.5, color: MACH_STROKE });
  }
  page.drawLine({ start: { x: cx, y: y + 2 }, end: { x: cx, y: y + h - 2 }, thickness: 0.35, color: MACH_DETAIL });
}

// 8. COUPE ONDULATION — Cisaille-coupeuse & convoyeur
function drawShearConveyor(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.7 });
  const cx = x + w / 2;
  page.drawCircle({ x: cx, y: y + h - 7, size: 4.5, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  const sY = y + h * 0.56;
  const sH = 14;
  page.drawRectangle({ x: x + 1, y: sY, width: w - 2, height: sH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
  page.drawLine({ start: { x: x + 1, y: sY }, end: { x: x + w - 1, y: sY + sH }, thickness: 0.45, color: MACH_STROKE });
  page.drawLine({ start: { x: x + w - 1, y: sY }, end: { x: x + 1, y: sY + sH }, thickness: 0.45, color: MACH_STROKE });
  const nR = 9;
  for (let i = 0; i < nR; i++) {
    const ry = y + 3.5 + (i * (sY - y - 7)) / (nR - 1);
    page.drawLine({ start: { x: x + 1.8, y: ry }, end: { x: x + w - 1.8, y: ry }, thickness: 0.45, color: MACH_DETAIL });
  }
}

// 9. FAÎTIÈRE — Plieuses hydrauliques de faîtières
function drawRidgeFolder(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.7 });
  const cx = x + w / 2;
  page.drawCircle({ x: cx, y: y + h - 6, size: 2.6, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.5 });
  page.drawCircle({ x: cx, y: y + 6, size: 2.6, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.5 });
  page.drawRectangle({ x: x + 2.2, y: y + 11, width: w - 4.4, height: h - 22, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.55 });
  page.drawLine({ start: { x: cx, y: y + 11 }, end: { x: cx, y: y + h - 11 }, thickness: 0.6, color: WHITE });
}

// 10. PLANEUSE — Planeuse à cylindres multiples
function drawLeveler(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.7 });
  const cY = y + h * 0.25;
  const cH = h * 0.50;
  page.drawRectangle({ x: x + 1, y: cY, width: w - 2, height: cH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.6 });
  for (let i = 0; i < 8; i++) {
    const ry = cY + 2.5 + (i * (cH - 5)) / 7;
    page.drawLine({ start: { x: x + 1.5, y: ry }, end: { x: x + w - 1.5, y: ry }, thickness: 0.55, color: MACH_STROKE });
  }
  page.drawLine({ start: { x: x + w / 2, y: y + 2 }, end: { x: x + w / 2, y: cY }, thickness: 0.45, color: MACH_DETAIL });
  page.drawLine({ start: { x: x + w / 2, y: cY + cH }, end: { x: x + w / 2, y: y + h - 2 }, thickness: 0.45, color: MACH_DETAIL });
}

// 11. LIGNE TUBE 1 & LIGNE TUBE 2 — Lignes de tubes soudés HF
function drawTubeMill(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
  const cx = x + w / 2;
  const rCoil = Math.min(w * 0.40, 5.2);
  const cY = y + h - rCoil - 3;
  page.drawCircle({ x: cx, y: cY, size: rCoil, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.6 });
  page.drawCircle({ x: cx, y: cY, size: rCoil * 0.35, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.45 });

  const fTop = cY - rCoil - 4;
  const weldY = y + h * 0.56;
  const weldH = 14;
  const nForm = Math.max(4, Math.floor((fTop - (weldY + weldH)) / 7));
  for (let i = 0; i < nForm; i++) {
    const sy = fTop - 2 - (i * Math.max(4, fTop - weldY - weldH - 5)) / Math.max(1, nForm - 1);
    page.drawRectangle({ x: x + 1.5, y: sy - 1.4, width: w - 3, height: 2.8, color: MACH_ACCENT, borderColor: MACH_STROKE, borderWidth: 0.45 });
  }

  page.drawRectangle({ x: x + 1, y: weldY, width: w - 2, height: weldH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.7 });
  page.drawLine({ start: { x: x + 1.5, y: weldY + 1.5 }, end: { x: x + w - 1.5, y: weldY + weldH - 1.5 }, thickness: 0.5, color: MACH_STROKE });
  page.drawLine({ start: { x: x + w - 1.5, y: weldY + 1.5 }, end: { x: x + 1.5, y: weldY + weldH - 1.5 }, thickness: 0.5, color: MACH_STROKE });

  const sawY = y + h * 0.24;
  const sawH = 9;
  const nSize = Math.max(3, Math.floor((weldY - 4 - (sawY + sawH)) / 8));
  for (let i = 0; i < nSize; i++) {
    const sy = weldY - 5 - (i * Math.max(4, weldY - sawY - sawH - 10)) / Math.max(1, nSize - 1);
    page.drawLine({ start: { x: x + 1.5, y: sy }, end: { x: x + w - 1.5, y: sy }, thickness: 0.65, color: MACH_STROKE });
  }

  page.drawRectangle({ x: x + 1, y: sawY, width: w - 2, height: sawH, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.6 });
  page.drawCircle({ x: cx, y: sawY + sawH / 2, size: 2.6, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });

  page.drawLine({ start: { x: x + w * 0.34, y: y + 2.5 }, end: { x: x + w * 0.34, y: sawY - 2 }, thickness: 0.5, color: MACH_DETAIL });
  page.drawLine({ start: { x: x + w * 0.66, y: y + 2.5 }, end: { x: x + w * 0.66, y: sawY - 2 }, thickness: 0.5, color: MACH_DETAIL });
  drawDashedLine(page, cx, y + 2, cx, cY, 3, 2, 0.35, MACH_DETAIL);
}

// 12. PRESSE CAVALIÈRE — ONE SINGLE ALIGNED LINE (DÉROULEUR + BANDE + PRESSE SUR LE MÊME AXE DROIT!)
function drawPresseCavaliereAligned(page, centerX, yBot, yTop) {
  const pw = 18;
  const x0 = centerX - pw / 2;
  const totalH = yTop - yBot;

  // Top section: Dérouleur de bobine (strictly aligned on centerX!)
  const decH = 15.5;
  const decY = yTop - decH;
  page.drawRectangle({ x: x0, y: decY, width: pw, height: decH, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.75 });
  page.drawCircle({ x: centerX, y: decY + decH / 2, size: 5.2, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
  page.drawCircle({ x: centerX, y: decY + decH / 2, size: 1.9, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.45 });

  // Straight feed strip + guide rollers connecting dérouleur -> presse on the EXACT same axis!
  const pressH = Math.max(24, totalH - decH - 10);
  const pressTop = yBot + pressH;
  // Parallel strip edges feeding straight down into the press
  page.drawLine({ start: { x: centerX - 3.2, y: decY }, end: { x: centerX - 3.2, y: pressTop }, thickness: 0.6, color: MACH_STROKE });
  page.drawLine({ start: { x: centerX + 3.2, y: decY }, end: { x: centerX + 3.2, y: pressTop }, thickness: 0.6, color: MACH_STROKE });
  drawDashedLine(page, centerX, yBot + 2, centerX, yTop - 2, 3, 2, 0.4, MACH_DETAIL);
  // Small guide roller midway between dérouleur & presse
  const midY = (pressTop + decY) / 2;
  page.drawLine({ start: { x: centerX - 5.5, y: midY }, end: { x: centerX + 5.5, y: midY }, thickness: 0.75, color: MACH_STROKE });

  // Bottom section: Main Hydraulic Press C-Frame strictly aligned on centerX!
  page.drawRectangle({ x: x0, y: yBot, width: pw, height: pressH, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.85 });
  page.drawLine({ start: { x: x0 + 1, y: yBot + 1 }, end: { x: x0 + pw - 1, y: pressTop - 1 }, thickness: 0.4, color: MACH_DETAIL });
  page.drawLine({ start: { x: x0 + pw - 1, y: yBot + 1 }, end: { x: x0 + 1, y: pressTop - 1 }, thickness: 0.4, color: MACH_DETAIL });
  // Central hydraulic ram cylinder
  page.drawCircle({ x: centerX, y: yBot + pressH / 2, size: 5.2, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.7 });
  page.drawCircle({ x: centerX, y: yBot + pressH / 2, size: 2.0, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
}

// 13. REFENDEUSE — Ligne de refendage de bobines acier
function drawSlitter(page, x, y, w, h) {
  page.drawRectangle({ x, y, width: w, height: h, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.85 });
  const bedBot = y + h * 0.44;
  const bedTop = y + h - 3;
  for (let s = 1; s <= 5; s++) {
    const sx = x + (s * w) / 6;
    page.drawLine({ start: { x: sx, y: bedBot }, end: { x: sx, y: bedTop }, thickness: 0.4, color: MACH_DETAIL });
  }
  for (let r = 0; r < 4; r++) {
    const ry = bedBot + 4 + (r * (bedTop - bedBot - 8)) / 3;
    page.drawLine({ start: { x: x + 2, y: ry }, end: { x: x + w - 2, y: ry }, thickness: 0.55, color: MACH_STROKE });
  }
  const knifeY = bedBot - 9;
  page.drawRectangle({ x: x + 1.5, y: knifeY, width: w - 3, height: 7.5, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.65 });
  for (let k = 1; k <= 5; k++) {
    const kx = x + (k * w) / 6;
    page.drawLine({ start: { x: kx, y: knifeY + 1 }, end: { x: kx, y: knifeY + 6.5 }, thickness: 0.7, color: MACH_STROKE });
  }
  const drumY = y + 13.5;
  for (const dx of [x + w * 0.30, x + w * 0.70]) {
    page.drawCircle({ x: dx, y: drumY, size: 6.8, color: MACH_DARK, borderColor: MACH_STROKE, borderWidth: 0.7 });
    page.drawCircle({ x: dx, y: drumY, size: 2.6, color: WHITE, borderColor: MACH_STROKE, borderWidth: 0.5 });
    page.drawLine({ start: { x: dx - 4.5, y: drumY }, end: { x: dx + 4.5, y: drumY }, thickness: 0.35, color: MACH_STROKE });
    page.drawLine({ start: { x: dx, y: drumY - 4.5 }, end: { x: dx, y: drumY + 4.5 }, thickness: 0.35, color: MACH_STROKE });
  }
}

// ===========================================================================
// CALLOUTS, SYMBOLS & LABELS
// ===========================================================================
function drawOrthogonalLeader(page, points) {
  for (let i = 0; i < points.length - 1; i++) {
    page.drawLine({
      start: { x: points[i][0], y: points[i][1] },
      end: { x: points[i + 1][0], y: points[i + 1][1] },
      thickness: 0.7,
      color: LEADER_BLUE,
    });
  }
  page.drawCircle({ x: points[0][0], y: points[0][1], size: 1.6, color: LEADER_BLUE });
  const pPrev = points[points.length - 2];
  const pEnd = points[points.length - 1];
  drawArrowhead(page, pEnd[0], pEnd[1], pEnd[0] - pPrev[0], pEnd[1] - pPrev[1], 4.0);
}

function drawCalloutBox(page, cx, cy, label, fBold) {
  const w = 36;
  const h = 15.0;
  page.drawRectangle({ x: cx - w / 2, y: cy - h / 2, width: w, height: h, color: WHITE, borderColor: INK, borderWidth: 0.85 });
  page.drawRectangle({ x: cx - w / 2 + 0.5, y: cy - h / 2 + 0.5, width: 2.5, height: h - 1, color: COFFRET_RED });
  const sz = 7.3;
  const tw = fBold.widthOfTextAtSize(label, sz);
  page.drawText(label, { x: cx - tw / 2 + 1.2, y: cy - sz / 2 + 1.1, size: sz, font: fBold, color: COFFRET_RED });
}

function drawCoffretSymbol(page, x, y) {
  const s = 6.2;
  page.drawRectangle({ x: x - s / 2, y: y - s / 2, width: s, height: s, color: COFFRET_RED, borderColor: BLACK, borderWidth: 0.55 });
  page.drawLine({ start: { x: x - s / 2 + 1.1, y: y - s / 2 + 1.1 }, end: { x: x + s / 2 - 1.1, y: y + s / 2 - 1.1 }, thickness: 0.6, color: WHITE });
}

function drawPillar(page, x, y) {
  const w = 5.0;
  const h = 3.2;
  page.drawRectangle({ x: x - w / 2, y: y - h / 2, width: w, height: h, color: PILLAR_COLOR });
}

function drawAccessBadge(page, cx, cy, label, fBold) {
  const w = 17.0;
  const h = 11.0;
  page.drawRectangle({ x: cx - w / 2, y: cy - h / 2, width: w, height: h, color: ACCESS_BG, borderColor: ACCESS_BORDER, borderWidth: 0.7 });
  const sz = 6.5;
  const tw = fBold.widthOfTextAtSize(label, sz);
  page.drawText(label, { x: cx - tw / 2, y: cy - sz / 2 + 1.1, size: sz, font: fBold, color: ACCESS_BORDER });
}

function drawVerticalLabel(page, text, x, y, font, size = 5.9, color = INK, maskBg = true) {
  if (maskBg) {
    const tw = font.widthOfTextAtSize(text, size);
    page.drawRectangle({ x: x - size - 1.0, y: y - 1.4, width: size + 2.2, height: tw + 2.8, color: FLOOR_BG });
  }
  page.drawText(text, { x, y, size, font, color, rotate: degrees(90) });
}

// ===========================================================================
// MAIN FLOOR PLAN RENDERER
// ===========================================================================
function redrawFactoryPlanPage(page, fReg, fBold, fItalic, footerNum) {
  const { width, height } = page.getSize();
  const cx = width / 2;

  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // 1. OUTER TECHNICAL CAD DRAWING FRAME
  const frameL = 24;
  const frameR = width - 24;
  const frameT = height - 26;
  const frameB = 88;
  page.drawRectangle({ x: frameL, y: frameB, width: frameR - frameL, height: frameT - frameB, borderColor: FRAME_BORDER, borderWidth: 1.1 });

  const stripH = 22;
  const stripY = frameT - stripH;
  page.drawRectangle({ x: frameL, y: stripY, width: frameR - frameL, height: stripH, color: HEADER_NAVY });
  page.drawRectangle({ x: frameL, y: stripY - 2, width: frameR - frameL, height: 2, color: ORANGE });
  page.drawText('UNIVERSELLE INDUSTRIES (UNICI) — USINE 1', { x: frameL + 10, y: stripY + 7.5, size: 8.2, font: fBold, color: WHITE });
  const rightHdr = 'PLAN D’IMPLANTATION DES 22 COFFRETS SUR POTEAUX (CP-01 À CP-22)';
  const rhW = fBold.widthOfTextAtSize(rightHdr, 7.6);
  page.drawText(rightHdr, { x: frameR - 10 - rhW, y: stripY + 7.8, size: 7.6, font: fBold, color: WHITE });

  // 2. FACTORY BUILDING ENVELOPE — 100% EXACT RECTANGULAR HALL (4 SHARP 90° CORNERS)
  const bLeft = 104;
  const bRight = 491;
  const bTop = 746;
  const bBot = 178;
  const bW = bRight - bLeft; // 387 pt
  const bH = bTop - bBot; // 568 pt

  const X = (nx) => bLeft + nx * bW;
  const Y = (ny) => bTop - ny * bH;
  const YR = (rowIdx) => Y(EXACT_ROWS[rowIdx]);

  // Interior floor fill
  page.drawRectangle({ x: bLeft, y: bBot, width: bW, height: bH, color: FLOOR_BG });

  // Top-Right MAGASIN room next to A1 (matching original top-right corner, spanning rows 0..2)
  const magL = X(0.840);
  const magR = bRight;
  const magT = bTop;
  const magB = YR(2);
  page.drawRectangle({ x: magL, y: magB, width: magR - magL, height: magT - magB, color: ROOM_BG, borderColor: WALL_COLOR, borderWidth: 1.2 });
  for (let hx = magL + 6; hx < magR + 18; hx += 9) {
    const x1 = Math.max(magL + 1, hx - 16);
    const y1 = magB + (hx - 16 < magL + 1 ? magL + 1 - (hx - 16) : 1);
    const x2 = Math.min(magR - 1, hx);
    const y2 = magT - 1;
    if (x2 > x1 && y2 > y1) {
      page.drawLine({ start: { x: x1, y: Math.min(y1, y2) }, end: { x: x2, y: y2 }, thickness: 0.3, color: AXIS_COLOR });
    }
  }
  const magLbl = 'MAGASIN';
  const magW = fBold.widthOfTextAtSize(magLbl, 5.5);
  page.drawRectangle({ x: (magL + magR) / 2 - magW / 2 - 2, y: (magB + magT) / 2 - 3.3, width: magW + 4, height: 7.0, color: ROOM_BG });
  page.drawText(magLbl, { x: (magL + magR) / 2 - magW / 2, y: (magB + magT) / 2 - 2.0, size: 5.5, font: fBold, color: INK });

  // Heavy 100% straight rectangular exterior walls
  page.drawRectangle({ x: bLeft, y: bBot, width: bW, height: bH, borderColor: WALL_COLOR, borderWidth: 2.0 });

  // =========================================================================
  // ALL 7 INDUSTRIAL QUAIS (A1–A7) WITH IDENTICAL ISO QUAI SYMBOL + MAGASIN DOOR
  // =========================================================================
  // Top wall quais: A4, A3, A2, A1
  drawTopQuai(page, X(0.065), X(0.188), bTop); // A4
  drawTopQuai(page, X(0.295), X(0.410), bTop); // A3
  drawTopQuai(page, X(0.515), X(0.635), bTop); // A2
  drawTopQuai(page, X(0.742), X(0.830), bTop); // A1 (right next to Magasin)

  // Side wall quais: A5 (left central aisle r=12..13), A6 (left bottom aisle r=24..25), A7 (right bottom aisle r=24..25)
  drawSideQuai(page, bLeft, Y(0.460), Y(0.408), +1); // A5
  drawSideQuai(page, bLeft, Y(0.993), Y(0.945), +1); // A6
  drawSideQuai(page, bRight, Y(0.993), Y(0.945), -1); // A7

  // Magasin interior personnel swinging door on its bottom partition wall
  drawSwingDoor(page, X(0.905), magB, 11.0, 0, -90, true);

  // =========================================================================
  // EXACT STRUCTURAL GRID: 3 INTERIOR AXES (C1, C2, C3) + 2 PERIMETER WALLS
  // ALL 26 EXACT MEASURED PILLAR ROWS FROM ORIGINAL AUTOCAD PLAN!
  // =========================================================================
  const xC1 = X(0.2448); // Exact measured C1
  const xC2 = X(0.4573); // Exact measured C2
  const xC3 = X(0.6879); // Exact measured C3

  drawDashedLine(page, xC1, bTop + 4, xC1, bBot - 4, 8, 4, 0.5, AXIS_COLOR);
  drawDashedLine(page, xC2, bTop + 4, xC2, bBot - 4, 8, 4, 0.5, AXIS_COLOR);
  drawDashedLine(page, xC3, bTop + 4, xC3, bBot - 4, 8, 4, 0.5, AXIS_COLOR);

  for (const [axX, lbl] of [
    [xC1, 'Axe C1'],
    [xC2, 'Axe C2'],
    [xC3, 'Axe C3'],
  ]) {
    const w = fItalic.widthOfTextAtSize(lbl, 6.2);
    page.drawText(lbl, { x: axX - w / 2, y: bBot - 10.5, size: 6.2, font: fItalic, color: SUB_GRAY });
  }

  // Draw EVERY SINGLE structural pillar on all 5 vertical lines at the EXACT 26 measured row coordinates!
  for (let r = 0; r < EXACT_ROWS.length; r++) {
    const py = YR(r);
    // Exterior walls WL & WR (all 26 rows; skip corner row 0/25 which sit on top/bottom wall line)
    if (r > 0 && r < 25) {
      drawPillar(page, bLeft + 2.6, py);
      drawPillar(page, bRight - 2.6, py);
    }
    // Interior column lines C1, C2, C3 (all 26 rows — exact match to original structure!)
    drawPillar(page, xC1, py);
    drawPillar(page, xC2, py);
    drawPillar(page, xC3, py);
  }

  // =========================================================================
  // 3. DISTINCT REAL-WORLD TOP-VIEW CAD PRODUCTION MACHINES
  //    Aligned cleanly to the exact 26-row structural grid!
  // =========================================================================
  // --- NAVE 1 (W-L to C1) ---
  // Upper bay: DEM 3, SCHINELL 2, SCHINELL 1 (spanning rows 7..12)
  drawDemColdMill(page, X(0.042), Y(0.365), 16.5, Y(0.220) - Y(0.365));
  drawSchnellMachine(page, X(0.112), Y(0.365), 12.5, Y(0.220) - Y(0.365));
  drawSchnellMachine(page, X(0.174), Y(0.365), 12.5, Y(0.220) - Y(0.365));

  // Lower bay: COUPE ONDULATION, ONDULATION 2, ONDULATION 3, FAÎTIÈRE
  drawShearConveyor(page, X(0.040), Y(0.752), 15, Y(0.570) - Y(0.752));
  drawCorrugator(page, X(0.108), Y(0.618), 12, Y(0.505) - Y(0.618));
  drawCorrugator(page, X(0.108), Y(0.752), 12, Y(0.642) - Y(0.752));
  drawRidgeFolder(page, X(0.172), Y(0.618), 11.5, Y(0.505) - Y(0.618));
  drawRidgeFolder(page, X(0.172), Y(0.752), 11.5, Y(0.642) - Y(0.752));

  // --- NAVE 2 (C1 to C2) ---
  drawDemColdMill(page, X(0.292), Y(0.365), 16.5, Y(0.220) - Y(0.365));

  drawBacRollFormer(page, X(0.272), Y(0.835), 10.5, Y(0.505) - Y(0.835));
  drawBacRollFormer(page, X(0.320), Y(0.718), 9.5, Y(0.478) - Y(0.718));
  drawBacRollFormer(page, X(0.362), Y(0.718), 9.5, Y(0.478) - Y(0.718));
  drawMwmMachine(page, X(0.404), Y(0.718), 10.5, Y(0.478) - Y(0.718));

  // --- NAVE 3 (C2 to C3) ---
  drawLeveler(page, X(0.484), Y(0.678), 10.5, Y(0.535) - Y(0.678));
  drawPlancherCollaborant(page, X(0.528), Y(0.635), 14.5, Y(0.478) - Y(0.635));
  drawPurlinLine(page, X(0.584), Y(0.678), 11.5, Y(0.478) - Y(0.678), { twinUnit: true });
  drawPurlinLine(page, X(0.635), Y(0.635), 11.0, Y(0.478) - Y(0.635), { twinUnit: false });

  // --- NAVE 4 (C3 to W-R) ---
  // PRESSE CAVALIÈRE: ONE single straight-aligned line (Dérouleur -> Bande -> Presse sur le même axe!)
  drawPresseCavaliereAligned(page, X(0.888), Y(0.240), Y(0.146));

  // LIGNE TUBE 1 & LIGNE TUBE 2
  drawTubeMill(page, X(0.734), Y(0.718), 15.5, Y(0.345) - Y(0.718));
  drawTubeMill(page, X(0.850), Y(0.605), 15.5, Y(0.400) - Y(0.605));

  // REFENDEUSE
  drawSlitter(page, X(0.775), Y(0.915), 40, Y(0.785) - Y(0.915));

  // =========================================================================
  // 4. ALL 22 COFFRETS (CP-01 À CP-22) AT THEIR EXACT MEASURED POTEAUX!!
  //    6 on C3, 10 on C2, 6 on C1 — 100.0% EXACT ORIGINAL POTEAU INDICES!
  // =========================================================================
  const leftTagX = 56;
  const rightTagX = width - 56;
  const tagHalfW = 18;

  const P = {
    // Axis C3 (6 coffrets: rows 1, 7, 10, 13, 17, 21)
    'CP-01': [xC3, YR(1)],
    'CP-02': [xC3, YR(7)],
    'CP-03': [xC3, YR(10)],
    'CP-04': [xC3, YR(13)],
    'CP-05': [xC3, YR(17)],
    'CP-06': [xC3, YR(21)],

    // Axis C2 (10 coffrets: rows 1, 5, 7, 9, 10, 13, 18, 20, 21, 24)
    'CP-07': [xC2, YR(1)],
    'CP-08': [xC2, YR(5)],
    'CP-09': [xC2, YR(7)],
    'CP-10': [xC2, YR(9)],
    'CP-11': [xC2, YR(10)],
    'CP-12': [xC2, YR(13)],
    'CP-13': [xC2, YR(18)],
    'CP-14': [xC2, YR(20)],
    'CP-15': [xC2, YR(21)],
    'CP-16': [xC2, YR(24)],

    // Axis C1 (6 coffrets: rows 1, 5, 7, 10, 15, 17)
    'CP-17': [xC1, YR(1)],
    'CP-18': [xC1, YR(5)],
    'CP-19': [xC1, YR(7)],
    'CP-20': [xC1, YR(10)],
    'CP-21': [xC1, YR(15)],
    'CP-22': [xC1, YR(17)],
  };

  // Top callouts (CP-07 & CP-01)
  const topTagY = 771;
  drawOrthogonalLeader(page, [P['CP-07'], [xC2, topTagY - 8]]);
  drawCalloutBox(page, xC2, topTagY, 'CP-07', fBold);

  drawOrthogonalLeader(page, [P['CP-01'], [xC3, topTagY - 8]]);
  drawCalloutBox(page, xC3, topTagY, 'CP-01', fBold);

  // Right callouts (strictly ordered top -> bottom, ZERO crossings!)
  const rightTargets = [
    { id: 'CP-08', tagY: Y(0.086), route: (p, ty) => [p, [X(0.510), p[1]], [X(0.510), ty], [rightTagX - tagHalfW, ty]] },
    { id: 'CP-09', tagY: Y(0.130), route: (p, ty) => [p, [X(0.625), p[1]], [X(0.625), ty], [rightTagX - tagHalfW, ty]] },
    { id: 'CP-02', tagY: Y(0.252), route: (p, ty) => [p, [X(0.825), p[1]], [X(0.825), ty], [rightTagX - tagHalfW, ty]] },
    { id: 'CP-03', tagY: Y(0.321), route: (p, ty) => [p, [rightTagX - tagHalfW, ty]] },
    { id: 'CP-12', tagY: Y(0.415), route: (p, ty) => [p, [X(0.495), p[1]], [X(0.495), ty], [rightTagX - tagHalfW, ty]] },
    { id: 'CP-04', tagY: Y(0.510), route: (p, ty) => [p, [X(0.815), p[1]], [X(0.815), ty], [rightTagX - tagHalfW, ty]] },
    { id: 'CP-05', tagY: Y(0.665), route: (p, ty) => [p, [X(0.815), p[1]], [X(0.815), ty], [rightTagX - tagHalfW, ty]] },
    {
      id: 'CP-06',
      tagY: Y(0.840),
      route: (p, ty) => [p, [X(0.745), p[1]], [X(0.745), Y(0.768)], [X(0.938), Y(0.768)], [X(0.938), ty], [rightTagX - tagHalfW, ty]],
    },
  ];
  for (const rt of rightTargets) {
    drawOrthogonalLeader(page, rt.route(P[rt.id], rt.tagY));
    drawCalloutBox(page, rightTagX, rt.tagY, rt.id, fBold);
  }

  // Left callouts (strictly ordered top -> bottom, ZERO crossings!)
  const leftTargets = [
    { id: 'CP-17', tagY: Y(0.019), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
    { id: 'CP-18', tagY: Y(0.118), route: (p, ty) => [p, [X(0.215), p[1]], [X(0.215), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-19', tagY: Y(0.217), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
    { id: 'CP-10', tagY: Y(0.289), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
    { id: 'CP-20', tagY: Y(0.342), route: (p, ty) => [p, [X(0.158), p[1]], [X(0.158), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-11', tagY: Y(0.398), route: (p, ty) => [p, [X(0.392), p[1]], [X(0.392), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-21', tagY: Y(0.547), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
    { id: 'CP-22', tagY: Y(0.638), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
    { id: 'CP-13', tagY: Y(0.718), route: (p, ty) => [p, [X(0.435), p[1]], [X(0.435), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-14', tagY: Y(0.785), route: (p, ty) => [p, [X(0.395), p[1]], [X(0.395), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-15', tagY: Y(0.848), route: (p, ty) => [p, [X(0.340), p[1]], [X(0.340), ty], [leftTagX + tagHalfW, ty]] },
    { id: 'CP-16', tagY: Y(0.932), route: (p, ty) => [p, [leftTagX + tagHalfW, ty]] },
  ];
  for (const lt of leftTargets) {
    drawOrthogonalLeader(page, lt.route(P[lt.id], lt.tagY));
    drawCalloutBox(page, leftTagX, lt.tagY, lt.id, fBold);
  }

  // Draw all 22 red-orange coffret symbols ON TOP of their exact structural pillars!
  for (const key of Object.keys(P)) drawCoffretSymbol(page, P[key][0], P[key][1]);

  // =========================================================================
  // 5. MACHINE LABELS & ACCESS BADGES ON TOP (WITH CAD WIPEOUT MASK)
  // =========================================================================
  drawVerticalLabel(page, 'DEM 3', X(0.068), Y(0.205), fBold, 5.9);
  drawVerticalLabel(page, 'SCHINELL 2', X(0.138), Y(0.205), fBold, 5.7);
  drawVerticalLabel(page, 'SCHINELL 1', X(0.198), Y(0.205), fBold, 5.7);
  drawVerticalLabel(page, 'COUPE ONDULATION', X(0.066), Y(0.905), fBold, 5.7);
  drawVerticalLabel(page, 'ONDULATION 2', X(0.134), Y(0.498), fBold, 5.5);
  drawVerticalLabel(page, 'ONDULATION 3', X(0.134), Y(0.885), fBold, 5.7);
  drawVerticalLabel(page, 'FAÎTIÈRE', X(0.196), Y(0.855), fBold, 5.8);

  drawVerticalLabel(page, 'DEM 5', X(0.320), Y(0.205), fBold, 6.0);
  drawVerticalLabel(page, 'BAC ALU 2', X(0.294), Y(0.922), fBold, 5.7);
  drawVerticalLabel(page, 'BAC ALU 3', X(0.340), Y(0.822), fBold, 5.6);
  drawVerticalLabel(page, 'BAC 2', X(0.382), Y(0.790), fBold, 5.6);
  drawVerticalLabel(page, 'MWM', X(0.425), Y(0.782), fBold, 5.6);

  drawVerticalLabel(page, 'PLANEUSE', X(0.504), Y(0.778), fBold, 5.7);
  drawVerticalLabel(page, 'PLANCHER COLLABORANT', X(0.550), Y(0.468), fBold, 5.8);
  drawVerticalLabel(page, 'PANNE Z', X(0.604), Y(0.768), fBold, 5.7);
  drawVerticalLabel(page, 'PANNE C/Z', X(0.655), Y(0.742), fBold, 5.7);

  drawVerticalLabel(page, 'PRESSE CAVALIÈRE', X(0.955), Y(0.240), fBold, 5.7);
  drawVerticalLabel(page, 'LIGNE TUBE 1', X(0.760), Y(0.312), fBold, 5.9);
  drawVerticalLabel(page, 'LIGNE TUBE 2', X(0.876), Y(0.392), fBold, 5.9);
  drawVerticalLabel(page, 'REFENDEUSE', X(0.916), Y(0.895), fBold, 6.0);

  // Access bay badges cleanly positioned beside ALL 7 quais (A1–A7)
  drawAccessBadge(page, X(0.786), bTop + 10, 'A1', fBold);
  drawAccessBadge(page, X(0.575), bTop + 10, 'A2', fBold);
  drawAccessBadge(page, X(0.352), bTop + 10, 'A3', fBold);
  drawAccessBadge(page, X(0.126), bTop + 10, 'A4', fBold);
  drawAccessBadge(page, X(0.068), Y(0.434), 'A5', fBold);
  drawAccessBadge(page, X(0.068), Y(0.969), 'A6', fBold);
  drawAccessBadge(page, X(0.932), Y(0.969), 'A7', fBold);

  // =========================================================================
  // 6. TECHNICAL LEGEND + ISO CAD CARTOUCHE
  // =========================================================================
  const legTop = 156;
  const legBot = frameB;
  const splitX = 344;

  page.drawLine({ start: { x: frameL, y: legTop }, end: { x: frameR, y: legTop }, thickness: 0.95, color: FRAME_BORDER });
  page.drawLine({ start: { x: splitX, y: legTop }, end: { x: splitX, y: legBot }, thickness: 0.95, color: FRAME_BORDER });

  page.drawText('LÉGENDE NORMALISÉE', { x: frameL + 10, y: legTop - 13, size: 7.4, font: fBold, color: HEADER_NAVY });

  const ly1 = legTop - 29;
  const ly2 = legTop - 44;
  const ly3 = legTop - 59;

  drawCoffretSymbol(page, frameL + 16, ly1 + 2);
  page.drawText('Coffret électrique sur poteau (CP-01 à CP-22)', { x: frameL + 26, y: ly1, size: 6.7, font: fReg, color: INK });

  drawPillar(page, frameL + 16, ly2 + 2);
  page.drawText('Poteau structurel (26 travées × 5 files)', { x: frameL + 26, y: ly2, size: 6.7, font: fReg, color: INK });

  page.drawRectangle({ x: frameL + 10, y: ly3 - 1, width: 12, height: 6.5, color: MACH_FILL, borderColor: MACH_STROKE, borderWidth: 0.65 });
  page.drawLine({ start: { x: frameL + 14, y: ly3 - 1 }, end: { x: frameL + 14, y: ly3 + 5.5 }, thickness: 0.45, color: MACH_STROKE });
  page.drawLine({ start: { x: frameL + 18, y: ly3 - 1 }, end: { x: frameL + 18, y: ly3 + 5.5 }, thickness: 0.45, color: MACH_STROKE });
  page.drawText('Machine / Ligne de production (vue dessus)', { x: frameL + 26, y: ly3, size: 6.7, font: fReg, color: INK });

  // Legend Col 2
  const lx2 = frameL + 188;
  page.drawLine({ start: { x: lx2, y: ly1 + 3.4 }, end: { x: lx2 + 16, y: ly1 + 3.4 }, thickness: 0.85, color: DOOR_COLOR });
  page.drawLine({ start: { x: lx2, y: ly1 + 1.2 }, end: { x: lx2 + 16, y: ly1 + 1.2 }, thickness: 0.85, color: DOOR_COLOR });
  page.drawLine({ start: { x: lx2 + 8, y: ly1 + 1.2 }, end: { x: lx2 + 8, y: ly1 + 3.4 }, thickness: 0.75, color: DOOR_COLOR });
  page.drawText('Quai / Porte sectionnelle (A1–A7)', { x: lx2 + 22, y: ly1, size: 6.7, font: fReg, color: INK });

  drawSwingDoor(page, lx2 + 4, ly2 - 0.5, 7.5, 0, 90, false);
  page.drawText('Porte battante (Magasin)', { x: lx2 + 22, y: ly2, size: 6.7, font: fReg, color: INK });

  page.drawLine({ start: { x: lx2, y: ly3 + 2.5 }, end: { x: lx2 + 14, y: ly3 + 2.5 }, thickness: 0.8, color: LEADER_BLUE });
  drawArrowhead(page, lx2 + 17, ly3 + 2.5, 1, 0, 3.4);
  page.drawText('Ligne de repère coffret', { x: lx2 + 22, y: ly3, size: 6.7, font: fReg, color: INK });

  // Cartouche technique CAO
  const cX = splitX + 8;
  page.drawText('UNIVERSELLE INDUSTRIES (UNICI) — USINE 1', { x: cX, y: legTop - 13, size: 7.3, font: fBold, color: HEADER_NAVY });
  page.drawLine({ start: { x: splitX, y: legTop - 19 }, end: { x: frameR, y: legTop - 19 }, thickness: 0.55, color: FRAME_BORDER });
  page.drawText('Plan d’implantation des 22 coffrets électriques', { x: cX, y: legTop - 32, size: 7.2, font: fBold, color: INK });
  page.drawText('sur poteaux (CP-01 à CP-22) — Repérage atelier', { x: cX, y: legTop - 43, size: 6.9, font: fReg, color: SUB_GRAY });
  page.drawLine({ start: { x: splitX, y: legTop - 49 }, end: { x: frameR, y: legTop - 49 }, thickness: 0.55, color: FRAME_BORDER });
  page.drawText('Échelle : Sans échelle (Schéma d’implantation)   |   Format : A4', { x: cX, y: legTop - 61, size: 6.7, font: fItalic, color: INK });

  // 7. CLEAN FIGURE 1 CAPTION + CENTERED FOOTER
  const capText =
    'Figure 1 : Plan d’implantation et nomenclature des 22 coffrets électriques sur poteaux (CP-01 à CP-22) de l’Usine 1';
  const capW = fBold.widthOfTextAtSize(capText, 8.6);
  page.drawText(capText, { x: cx - capW / 2, y: 69, size: 8.6, font: fBold, color: BLACK });

  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: cx - fw / 2, y: 44, size: 9.5, font: fReg, color: BLACK });
}

async function patchPdf(pdfPath, pdfPageNum, footerNum) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await doc.embedFont(fs.readFileSync(FONT_ITALIC));

  const page = doc.getPage(pdfPageNum - 1);
  redrawFactoryPlanPage(page, fReg, fBold, fItalic, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated CAD Factory Plan (exact 26-row pillar grid, exact 22 coffrets, all 7 quais, straight Presse Cavalière) in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`
  );
}

async function main() {
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'), 17, 16);
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'), 19, 18);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
