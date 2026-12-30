const GRAVITE = 9.81;
const RAPPORT_POUSSEE_MASSE = 1.3;
const POUSSEE_PAR_TURBINE = 300;
const TURBINES_PREVUES = 6;
const MASSE_PROPULSION_CINQ_TURBINES = 31;
const MASSE_TURBINE_SUPPLEMENTAIRE = 3;

export const MASSE_CIBLE = 20;
export const MASSE_PLAFOND = 25;

export function etapeCourante(periodes, livrables) {
  return periodes.find(periode => !livrables[periode.id]?.fait) ?? null;
}

export function moisDeRetard(periode, aujourdhui) {
  return Math.max(0, rangDuMois(aujourdhui) - rangDuMois(periode.fin));
}

function rangDuMois(date) {
  const [annee, mois] = date.split('-').map(Number);
  return annee * 12 + mois;
}

export function bilanMasse(parties, pieces) {
  const parPartie = parties.map(partie => {
    const sesPieces = pieces.filter(piece => piece.partie === partie.id);
    const enregistree = somme(sesPieces, piece => piece.grammes) / 1000;
    return { ...partie, enregistree, projetee: Math.max(partie.cible, enregistree) };
  });
  const projetee = somme(parPartie, partie => partie.projetee);
  return {
    parPartie,
    enregistree: somme(parPartie, partie => partie.enregistree),
    projetee,
    etat: etatDeMasse(projetee),
  };
}

function etatDeMasse(kilos) {
  if (kilos > MASSE_PLAFOND) return 'depasse';
  if (kilos > MASSE_CIBLE) return 'reserve';
  return 'cible';
}

export function bilanPoussee(pilote, armure) {
  let turbines = TURBINES_PREVUES;
  while (turbines * POUSSEE_PAR_TURBINE < pousseeNecessaire(pilote, armure, turbines)) turbines++;

  const masseSoulevable = (TURBINES_PREVUES * POUSSEE_PAR_TURBINE) / (GRAVITE * RAPPORT_POUSSEE_MASSE);
  return {
    turbines,
    poussee: pousseeNecessaire(pilote, armure, turbines),
    piloteMax: masseSoulevable - masseDePropulsion(TURBINES_PREVUES) - armure,
  };
}

function pousseeNecessaire(pilote, armure, turbines) {
  const masseTotale = pilote + armure + masseDePropulsion(turbines);
  return masseTotale * GRAVITE * RAPPORT_POUSSEE_MASSE;
}

function masseDePropulsion(turbines) {
  return MASSE_PROPULSION_CINQ_TURBINES + (turbines - 5) * MASSE_TURBINE_SUPPLEMENTAIRE;
}

export function bilanBudget(phase, depenses) {
  const depense = somme(depenses.filter(d => d.phase === phase.numero), d => d.montant);
  return { depense, reste: phase.budget - depense };
}

export function totalAAcheter(achats) {
  return somme(achats.filter(achat => !achat.fait), achat => achat.prix);
}

export function entreesDeCommande({ id, ...achat }, { stock, depenses }, { date, phase }) {
  const article = { nom: achat.nom, quantite: '', emplacement: '', etat: 'Commandé' };
  const depense = { date, libelle: achat.nom, montant: achat.prix, phase };
  const entrees = [{ collection: 'achats', id, valeur: { ...achat, fait: true, faitLe: date } }];
  if (!contient(stock, id)) entrees.push({ collection: 'stock', id, valeur: article });
  if (!contient(depenses, id)) entrees.push({ collection: 'depenses', id, valeur: depense });
  return entrees;
}

const contient = (elements, id) => elements.some(element => element.id === id);

export const estARanger = article => article.etat !== 'Commandé' && !article.emplacement?.trim();

const sansAccents = texte => texte.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');

export function articlesVisibles(stock, recherche) {
  const cherche = sansAccents(recherche.trim());
  const texteCherchable = article => sansAccents(`${article.nom} ${article.emplacement ?? ''}`);
  const trouves = stock.filter(article => texteCherchable(article).includes(cherche));
  return trouves.sort((a, b) => estARanger(b) - estARanger(a) || a.nom.localeCompare(b.nom, 'fr'));
}

export const idCritere = (porte, index) => `p${porte.numero}-${index + 1}`;

export function porteFranchie(porte, criteres) {
  return porte.criteres.every((_, index) => criteres[idCritere(porte, index)]?.fait);
}

export function porteSuivante(portes, criteres) {
  return portes.find(porte => !porteFranchie(porte, criteres)) ?? null;
}

export function heuresDeLaSemaine(journal, aujourdhui) {
  const lundi = lundiDe(aujourdhui);
  const lundiSuivant = decaler(lundi, 7);
  const entrees = journal.filter(entree => entree.date >= lundi && entree.date < lundiSuivant);
  return somme(entrees, entree => entree.heures ?? 0);
}

function lundiDe(date) {
  const jour = new Date(`${date}T12:00:00`).getDay();
  return decaler(date, -((jour + 6) % 7));
}

function decaler(date, jours) {
  const resultat = new Date(`${date}T12:00:00`);
  resultat.setDate(resultat.getDate() + jours);
  return dateLocale(resultat);
}

export function dateLocale(date) {
  const deuxChiffres = nombre => String(nombre).padStart(2, '0');
  return `${date.getFullYear()}-${deuxChiffres(date.getMonth() + 1)}-${deuxChiffres(date.getDate())}`;
}

function somme(elements, valeur) {
  return elements.reduce((total, element) => total + valeur(element), 0);
}
