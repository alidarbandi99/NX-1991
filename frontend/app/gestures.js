// UI-only gesture primitives. No global interception, reload, or control dispatch.
export function swipeDirection(dx, dy, minimum = 48) {
  if (Math.abs(dx) >= minimum && Math.abs(dx) > Math.abs(dy) * 1.5) return dx < 0 ? "left" : "right";
  if (Math.abs(dy) >= minimum && Math.abs(dy) > Math.abs(dx) * 1.5) return dy < 0 ? "up" : "down";
  return null;
}

export function zoomBounds(value, min = 1, max = 3) {
  return Math.max(min, Math.min(max, value));
}

// Scope one-finger swipes to an explicit surface. Multi-touch, edge swipes,
// cancellation and a changed target cannot trigger the action.
export function bindSwipe(surface, action, { eligible = () => true, directions = null, capture = false } = {}) {
  let start = null;
  surface.addEventListener("touchstart", event => {
    start = null;
    if (event.touches.length !== 1 || !eligible(event.target)) return;
    const touch = event.touches[0];
    if (touch.clientX < 24 || touch.clientX > window.innerWidth - 24) return;
    start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, target: event.target };
  }, { passive: true });
  surface.addEventListener("touchmove", event => {
    if (!start) return;
    if (event.touches.length !== 1 || event.target !== start.target || !eligible(event.target)) {
      start = null;
      return;
    }
    const touch = event.touches[0];
    if (touch.identifier !== start.id) { start = null; return; }
    const direction = swipeDirection(touch.clientX - start.x, touch.clientY - start.y, 12);
    if (capture && direction && (!directions || directions.includes(direction)) && event.cancelable) event.preventDefault();
  }, { passive: !capture });
  surface.addEventListener("touchcancel", () => { start = null; });
  surface.addEventListener("touchend", event => {
    const initial = start;
    start = null;
    if (!initial || event.touches.length || event.target !== initial.target || !eligible(event.target)) return;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === initial.id);
    if (!touch) return;
    const direction = swipeDirection(touch.clientX - initial.x, touch.clientY - initial.y);
    // A recognized swipe must not also synthesize a click on its initial tab.
    if (direction && (!directions || directions.includes(direction)) && action(direction) === true && event.cancelable) event.preventDefault();
  }, { passive: false });
}

// Same local pointer contract for atlas and scientific SVG charts.
// Pinch and drag alter presentation only; a canceled pointer never opens anything.
export function bindViewport(surface, { enabled = () => true, onZoom, onPan, onHold, onReset }) {
  const pointers = new Map();
  const activePointers = new Set();
  let blocked = false;
  let hold = null;
  let baseline = null;
  let holdOrigin = null;
  let holdConsumed = false;
  const clearHold = () => { if (hold !== null) window.clearTimeout(hold); hold = null; };
  const measure = () => {
    const [a, b] = pointers.values();
    return b ? { x: (a.x+b.x)/2, y: (a.y+b.y)/2, distance: Math.hypot(a.x-b.x,a.y-b.y) }
      : a ? { x:a.x, y:a.y, distance:0 } : null;
  };
  surface.addEventListener("pointerdown", event => {
    if (!enabled() || event.button !== 0 || event.clientX < 24 || event.clientX > window.innerWidth - 24) return;
    if (!activePointers.size) { holdConsumed = false; blocked = false; }
    activePointers.add(event.pointerId);
    // Capture even a third/blocked pointer so leaving the element cannot
    // strand its identifier and disable subsequent valid gestures.
    surface.setPointerCapture(event.pointerId);
    clearHold();
    holdOrigin = null;
    if (blocked || holdConsumed || activePointers.size > 2) {
      // A third finger cancels the entire gesture until all fingers lift.
      blocked = true;
      pointers.clear();
      baseline = null;
      return;
    }
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    baseline = measure();
    if (pointers.size === 1 && onHold && event.pointerType === "touch") {
      holdOrigin = { x:event.clientX, y:event.clientY };
      hold = window.setTimeout(() => {
        hold = null;
        if (pointers.size !== 1 || !enabled()) return;
        holdConsumed = true;
        pointers.clear();
        baseline = null;
        onHold();
      }, 650);
    }
  });
  surface.addEventListener("pointermove", event => {
    if (blocked || !pointers.has(event.pointerId)) return;
    if (holdOrigin && Math.hypot(event.clientX-holdOrigin.x,event.clientY-holdOrigin.y) > 8) clearHold();
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    const next = measure();
    if (baseline && next && enabled()) {
      if (baseline.distance > 0 && next.distance > 0) onZoom(next.distance/baseline.distance, next);
      if (hold === null || pointers.size > 1) onPan(next.x-baseline.x,next.y-baseline.y);
    }
    baseline = next;
  });
  // Suppress the native long-press context menu only on an explicit
  // viewport with a dedicated hold action (not on forms or ordinary text).
  if (onHold) surface.addEventListener("contextmenu", event => {
    if (enabled()) event.preventDefault();
  });
  const finish = event => {
    // Implicit lostpointercapture after pointerup is not a second finish.
    if (!activePointers.has(event.pointerId)) return;
    clearHold();
    holdOrigin = null;
    activePointers.delete(event.pointerId);
    if (event.type !== "pointerup") {
      blocked = true;
      pointers.clear();
    } else pointers.delete(event.pointerId);
    baseline = measure();
    if (!activePointers.size) blocked = false;
  };
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) surface.addEventListener(type, finish);
  // A completed hold consumes the compatibility click as well as pointer input.
  // Normal clicks remain untouched on non-hold viewports.
  if (onHold) surface.addEventListener("click", event => {
    if (!holdConsumed) return;
    holdConsumed = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  surface.addEventListener("dblclick", event => {
    if (enabled() && onReset) { event.preventDefault(); onReset(); }
  });
}

export function bindTabNavigation(nav, selector) {
  if (!nav) return;
  const buttons = () => Array.from(nav.querySelectorAll(selector)).filter(button => !button.hidden && !button.disabled && button.getClientRects().length);
  const eligible = () => {
    const dialogs = Array.from(document.querySelectorAll("dialog[open]:not([data-inline-dialog])"));
    return !dialogs.length || dialogs.at(-1).contains(nav);
  };
  function move(direction, focused = null) {
    const items = buttons();
    const active = focused || items.find(button => button.getAttribute("aria-current") === "page" || button.getAttribute("aria-selected") === "true");
    const index = items.indexOf(active);
    if (index < 0) return;
    const ordered = [...items].sort((a,b) => a.getBoundingClientRect().left-b.getBoundingClientRect().left);
    const next = direction === "first" ? items[0] : direction === "last" ? items[items.length-1]
      : ordered[ordered.indexOf(active) + (direction === "right" ? 1 : -1)];
    if (next && next !== active) { next.click(); if (focused) next.focus({ preventScroll:true }); return true; }
    return false;
  }
  nav.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const direction = { ArrowLeft:"left", ArrowRight:"right", Home:"first", End:"last" }[event.key];
    const focused = event.target.closest(selector);
    if (!direction || !focused || !eligible()) return;
    event.preventDefault();
    if (!event.repeat) move(direction, focused);
  });
  bindSwipe(nav, direction => {
    if (direction === "left" || direction === "right") {
      move(direction === "left" ? "right" : "left");
      return true;
    }
    return false;
  }, { directions: ["left", "right"], eligible });
}

/** A scientific SVG uses its original axes and marks. Only the viewport changes. */
export function bindScientificViewport(svg, original) {
  const [left, top, width, height] = original.trim().split(/\s+/).map(Number);
  if (![left,top,width,height].every(Number.isFinite) || width <= 0 || height <= 0) return;
  let zoom = 1, x = left, y = top;
  const bound = (value,min,max) => Math.max(min, Math.min(max,value));
  function render() {
    x = bound(x,left,left+width-width/zoom);
    y = bound(y,top,top+height-height/zoom);
    svg.setAttribute("viewBox", [x,y,width/zoom,height/zoom].join(" "));
    svg.setAttribute("data-viewport-zoomed", zoom > 1 ? "true" : "false");
  }
  function scale(factor, point) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height || !Number.isFinite(factor) || factor <= 0) return;
    const px = point ? bound((point.x-rect.left)/rect.width,0,1) : 0.5;
    const py = point ? bound((point.y-rect.top)/rect.height,0,1) : 0.5;
    const next = zoomBounds(zoom*factor);
    x += px*width*(1/zoom-1/next);
    y += py*height*(1/zoom-1/next);
    zoom = next;
    render();
  }
  function pan(dx,dy) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    x -= dx*width/(rect.width*zoom);
    y -= dy*height/(rect.height*zoom);
    render();
  }
  const reset = () => { zoom=1; x=left; y=top; render(); };
  svg.setAttribute("data-scientific-viewport", original);
  svg.setAttribute("data-viewport-zoomed", "false");
  svg.setAttribute("tabindex","0");
  bindViewport(svg, { onZoom:scale, onPan:pan, onReset:reset });
  svg.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const offsets = { ArrowLeft:[24,0], ArrowRight:[-24,0], ArrowUp:[0,24], ArrowDown:[0,-24] };
    if (event.key === "+" || event.key === "=") scale(1.25);
    else if (event.key === "-") scale(0.8);
    else if (event.key === "0") reset();
    else if (offsets[event.key]) pan(...offsets[event.key]);
    else return;
    event.preventDefault();
  });
  svg.addEventListener("agrinest:reset-viewport", reset);
}
