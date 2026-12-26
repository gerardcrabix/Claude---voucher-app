// Choix de ce qui est présenté en caisse : la règle est ici, et nulle part
// ailleurs, pour que création et modification d'un bon restent cohérentes.
import { genererQrCode } from '../export/qrcode.js';
import { genererCode128 } from '../export/code128.js';

// Enseignes qui présentent un code-barres Code 128, jamais un QR. Contenu
// relevé en décodant un vrai bon de chacune (décembre 2026) : il diffère, ne
// pas ajouter d'enseigne sans avoir décodé un de ses bons.
// - Truffaut : numéro (19 chiffres) suivi du PIN (4 chiffres) ;
// - Auchan : numéro seul (21 chiffres) ;
// - Fnac Darty (carte commune) : numéro seul (19 chiffres).
const ENSEIGNES_CODE_BARRES = [
  { motif: /\btruffaut\b/i, avecPin: true },
  { motif: /\bauchan\b/i, avecPin: false },
  { motif: /\b(?:fnac|darty)\b/i, avecPin: false },
];

function regleCodeBarres(enseigneNom) {
  return ENSEIGNES_CODE_BARRES.find(({ motif }) => motif.test(enseigneNom ?? ''));
}

export function exigeCodeBarres(enseigneNom) {
  return regleCodeBarres(enseigneNom) !== undefined;
}

// Le PIN n'est ajouté qu'à un numéro Truffaut de 19 chiffres : si le numéro
// saisi est déjà le contenu complet, ou sans PIN, on n'ajoute rien.
function contenuCodeBarres({ avecPin }, code, pin) {
  const numero = code.replace(/\s+/g, '');
  const suffixe = (pin ?? '').trim();
  return avecPin && /^\d{19}$/.test(numero) && /^\d{4}$/.test(suffixe) ? numero + suffixe : numero;
}

function estCarre({ width, height }) {
  return Math.abs(width - height) <= 0.1 * Math.max(width, height);
}

// `bitmap` : celui extrait du PDF, prioritaire car fidèle à l'original. À
// défaut, généré depuis le numéro : Code 128 ou QR selon l'enseigne.
export function bitmapPourCaisse({ enseigneNom, code, pin, bitmap }) {
  const regle = regleCodeBarres(enseigneNom);
  if (bitmap && !(regle && estCarre(bitmap))) return bitmap;
  const propre = (code ?? '').trim();
  if (!propre) return null;
  return regle ? genererCode128(contenuCodeBarres(regle, propre, pin)) : genererQrCode(propre);
}

// L'image PNG enregistrée est-elle un QR (carrée) ? Dimensions lues dans
// l'en-tête PNG de la "data:" URL.
export function estImageQr(dataUrl) {
  const base64 = /^data:image\/png;base64,(.+)$/.exec(dataUrl ?? '')?.[1];
  if (!base64) return false;
  const o = atob(base64.slice(0, 32));
  const entier = (i) => [0, 1, 2, 3].reduce((v, k) => v * 256 + o.charCodeAt(i + k), 0);
  return estCarre({ width: entier(16), height: entier(20) });
}
