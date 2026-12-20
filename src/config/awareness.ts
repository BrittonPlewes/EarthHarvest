/**
 * How people notice things. Awareness runs from 0 (relaxed) to 1 (panic).
 * Rates are awareness gained per second at point-blank range; they fade to
 * nothing at the edge of the radius. Archetypes scale them with `senses`.
 */
export const AWARENESS = {
  /** Where each stage of concern begins. Panic ("aware") begins at 1. */
  stages: { curious: 0.2, suspicious: 0.45, alarmed: 0.75 },
  /** Lost per second when nothing is alarming them. */
  decay: 0.05,
  /** Seeing the ship. It reaches further, and works faster, the better lit the ship is. */
  ship: { radiusDark: 18, radiusBright: 40, rateDark: 0.24, rateBright: 0.7 },
  /** The glow of the tractor beam stands out at any hour. */
  beam: { radius: 22, rate: 0.16 },
  /** Watching somebody get abducted. */
  witness: { radius: 26, rate: 0.24 },
  /** The noise of something getting wrecked. It is heard for a moment, however dark it is. */
  crash: { sec: 0.5, rate: 1.6 },
  /**
   * Distant sights only worry people so much. At the edge of a radius, awareness
   * can't pass `far`; it can reach full panic once closeness (0..1) hits `panicCloseness`.
   */
  ceiling: { far: 0.3, panicCloseness: 0.5 },
  /** Local heat: worried people alarm those around them, up to their own level. */
  crowd: { radius: 10, rate: 0.5 },
  /** After a panic, people stay jumpy: they react up to this much more strongly, fading over this time. */
  nerves: { extraSense: 0.8, fadeSec: 90 },
  /** People in hiding come out once the ship is this far away and they have calmed to this level. */
  comeOut: { distance: 28, awareness: 0.65 },
} as const;

/** How light the sky is through the night, from 0 to 1. Lamps and fires add to it (`lights.ts`). */
export const BRIGHTNESS_KEYS: readonly { t: number; value: number }[] = [
  { t: 0, value: 0.45 },
  { t: 0.25, value: 0.1 },
  { t: 0.65, value: 0.1 },
  { t: 0.85, value: 0.5 },
  { t: 1, value: 1 },
];
