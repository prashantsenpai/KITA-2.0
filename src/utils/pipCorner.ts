export interface PipHandle {
  close: () => void;
  updateSubtitle: (text: string) => void;
  updateStatus: (label: string) => void;
}

interface DocumentPiP {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

/**
 * Opens an always-on-top Document Picture-in-Picture corner window streaming Marin's live 3D WebGL canvas.
 * Falls back cleanly to standard video Picture-in-Picture or in-page compact corner when unsupported.
 */
export async function openFloatingMarinPip(options: {
  sourceCanvas: HTMLCanvasElement;
  initialSubtitle: string;
  initialStatus: string;
  onAnalyzeNow: () => void;
  onMaximize: () => void;
  onClosed: () => void;
}): Promise<PipHandle | null> {
  const { sourceCanvas, initialSubtitle, initialStatus, onAnalyzeNow, onMaximize, onClosed } =
    options;

  if (typeof sourceCanvas.captureStream !== "function") {
    return null;
  }

  const stream = sourceCanvas.captureStream(30);
  const docPip = (window as unknown as { documentPictureInPicture?: DocumentPiP })
    .documentPictureInPicture;

  if (docPip?.requestWindow) {
    try {
      const pipWin = await docPip.requestWindow({ width: 340, height: 470 });
      const doc = pipWin.document;
      doc.title = "Kita — Marin Kitagawa";

      const style = doc.createElement("style");
      style.textContent = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        html, body {
          width: 100%; height: 100%; overflow: hidden;
          background: #100D1A; color: #FAF7F2;
          font-family: "DM Sans", -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .wrap { position: relative; width: 100%; height: 100%; overflow: hidden; }
        video { width: 100%; height: 100%; object-fit: cover; display: block; }
        .top {
          position: absolute; top: 8px; left: 8px; right: 8px;
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
        }
        .tag {
          background: rgba(27,24,34,0.88); border: 1px solid rgba(255,255,255,0.14);
          border-radius: 12px; padding: 5px 10px; font-size: 11px; font-weight: 600;
          color: #FDA4AF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .actions { display: flex; gap: 6px; flex-shrink: 0; }
        button {
          border: 1px solid rgba(255,255,255,0.16);
          background: rgba(27,24,34,0.9); color: #FAF7F2;
          border-radius: 10px; padding: 6px 10px; font-size: 11px; font-weight: 600;
          cursor: pointer; white-space: nowrap;
        }
        button:hover { background: rgba(225,29,72,0.92); border-color: rgba(251,113,133,0.45); }
        button.primary { background: #E11D48; border-color: rgba(251,113,133,0.5); }
        .sub {
          position: absolute; left: 8px; right: 8px; bottom: 8px;
          background: rgba(27,24,34,0.9); border: 1px solid rgba(255,255,255,0.12);
          border-radius: 12px; padding: 8px 10px; font-size: 12px; line-height: 1.4;
          display: none;
        }
      `;
      doc.head.appendChild(style);

      const wrap = doc.createElement("div");
      wrap.className = "wrap";

      const video = doc.createElement("video");
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      wrap.appendChild(video);

      const top = doc.createElement("div");
      top.className = "top";

      const statusEl = doc.createElement("div");
      statusEl.className = "tag";
      statusEl.textContent = initialStatus;

      const actions = doc.createElement("div");
      actions.className = "actions";

      const readBtn = doc.createElement("button");
      readBtn.type = "button";
      readBtn.className = "primary";
      readBtn.textContent = "Read Screen";
      readBtn.onclick = () => onAnalyzeNow();

      const maxBtn = doc.createElement("button");
      maxBtn.type = "button";
      maxBtn.textContent = "Maximize";
      maxBtn.onclick = () => {
        onMaximize();
        pipWin.close();
      };

      actions.appendChild(readBtn);
      actions.appendChild(maxBtn);
      top.appendChild(statusEl);
      top.appendChild(actions);
      wrap.appendChild(top);

      const subEl = doc.createElement("div");
      subEl.className = "sub";
      if (initialSubtitle) {
        subEl.textContent = initialSubtitle;
        subEl.style.display = "block";
      }
      wrap.appendChild(subEl);
      doc.body.appendChild(wrap);
      void video.play().catch(() => {});

      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        stream.getTracks().forEach((t) => t.stop());
        onClosed();
      };
      pipWin.addEventListener("pagehide", cleanup, { once: true });

      return {
        close: () => {
          try {
            pipWin.close();
          } catch {
            // ignore
          }
          cleanup();
        },
        updateSubtitle: (text: string) => {
          if (text.trim()) {
            subEl.textContent = text;
            subEl.style.display = "block";
          } else {
            subEl.style.display = "none";
          }
        },
        updateStatus: (label: string) => {
          statusEl.textContent = label;
        },
      };
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
  }

  // Fallback to native HTMLVideoElement Picture-in-Picture if supported
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.srcObject = stream;
    video.style.position = "fixed";
    video.style.width = "1px";
    video.style.height = "1px";
    video.style.opacity = "0";
    video.style.pointerEvents = "none";
    document.body.appendChild(video);
    await video.play();
    if (typeof video.requestPictureInPicture === "function") {
      await video.requestPictureInPicture();
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        stream.getTracks().forEach((t) => t.stop());
        video.remove();
        onClosed();
      };
      video.addEventListener("leavepictureinpicture", cleanup, { once: true });
      return {
        close: () => {
          if (document.pictureInPictureElement === video) {
            void document.exitPictureInPicture().catch(() => {});
          }
          cleanup();
        },
        updateSubtitle: () => {},
        updateStatus: () => {},
      };
    }
    video.remove();
  } catch {
    // fall through
  }

  stream.getTracks().forEach((t) => t.stop());
  return null;
}
