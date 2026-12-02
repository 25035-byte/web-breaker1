// Cartes de 12 colonnes. Lettres : voir bricks.js. « . » = vide.
// B = boss MegaCorp.com (occupe 5 colonnes × 3 lignes).
export const LEVELS = [
  {
    name: 'Landing page',
    subtitle: 'Une vitrine toute neuve… pas pour longtemps.',
    map: [
      'NNNNNNNNNNNN',
      'HHHHHHHHHHHH',
      'HCCHIIIIHCCH',
      'HHHHHHHHHHHH',
      '..CCHHHHCC..',
    ],
  },
  {
    name: 'Blog',
    subtitle: 'Des articles, des images et beaucoup trop de JavaScript.',
    map: [
      'NNNN.NN.NNNN',
      'HHJHHHHHHJHH',
      'IICCIICCIICC',
      'HJHHHJJHHHJH',
      'CCCCHHHHCCCC',
      '.II..JJ..II.',
    ],
  },
  {
    name: 'E-commerce',
    subtitle: 'Paniers, paiements, API : tout doit tomber.',
    map: [
      'NNNNNNNNNNNN',
      'HHAHHDDHHAHH',
      'IIIISSSSIIII',
      'JCCJHHHHJCCJ',
      'DHHDAAAADHHD',
      '..S..HH..S..',
    ],
  },
  {
    name: 'Banque en ligne',
    subtitle: 'Pare-feux partout. Il va falloir taper fort.',
    map: [
      'SSSSSSSSSSSS',
      'SDDSAAAASDDS',
      'JHHHHSSHHHHJ',
      'CCDDCCCCDDCC',
      'SAAJHHHHJAAS',
      'HHHH.SS.HHHH',
      'SSS......SSS',
    ],
  },
  {
    name: 'MegaCorp.com',
    subtitle: 'Le site-boss vous attend. Lui, il riposte.',
    boss: true,
    map: [
      'SSNNNNNNNNSS',
      '....B.......',
      '............',
      '............',
      'DAJJAADDAJJA',
      'SCCSIIIISCCS',
      'HHHHHHHHHHHH',
    ],
  },
];
