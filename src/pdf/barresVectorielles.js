// Retrouve un code-barres DESSINÉ dans un PDF (une suite de rectangles ou de
// traits noirs) plutôt qu'inséré comme image. Seules les positions des barres
// comptent : elles sont recopiées telles quelles, sans avoir à connaître la
// symbologie (Code 128, EAN 13, 2 parmi 5…).
import { bitmapDepuisBarres } from '../export/code128.js';

const IDENTITE = [1, 0, 0, 1, 0, 0];

function composer(m, n) {
  return [
    m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function appliquer(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

// Couleur sombre ? Une teinte à 1 composante dans un espace nommé (ex. noir
// en ton direct) est supposée sombre : 1 y signifie "encre pleine".
function estSombre(nums, espace) {
  if (nums.length === 1) return /^(DeviceGray|G)$/.test(espace) ? nums[0] < 0.5 : true;
  if (nums.length === 3) return 0.3 * nums[0] + 0.59 * nums[1] + 0.11 * nums[2] < 0.5;
  if (nums.length === 4) return 0.3 * nums[0] + 0.59 * nums[1] + 0.11 * nums[2] + nums[3] > 0.5;
  return true;
}

function boite(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Parcourt un flux de contenu et ajoute à `rects` chaque rectangle sombre.
// `ouvrirForme(nom)` renvoie { contenu, matrice, ouvrirForme } ou null.
export function collecterRectangles(contenu, ouvrirForme, rects = [], ctmDepart = IDENTITE, profondeur = 0) {
  const re = /\((?:\\[\s\S]|[^\\)])*\)|<<|>>|<[^>]*>|\/[^\s/<>[\]()]*|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z'"][A-Za-z0-9'"]*\*?/g;
  let etat = {
    ctm: ctmDepart, fond: true, trait: true, epaisseur: 1, espaceFond: 'DeviceGray', espaceTrait: 'DeviceGray',
  };
  const pileEtats = [];
  let nums = [];
  let nom = null;
  let chemins = []; // sous-chemins : { points, courbe }

  function peindre(remplir, tracer) {
    for (const { points, courbe } of chemins) {
      if (courbe || points.length < 2) continue;
      const b = boite(points);
      if (remplir && etat.fond && points.length >= 4) {
        const tol = 0.01 + 0.02 * Math.min(b.x1 - b.x0, b.y1 - b.y0);
        const rectangulaire = points.every(([x, y]) => (
          Math.min(x - b.x0, b.x1 - x) <= tol && Math.min(y - b.y0, b.y1 - y) <= tol));
        if (rectangulaire) rects.push(b);
      } else if (tracer && etat.trait && points.length === 2) {
        const [a, bb, c, d] = etat.ctm;
        const demi = (etat.epaisseur * Math.sqrt(Math.abs(a * d - bb * c))) / 2;
        if (b.x1 - b.x0 < 0.01) rects.push({ ...b, x0: b.x0 - demi, x1: b.x1 + demi });
        else if (b.y1 - b.y0 < 0.01) rects.push({ ...b, y0: b.y0 - demi, y1: b.y1 + demi });
      }
    }
    chemins = [];
  }

  let m;
  while ((m = re.exec(contenu))) {
    const tok = m[0];
    if (/^[-+.\d]/.test(tok)) { nums.push(parseFloat(tok)); continue; }
    if (tok[0] === '/') { nom = tok.slice(1); continue; }
    if (tok[0] === '(' || tok[0] === '<' || tok === '>>') continue;

    const pt = (i) => appliquer(etat.ctm, nums[i], nums[i + 1]);
    const dernier = chemins[chemins.length - 1];
    switch (tok) {
      case 'q': pileEtats.push({ ...etat }); break;
      case 'Q': etat = pileEtats.pop() ?? etat; break;
      case 'cm': if (nums.length >= 6) etat.ctm = composer(nums.slice(-6), etat.ctm); break;
      case 'w': if (nums.length) etat.epaisseur = nums[0]; break;
      case 'g': case 'rg': case 'k': etat.fond = estSombre(nums, 'DeviceGray'); break;
      case 'G': case 'RG': case 'K': etat.trait = estSombre(nums, 'DeviceGray'); break;
      case 'cs': etat.espaceFond = nom ?? ''; etat.fond = true; break;
      case 'CS': etat.espaceTrait = nom ?? ''; etat.trait = true; break;
      case 'sc': case 'scn': etat.fond = estSombre(nums, etat.espaceFond); break;
      case 'SC': case 'SCN': etat.trait = estSombre(nums, etat.espaceTrait); break;
      case 're':
        if (nums.length >= 4) {
          const [x, y, l, h] = nums.slice(-4);
          chemins.push({
            points: [[x, y], [x + l, y], [x + l, y + h], [x, y + h]].map((p) => appliquer(etat.ctm, ...p)),
          });
        }
        break;
      case 'm': if (nums.length >= 2) chemins.push({ points: [pt(0)] }); break;
      case 'l': if (nums.length >= 2 && dernier) dernier.points.push(pt(0)); break;
      case 'c': case 'v': case 'y': if (dernier) dernier.courbe = true; break;
      case 'f': case 'F': case 'f*': peindre(true, false); break;
      case 'B': case 'B*': case 'b': case 'b*': peindre(true, true); break;
      case 'S': case 's': peindre(false, true); break;
      case 'n': chemins = []; break;
      case 'Do': {
        const forme = profondeur < 6 && nom ? ouvrirForme(nom) : null;
        if (forme) {
          const ctm = composer(forme.matrice ?? IDENTITE, etat.ctm);
          collecterRectangles(forme.contenu, forme.ouvrirForme, rects, ctm, profondeur + 1);
        }
        break;
      }
      default: break;
    }
    nums = [];
    nom = null;
  }
  return rects;
}

const MIN_BARRES = 15;
const LARGEUR_MAX_MODULES = 8; // aucune barre ni espace n'est plus large

// Plus longue suite de barres voisines d'un groupe de même alignement.
function suiteDeBarres(rects) {
  const fusion = [];
  for (const r of [...rects].sort((a, b) => a.x0 - b.x0)) {
    const prec = fusion[fusion.length - 1];
    // Une barre large est parfois dessinée en plusieurs barres jointives.
    if (prec && r.x0 <= prec[1] + 0.02) prec[1] = Math.max(prec[1], r.x1);
    else fusion.push([r.x0, r.x1]);
  }
  if (fusion.length < MIN_BARRES) return null;
  const module = Math.min(...fusion.map(([a, b]) => b - a));
  if (!(module > 0)) return null;

  let meilleure = [];
  let courante = [];
  for (const barre of fusion) {
    const prec = courante[courante.length - 1];
    const tropLarge = barre[1] - barre[0] > LARGEUR_MAX_MODULES * module;
    if (tropLarge || (prec && barre[0] - prec[1] > LARGEUR_MAX_MODULES * module)) courante = [];
    if (!tropLarge) courante.push(barre);
    if (courante.length > meilleure.length) meilleure = [...courante];
  }
  return meilleure.length >= MIN_BARRES ? meilleure : null;
}

function versBitmap(barres) {
  const x0 = barres[0][0];
  const largeurs = barres.flatMap(([a, b], i) => (i ? [a - barres[i - 1][1], b - a] : [b - a]));
  // Barres trop régulières (même largeur, même écart) : un décor, une grille
  // ou une règle graduée, pas un code-barres.
  const min = Math.min(...largeurs);
  if (Math.max(...largeurs) < 1.5 * min) return null;

  const total = barres[barres.length - 1][1] - x0;
  // 1 pixel par module si tout tombe juste (image parfaitement nette), sinon
  // une grille plus fine qui conserve les proportions exactes.
  const n = Math.round(total / min);
  const pas = total / n;
  const surGrille = barres.flat().every((x) => Math.abs((x - x0) / pas - Math.round((x - x0) / pas)) < 0.2);
  const echelle = surGrille ? 1 / pas : 6 / min;
  const px = (x) => Math.round((x - x0) * echelle);
  return bitmapDepuisBarres(barres.map(([a, b]) => [px(a), px(b)]), px(x0 + total), surGrille ? 10 : 60);
}

// Bitmap du code-barres formé par ces rectangles, ou `null`.
export function codeBarresDepuisRectangles(rects) {
  const couches = [rects, rects.map((r) => ({ x0: r.y0, x1: r.y1, y0: r.x0, y1: r.x1 }))]; // + code tourné à 90°
  let meilleure = null;
  for (const couche of couches) {
    // Alignement par le haut OU par le bas : les barres de garde d'un EAN 13
    // dépassent d'un seul côté.
    for (const bord of ['y0', 'y1']) {
      const groupes = new Map();
      for (const r of couche) {
        const h = r.y1 - r.y0;
        if (h < 8 || h < 2 * (r.x1 - r.x0)) continue; // une barre est haute et fine
        const cle = Math.round(r[bord] * 2);
        if (!groupes.has(cle)) groupes.set(cle, []);
        groupes.get(cle).push(r);
      }
      for (const groupe of groupes.values()) {
        const suite = suiteDeBarres(groupe);
        if (suite && suite.length > (meilleure?.length ?? 0)) meilleure = suite;
      }
    }
  }
  return meilleure ? versBitmap(meilleure) : null;
}
