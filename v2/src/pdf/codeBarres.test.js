// Tests du code-barres présenté en caisse. Lancer : node --test src/pdf/codeBarres.test.js
// Numéros FICTIFS et PDF fabriqués ici : le dépôt est public, aucun vrai bon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { extraireImageCodeBarres } from './lecteurPdfMinimal.js';
import { genererCode128 } from '../export/code128.js';
import { genererQrCode } from '../export/qrcode.js';
import { bitmapPourCaisse, estImageQr } from '../utils/codeCaisse.js';

const NUMERO = '9250000000000000017';
const REFERENCE = genererCode128(NUMERO);

// Largeurs barre/espace de la ligne du milieu, ramenées au module.
function motif({ width, height, pixels }) {
  const l = pixels.subarray((height >> 1) * width, ((height >> 1) + 1) * width);
  const debut = l.indexOf(0);
  const fin = l.lastIndexOf(0);
  const res = [];
  let n = 0;
  for (let x = debut; x <= fin; x++) {
    n++;
    if (x === fin || l[x + 1] !== l[x]) { res.push(n); n = 0; }
  }
  const min = Math.min(...res);
  return res.map((v) => Math.round(v / min)).join('');
}

function barres({ width, height, pixels }) {
  const l = pixels.subarray((height >> 1) * width, ((height >> 1) + 1) * width);
  const res = [];
  for (let x = 0; x < width; x++) {
    if (l[x] !== 0) continue;
    const debut = x;
    while (l[x + 1] === 0) x++;
    res.push([debut, x + 1 - debut]);
  }
  return res;
}

function pdf(contenu, image = null, donnees = null) {
  const flux = (dict, corps) => {
    const z = deflateSync(Buffer.from(corps)).toString('latin1');
    return `<< ${dict} /Filter /FlateDecode /Length ${z.length} >>\nstream\n${z}\nendstream`;
  };
  const objets = [
    '<< /Type /Page /Resources 2 0 R /Contents 3 0 R >>',
    image ? '<< /XObject << /Im0 4 0 R >> >>' : '<< >>',
    flux('', contenu),
    ...(image ? [flux(`/Type /XObject /Subtype /Image ${image}`, donnees)] : []),
  ];
  const texte = `%PDF-1.4\n${objets.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join('')}`;
  return new Uint8Array(Buffer.from(texte, 'latin1')).buffer;
}

test('Code-barres dessiné en rectangles, avec échelle et fond blanc', () => {
  const rects = barres(REFERENCE).map(([x, l]) => `${x} 0 ${l} 40 re f`).join('\n');
  const image = extraireImageCodeBarres(pdf(`1 g 0 0 600 800 re f 0 g q 0.93 0 0 1 80 400 cm\n${rects}\nQ`));
  assert.equal(motif(image), motif(REFERENCE));
});

test('Code-barres dessiné en traits, tourné à 90°', () => {
  const traits = barres(REFERENCE).map(([x, l]) => `${l} w 0 ${x + l / 2} m 40 ${x + l / 2} l S`).join('\n');
  assert.equal(motif(extraireImageCodeBarres(pdf(traits))), motif(REFERENCE));
});

for (const [nom, espace, n] of [['gris 8 bits', '/DeviceGray', 1], ['RVB 8 bits', '/DeviceRGB', 3]]) {
  test(`Code-barres en image ${nom}`, () => {
    const donnees = Buffer.alloc(REFERENCE.pixels.length * n);
    REFERENCE.pixels.forEach((p, i) => donnees.fill(p ? 255 : 0, i * n, (i + 1) * n));
    const dict = `/Width ${REFERENCE.width} /Height ${REFERENCE.height} /BitsPerComponent 8 /ColorSpace ${espace}`;
    assert.equal(motif(extraireImageCodeBarres(pdf('', dict, donnees))), motif(REFERENCE));
  });
}

test('Ni une grille régulière ni une photo ne passe pour un code-barres', () => {
  const grille = Array.from({ length: 40 }, (_, i) => `${i * 10} 0 5 60 re f`).join('\n');
  assert.equal(extraireImageCodeBarres(pdf(grille)), null);
  const photo = Buffer.from(Array.from({ length: 300 * 100 }, (_, i) => (i * 7919 + (i >> 5) * 31) % 256));
  const dict = '/Width 300 /Height 100 /BitsPerComponent 8 /ColorSpace /DeviceGray';
  assert.equal(extraireImageCodeBarres(pdf('', dict, photo)), null);
});

test('Truffaut : jamais de QR, même si le PDF en contient un', () => {
  const qr = genererQrCode(NUMERO);
  assert.deepEqual(bitmapPourCaisse({ enseigneNom: 'TRUFFAUT', code: NUMERO, bitmap: qr }), REFERENCE);
  assert.deepEqual(bitmapPourCaisse({ enseigneNom: 'Truffaut', code: NUMERO, bitmap: null }), REFERENCE);
  assert.equal(bitmapPourCaisse({ enseigneNom: 'Truffaut', code: NUMERO, bitmap: REFERENCE }), REFERENCE);
});

test('Truffaut : le code-barres généré contient le numéro puis le PIN', () => {
  assert.deepEqual(
    bitmapPourCaisse({ enseigneNom: 'Truffaut', code: NUMERO, pin: '0000', bitmap: null }),
    genererCode128(`${NUMERO}0000`),
  );
});

test('Auchan : code-barres avec le numéro seul, sans le PIN', () => {
  const numero = '639900000000000000017';
  const attendu = genererCode128(numero);
  assert.deepEqual(bitmapPourCaisse({ enseigneNom: 'Auchan', code: numero, pin: '0000', bitmap: null }), attendu);
  assert.deepEqual(
    bitmapPourCaisse({ enseigneNom: 'AUCHAN', code: numero, pin: '0000', bitmap: genererQrCode(numero) }),
    attendu,
  );
});

test('Fnac Darty : code-barres avec le numéro seul, même à 19 chiffres', () => {
  for (const enseigneNom of ['Fnac', 'DARTY', 'Fnac Darty', 'FNAC | DARTY']) {
    assert.deepEqual(bitmapPourCaisse({ enseigneNom, code: NUMERO, pin: '0000', bitmap: null }), REFERENCE);
  }
});

test('Autres enseignes : comportement inchangé', () => {
  const qr = genererQrCode(NUMERO);
  assert.deepEqual(bitmapPourCaisse({ enseigneNom: 'Ikea', code: NUMERO, bitmap: null }), qr);
  assert.equal(bitmapPourCaisse({ enseigneNom: 'Decathlon', code: NUMERO, bitmap: qr }), qr);
});

test('Reconnaît un QR déjà enregistré à ses dimensions PNG', () => {
  const png = (l, h) => {
    const b = Buffer.alloc(33);
    b.writeUInt32BE(l, 16);
    b.writeUInt32BE(h, 20);
    return `data:image/png;base64,${b.toString('base64')}`;
  };
  assert.equal(estImageQr(png(25, 25)), true);
  assert.equal(estImageQr(png(356, 30)), false);
  assert.equal(estImageQr(null), false);
});
