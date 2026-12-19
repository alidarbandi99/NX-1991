import test from "node:test";
import assert from "node:assert/strict";
import { bindScientificViewport, bindSwipe, bindViewport, swipeDirection, zoomBounds } from "../../frontend/app/gestures.js";

test("swipes require dominant motion and reject taps and diagonal movement", () => {
  assert.equal(swipeDirection(-80,10),"left");
  assert.equal(swipeDirection(80,-10),"right");
  assert.equal(swipeDirection(10,80),"down");
  assert.equal(swipeDirection(10,-80),"up");
  assert.equal(swipeDirection(30,10),null);
  assert.equal(swipeDirection(80,75),null);
});
test("viewport zoom remains within its display-only bounds", () => {
  assert.equal(zoomBounds(0.5),1);
  assert.equal(zoomBounds(1.75),1.75);
  assert.equal(zoomBounds(9),3);
});

test("swipe consumes only recognized motion and rejects canceled or multi-touch input", () => {
  const prior = globalThis.window;
  globalThis.window = { innerWidth:390 };
  try {
    const surface = new globalThis.EventTarget();
    const moves = [];
    bindSwipe(surface, direction => { moves.push(direction); return true; });
    const point = (x,y,id=1) => ({clientX:x,clientY:y,identifier:id});
    const fire = (type,touches,changedTouches=[]) => surface.dispatchEvent(Object.assign(
      new globalThis.Event(type,{cancelable:true}),{touches,changedTouches}));
    fire("touchstart",[point(160,70)]);
    assert.equal(fire("touchend",[],[point(80,70)]),false);
    fire("touchstart",[point(160,70)]);
    fire("touchcancel",[]);
    assert.equal(fire("touchend",[],[point(80,70)]),true);
    fire("touchstart",[point(160,70),point(180,70,2)]);
    fire("touchend",[],[point(80,70)]);
    fire("touchstart",[point(5,70)]);
    fire("touchend",[],[point(100,70)]);
    assert.deepEqual(moves,["left"]);
  } finally { globalThis.window=prior; }
});

test("viewport pinch/pan changes display only and ignores canceled pointers", () => {
  const prior = globalThis.window;
  globalThis.window = { innerWidth:390 };
  try {
    const surface = Object.assign(new globalThis.EventTarget(),{setPointerCapture(){}});
    const zoom=[], pan=[];
    bindViewport(surface,{onZoom: factor => zoom.push(factor),onPan:(dx,dy)=>pan.push([dx,dy])});
    const fire=(type,id,x,y)=>surface.dispatchEvent(Object.assign(new globalThis.Event(type),{
      button:0,pointerId:id,clientX:x,clientY:y,pointerType:"touch",
    }));
    fire("pointerdown",1,100,100);
    fire("pointerdown",2,140,100);
    fire("pointermove",2,180,100);
    assert.deepEqual(zoom,[2]);
    assert.deepEqual(pan,[[20,0]]);
    fire("pointercancel",2,180,100);
    fire("pointermove",2,200,100);
    fire("pointerup",1,100,100);
    fire("pointermove",1,120,100);
    assert.deepEqual(zoom,[2]);
    assert.deepEqual(pan,[[20,0]]);
  } finally { globalThis.window=prior; }
});

test("refresh swipe captures downward input only and rejects a second finger arriving later", () => {
  const prior = globalThis.window;
  globalThis.window = { innerWidth:390 };
  try {
    const surface = new globalThis.EventTarget();
    const moves = [];
    bindSwipe(surface, direction => { moves.push(direction); return true; }, { directions:["down"], capture:true });
    const point = (x,y,id=1) => ({clientX:x,clientY:y,identifier:id});
    const fire = (type,touches,changedTouches=[]) => surface.dispatchEvent(Object.assign(
      new globalThis.Event(type,{cancelable:true}),{touches,changedTouches}));
    fire("touchstart",[point(160,70)]);
    assert.equal(fire("touchmove",[point(160,95)]),false);
    assert.equal(fire("touchend",[],[point(160,145)]),false);
    fire("touchstart",[point(160,70)]);
    assert.equal(fire("touchmove",[point(100,70)]),true);
    assert.equal(fire("touchend",[],[point(80,70)]),true);
    fire("touchstart",[point(160,70)]);
    fire("touchmove",[point(160,90),point(180,90,2)]);
    fire("touchend",[],[point(160,145)]);
    assert.deepEqual(moves,["down"]);
  } finally { globalThis.window=prior; }
});

test("long press opens details once and consumes compatibility click; cancel never opens", () => {
  const prior = globalThis.window;
  let timer = null;
  globalThis.window = { innerWidth:390, setTimeout(fn) { timer=fn; return 1; }, clearTimeout() { timer=null; } };
  try {
    const surface = Object.assign(new globalThis.EventTarget(),{setPointerCapture(){}});
    let opened = 0;
    bindViewport(surface,{onZoom(){},onPan(){},onHold(){opened++;}});
    const fire=(type,id,x,y)=>surface.dispatchEvent(Object.assign(new globalThis.Event(type),{
      button:0,pointerId:id,clientX:x,clientY:y,pointerType:"touch",
    }));
    fire("pointerdown",1,100,100);
    fire("pointercancel",1,100,100);
    assert.equal(timer,null);
    assert.equal(opened,0);
    fire("pointerdown",2,100,100);
    timer();
    assert.equal(opened,1);
    fire("pointerup",2,100,100);
    assert.equal(surface.dispatchEvent(new globalThis.Event("click",{cancelable:true})),false);
    assert.equal(surface.dispatchEvent(new globalThis.Event("click",{cancelable:true})),true);
    fire("pointerdown",3,100,100);
    fire("pointermove",3,110,100);
    assert.equal(timer,null);
    assert.equal(opened,1);
  } finally { globalThis.window=prior; }
});

test("scientific viewport handles nonzero origins and resets exactly to original axes", () => {
  const attrs = new Map();
  const svg = Object.assign(new globalThis.EventTarget(),{
    setAttribute(k,v){ attrs.set(k,v); }, getBoundingClientRect(){return {left:0,top:0,width:300,height:180};}
  });
  bindScientificViewport(svg,"10 20 300 180");
  const key = name => svg.dispatchEvent(Object.assign(new globalThis.Event("keydown",{cancelable:true}),{key:name}));
  assert.equal(key("="),false);
  const rounded = () => attrs.get("viewBox").split(" ").map(value => Math.round(Number(value)));
  assert.deepEqual(rounded(),[40,38,240,144]);
  assert.equal(key("ArrowRight"),false);
  assert.notDeepEqual(rounded(),[40,38,240,144]);
  svg.dispatchEvent(new globalThis.Event("agrinest:reset-viewport"));
  assert.equal(attrs.get("viewBox"),"10 20 300 180");
});

test("third finger or pointer cancellation blocks the gesture until all fingers lift", () => {
  const prior = globalThis.window;
  globalThis.window = { innerWidth:390 };
  try {
    const surface = Object.assign(new globalThis.EventTarget(),{setPointerCapture(){}});
    const zoom=[], pan=[];
    bindViewport(surface,{onZoom: factor => zoom.push(factor),onPan:(dx,dy)=>pan.push([dx,dy])});
    const fire=(type,id,x,y)=>surface.dispatchEvent(Object.assign(new globalThis.Event(type),{
      button:0,pointerId:id,clientX:x,clientY:y,pointerType:"touch",
    }));
    fire("pointerdown",1,100,100);
    fire("pointerdown",2,140,100);
    fire("pointerdown",3,180,100);
    fire("pointermove",1,90,100);
    fire("pointerup",3,180,100);
    fire("pointermove",2,170,100);
    fire("pointerup",2,170,100);
    fire("pointerup",1,90,100);
    assert.deepEqual(zoom,[]);
    assert.deepEqual(pan,[]);
    fire("pointerdown",4,100,100);
    fire("pointerdown",5,140,100);
    fire("pointercancel",5,140,100);
    fire("pointermove",4,110,100);
    fire("pointerup",4,110,100);
    assert.deepEqual(pan,[]);
    fire("pointerdown",6,100,100);
    fire("pointermove",6,115,100);
    assert.deepEqual(pan,[[15,0]]);
    fire("pointerup",6,115,100);
  } finally { globalThis.window=prior; }
});

test("lost pointer capture blocks the active gesture and a third pointer is captured", () => {
  const prior = globalThis.window;
  globalThis.window = { innerWidth:390 };
  try {
    const captured=[], pan=[];
    const surface = Object.assign(new globalThis.EventTarget(),{setPointerCapture(id){captured.push(id);}});
    bindViewport(surface,{onZoom(){},onPan:(dx,dy)=>pan.push([dx,dy])});
    const fire=(type,id,x)=>surface.dispatchEvent(Object.assign(new globalThis.Event(type),{
      button:0,pointerId:id,clientX:x,clientY:100,pointerType:"touch",
    }));
    fire("pointerdown",1,100);
    fire("pointerdown",2,140);
    fire("pointerdown",3,180);
    assert.deepEqual(captured,[1,2,3]);
    fire("lostpointercapture",3,180);
    fire("pointerup",2,140);
    fire("pointerup",1,100);
    fire("pointerdown",4,100);
    fire("pointerdown",5,140);
    fire("lostpointercapture",5,140);
    fire("pointermove",4,120);
    assert.deepEqual(pan,[]);
    fire("pointerup",4,120);
    fire("pointerdown",6,100);
    fire("pointermove",6,110);
    assert.deepEqual(pan,[[10,0]]);
    fire("pointerup",6,110);
  } finally { globalThis.window=prior; }
});
