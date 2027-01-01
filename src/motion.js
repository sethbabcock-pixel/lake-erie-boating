// prefers-reduced-motion helpers: no smooth scrolling.
const mq = () => (typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null);

export const reducedMotion = () => !!mq()?.matches;

// Use for every scrollTo / scrollIntoView call.
export const scrollBehavior = () => (reducedMotion() ? "auto" : "smooth");
