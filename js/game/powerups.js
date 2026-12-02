export const POWERUPS = {
  multi: {
    name: 'Multi-balle',
    label: 'MULTI',
    color: '#22e6ff',
    duration: 0,
    description: 'Chaque balle se divise en trois.',
  },
  laser: {
    name: 'Laser',
    label: 'LASER',
    color: '#ff3ea5',
    duration: 10,
    description: 'La raquette tire des lasers pendant 10 s.',
  },
  shield: {
    name: 'Bouclier',
    label: 'BOUCLIER',
    color: '#34d399',
    duration: 20,
    description: 'Une barrière sauve une balle perdue (20 s).',
  },
  slow: {
    name: 'Ralenti',
    label: 'SLOW-MO',
    color: '#a855f7',
    duration: 8,
    description: 'Le temps ralentit pendant 8 s.',
  },
};

export const POWERUP_KEYS = Object.keys(POWERUPS);
