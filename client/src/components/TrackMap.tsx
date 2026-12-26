/**
 * components/TrackMap.tsx
 *
 * The intro's circuit, kept on the page as a small map. The car laps it as the
 * visitor scrolls and each marked point links to a section.
 *
 * `docked` is false while the intro runs: the map keeps its place in the layout
 * (the intro measures it) but stays invisible until the circuit lands on it.
 */
import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { MiniCar } from './MiniCar';
import { useActiveSection } from '../hooks/useActiveSection';
import { useLapProgress } from '../hooks/useLapProgress';
import { buildTrackMap } from '../intro/introTrack';
import { SECTIONS, SECTION_IDS } from '../lib/sections';
import { getTrackPose, subscribeTrackPose } from '../intro/trackPose';

/** Car artwork is 560 units long; drawn larger than life so it reads at map size */
const CAR_SCALE = 0.29;

export function TrackMap({ docked }: { docked: boolean }) {
  const pose = useSyncExternalStore(subscribeTrackPose, getTrackPose);
  const track = useMemo(() => buildTrackMap(pose.rotation, pose.direction), [pose]);
  const activeId = useActiveSection(SECTION_IDS) ?? SECTION_IDS[0];
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const lapRef = useRef<SVGPathElement>(null);
  const carRef = useRef<SVGGElement>(null);
  const lapFracRef = useRef(0);

  const drawLap = useCallback((lapFrac: number) => {
    lapFracRef.current = lapFrac;
    const { x, y, angleDeg } = track.pointAt(lapFrac);
    carRef.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`);
    lapRef.current?.setAttribute('stroke-dashoffset', (1 - lapFrac).toFixed(4));
  }, [track]);
  useLapProgress(SECTION_IDS, drawLap);

  const { bounds } = track;
  const start = track.pointAt(lapFracRef.current);
  const label = SECTIONS.find((s) => s.id === (hoveredId ?? activeId))?.label;

  return (
    <nav className="track-map" data-docked={docked} aria-label="Track map">
      <svg
        data-track-map
        viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`}
        style={{ aspectRatio: `${bounds.w} / ${bounds.h}`, '--world-h': bounds.h } as CSSProperties}
      >
        <path className="track-map-base" d={track.pathD} />
        <path
          ref={lapRef}
          className="track-map-lap"
          d={track.pathD}
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1 - lapFracRef.current}
        />
        {SECTIONS.map(({ id, label: name }, i) => {
          const { x, y } = track.pointAt(i / SECTIONS.length);
          return (
            <a
              key={id}
              href={`#${id}`}
              className="track-map-node"
              aria-label={name}
              aria-current={activeId === id ? 'location' : undefined}
              onPointerEnter={() => setHoveredId(id)}
              onPointerLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(id)}
              onBlur={() => setHoveredId(null)}
            >
              <circle cx={x} cy={y} r={58} fill="transparent" />
              <circle cx={x} cy={y} r={17} />
            </a>
          );
        })}
        <g ref={carRef} className="track-map-car" transform={`translate(${start.x} ${start.y}) rotate(${start.angleDeg})`} style={{ pointerEvents: 'none' }}>
          <g transform={`scale(${CAR_SCALE}) translate(-280 -110)`}>
            <MiniCar />
          </g>
        </g>
      </svg>
      <p className="track-map-label" aria-hidden="true">{label}</p>
    </nav>
  );
}
