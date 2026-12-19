import { VIEW } from '../config/view';

/** A phone or tablet, as far as the browser can tell. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

/** How far from the ship people and things are drawn. A phone held sideways sees further into the corners. */
export const drawDistance = (): number =>
  isTouchDevice && window.innerWidth > window.innerHeight ? VIEW.touch.sidewaysDrawDistance : VIEW.drawDistance;

/** The camera stands this many times as far away as it would on a computer. */
export const zoomOut = isTouchDevice ? VIEW.touch.zoomOut : 1;

/** How thick the haze is, compared to a computer. */
export const hazeAmount = isTouchDevice ? VIEW.touch.haze : 1;
