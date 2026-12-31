import React, { useState } from "react";
import { PageHead, ErrorLine, RefreshButton, useAdminFetch } from "./ui.jsx";
import { FEATURES, relations } from "../ontology.js";
import RoadmapBoard from "./RoadmapBoard.jsx";
import ProductMap from "./ProductMap.jsx";
import "./roadmap.css";

// Roadmap: the big picture by swim lane, and the product map behind it. Features
// and connections come from the repo (src/product-map.js, src/code-map.js);
// progress comes from the live ticket board (`tickets` null = it didn't load).
export function RoadmapView({ tickets, onTickets }) {
  const [view, setView] = useState("roadmap");
  const [focus, setFocus] = useState("capability:nogo-alerts");
  return (
    <>
      <div className="adm-tabs" role="tablist">
        {[["roadmap", "Roadmap"], ["map", "Product map"]].map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>)}
      </div>
      {view === "roadmap"
        ? <RoadmapBoard tickets={tickets} onTickets={onTickets} onTrace={(r) => { setFocus(r); setView("map"); window.scrollTo(0, 0); }} />
        : <ProductMap tickets={tickets} focus={focus} setFocus={setFocus} />}
    </>
  );
}

export default function RoadmapPage({ onTickets }) {
  const { data, err, loading, reload } = useAdminFetch("/api/admin/tickets", (d) => d.tickets);
  const planned = FEATURES.filter((f) => f.stage !== "live").length;
  return (
    <>
      <PageHead title="Roadmap" sub={`${planned} features ahead, ${relations().length} connections mapped.`}><RefreshButton onClick={reload} busy={loading} /></PageHead>
      <ErrorLine err={err && `Ticket progress didn't load: ${err}`} />
      {!data && loading ? <div className="adm-skeleton" style={{ height: 420 }} /> : <RoadmapView tickets={data} onTickets={onTickets} />}
    </>
  );
}
