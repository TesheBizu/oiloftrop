/**
 * sections/Experience.tsx
 *
 * Work so far as a timeline with the car on it. The car drives to the point a
 * visitor hovers or picks, and it can be dragged. The words live in
 * lib/profile.ts.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { CarArt } from '../components/ParkedCar';
import { SectionShell } from '../components/SectionShell';
import { prefersReducedMotion } from '../lib/motion';
import { profile } from '../lib/profile';

const milestones = profile.experience;
const last = milestones.length - 1;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

interface Point { x: number; y: number }

export function Experience() {
  const [active, setActive] = useState(last);

  const boxRef = useRef<HTMLDivElement>(null);
  const carRef = useRef<HTMLDivElement>(null);
  const aheadRef = useRef<HTMLDivElement>(null);
  const drivenRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const pointsRef = useRef<Point[]>([]);
  /** Where the car is: 0 is the first point, 1 the second. It drives in from the start */
  const positionRef = useRef(prefersReducedMotion() ? last : 0);
  const startedRef = useRef(prefersReducedMotion());
  const frameRef = useRef(0);
  const dragRef = useRef<number | null>(null);

  const place = useCallback((position: number) => {
    positionRef.current = position;
    const points = pointsRef.current;
    if (points.length === 0) return;
    const from = Math.min(last - 1, Math.floor(position));
    const t = position - from;
    const start = points[0];
    const x = points[from].x + (points[from + 1].x - points[from].x) * t;
    const y = points[from].y + (points[from + 1].y - points[from].y) * t;
    const down = points[last].y > start.y;
    const draw = (line: HTMLDivElement, end: Point) => {
      line.style.left = `${start.x - 1.5}px`;
      line.style.top = `${start.y - 1.5}px`;
      line.style.width = `${end.x - start.x + 3}px`;
      line.style.height = `${end.y - start.y + 3}px`;
    };
    draw(aheadRef.current!, points[last]);
    draw(drivenRef.current!, { x, y });
    carRef.current!.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${down ? 90 : 0}deg)`;
  }, []);

  const driveTo = useCallback((milestone: number) => {
    startedRef.current = true;
    cancelAnimationFrame(frameRef.current);
    const from = positionRef.current;
    const distance = Math.abs(milestone - from);
    if (distance === 0) return;
    if (prefersReducedMotion()) {
      place(milestone);
      return;
    }
    const duration = 450 + 450 * distance;
    let begin = 0;
    const step = (now: number) => {
      begin ||= now;
      const t = Math.min(1, (now - begin) / duration);
      place(from + (milestone - from) * easeInOut(t));
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  }, [place]);

  const goTo = (milestone: number) => {
    setActive(milestone);
    driveTo(milestone);
  };

  useEffect(() => {
    const box = boxRef.current!;
    const measure = () => {
      const { left, top } = box.getBoundingClientRect();
      pointsRef.current = markerRefs.current.map((marker) => {
        const rect = marker!.getBoundingClientRect();
        return { x: rect.left - left + rect.width / 2, y: rect.top - top + rect.height / 2 };
      });
      place(positionRef.current);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);

    const view = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      view.disconnect();
      if (!startedRef.current) driveTo(last);
    }, { threshold: 0.6 });
    view.observe(box);

    return () => {
      resize.disconnect();
      view.disconnect();
      cancelAnimationFrame(frameRef.current);
    };
  }, [place, driveTo]);

  /** The point on the timeline nearest to a pointer, as a position */
  const positionAt = (event: PointerEvent) => {
    const { left, top } = boxRef.current!.getBoundingClientRect();
    const points = pointsRef.current;
    const down = points[last].y > points[0].y;
    const along = down ? event.clientY - top : event.clientX - left;
    const stops = points.map(({ x, y }) => (down ? y : x));
    // Which stretch it is on: the number of inner points already passed
    const from = stops.slice(1, last).filter((stop) => stop <= along).length;
    return (along - stops[from]) / (stops[from + 1] - stops[from]) + from;
  };

  const handleGrab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    startedRef.current = true;
    cancelAnimationFrame(frameRef.current);
    // The car keeps its distance to the pointer, so it doesn't jump when caught
    dragRef.current = positionRef.current - positionAt(event);
  };

  const handleDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current === null) return;
    const position = Math.min(last, Math.max(0, positionAt(event) + dragRef.current));
    place(position);
    setActive(Math.round(position));
  };

  const handleRelease = () => {
    if (dragRef.current === null) return;
    dragRef.current = null;
    goTo(Math.round(positionRef.current));
  };

  return (
    <SectionShell id="experience" heading="Experience" index={5}>
      <div ref={boxRef} className="career">
        <div ref={aheadRef} className="career-line" data-ahead />
        <div ref={drivenRef} className="career-line" />

        <ol>
          {milestones.map(({ what, when, role, company, text }, i) => (
            <li
              key={what}
              data-active={active === i || undefined}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse' && dragRef.current === null) goTo(i);
              }}
            >
              <span ref={(marker) => { markerRefs.current[i] = marker; }} className="career-marker" />
              <h3><button type="button" onClick={() => goTo(i)}>{what}</button></h3>
              {when && <p className="career-when">{when}</p>}
              {role && (
                <p className="career-role">
                  {role}
                  {company && <> at <a href={company.link} target="_blank" rel="noreferrer">{company.name}</a></>}
                </p>
              )}
              {text && <p>{text}</p>}
            </li>
          ))}
        </ol>

        <div
          ref={carRef}
          className="career-car car-art"
          aria-hidden="true"
          data-cursor="open"
          data-cursor-label="Drag"
          onPointerDown={handleGrab}
          onPointerMove={handleDrag}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
        >
          <CarArt />
        </div>
      </div>
    </SectionShell>
  );
}
