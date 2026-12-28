/**
 * Default mixtape names: `adjective-animal-verb`, e.g. `sleepy-otter-dances`.
 *
 * Players see the name before they start, so it is random and never derived
 * from the playlist. Names don't need to be unique: games are identified by
 * their link code. Words are at most 7 letters to fit a phone header.
 */

export const ADJECTIVES = [
  'amazing', 'bold', 'bouncy', 'brave', 'breezy', 'bright', 'bubbly', 'busy', 'calm', 'cheeky',
  'chill', 'clever', 'cool', 'cosmic', 'cozy', 'curious', 'daring', 'dizzy', 'dreamy', 'eager',
  'elegant', 'epic', 'fancy', 'festive', 'fluffy', 'funky', 'funny', 'fuzzy', 'gentle', 'giddy',
  'goofy', 'groovy', 'happy', 'jazzy', 'jolly', 'keen', 'kind', 'lively', 'lucky', 'magical',
  'mellow', 'mighty', 'modest', 'nifty', 'noble', 'playful', 'proud', 'quirky', 'serene', 'shiny',
  'silly', 'sleepy', 'sneaky', 'snazzy', 'sunny', 'sweet', 'swift', 'upbeat', 'witty', 'zesty',
] as const;

export const ANIMALS = [
  'alpaca', 'badger', 'bat', 'bear', 'beaver', 'bison', 'camel', 'cat', 'cheetah', 'corgi',
  'cow', 'crab', 'crane', 'dingo', 'dolphin', 'donkey', 'duck', 'falcon', 'ferret', 'fox',
  'frog', 'gecko', 'giraffe', 'goat', 'goose', 'hamster', 'hare', 'hyena', 'heron', 'hippo',
  'ibex', 'jaguar', 'koala', 'lemur', 'llama', 'lobster', 'lynx', 'meerkat', 'mole', 'moose',
  'narwhal', 'newt', 'ocelot', 'octopus', 'otter', 'owl', 'panda', 'parrot', 'pelican', 'penguin',
  'puffin', 'rabbit', 'raccoon', 'seal', 'sloth', 'squid', 'tiger', 'turtle', 'walrus', 'wombat',
] as const;

export const VERBS = [
  'bakes', 'boogies', 'bounces', 'builds', 'cheers', 'chases', 'claps', 'climbs', 'cooks', 'dances',
  'dashes', 'dozes', 'dives', 'doodles', 'dreams', 'drifts', 'drums', 'flips', 'floats', 'gallops',
  'giggles', 'glides', 'grins', 'grooves', 'hops', 'hums', 'jams', 'jogs', 'juggles', 'jumps',
  'laughs', 'leaps', 'lounges', 'marches', 'mingles', 'moshes', 'naps', 'paints', 'parades', 'plays',
  'prances', 'races', 'roams', 'rolls', 'sails', 'shakes', 'sings', 'skates', 'skips', 'sleeps',
  'slides', 'snacks', 'snores', 'spins', 'struts', 'surfs', 'sways', 'swims', 'twirls', 'waves',
] as const;

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

/** A random name on every call. */
export function generateMixtapeName(): string {
  return `${pick(ADJECTIVES)}-${pick(ANIMALS)}-${pick(VERBS)}`;
}
