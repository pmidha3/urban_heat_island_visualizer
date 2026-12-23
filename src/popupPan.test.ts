import { describe, it, expect } from "vitest";
import { popupMoveToClearBoxes, type Rect } from "./popupPan";

const MAP: Rect = { left: 0, top: 0, right: 1100, bottom: 750 };
const COLOR_BY_PANEL: Rect = { left: 802, top: 10, right: 1090, bottom: 377 };
const HEADER: Rect = { left: 10, top: 10, right: 430, bottom: 58 };

function moved(popup: Rect, move: { x: number; y: number }): Rect {
  return { left: popup.left + move.x, right: popup.right + move.x, top: popup.top + move.y, bottom: popup.bottom + move.y };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

describe("popupMoveToClearBoxes", () => {
  it("leaves a popup alone when nothing covers it", () => {
    const popup = { left: 450, top: 200, right: 720, bottom: 340 };
    expect(popupMoveToClearBoxes(popup, [COLOR_BY_PANEL, HEADER], MAP)).toEqual({ x: 0, y: 0 });
  });

  it("doesn't move a popup that's only below a panel", () => {
    const popup = { left: 830, top: 420, right: 1080, bottom: 560 };
    expect(popupMoveToClearBoxes(popup, [COLOR_BY_PANEL], MAP)).toEqual({ x: 0, y: 0 });
  });

  it("takes the short way sideways around a tall panel, instead of far down the screen", () => {
    const popup = { left: 633, top: 100, right: 906, bottom: 246 };
    const move = popupMoveToClearBoxes(popup, [COLOR_BY_PANEL], MAP);
    expect(move.y).toBe(0);
    expect(move.x).toBeLessThan(0);
    expect(Math.abs(move.x)).toBeLessThan(150);
    expect(overlaps(moved(popup, move), COLOR_BY_PANEL)).toBe(false);
  });

  it("brings a popup back from above the screen without a big jump", () => {
    const popup = { left: 633, top: -90, right: 906, bottom: 56 };
    const move = popupMoveToClearBoxes(popup, [COLOR_BY_PANEL], MAP);
    const result = moved(popup, move);
    expect(result.top).toBeGreaterThanOrEqual(0);
    expect(overlaps(result, COLOR_BY_PANEL)).toBe(false);
    expect(Math.abs(move.y)).toBeLessThan(150);
  });

  it("moves down past a slim header when that's shorter", () => {
    const popup = { left: 100, top: 30, right: 370, bottom: 170 };
    const move = popupMoveToClearBoxes(popup, [HEADER], MAP);
    expect(move.x).toBe(0);
    expect(move.y).toBeGreaterThan(0);
    expect(overlaps(moved(popup, move), HEADER)).toBe(false);
  });

  it("moves down on a phone, where a box spans the whole width", () => {
    const phone: Rect = { left: 0, top: 0, right: 375, bottom: 812 };
    const wideHeader: Rect = { left: 8, top: 8, right: 367, bottom: 60 };
    const popup = { left: 60, top: 20, right: 320, bottom: 170 };
    const move = popupMoveToClearBoxes(popup, [wideHeader], phone);
    expect(move.x).toBe(0);
    expect(overlaps(moved(popup, move), wideHeader)).toBe(false);
  });

  it("clears a second box the first move runs into", () => {
    const popup = { left: 380, top: 30, right: 640, bottom: 170 };
    const beside: Rect = { left: 640, top: 10, right: 800, bottom: 300 };
    const move = popupMoveToClearBoxes(popup, [HEADER, beside], MAP);
    const result = moved(popup, move);
    expect(overlaps(result, HEADER)).toBe(false);
    expect(overlaps(result, beside)).toBe(false);
  });

  it("ignores a hidden box with no size", () => {
    const popup = { left: 100, top: 100, right: 300, bottom: 200 };
    const hidden: Rect = { left: 0, top: 0, right: 0, bottom: 0 };
    expect(popupMoveToClearBoxes(popup, [hidden], MAP)).toEqual({ x: 0, y: 0 });
  });
});
