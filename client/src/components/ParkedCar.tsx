/**
 * components/ParkedCar.tsx
 *
 * The intro's car at rest, built from the same artwork (intro/carArt.ts).
 * Decorative. Its size and angle come from the .parked-car styles.
 * CarArt is the car alone, nose to the right, filling a .car-art box.
 */
import { CAR_BOX, CAR_LAYERS, FRONT_TYRE_BOX, FRONT_WHEEL } from '../intro/carArt';

const toUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const SHADOW = toUrl(CAR_LAYERS.shadow);
const TYRE = toUrl(CAR_LAYERS.frontTyre);
const CHASSIS = toUrl(CAR_LAYERS.chassis);
const LIGHT = toUrl(CAR_LAYERS.lightUp);

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

function FrontTyre({ side }: { side: 1 | -1 }) {
  return (
    <img
      src={TYRE}
      alt=""
      style={{
        left: percent(FRONT_WHEEL.x - FRONT_TYRE_BOX.w / 2, CAR_BOX.w),
        top: percent(CAR_BOX.h / 2 + side * FRONT_WHEEL.y - FRONT_TYRE_BOX.h / 2, CAR_BOX.h),
        width: percent(FRONT_TYRE_BOX.w, CAR_BOX.w),
      }}
    />
  );
}

export function CarArt() {
  return (
    <>
      <img className="car-art-shadow" src={SHADOW} alt="" />
      <FrontTyre side={-1} />
      <FrontTyre side={1} />
      <img src={CHASSIS} alt="" />
      <img src={LIGHT} alt="" />
    </>
  );
}

export function ParkedCar() {
  return (
    <div className="parked-car" aria-hidden="true">
      <div className="parked-car-body car-art">
        <CarArt />
      </div>
    </div>
  );
}
