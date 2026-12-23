/**
 * lib/introContent.ts
 *
 * Content for the "Pit Wall" intro sequence.
 */

export const greetings: string[] = [
  'ሰላም',
  'Bonjour',
  'Hola',
  'Hello',
];

export const name = 'Teshome';
export const roleLine = 'Fullstack Developer, Ethiopia';

/** Status line phrases shown during pre-launch */
export const statusPhrases = [
  'Initializing',
  'Warming tires',
  'Track ready',
  'Go',
] as const;

export const introContent = {
  greetings,
  name,
  roleLine,
  statusPhrases,
};
