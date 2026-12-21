import type { Roster } from './level';

/** A march against abductions, down a street and into a park, where someone with a megaphone speaks from a stage. */
export interface ProtestConfig {
  /** How many walk in the march, and how many already wait in front of the stage. */
  marchers: [number, number];
  crowd: [number, number];
  roster: Roster;
  /** The one on the stage. */
  speaker: string;
  /** How far from the park the head of the march starts. */
  column: number;
  /** Floodlights around the park. */
  floodlights: number;
}

export const PROTEST = {
  /** The stage stands at the back of the park, facing the crowd. Its platform reaches this far forward. */
  stage: { halfWidth: 5.5, depth: 8, height: 1.1 },
  /** How far apart the marchers walk, side by side and one behind the other. */
  lanes: 1.7,
  rows: 2.8,
  /** Meters between the stops of their march. */
  step: 6,
  /** How far apart the crowd stands in front of the stage. */
  spacing: 1.5,
  /** What the signs say. A sign with `alien` or `saucer` shows that picture, crossed out. */
  signs: [
    { text: 'I WANT TO STOP BELIEVING!', color: '#f6efe0', ink: '#1d2a6b' },
    { alien: true, color: '#fffbea', ink: '#d8231f' },
    { text: 'NO MORE ABDUCTIONS', color: '#ffe066', ink: '#1a1a1a' },
    { saucer: true, color: '#e8f4ff', ink: '#d8231f' },
    { text: 'UFOs GO HOME', color: '#ff8fb1', ink: '#1a1a1a' },
    { text: 'EARTH IS NOT A BUFFET', color: '#bff2c6', ink: '#14532d' },
    { alien: true, text: 'NOT WELCOME', color: '#f6efe0', ink: '#d8231f' },
    { text: 'KEEP YOUR BEAMS TO YOURSELF', color: '#c9b6ff', ink: '#2a1a5e' },
  ] as readonly { text?: string; alien?: boolean; saucer?: boolean; color: string; ink: string }[],
  /** On the stage, behind the speaker. */
  banner: 'STOP THE ABDUCTIONS',
} as const;
