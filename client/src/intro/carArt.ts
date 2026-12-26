/**
 * intro/carArt.ts
 *
 * Top-down open-wheel race car, drawn as SVG markup in a 560 x 220 box with the
 * nose pointing right and the car's centre at (280, 110).
 *
 * It is split into layers because the intro animates them separately:
 *   chassis   everything fixed to the car
 *   frontTyre one front wheel, centred on (0, 0), so it can steer
 *   lightUp / lightDown   the sheen on the upper / lower flank, blended by
 *             heading so reflections slide over the bodywork as the car turns
 *   shadow    soft contact shadow
 */

export const CAR_BOX = { w: 560, h: 220 } as const;
export const FRONT_WHEEL = { x: 448, y: 82 } as const; // offset from centre line
const REAR_WHEEL = { x: 92, y: 80 } as const;

/** Mirrors a drawing for the other side of the car (y about the centre line). */
const bothSides = (art: string) => `${art}<g transform="matrix(1 0 0 -1 0 220)">${art}</g>`;

export const BODY_OUTLINE =
  'M66 110 C66 101 74 97 88 96 C118 94 140 90 166 82 C196 72 214 56 246 52 ' +
  'C276 48 306 50 330 55 C343 58 349 66 354 75 C360 84 372 87 392 90 ' +
  'C424 94 462 99 500 102 C512 103 520 106 520 110 ' +
  'C520 114 512 117 500 118 C462 121 424 126 392 130 C372 133 360 136 354 145 ' +
  'C349 154 343 162 330 165 C306 170 276 172 246 168 C214 164 196 148 166 138 ' +
  'C140 130 118 126 88 124 C74 123 66 119 66 110 Z';

const DEFS = `
  <linearGradient id="paint" x1="0" y1="50" x2="0" y2="170" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#8F4E05"/><stop offset=".16" stop-color="#D98510"/>
    <stop offset=".36" stop-color="#FFB020"/><stop offset=".5" stop-color="#FFCB62"/>
    <stop offset=".64" stop-color="#FFB020"/><stop offset=".84" stop-color="#D98510"/>
    <stop offset="1" stop-color="#8F4E05"/>
  </linearGradient>
  <linearGradient id="carbon" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#12161C"/><stop offset=".5" stop-color="#2A313B"/><stop offset="1" stop-color="#151A21"/>
  </linearGradient>
  <linearGradient id="tyre" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#050607"/><stop offset=".18" stop-color="#15181C"/>
    <stop offset=".46" stop-color="#3B4047"/><stop offset=".56" stop-color="#343940"/>
    <stop offset=".84" stop-color="#121417"/><stop offset="1" stop-color="#040506"/>
  </linearGradient>
  <linearGradient id="tyreEdge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity=".75"/><stop offset=".2" stop-color="#000" stop-opacity="0"/>
    <stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/>
  </linearGradient>
  <radialGradient id="visor" cx=".62" cy=".36" r=".75">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#E4E8EE"/><stop offset="1" stop-color="#8C95A3"/>
  </radialGradient>
  <linearGradient id="spine" x1="80" y1="0" x2="300" y2="0" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#1B2027"/><stop offset="1" stop-color="#0C0F13"/>
  </linearGradient>
  <clipPath id="body"><path d="${BODY_OUTLINE}"/></clipPath>`;

/** A tyre centred on (0, 0): rounded slick with cylinder shading. */
function tyre(len: number, width: number): string {
  const x = -len / 2, y = -width / 2;
  return `
    <rect x="${x}" y="${y}" width="${len}" height="${width}" rx="9" fill="url(#tyre)"/>
    <rect x="${x}" y="${y}" width="${len}" height="${width}" rx="9" fill="url(#tyreEdge)"/>
    <path d="M${x + 11} ${y + 1.6} H${-x - 11} M${x + 11} ${-y - 1.6} H${-x - 11}" stroke="#FFB020" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>`;
}

const strut = (d: string) =>
  `<path d="${d}" stroke="#0B0E12" stroke-width="5" fill="none" stroke-linecap="round"/>
   <path d="${d}" stroke="#4A525E" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;

const REAR_WING = `
  <rect x="40" y="102" width="34" height="16" rx="4" fill="#14181E"/>
  <rect x="12" y="40" width="40" height="140" rx="4" fill="url(#carbon)"/>
  <path d="M22 44 V176" stroke="#0A0C10" stroke-width="2.4"/>
  <path d="M12 58 H21 V162 H12 Z" fill="#FFB020"/>
  <path d="M46 46 V174" stroke="#59626F" stroke-width="1.2" opacity=".8"/>
  <rect x="8" y="34" width="50" height="7" rx="2.5" fill="#0D1014"/><rect x="8" y="179" width="50" height="7" rx="2.5" fill="#0D1014"/>
  <path d="M11 35.6 H55 M11 180.6 H55" stroke="#6B7482" stroke-width="1" opacity=".8"/>`;

const FRONT_WING = bothSides(`
  <path d="M508 110 L516 60 C518 40 518 26 514 14 L540 14 C547 40 548 74 541 110 Z" fill="url(#carbon)"/>
  <path d="M512 88 C518 60 522 36 520 15" stroke="#07090C" stroke-width="2.4" fill="none"/>
  <path d="M521 98 C529 66 531 38 528 15" stroke="#07090C" stroke-width="2.4" fill="none"/>
  <path d="M530 104 C539 72 540 42 536 14 L540 14 C547 40 548 74 541 106 Z" fill="#FFB020"/>
  <path d="M500 16 C498 11 501 8 506 8 L542 8 C546 8 547 11 546 15 Z" fill="#0D1014"/>
  <path d="M504 9.8 H541" stroke="#6B7482" stroke-width="1" opacity=".85"/>`);

const FLOOR = bothSides(`
  <path d="M150 110 L150 50 C158 40 176 37 200 37 L330 38 C350 39 362 46 372 58 L390 80 L390 110 Z" fill="#0E1116"/>
  <path d="M156 48 C164 41 178 39 200 39 L330 40 C348 41 360 47 370 59" stroke="#454D59" stroke-width="1.3" fill="none"/>
  <path d="M366 60 L352 50 M376 70 L360 58" stroke="#2A313B" stroke-width="3" stroke-linecap="round"/>`);

const BODYWORK = `
  <path d="${BODY_OUTLINE}" fill="url(#paint)"/>
  <g clip-path="url(#body)">
    <path d="M60 60 H190 C214 74 226 90 232 110 C226 130 214 146 190 160 H60 Z" fill="#171C23"/>
    <path d="M190 60 C214 74 226 90 232 110 C226 130 214 146 190 160" stroke="#FFF1D2" stroke-width="2.4" fill="none" opacity=".9"/>
    <path d="M478 90 H530 V130 H478 C484 118 484 102 478 90 Z" fill="#171C23"/>
    <path d="M478 90 C484 102 484 118 478 130" stroke="#FFF1D2" stroke-width="2" fill="none" opacity=".9"/>
  </g>
  ${bothSides(`
    <path d="M334 57 C345 60 350 68 354 77 L346 82 C340 76 334 70 326 66 Z" fill="#090B0E"/>
    <path d="M250 63 L276 61 M246 69 L276 67 M242 75 L276 73" stroke="#5E3403" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>
    <path d="M300 53 C270 50 246 53 224 64" stroke="#FFE2A6" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/>
    <path d="M356 70 L360 82" stroke="#14181E" stroke-width="3"/>
    <rect x="347" y="59" width="17" height="10" rx="4" fill="#1B2027"/><path d="M350 61.5 H361" stroke="#8C95A3" stroke-width="1.4"/>`)}
  <path d="M86 110 C140 104 220 98 290 97 C300 97 306 102 306 110 C306 118 300 123 290 123 C220 122 140 116 86 110 Z" fill="url(#spine)"/>
  <path d="M90 110 H262" stroke="#5B6573" stroke-width="1.4" opacity=".9"/>
  <ellipse cx="293" cy="110" rx="9" ry="10" fill="#030405"/><path d="M288 101.5 C300 101 303 106 303 110" stroke="#7B8594" stroke-width="1.4" fill="none"/>
  <path d="M306 110 C306 93 318 89 334 89 C356 89 374 97 380 110 C374 123 356 131 334 131 C318 131 306 127 306 110 Z" fill="#07090C"/>
  <path d="M310 110 C310 97 320 93 334 93" stroke="#39414C" stroke-width="2" fill="none"/>
  <rect x="352" y="103" width="9" height="14" rx="3" fill="#262D36"/>
  <circle cx="331" cy="110" r="11.5" fill="url(#visor)"/>
  <path d="M320 107.5 H341.5 M320 112.5 H341.5" stroke="#FFB020" stroke-width="2.2"/>
  <path d="M337 101 C343 105 343 115 337 119" stroke="#11151A" stroke-width="3.4" fill="none" stroke-linecap="round"/>
  <path d="M308 92 C330 82 362 88 376 108 M308 128 C330 138 362 132 376 112" stroke="#0A0D11" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M376 110 H396" stroke="#0A0D11" stroke-width="6" stroke-linecap="round"/>
  <path d="M310 90.4 C331 81 361 87 375 106" stroke="#788292" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <path d="M310 129.6 C331 139 361 133 375 114" stroke="#454D59" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  <path d="M402 110 H474" stroke="#FFF1D2" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>`;

function svg(content: string, box = `0 0 ${CAR_BOX.w} ${CAR_BOX.h}`): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><defs>${DEFS}</defs>${content}</svg>`;
}

const sheen = (id: string, y1: number, y2: number) => `
  <linearGradient id="${id}" x1="0" y1="${y1}" x2="0" y2="${y2}" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".2" stop-color="#fff" stop-opacity=".72"/>
    <stop offset=".42" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>`;

export const FRONT_TYRE_BOX = { w: 90, h: 50 } as const;

export const CAR_LAYERS = {
  chassis: svg(`
    ${FLOOR}
    ${bothSides(
      strut('M128 104 L98 44') + strut('M150 98 L104 44') + strut('M112 106 L80 46') +
      strut('M402 100 L440 40') + strut('M430 102 L452 40') + strut('M412 101 L462 44'),
    )}
    <g transform="translate(${REAR_WHEEL.x} ${110 - REAR_WHEEL.y})">${tyre(76, 41)}</g>
    <g transform="translate(${REAR_WHEEL.x} ${110 + REAR_WHEEL.y})">${tyre(76, 41)}</g>
    ${FRONT_WING}
    ${BODYWORK}
    ${REAR_WING}`),
  frontTyre: svg(tyre(72, 32), `-45 -25 ${FRONT_TYRE_BOX.w} ${FRONT_TYRE_BOX.h}`),
  lightUp: svg(`<defs>${sheen('s', 50, 110)}</defs><path d="${BODY_OUTLINE}" fill="url(#s)"/>`),
  lightDown: svg(`<defs>${sheen('s', 170, 110)}</defs><path d="${BODY_OUTLINE}" fill="url(#s)"/>`),
  shadow: svg(`
    <defs><filter id="soft" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="7"/></filter></defs>
    <g filter="url(#soft)" fill="#000">
      <path d="${BODY_OUTLINE}"/><rect x="150" y="40" width="230" height="140" rx="22"/>
      <rect x="52" y="10" width="80" height="42" rx="8"/><rect x="52" y="168" width="80" height="42" rx="8"/>
      <rect x="410" y="12" width="76" height="34" rx="8"/><rect x="410" y="174" width="76" height="34" rx="8"/>
      <rect x="508" y="12" width="36" height="196" rx="8"/><rect x="10" y="36" width="44" height="148" rx="6"/>
    </g>`),
} as const;
