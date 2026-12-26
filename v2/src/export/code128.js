// Générateur de code-barres Code 128, écrit à la main, sans dépendance.
// Repli pour les enseignes dont la caisse lit un code-barres et PAS un QR
// (voir utils/codeCaisse.js), quand celui du PDF n'a pas pu être extrait.
//
// Renvoie { width, height, pixels } (0 = noir, 1 = blanc), même forme que
// genererQrCode : 1 pixel par module, zones de silence incluses.

// Largeurs barre/espace des symboles 0 à 105, puis STOP (norme ISO/IEC 15417).
const MOTIFS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 '
  + '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '
  + '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 '
  + '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '
  + '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 '
  + '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '
  + '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 '
  + '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '
  + '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 '
  + '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '
  + '114131 311141 411131 211412 211214 211232 2331112'
).split(' ');

const VERS_C = 99;
const VERS_B = 100;
const DEPART_B = 104;
const DEPART_C = 105;
const STOP = 106;
const ZONE_SILENCE = 10; // modules, minimum imposé par la norme

// Jeu C (2 chiffres par symbole) pour les longues suites de chiffres, jeu B
// ailleurs. Le jeu choisi ne change pas le contenu lu par la caisse.
function symboles(texte) {
  const res = [];
  let jeu = null;
  let i = 0;
  while (i < texte.length) {
    const nbChiffres = texte.slice(i).match(/^\d*/)[0].length;
    const passerEnC = jeu !== 'C' && nbChiffres >= 4 && nbChiffres % 2 === 0;
    if (passerEnC) {
      res.push(jeu === null ? DEPART_C : VERS_C);
      jeu = 'C';
    } else if (jeu === null || (jeu === 'C' && nbChiffres < 2)) {
      res.push(jeu === null ? DEPART_B : VERS_B);
      jeu = 'B';
    }
    if (jeu === 'C') {
      res.push(Number(texte.slice(i, i + 2)));
      i += 2;
    } else {
      res.push(texte.charCodeAt(i) - 32);
      i += 1;
    }
  }
  return res;
}

// Met en bitmap une suite de barres [debut, fin[ exprimées en pixels.
export function bitmapDepuisBarres(barres, largeurUtile, silence) {
  const width = largeurUtile + 2 * silence;
  const height = Math.max(20, Math.round(width / 3));
  const ligne = new Uint8Array(width).fill(1);
  for (const [debut, fin] of barres) ligne.fill(0, silence + debut, silence + fin);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) pixels.set(ligne, y * width);
  return { width, height, pixels };
}

// `null` si le code est vide ou contient un caractère hors ASCII imprimable.
// Les espaces (simple mise en forme du numéro sur le bon) sont retirés.
export function genererCode128(texte) {
  const propre = String(texte ?? '').replace(/\s+/g, '');
  if (!/^[\x21-\x7e]+$/.test(propre)) return null;

  const codes = symboles(propre);
  const cle = codes.reduce((somme, v, i) => somme + v * Math.max(1, i), 0) % 103;

  const barres = [];
  let x = 0;
  for (const code of [...codes, cle, STOP]) {
    [...MOTIFS[code]].forEach((largeur, i) => {
      if (i % 2 === 0) barres.push([x, x + Number(largeur)]);
      x += Number(largeur);
    });
  }
  return bitmapDepuisBarres(barres, x, ZONE_SILENCE);
}
