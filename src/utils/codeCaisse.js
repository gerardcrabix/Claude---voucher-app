// Choix de ce qui est présenté en caisse : la règle est ici, et nulle part
// ailleurs, pour que création et modification d'un bon restent cohérentes.
import { genererQrCode } from '../export/qrcode.js';
import { genererCode128 } from '../export/code128.js';

// Enseignes dont la caisse lit un code-barres et refuse un QR code.
// Truffaut : QR refusé en caisse, constaté en magasin (décembre 2026).
const ENSEIGNES_CODE_BARRES = /\btruffaut\b/i;

export function exigeCodeBarres(enseigneNom) {
  return ENSEIGNES_CODE_BARRES.test(enseigneNom ?? '');
}

// Contenu du code-barres Truffaut, relevé en décodant celui d'un vrai bon :
// le numéro (19 chiffres) suivi du PIN (4 chiffres), en Code 128. Le numéro
// seul ne serait donc pas équivalent. Sans PIN saisi, ou si le numéro saisi
// est déjà le contenu complet, on n'ajoute rien.
function contenuCodeBarres(code, pin) {
  const numero = code.replace(/\s+/g, '');
  const suffixe = (pin ?? '').trim();
  return /^\d{19}$/.test(numero) && /^\d{4}$/.test(suffixe) ? numero + suffixe : numero;
}

function estCarre({ width, height }) {
  return Math.abs(width - height) <= 0.1 * Math.max(width, height);
}

// `bitmap` : celui extrait du PDF, prioritaire car fidèle à l'original. À
// défaut, généré depuis le numéro : Code 128 ou QR selon l'enseigne.
export function bitmapPourCaisse({ enseigneNom, code, pin, bitmap }) {
  const codeBarres = exigeCodeBarres(enseigneNom);
  if (bitmap && !(codeBarres && estCarre(bitmap))) return bitmap;
  const propre = (code ?? '').trim();
  if (!propre) return null;
  return codeBarres ? genererCode128(contenuCodeBarres(propre, pin)) : genererQrCode(propre);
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
