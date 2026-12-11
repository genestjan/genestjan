// Bikemoko logo master, built to the brand spec (Logo Analysis & Enhanced Vector Master):
// black badge, white 5-tooth half-gear arch (teeth at exact 45 degree steps from 9 to 3 o'clock),
// double-ended open spanner (bottom-left to top-right) behind a flathead screwdriver
// (top-left to bottom-right) with a black separation outline, "BIKEMOKO" in Bikemoko Amber
// #F59300 and "PARTS AND ACCESSORIES" in white.
// One source for the app logo, the animations, the app icons and the splash screens.
// Plain TypeScript with no imports so build scripts can run it directly.

export const BRAND_COLORS = { black: '#000000', white: '#FFFFFF', amber: '#F59300' } as const;

const C = 500; // badge centre (viewBox 0 0 1000 1000)
const G = { x: 500, y: 448 }; // gear centre
const RO = 282; // gear ring outer radius
const RI = 198; // gear ring inner radius
const ARCH_END = 22; // degrees below the horizontal where the arch is cut

const f = (n: number) => Math.round(n * 10) / 10;
const pt = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${f(G.x + r * Math.cos(a))},${f(G.y - r * Math.sin(a))}`;
};

function gear(): string {
  const a0 = -ARCH_END;
  const a1 = 180 + ARCH_END;
  const arch = `M${pt(a0, RO)} A${RO},${RO} 0 1 0 ${pt(a1, RO)} L${pt(a1, RI)} A${RI},${RI} 0 1 1 ${pt(a0, RI)} Z`;
  const teeth = [0, 45, 90, 135, 180]
    .map((deg) => `<rect x="-52" y="${-(RO + 78)}" width="104" height="96" rx="16" transform="translate(${G.x} ${G.y}) rotate(${90 - deg})"/>`)
    .join('');
  return `<path d="${arch}"/>${teeth}`;
}

// Spanner drawn along the x axis, then turned to run bottom-left to top-right.
function spanner(id: string): string {
  const head = (x: number, dir: 1 | -1) =>
    `<circle cx="${x}" cy="0" r="54"/>` +
    // open jaw: a slot cut into the end of the head, tilted 15 degrees like a real spanner
    `<rect x="${dir > 0 ? x - 4 : x - 62}" y="-20" width="66" height="40" rx="3" fill="#000" transform="rotate(${dir * 15} ${x} 0)"/>`;
  return (
    `<mask id="${id}-jaw" maskUnits="userSpaceOnUse" x="-260" y="-260" width="520" height="520">` +
    `<g fill="#fff"><rect x="-128" y="-21" width="256" height="42" rx="12"/><circle cx="-150" cy="0" r="54"/><circle cx="150" cy="0" r="54"/></g>` +
    `<g fill="#000">${head(150, 1).replace(/<circle[^>]*>/, '')}${head(-150, -1).replace(/<circle[^>]*>/, '')}</g>` +
    `</mask>` +
    `<g mask="url(#${id}-jaw)"><rect x="-260" y="-260" width="520" height="520" fill="#fff"/></g>`
  );
}

// Flathead screwdriver drawn along the x axis (tip on the left), then turned to run top-left to bottom-right.
const DRIVER_SHAPES =
  '<path d="M-180,-16 L-152,-13 L-140,-9 L-140,9 L-152,13 L-180,16 Z"/>' + // flared slotted tip
  '<rect x="-142" y="-10" width="178" height="20" rx="4"/>' + // shaft
  '<rect x="32" y="-21" width="22" height="42" rx="6"/>' + // collar
  '<path d="M54,-28 C92,-35 140,-35 162,-26 C186,-16 186,16 162,26 C140,35 92,35 54,28 Z"/>'; // ergonomic handle

function tools(id: string): string {
  return (
    `<g class="bm-wrench"><g transform="translate(${G.x} ${G.y + 6}) rotate(-45) scale(.84)">${spanner(id)}</g></g>` +
    `<g class="bm-driver"><g transform="translate(${G.x} ${G.y + 6}) rotate(45) scale(.84)">` +
    `<g fill="#000" stroke="#000" stroke-width="22" stroke-linejoin="round">${DRIVER_SHAPES}</g>` +
    `<g fill="#fff">${DRIVER_SHAPES}</g></g></g>`
  );
}

export interface BadgeOptions {
  id: string; // unique per instance (masks and gradients need unique ids)
  text?: boolean; // include BIKEMOKO + tagline (false for small icons)
  shimmer?: boolean; // looping amber shimmer across the wordmark
  ring?: boolean; // thin outline so the black badge shows on dark backgrounds
  title?: string;
}

/** The full badge as an SVG string (viewBox 0 0 1000 1000). */
export function badgeSvg(o: BadgeOptions): string {
  const { id, text = true, shimmer = false, ring = false } = o;
  const font = `font-family="Montserrat, 'Arial Black', Arial, sans-serif"`;
  // Without the wordmark, the gear and tools move down to sit in the middle of the badge.
  const shift = text ? 0 : 78;
  const word = text
    ? `<g class="bm-word"><text x="${C}" y="742" text-anchor="middle" ${font} font-weight="800" font-size="152" textLength="792" lengthAdjust="spacingAndGlyphs" fill="${BRAND_COLORS.amber}">BIKEMOKO</text>` +
      (shimmer
        ? `<linearGradient id="${id}-sh" gradientUnits="userSpaceOnUse" x1="-400" y1="0" x2="-100" y2="0">` +
          `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
          `<animateTransform attributeName="gradientTransform" type="translate" values="0 0;1500 0;1500 0" keyTimes="0;.45;1" dur="5s" repeatCount="indefinite"/></linearGradient>` +
          `<text x="${C}" y="742" text-anchor="middle" ${font} font-weight="800" font-size="152" textLength="792" lengthAdjust="spacingAndGlyphs" fill="url(#${id}-sh)" aria-hidden="true">BIKEMOKO</text>`
        : '') +
      `</g><text class="bm-tag" x="${C}" y="812" text-anchor="middle" ${font} font-weight="700" font-size="40" letter-spacing="5" textLength="520" lengthAdjust="spacingAndGlyphs" fill="#fff">PARTS AND ACCESSORIES</text>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" role="img" aria-label="${o.title ?? 'Bikemoko'}">` +
    `<circle class="bm-badge" cx="${C}" cy="${C}" r="${ring ? 486 : 498}" fill="#000"${ring ? ' stroke="rgba(255,255,255,.14)" stroke-width="10"' : ''}/>` +
    `<g transform="translate(0 ${shift})"><g class="bm-gear" fill="#fff" style="transform-origin:${G.x}px ${G.y}px">${gear()}</g>` +
    `<g class="bm-tools">${tools(id)}</g></g>` +
    word +
    `</svg>`
  );
}
