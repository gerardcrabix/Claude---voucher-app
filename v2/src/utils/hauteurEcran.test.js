// Lancer : node --test src/utils/hauteurEcran.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { hauteurAImposer } from './hauteurEcran.js';

const IPHONE = { installee: true, margeHaut: 47, largeur: 390, largeurEcran: 390, hauteurEcran: 844 };

test('App installée sur iPhone, en portrait : toute la hauteur de l\'écran', () => {
  assert.equal(hauteurAImposer(IPHONE), 844);
});

test('Partout ailleurs : hauteur normale du navigateur', () => {
  assert.equal(hauteurAImposer({ ...IPHONE, installee: false }), null); // Safari
  assert.equal(hauteurAImposer({ ...IPHONE, margeHaut: 0 }), null); // sous la barre d'état
  assert.equal(hauteurAImposer({ ...IPHONE, largeur: 844 }), null); // paysage
});
