export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PopupMove {
  x: number;
  y: number;
}

const CLEARANCE_PX = 8;
const MAX_PASSES = 4;

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function shifted(rect: Rect, move: PopupMove): Rect {
  return {
    left: rect.left + move.x,
    right: rect.right + move.x,
    top: rect.top + move.y,
    bottom: rect.bottom + move.y,
  };
}

function moveInsideMap(popup: Rect, map: Rect): PopupMove {
  const x =
    popup.left < map.left + CLEARANCE_PX
      ? map.left + CLEARANCE_PX - popup.left
      : popup.right > map.right - CLEARANCE_PX
        ? map.right - CLEARANCE_PX - popup.right
        : 0;
  const y =
    popup.top < map.top + CLEARANCE_PX
      ? map.top + CLEARANCE_PX - popup.top
      : popup.bottom > map.bottom - CLEARANCE_PX
        ? map.bottom - CLEARANCE_PX - popup.bottom
        : 0;
  return { x, y };
}

// The shortest way out from under a box, staying on the map. A box can span the
// whole width (on a phone) or a popup can be too tall to fit below it, so moving
// down is the fallback: it keeps the popup's title visible.
function moveClearOfBox(popup: Rect, box: Rect, map: Rect): PopupMove {
  const down: PopupMove = { x: 0, y: box.bottom + CLEARANCE_PX - popup.top };
  const candidates: PopupMove[] = [
    down,
    { x: box.left - CLEARANCE_PX - popup.right, y: 0 },
    { x: box.right + CLEARANCE_PX - popup.left, y: 0 },
  ];
  const onMap = candidates.filter((move) => {
    const result = shifted(popup, move);
    return result.left >= map.left && result.right <= map.right && result.bottom <= map.bottom;
  });
  const length = (move: PopupMove) => Math.abs(move.x) + Math.abs(move.y);
  return onMap.sort((a, b) => length(a) - length(b))[0] ?? down;
}

// How far a popup needs to move so it's on the map and out from under the
// floating boxes. Only boxes actually covering it count, and each move is the
// shortest available, so the map doesn't jump further than it has to.
export function popupMoveToClearBoxes(popup: Rect, boxes: Rect[], map: Rect): PopupMove {
  const visibleBoxes = boxes.filter((box) => box.right > box.left && box.bottom > box.top);
  const inside = moveInsideMap(popup, map);
  let total = inside;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const current = shifted(popup, total);
    const covering = visibleBoxes.find((box) => overlaps(current, box));
    if (!covering) break;
    const move = moveClearOfBox(current, covering, map);
    total = { x: total.x + move.x, y: total.y + move.y };
  }
  return total;
}
