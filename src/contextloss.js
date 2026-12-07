// A lost WebGL context (step 11). The browser can take the GPU away from a page at any time: a driver
// update or crash, the computer waking from sleep, or too many WebGL pages open at once. Every texture,
// buffer, and shader of ours is then gone, and the canvas goes black.
//
// When that happens the browser fires "webglcontextlost" on the canvas. Calling preventDefault() on it
// tells the browser we want the context back; when it can give it, it fires "webglcontextrestored".
// main.js pauses the game and shows a message on loss, and reloads the page on restore (simpler and
// safer than rebuilding every GPU resource in place).

// Listen for loss and restore on `canvas`. Returns a function that removes both listeners.
export function watchContextLoss(canvas, { onLost, onRestored } = {}) {
  const lost = (event) => {
    event.preventDefault();   // "please give the context back when you can"
    if (typeof onLost === 'function') onLost(event);
  };
  const restored = (event) => {
    if (typeof onRestored === 'function') onRestored(event);
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  return () => {
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
  };
}
