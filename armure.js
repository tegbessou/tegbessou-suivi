const MOTIF_TORSE = 'M150 205l14-16 14 16 14-16 14 16 14-16 14 16 14-16';
const nombre = kilos => kilos.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

const etiquettes = [
  { id: 'casque', x: 276, y: 60, ancre: 'start', trait: 'M238 66H270' },
  { id: 'bras', x: 326, y: 190, ancre: 'start', trait: 'M306 194H320' },
  { id: 'torse', x: 74, y: 118, ancre: 'end', trait: 'M80 122L140 156' },
  { id: 'electronique', x: 326, y: 108, ancre: 'start', trait: 'M320 112L212 170' },
  { id: 'tunique', x: 74, y: 350, ancre: 'end', trait: 'M80 346L134 320' },
  { id: 'jambes', x: 290, y: 450, ancre: 'start', trait: 'M252 446H284' },
];

const nomsCourts = {
  casque: 'Casque', bras: 'Bras', torse: 'Torse', electronique: 'Électronique', tunique: 'Tunique', jambes: 'Jambes',
};

const etiquette = ({ id, x, y, ancre, trait }, partie) => `
  <path d="${trait}" stroke="#fff" stroke-width="1.5" fill="none"/>
  <text x="${x}" y="${y}" text-anchor="${ancre}" fill="#fff" font-size="17">${nomsCourts[id]}
    <tspan x="${x}" dy="21" font-weight="800" fill="#ffc928">${nombre(partie.projetee)} kg</tspan></text>`;

const membresGauches = `
  <path d="M132 134Q92 130 86 172L74 292L102 298L118 204L140 182Z" fill="#1c1210"/>
  <path d="M96 146Q112 138 132 142L136 172L92 176Z" fill="#24358c"/>
  <path d="M96 176l10-12 10 12 10-12" stroke="#ffc928" stroke-width="3" fill="none"/>
  <rect x="58" y="238" width="17" height="54" rx="7" fill="#d9dce6"/><rect x="101" y="240" width="17" height="54" rx="7" fill="#d9dce6"/>
  <path d="M60 292h13l-2 8h-9zM103 294h13l-2 8h-9z" fill="#1c1210"/>
  <path d="M134 336L195 350L190 522L148 522Z" fill="#1c1210"/>
  <path d="M146 408L188 408L184 444L152 444Z" fill="#24358c"/>
  <path d="M146 522h46v14h-54z" fill="#fff"/>`;

const dessin = `
  <g>${membresGauches}</g><g transform="matrix(-1 0 0 1 400 0)">${membresGauches}</g>
  <path d="M138 132L262 132L254 252L200 270L146 252Z" fill="#fff"/>
  <path d="M200 132H262L254 252L200 270Z" fill="#e9dcd8"/>
  <path d="${MOTIF_TORSE}" stroke="#24358c" stroke-width="6" fill="none"/>
  <circle cx="200" cy="168" r="12" fill="#ffc928" stroke="#1c1210" stroke-width="4"/>
  <path d="M146 254L200 272L254 254L274 342L200 356L126 342Z" fill="#ffc928"/>
  <path d="M142 276L200 294L258 276M136 306L200 322L264 306" stroke="#1c1210" stroke-width="5" fill="none"/>
  <path d="M160 58Q162 22 200 20Q238 22 240 58L230 104Q200 128 170 104Z" fill="#1c1210"/>
  <path d="M194 46Q150 34 158 84Q136 40 170 24Q190 18 194 46ZM206 46Q250 34 242 84Q264 40 230 24Q210 18 206 46Z" fill="#fff"/>
  <path d="M172 70L228 70L221 86L179 86Z" fill="#ffc928"/>
  <path d="M188 100Q200 107 212 100" stroke="#fff" stroke-width="3" fill="none"/>`;

export function dessinerArmure(parPartie) {
  const partieDe = id => parPartie.find(partie => partie.id === id);
  const textes = etiquettes.map(e => etiquette(e, partieDe(e.id))).join('');
  return `<svg viewBox="-34 0 470 545" role="img" aria-label="Armure de buffle, masse prévue par partie">${dessin}${textes}</svg>`;
}
