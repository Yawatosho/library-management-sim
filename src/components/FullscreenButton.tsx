import { useEffect, useRef, useState } from "react";

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type FullscreenHost = HTMLElement & { webkitRequestFullscreen?: () => void };

const page = document as FullscreenDocument;
const isFullscreen = () => Boolean(page.fullscreenElement || page.webkitFullscreenElement);

export const FullscreenButton = () => {
  const [active, setActive] = useState(isFullscreen);
  const pointerExit = useRef(false);
  const pending = useRef<boolean | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const sync = () => {
      const current = isFullscreen();
      setActive(current);
      if (pending.current === null || pending.current === current) {
        pending.current = null;
        window.clearTimeout(timer.current);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isFullscreen() && !event.repeat) setFullscreen(false);
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    document.addEventListener("keydown", escape);
    window.addEventListener("focus", sync);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const setFullscreen = (enter: boolean) => {
    if (enter === isFullscreen() || pending.current === enter) return;
    pending.current = enter;
    window.clearTimeout(timer.current);
    const verify = () => {
      if (pending.current !== enter) return;
      pending.current = null;
      const current = isFullscreen();
      setActive(current);
      window.clearTimeout(timer.current);
    };
    // Some embedded browsers complete the request before reporting the new state.
    timer.current = window.setTimeout(verify, 1500);
    try {
      const host = page.body as FullscreenHost;
      if (enter) {
        if (host.requestFullscreen) void host.requestFullscreen().catch(verify);
        else host.webkitRequestFullscreen?.();
      } else if (page.exitFullscreen) {
        void page.exitFullscreen().catch(verify);
      } else {
        page.webkitExitFullscreen?.();
      }
    } catch {
      verify();
    }
  };

  if (!active && !page.fullscreenEnabled && !page.webkitFullscreenEnabled) return null;
  return (
    <button
      type="button"
      className="fullscreen-button ghost-button sim-utility-button"
      aria-label={active ? "全画面解除" : "全画面表示"}
      data-active={active}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        pointerExit.current = isFullscreen();
      }}
      onPointerUp={(event) => {
        if (!event.isPrimary || event.button !== 0 || !pointerExit.current) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom) {
          setFullscreen(false);
        }
      }}
      onPointerCancel={() => { pointerExit.current = false; }}
      onClick={(event) => {
        // A click can follow pointerup after the browser has already left fullscreen.
        if (event.detail === 0 || !pointerExit.current) setFullscreen(!isFullscreen());
        pointerExit.current = false;
      }}
    />
  );
};
