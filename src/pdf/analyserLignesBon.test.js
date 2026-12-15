// Tests de l'analyse du texte d'un bon. Lancer : node --test src/pdf/analyserLignesBon.test.js
// Numéros et PIN FICTIFS : le dépôt est public, aucun vrai bon ne doit y figurer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chercherCode, chercherPin, chercherDateExpiration, chercherMontant, chercherEnseigne,
} from './analyserLignesBon.js';

// Lignes telles que les restitue le lecteur pour le gabarit Decathlon.
const DECATHLON = [
  'Votre carte cadeau !',
  'N° de carte: 7000000000000000',
  'PIN: 0000',
  "D'un montant de: Valable jusqu'au:",
  '30 € 14/12/2028',
  "Conditions d'utilisation:",
  'E-carte cadeau DECATHLON émise par SPOREKA SAS (société par actions simplifiée)',
  'Remboursement limité à 30 € et frais de 5 € en cas de litige.',
];

test('Decathlon : tous les champs, enseigne non connue à l\'avance', () => {
  assert.equal(chercherEnseigne(DECATHLON, []), 'Decathlon');
  assert.equal(chercherCode(DECATHLON), '7000000000000000');
  assert.equal(chercherPin(DECATHLON), '0000');
  assert.equal(chercherDateExpiration(DECATHLON), '2028-12-14');
  assert.equal(chercherMontant(DECATHLON), '30,00');
});

test('Régression : gabarit "Numéro de carte" et montant seul sur sa ligne', () => {
  const l = ['VOTRE E-CARTE CADEAU CARREFOUR', 'Numéro de carte : 5000000000000000', 'Code PIN : 0000', "Valable jusqu'au 31/12/2027", '100,00 €'];
  assert.equal(chercherEnseigne(l, []), 'Carrefour');
  assert.equal(chercherCode(l), '5000000000000000');
  assert.equal(chercherMontant(l), '100,00');
  assert.equal(chercherDateExpiration(l), '2027-12-31');
});

test('Aucun montant inventé à partir de mentions légales', () => {
  const l = ['Votre carte cadeau', 'Remboursement de 30 € maximum', 'Fnac SA au capital de 1 000 000 €'];
  assert.equal(chercherMontant(l), null);
});
