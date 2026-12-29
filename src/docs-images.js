/* Google Docs draws the page. The page filter darkens that canvas, which would turn every picture into a negative. */
(() => {
  const proto = window.CanvasRenderingContext2D?.prototype;
  if (!proto || proto.__googleDarkPatched) return;
  proto.__googleDarkPatched = true;

  const original = proto.drawImage;
  const FLIP = "hue-rotate(50deg) invert(1)";
  const root = document.documentElement;

  const isPicture = (source) =>
    (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement) ||
    (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) ||
    (typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement) ||
    (typeof SVGImageElement !== "undefined" && source instanceof SVGImageElement) ||
    (typeof VideoFrame !== "undefined" && source instanceof VideoFrame);

  const isDocumentTile = (canvas) =>
    canvas instanceof HTMLCanvasElement &&
    (canvas.classList.contains("kix-canvas-tile-content") || Boolean(canvas.closest(".kix-appview-editor")));

  const destination = (source, rest) => {
    if (rest.length >= 8) return rest.slice(4, 8);
    if (rest.length >= 4) return rest.slice(0, 4);
    const width = source.naturalWidth || source.videoWidth || source.displayWidth || source.width;
    const height = source.naturalHeight || source.videoHeight || source.displayHeight || source.height;
    return width && height ? [rest[0], rest[1], width, height] : null;
  };

  proto.drawImage = function drawImage(source, ...rest) {
    if (root.hasAttribute("data-google-dark") && isPicture(source) && isDocumentTile(this.canvas)) {
      const previous = this.filter;
      const box = destination(source, rest);
      try {
        if (box) {
          const fill = this.fillStyle;
          this.fillStyle = "#000000";
          this.fillRect(box[0], box[1], box[2], box[3]);
          this.fillStyle = fill;
        }
        this.filter = previous && previous !== "none" ? `${previous} ${FLIP}` : FLIP;
        return original.call(this, source, ...rest);
      } finally {
        this.filter = previous;
      }
    }
    return original.call(this, source, ...rest);
  };

  // Docs keeps already-drawn pages: scroll them out of view and back so it redraws them.
  let repainting = false;
  function repaint() {
    const editor = document.querySelector(".kix-appview-editor");
    if (!editor || repainting) return;
    repainting = true;
    const top = editor.scrollTop;
    const jump = Math.max(6000, editor.clientHeight * 4);
    editor.scrollTop = top + jump <= editor.scrollHeight - editor.clientHeight ? top + jump : Math.max(0, top - jump);
    if (editor.scrollTop === top) editor.scrollTop = editor.scrollHeight;
    setTimeout(() => {
      editor.scrollTop = top;
      repainting = false;
    }, 150);
  }

  let wasDark = root.hasAttribute("data-google-dark");
  new MutationObserver(() => {
    const dark = root.hasAttribute("data-google-dark");
    if (dark === wasDark) return;
    wasDark = dark;
    repaint();
  }).observe(root, { attributes: true, attributeFilter: ["data-google-dark"] });
})();