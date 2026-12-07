"use client";

import { useEffect, useRef } from "react";

const ZEFFY_ORIGIN = "https://www.zeffy.com";
const ZEFFY_EMBED_SCRIPT = `${ZEFFY_ORIGIN}/embed/v2/zeffy-embed.js`;

/**
 * Turns the Zeffy link saved in the form builder into its embed path, e.g.
 * https://www.zeffy.com/en-CA/ticketing/utesca-gala -> /embed/ticketing/utesca-gala
 */
export function toZeffyEmbedPath(zeffyLink: string): string | null {
  try {
    const url = new URL(zeffyLink.includes("://") ? zeffyLink : `https://${zeffyLink}`);
    const segments = url.pathname.split("/").filter(Boolean);
    if (!url.hostname.endsWith("zeffy.com") || segments.length < 2) return null;
    const [type, slug] = segments.slice(-2);
    return `/embed/${type}/${slug}`;
  } catch {
    return null;
  }
}

/** Zeffy's embedded payment form, with Zeffy's iframe fallback if the embed script fails to load. */
export function ZeffyEmbed({ zeffyLink }: { readonly zeffyLink: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const embedPath = toZeffyEmbedPath(zeffyLink);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !embedPath) return;

    // Re-inject on every mount so the script scans this form even after client-side navigation.
    const script = document.createElement("script");
    script.src = ZEFFY_EMBED_SCRIPT;
    script.onerror = () => {
      container.querySelectorAll<HTMLElement>("[data-zeffy-embed-fallback]").forEach((el) => {
        el.style.display = "block";
        el.querySelectorAll<HTMLIFrameElement>("iframe[data-zeffy-embed-src]").forEach((frame) => {
          frame.src = frame.dataset.zeffyEmbedSrc ?? "";
        });
      });
    };
    container.appendChild(script);
    return () => script.remove();
  }, [embedPath]);

  if (!embedPath) return null;

  return (
    <div ref={containerRef}>
      <div data-zeffy-embed data-form-url={embedPath} />
      <div data-zeffy-embed-fallback style={{ display: "none" }}>
        <div style={{ position: "relative", overflow: "hidden", height: 450, width: "100%", paddingTop: 450 }}>
          <iframe
            title="Payment form powered by Zeffy"
            style={{ position: "absolute", border: 0, top: 0, left: 0, bottom: 0, right: 0, width: "100%", height: "100%" }}
            data-zeffy-embed-src={`${ZEFFY_ORIGIN}${embedPath}`}
            allow="payment"
          />
        </div>
      </div>
    </div>
  );
}
