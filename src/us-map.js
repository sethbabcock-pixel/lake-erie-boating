// US map projection for the homepage launch map: Albers equal-area for the
// lower 48, with Alaska, Hawaii and Puerto Rico moved into insets (the layout
// people know from weather maps). Same maths as d3.geoAlbersUsa, plus the
// Puerto Rico inset, in ~30 lines so the site needs no mapping library.
// scripts/build-us-map.mjs uses this file too, so dots and outline always agree.
export const MAP_W = 960, MAP_H = 590;
const K = 1070, CX = 480, CY = 288, RAD = Math.PI / 180;

function conic({ rot, center, par, scale, dx, dy }) {
  const s0 = Math.sin(par[0] * RAD), n = (s0 + Math.sin(par[1] * RAD)) / 2;
  const c = 1 + s0 * (2 * n - s0), r0 = Math.sqrt(c) / n;
  const raw = (lon, lat) => {
    const r = Math.sqrt(c - 2 * n * Math.sin(lat * RAD)) / n, a = lon * RAD * n;
    return [r * Math.sin(a), r0 - r * Math.cos(a)];
  };
  const o = raw(center[0], center[1]);
  return (lon, lat) => {
    let l = lon + rot; if (l > 180) l -= 360; if (l < -180) l += 360;
    const p = raw(l, lat);
    return [CX + dx * K + (p[0] - o[0]) * scale, CY + dy * K - (p[1] - o[1]) * scale];
  };
}
const LOWER48 = conic({ rot: 96, center: [-0.6, 38.7], par: [29.5, 45.5], scale: K, dx: 0, dy: 0 });
const ALASKA = conic({ rot: 154, center: [-2, 58.5], par: [55, 65], scale: K * 0.35, dx: -0.307, dy: 0.201 });
const HAWAII = conic({ rot: 157, center: [-3, 19.9], par: [8, 18], scale: K, dx: -0.205, dy: 0.212 });
const PUERTO_RICO = conic({ rot: 66, center: [0, 18.1], par: [8, 18], scale: K, dx: 0.37, dy: 0.235 });

export function project(lon, lat) {
  if (lat > 50 && (lon < -129 || lon > 170)) return ALASKA(lon, lat);
  if (lat < 24 && lon < -150) return HAWAII(lon, lat);
  if (lat < 20 && lon > -70) return PUERTO_RICO(lon, lat);
  return LOWER48(lon, lat);
}
