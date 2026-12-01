"use client";

import { useCallback, useEffect, useState } from "react";
import { SplashScreen, SPLASH_SEEN_KEY } from "./SplashScreen";
import { Workspace } from "./Workspace";

/**
 * Shows the intro once per browser session, then the workspace.
 * The workspace mounts underneath straight away so the session is ready when the intro ends,
 * and it is `inert` (not focusable or clickable) while the intro is on screen.
 */
export function AppShell() {
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SPLASH_SEEN_KEY) === "1";
    } catch {
      seen = false;
    }
    // Reading browser storage must happen after hydration; the inline head script
    // already hid the splash visually for returning visitors.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (seen) setShowSplash(false);

    const replay = () => {
      document.documentElement.removeAttribute("data-splash");
      setShowSplash(true);
    };
    window.addEventListener("muhallil:replay-splash", replay);
    return () => window.removeEventListener("muhallil:replay-splash", replay);
  }, []);

  const done = useCallback(() => {
    document.documentElement.setAttribute("data-splash", "seen");
    setShowSplash(false);
  }, []);

  return (
    <>
      <div inert={showSplash}>
        <Workspace />
      </div>
      {showSplash ? <SplashScreen onDone={done} /> : null}
    </>
  );
}
