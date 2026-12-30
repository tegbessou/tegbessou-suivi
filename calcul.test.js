import test from 'node:test';
import assert from 'node:assert/strict';
import { etapeCourante, moisDeRetard, bilanMasse, bilanPoussee, bilanBudget, porteSuivante, heuresDeLaSemaine, totalAAcheter, entreesDeCommande, articlesVisibles, estARanger } from './calcul.js';

const parties = [{ id: 'casque', cible: 2 }, { id: 'torse', cible: 5 }];

test("l'étape courante est la première dont le livrable n'est pas validé", () => {
  const periodes = [{ id: 'a' }, { id: 'b' }];
  assert.equal(etapeCourante(periodes, { a: { fait: true } }).id, 'b');
  assert.equal(etapeCourante(periodes, { a: { fait: true }, b: { fait: true } }), null);
});

test('le retard se compte en mois entamés après la fin prévue', () => {
  const periode = { fin: '2027-02' };
  assert.equal(moisDeRetard(periode, '2027-02-28'), 0);
  assert.equal(moisDeRetard(periode, '2027-03-01'), 1);
  assert.equal(moisDeRetard(periode, '2028-02-10'), 12);
});

test('une partie sans pièce compte pour sa cible dans la projection', () => {
  const bilan = bilanMasse(parties, [{ partie: 'casque', grammes: 1500 }]);
  assert.equal(bilan.enregistree, 1.5);
  assert.equal(bilan.projetee, 7);
});

test('une partie trop lourde fait monter la projection', () => {
  assert.equal(bilanMasse(parties, [{ partie: 'casque', grammes: 3000 }]).projetee, 8);
});

test('la masse projetée est classée face à la cible et au plafond', () => {
  const classer = kg => bilanMasse([{ id: 'x', cible: 0 }], [{ partie: 'x', grammes: kg * 1000 }]).etat;
  assert.equal(classer(20), 'cible');
  assert.equal(classer(25), 'reserve');
  assert.equal(classer(25.1), 'depasse');
});

test('six turbines suffisent à un pilote de 80 kg, il en faut huit à 110 kg', () => {
  assert.equal(bilanPoussee(80, 20).turbines, 6);
  assert.equal(bilanPoussee(110, 20).turbines, 8);
});

test('le pilote ne dépasse pas 87 kg pour six turbines et 20 kg d’armure', () => {
  assert.equal(Math.floor(bilanPoussee(85, 20).piloteMax), 87);
});

test('le budget additionne les seules dépenses de la phase', () => {
  const depenses = [{ phase: 1, montant: 100 }, { phase: 2, montant: 50 }, { phase: 1, montant: 20.5 }];
  assert.deepEqual(bilanBudget({ numero: 1, budget: 2500 }, depenses), { depense: 120.5, reste: 2379.5 });
});

test('la porte suivante est la première dont un critère manque', () => {
  const portes = [{ numero: 1, criteres: ['a', 'b'] }, { numero: 2, criteres: ['c'] }];
  assert.equal(porteSuivante(portes, { 'p1-1': { fait: true } }).numero, 1);
  assert.equal(porteSuivante(portes, { 'p1-1': { fait: true }, 'p1-2': { fait: true } }).numero, 2);
});

test('la semaine commence le lundi', () => {
  const journal = [
    { date: '2027-01-03', heures: 4 },
    { date: '2027-01-04', heures: 2 },
    { date: '2027-01-10', heures: 1.5 },
  ];
  assert.equal(heuresDeLaSemaine(journal, '2027-01-06'), 3.5);
});

test('le total à acheter ignore les achats déjà faits', () => {
  assert.equal(totalAAcheter([{ prix: 10, fait: true }, { prix: 5.5 }, { prix: 2 }]), 7.5);
});

const multimetre = { id: 'a1', nom: 'Multimètre', prix: 19.9 };
const commande = { date: '2027-01-05', phase: 1 };

test('cocher un achat note la dépense et ajoute un article commandé', () => {
  assert.deepEqual(entreesDeCommande(multimetre, { stock: [], depenses: [] }, commande), [
    { collection: 'achats', id: 'a1', valeur: { nom: 'Multimètre', prix: 19.9, fait: true, faitLe: '2027-01-05' } },
    { collection: 'stock', id: 'a1', valeur: { nom: 'Multimètre', quantite: '', emplacement: '', etat: 'Commandé' } },
    { collection: 'depenses', id: 'a1', valeur: { date: '2027-01-05', libelle: 'Multimètre', montant: 19.9, phase: 1 } },
  ]);
});

test("recocher un achat garde l'article rangé et la dépense corrigée", () => {
  const dejaNotes = { stock: [{ id: 'a1', emplacement: 'Boîte 1' }], depenses: [{ id: 'a1', montant: 15 }] };
  const collections = entreesDeCommande(multimetre, dejaNotes, commande).map(entree => entree.collection);
  assert.deepEqual(collections, ['achats']);
});

test('les articles à ranger passent en tête, puis viennent les autres par nom', () => {
  const stock = [
    { nom: 'Résistances', emplacement: 'Boîte 1' },
    { nom: 'Écran', emplacement: 'Boîte 2' },
    { nom: 'Plaque', emplacement: ' ' },
  ];
  assert.deepEqual(articlesVisibles(stock, '').map(article => article.nom), ['Plaque', 'Écran', 'Résistances']);
});

test("un article commandé n'est à ranger qu'une fois reçu", () => {
  assert.equal(estARanger({ etat: 'Commandé', emplacement: '' }), false);
  assert.equal(estARanger({ etat: 'Disponible', emplacement: '' }), true);
});

test("la recherche porte sur le nom et l'emplacement", () => {
  const stock = [{ nom: 'Écran', emplacement: 'Boîte 2' }, { nom: 'Plaque', emplacement: 'Tiroir' }, { nom: 'LED' }];
  const chercher = recherche => articlesVisibles(stock, recherche).map(article => article.nom);
  assert.deepEqual(chercher('écran'), ['Écran']);
  assert.deepEqual(chercher('TIROIR'), ['Plaque']);
  assert.deepEqual(chercher('ecran'), ['Écran']);
});
