import { useLayoutEffect, useState, type RefObject } from 'react';

/** One pixel of the screen in the units of a drawing that is as large as its place allows: words and handles on it keep their size. */
export function useUnit(svg: RefObject<SVGSVGElement>, w: number, h: number): number {
  const [box, setBox] = useState<[number, number]>([360, Infinity]);
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const look = () => el.clientWidth && el.clientHeight && setBox([el.clientWidth, el.clientHeight]);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [svg]);
  return Math.max(w / box[0], h / box[1]);
}
