import React, { useEffect, useRef, useState } from "react";
import { activeTakeover, GAM } from "./sponsor.js";
import { loadSiteConfig } from "./siteConfig.js";
import { pickCampaign } from "./sponsor-target.js";
import { readableOn } from "./contrast.js";
import { spotPhoto } from "./spot-photos.js";

// Sponsor reporting: one view per page shown, one click per click-through.
// Cookieless; counts land in KV per campaign per day (admin → Sponsors).
function sponsorHit(id, k) {
  if (!id) return; // the /advertise demo (and any id-less campaign) is never counted
  try {
    const body = JSON.stringify({ id, k });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/sponsor-hit", new Blob([body], { type: "application/json" }));
    else fetch("/api/sponsor-hit", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch (e) { /* reporting never breaks the page */ }
}

// /advertise "see it live" preview: ?sponsor=demo on any page shows a sample
// banner, clearly marked as a sample. No id, so no view/click is ever counted
// and no real campaign's report is touched.
const DEMO_SPONSOR = {
  id: "", sponsor: "Sample sponsor", eyebrow: "Sample sponsor banner · preview",
  headline: "Your marina, front and center", sub: "Your logo, your headline and a button, on the page boaters check before they launch.",
  cta: "Your button", href: "/advertise#book", bg: "#0b3a5c", fg: "#ffffff", accent: "#ffffff", accentFg: "#0b3a5c",
};
const isSponsorDemo = () => { try { return new URLSearchParams(window.location.search).get("sponsor") === "demo"; } catch (e) { return false; } };

const DEFAULT_HERO = { image: "/hero-sunset.svg", video: "", headline: "Should I boat{spot} today?", sub: "", showVerdict: true };

// ── Google Ad Manager (GPT) ───────────────────────────────────────────────────
function useGPT(code) {
  useEffect(() => {
    if (!code || document.querySelector("script[data-gpt]")) return;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    s.setAttribute("data-gpt", "1");
    document.head.appendChild(s);
    window.googletag = window.googletag || { cmd: [] };
  }, [code]);
}

function GamSlot({ code, unit, sizes, id, className }) {
  useEffect(() => {
    if (!code) return;
    const gt = (window.googletag = window.googletag || { cmd: [] });
    gt.cmd.push(() => {
      const slot = gt.defineSlot(`/${code}/${unit}`, sizes, id);
      if (!slot) return;
      slot.addService(gt.pubads());
      gt.pubads().enableSingleRequest();
      gt.enableServices();
      gt.display(id);
    });
  }, [code, unit, id]);
  if (!code) return null;
  return <div id={id} className={className} />;
}

// ── Full-page sponsor skin (behind the centered content) ──────────────────────
function SponsorSkin({ s }) {
  useEffect(() => {
    document.body.classList.add("has-takeover");
    return () => document.body.classList.remove("has-takeover");
  }, []);
  const bg = s.bgImage ? `${s.bg || "#102036"} url(${s.bgImage}) center/cover no-repeat` : s.bg;
  // The /advertise sample (no id) gets a plain, non-clickable background: a
  // full-page click target beside real ad units invites accidental clicks.
  // Touch devices (no hover / coarse pointer) get the same plain background:
  // edge mis-taps must never open a sponsor. Desktop keeps the click-through.
  const touch = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches;
  if (!s.id || touch) return <div className="takeover-skin" aria-hidden="true" style={{ background: bg }} />;
  return (
    <a className="takeover-skin" href={s.href} target="_blank" rel="sponsored noopener" onClick={() => sponsorHit(s.id, "c")}
      aria-label={`${s.sponsor} sponsor`} style={{ background: bg }} />
  );
}

function SponsorHero({ s, splash, children }) {
  // Contrast guard: a sponsor's text colour that fails AA (4.5:1) on its
  // background is replaced by white or near-black, whichever passes.
  const fg = readableOn(s.fg || "#ffffff", s.bg || "#102036");
  const ctaFg = readableOn(s.accentFg || "#11151c", s.accent || "#ffffff");
  const background = s.bgImage
    ? `linear-gradient(90deg, ${s.bg || "#102036"} 12%, color-mix(in srgb, ${s.bg || "#102036"} 40%, transparent) 100%), url(${s.bgImage}) center/cover no-repeat`
    : s.bg;
  return (
    <section className={`hero hero-sponsor${splash ? " hero-splash" : ""}`} style={{ background, color: fg }}>
      <a className="hero-inner hero-sponsor-link" href={s.href} target="_blank" rel="sponsored noopener" style={{ color: fg }} onClick={() => sponsorHit(s.id, "c")}>
        <div className="hero-text">
          <div className="hero-eyebrow">
            <span className="hero-sponsored">Sponsored</span>
            {s.eyebrow && s.eyebrow.trim().toLowerCase() !== "sponsored" && <span className="hero-eyebrow-text">{s.eyebrow}</span>}
          </div>
          {s.logo && <img className="hero-logo" src={s.logo} alt={s.sponsor} />}
          <h2 className="hero-title">{s.headline}</h2>
          {s.sub && <p className="hero-subtitle">{s.sub}</p>}
        </div>
        {s.cta && (
          <span className="hero-cta" style={{ background: s.accent || "#ffffff", color: ctaFg }}>
            {s.cta} →
          </span>
        )}
      </a>
      {children && <div className="hero-inner hero-splash-slot">{children}</div>}
    </section>
  );
}

// ── House lead (homepage, region and city pages) ─────────────────────────────
// The headline + search on the left, the live launch map (aside) on the right.
// title / subtitle replace the admin headline on pages with their own subject
// (a /near/<city> page reads "Boating near Cleveland, OH").
function HouseLead({ hero, children, title, subtitle, aside }) {
  const h = { ...DEFAULT_HERO, ...(hero || {}) };
  return (
    <section className="lead">
      <div className="lead-inner">
        <div className="lead-text">
          <h1 className="lead-title">{title || (h.headline || DEFAULT_HERO.headline).replace("{spot}", "")}</h1>
          <p className="lead-sub">{subtitle || h.sub || "One clear call for every launch, GO, CAUTION or NO-GO, from live NOAA wind, waves and warnings."}</p>
          {children}
        </div>
        {aside && <div className="lead-aside">{aside}</div>}
      </div>
    </section>
  );
}

// The launch's own photo (or its region's), shown in the page's About section
// with attribution (TASL): title + author linked to the file page, the license
// linked to its deed, and a note of our changes. Nothing when there isn't one:
// never a photo of somewhere else.
export function SpotPhoto({ spot, region, name }) {
  const [hero, setHero] = useState(null);
  useEffect(() => {
    let alive = true;
    loadSiteConfig().then((d) => { if (alive) setHero(d.hero || {}); });
    return () => { alive = false; };
  }, []);
  const pic = hero && spotPhoto(hero, spot, region || null);
  if (!pic) return null;
  return (
    <figure className="spotphoto">
      <img src={pic.src} alt={pic.title || name} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      {pic.credit && (
        <figcaption>
          Photo: <a href={pic.source} target="_blank" rel="noopener">{pic.title ? <>“{pic.title}”{pic.title.includes(pic.credit) ? "" : <> by {pic.credit}</>}</> : pic.credit}</a>
          {pic.license ? <> · {pic.licenseUrl ? <a href={pic.licenseUrl} target="_blank" rel="noopener license">{pic.license}</a> : pic.license}</> : null}
          {" · cropped"}
        </figcaption>
      )}
    </figure>
  );
}

// ── Public entry ──────────────────────────────────────────────────────────────
// spot / region: where this hero sits (a launch id, a REGIONS slug), so a
// targeted campaign shows on its own pages (see src/sponsor-target.js).
let resolved = null; // the config once loaded, so a remount never looks like a slow load
export default function Takeover({ adFree, splash = false, children = null, spot = null, region = null, title = null, subtitle = null, aside = null, callShown = false }) {
  const [cfg, setCfg] = useState(() => resolved || { hero: DEFAULT_HERO, takeovers: [], gam: { networkCode: "" }, loaded: false });
  useEffect(() => {
    let alive = true;
    loadSiteConfig().then((d) => {
      if (d.ok) resolved = { hero: { ...DEFAULT_HERO, ...(d.hero || {}) }, takeovers: d.takeovers || (d.takeover ? [d.takeover] : []), gam: d.gam || {}, loaded: true };
      else { const t = activeTakeover(); resolved = { hero: DEFAULT_HERO, takeovers: t ? [t] : [], gam: { networkCode: "" }, loaded: true }; }
      if (alive) setCfg(resolved);
    });
    return () => { alive = false; };
  }, []);

  // A banner that isn't ready when the call appears is skipped for that launch:
  // it must never push a call the boater is already reading, or take its tap.
  const skip = useRef(null), here = spot || "point";
  if (!callShown) skip.current = null; // a new launch is loading
  else if (!splash && !cfg.loaded) skip.current = here;
  const late = !splash && skip.current === here;

  // region === undefined means "not known yet": nothing shows until it is.
  const sponsor = isSponsorDemo() ? DEMO_SPONSOR : late || region === undefined ? null : pickCampaign(cfg.takeovers, { spot, region });
  const showSponsor = sponsor && (!adFree || !sponsor.hideForAdFree);
  // One view per campaign per page (a new launch or region counts again).
  const viewKey = showSponsor && sponsor.id ? `${sponsor.id}|${spot || ""}|${region || ""}` : "";
  useEffect(() => { if (viewKey) sponsorHit(sponsor.id, "v"); }, [viewKey]);
  const code = (cfg.gam && cfg.gam.networkCode) || "";
  const showGam = !sponsor && !late && !adFree && /^\d{5,}$/.test(code);
  useGPT(showGam ? code : "");

  if (showSponsor) {
    return (
      <>
        <SponsorSkin s={sponsor} />
        {splash && <h1 className="sr-only">{title || DEFAULT_HERO.headline.replace("{spot}", "")}</h1>}
        <SponsorHero s={sponsor} splash={splash}>{splash ? children : null}</SponsorHero>
        {splash && aside && <section className="lead lead-map"><div className="lead-inner"><div className="lead-aside">{aside}</div></div></section>}
      </>
    );
  }
  if (showGam && !splash) {
    return (
      <section className="hero hero-gam">
        <span className="hero-adlabel">Advertisement</span>
        <GamSlot code={code} unit={GAM.heroUnit} sizes={GAM.heroSizes} id="sib-takeover-hero" className="hero-gam-slot" />
      </section>
    );
  }
  // Spot pages have no house hero: the verdict panel is the top of the page.
  if (!splash) return null;
  return <HouseLead hero={cfg.hero} title={title} subtitle={subtitle} aside={aside}>{children}</HouseLead>;
}
