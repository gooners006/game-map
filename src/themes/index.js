import pokemon from './pokemon.js';
import gta from './gta.js';
import skyrim from './skyrim.js';
import cyberpunk from './cyberpunk.js';

// Themes that are still `null` (unfinished) are skipped.
export const themes = Object.fromEntries(
  Object.entries({ pokemon, gta, skyrim, cyberpunk }).filter(([, t]) => t)
);
