// Names of the lines in src/data/openings.ts, index-aligned with each
// opening's `lines` array. Shown in the drill header next to the opening name.
// Checked by scripts/verify-line-names.mjs.
export const LINE_NAMES: Record<string, string[]> = {
  'italian-game': [
    'Giuoco Pianissimo, 4.c3',
    'Two Knights Defense, 4.d3',
    'Evans Gambit',
    'Giuoco Pianissimo, 4.d3',
  ],
  'scotch-game': [
    'Classical, Meitner Variation',
    'Mieses Variation',
    'Scotch Four Knights, 6.Nxc6',
    'Scotch Four Knights, 6.Bd3',
  ],
  'vienna-game': [
    'Vienna Gambit, Breyer Variation',
    'Mieses Variation',
    'Vienna Gambit, 4.exd5',
    'Hamppe-Allgaier Gambit',
  ],
  'london-system': [
    'Main Line vs. ...d5 and ...c5',
    "vs. King's Indian Setup",
    'Accelerated, 2.Bf4 vs. ...d5',
    'Accelerated, 2.Bf4 vs. ...g6',
  ],
  'queens-gambit': [
    'Declined, Neo-Orthodox Variation',
    'Slav Defense, Czech Variation',
    'Declined, Exchange Variation',
    'Accepted, Classical Defense',
  ],
  'english-opening': [
    'Four Knights, Fianchetto Line',
    'Symmetrical Variation',
    "King's Indian, Classical",
    'Open Catalan, Classical Line',
  ],
  'ruy-lopez': [
    'Closed Variation',
    'Berlin Defense',
    'Classical Defense',
    'Steinitz Defense',
  ],
  'caro-kann': [
    'Classical Variation',
    'Advance, Short Variation',
    'Panov Attack',
    'Karpov Variation',
  ],
  'french-defense': [
    'Steinitz Variation',
    'Advance Variation',
    'Tarrasch, Closed Variation',
    'Exchange Variation',
  ],
  'sicilian-najdorf': [
    'English Attack',
    '6.Bg5, Traditional Line',
    'Opocensky Variation',
    'Fischer-Sozin Attack',
  ],
  'scandinavian-defense': [
    'Main Line, 8...Bb4',
    'Modern Variation',
    'Gubinsky-Melts Defense',
    'Main Line, 8...Be7',
  ],
  'kings-indian-defense': [
    'Mar del Plata Variation',
    'Sämisch, Closed Variation',
    'Fianchetto Variation',
    'Makogonov Variation',
  ],
  'nimzo-indian': [
    'Rubinstein, Gligoric System',
    'Classical, Noa Variation',
    'Three Knights Variation',
    'Rubinstein, 4...c5',
  ],
  'slav-defense': [
    'Czech Variation',
    'Semi-Slav, Meran Variation',
    'Exchange Variation',
    'Schallopp Defense',
  ],
}
