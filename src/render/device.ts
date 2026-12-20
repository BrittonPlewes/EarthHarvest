import { VIEW } from '../config/view';

/** A phone or tablet, as far as the browser can tell. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

/** The camera stands this many times as far away as it would on a computer. */
export const zoomOut = isTouchDevice ? VIEW.touch.zoomOut : 1;

/** How thick the haze is, compared to a computer. */
export const hazeAmount = isTouchDevice ? VIEW.touch.haze : 1;
