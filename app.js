import * as calcul from './calcul.js';
import { ouvrirDepot, AccesRefuse } from './depot.js';
import { dessinerArmure } from './armure.js';

const COLLECTIONS = ['taches', 'livrables', 'criteres', 'achats', 'stock', 'depenses', 'pieces', 'poids', 'journal'];
const DEPOT = 'tegbessou/tegbessou';
const CLE_JETON = 'tegbessou-suivi-jeton';

let donnees = Object.fromEntries(COLLECTIONS.map(nom => [nom, []]));
let plan = null;
let depot = null;
let fiche = null;
let supprime = null;

const $ = id => document.getElementById(id);
const echapper = valeur => String(valeur ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const aujourdhui = () => calcul.dateLocale(new Date());
const kilos = n => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;
const euros = n => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const jour = date => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const mois = date => new Date(`${date}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
const plusRecentDAbord = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
const parId = nom => Object.fromEntries(donnees[nom].map(d => [d.id, d]));

/* Formulaires */

const champDate = { nom: 'date', libelle: 'Date', type: 'date', requis: true };
const optionsPhases = () => plan.phases.map(p => [p.numero, `TEG-${p.numero} · ${p.nom}`]);
const optionsPeriodes = () => plan.periodes.map(p => [p.id, `${mois(p.debut)} · ${p.travail}`]);
const optionsParties = () => plan.parties.map(p => [p.id, p.nom]);
const optionsSimples = (...valeurs) => () => valeurs.map(valeur => [valeur, valeur]);
const formulaires = {
  taches: { titre: 'Tâche', champs: [
    { nom: 'texte', libelle: 'À faire', requis: true },
    { nom: 'periode', libelle: 'Étape', options: optionsPeriodes }] },
  achats: { titre: 'À acheter', champs: [
    { nom: 'nom', libelle: 'Article', requis: true },
    { nom: 'prix', libelle: 'Prix total en euros', type: 'number', pas: '0.01', requis: true },
    { nom: 'url', libelle: 'Lien (facultatif)', type: 'url' },
    { nom: 'note', libelle: 'Remarque (facultatif)' }] },
  stock: { titre: 'Article', champs: [
    { nom: 'nom', libelle: 'Article', requis: true },
    { nom: 'quantite', libelle: 'Quantité, même approximative', requis: true },
    { nom: 'emplacement', libelle: 'Emplacement (vide : à ranger)' },
    { nom: 'etat', libelle: 'État', options: optionsSimples('Disponible', 'Monté', 'Cassé') },
    { nom: 'note', libelle: 'Remarque (facultatif)' }] },
  depenses: { titre: 'Dépense', champs: [champDate,
    { nom: 'libelle', libelle: 'Achat', requis: true },
    { nom: 'montant', libelle: 'Montant en euros', type: 'number', pas: '0.01', requis: true },
    { nom: 'phase', libelle: 'Phase', options: optionsPhases, nombre: true }] },
  pieces: { titre: 'Pièce', champs: [
    { nom: 'nom', libelle: 'Pièce', requis: true },
    { nom: 'partie', libelle: 'Partie', options: optionsParties },
    { nom: 'grammes', libelle: 'Masse en grammes', type: 'number', pas: '1', requis: true },
    { nom: 'mesure', libelle: 'Origine', options: optionsSimples('Estimée', 'Pesée') }] },
  poids: { titre: 'Poids équipé', champs: [champDate,
    { nom: 'kilos', libelle: 'Poids équipé en kg', type: 'number', pas: '0.1', requis: true }] },
  journal: { titre: 'Entrée du journal', champs: [champDate,
    { nom: 'type', libelle: 'Type', options: optionsSimples('Séance', 'Décision', 'Incident') },
    { nom: 'heures', libelle: 'Heures passées (facultatif)', type: 'number', pas: '0.25' },
    { nom: 'texte', libelle: 'Notes', long: true, requis: true }] },
};

function champHtml(champ, valeur) {
  const attributs = `id="champ-${champ.nom}" name="${champ.nom}" ${champ.requis ? 'required' : ''}`;
  if (champ.options) {
    const options = champ.options().map(([cle, texte]) =>
      `<option value="${echapper(cle)}" ${String(cle) === String(valeur) ? 'selected' : ''}>${echapper(texte)}</option>`);
    return `<label>${champ.libelle}<select ${attributs}>${options.join('')}</select></label>`;
  }
  if (champ.long) return `<label>${champ.libelle}<textarea rows="5" ${attributs}>${echapper(valeur)}</textarea></label>`;
  const type = champ.type ?? 'text';
  const bornes = type === 'number' ? `min="0" step="${champ.pas}" inputmode="decimal"` : '';
  return `<label>${champ.libelle}<input type="${type}" ${bornes} ${attributs} value="${echapper(valeur)}"></label>`;
}

function ouvrirFiche(collection, id, valeurs) {
  fiche = { collection, id };
  const { titre, champs } = formulaires[collection];
  $('fiche-titre').textContent = titre;
  $('fiche-erreur').textContent = '';
  $('fiche-supprimer').hidden = !id;
  $('fiche-champs').innerHTML = champs.map(champ => champHtml(champ, valeurs[champ.nom])).join('');
  if (!$('fiche').open) $('fiche').showModal();
}

function valeursParDefaut(collection) {
  const etape = calcul.etapeCourante(plan.periodes, parId('livrables')) ?? plan.periodes.at(-1);
  if (collection === 'taches') return { periode: etape.id };
  if (collection === 'stock') return { quantite: '1' };
  return { date: aujourdhui(), phase: etape.phase };
}

function lireFiche() {
  const saisie = Object.fromEntries(new FormData($('fiche-form')));
  for (const champ of formulaires[fiche.collection].champs) {
    if (champ.type !== 'number' && !champ.nombre) continue;
    saisie[champ.nom] = saisie[champ.nom] === '' ? null : Number(saisie[champ.nom]);
  }
  return saisie;
}

async function enregistrerFiche() {
  const { collection, id } = fiche;
  const envoi = $('fiche-form').querySelector('[type=submit]');
  envoi.disabled = true;
  const existant = id ? sansId(parId(collection)[id]) : {};
  const nouvelId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await ecrire(collection, id ?? nouvelId, { ...existant, ...lireFiche() });
    $('fiche').close();
  } catch (erreur) {
    $('fiche-erreur').textContent = messageEchec(erreur, "L'enregistrement a échoué. Ta saisie est toujours là, réessaie.");
  } finally {
    envoi.disabled = false;
  }
}

/* Données */

const sansId = ({ id, ...reste } = {}) => reste;

const messageEchec = (erreur, message) => erreur instanceof AccesRefuse
  ? 'GitHub refuse le jeton. Déconnecte-toi, puis colle un nouveau jeton.'
  : message;

function recevoir(contenu) {
  donnees = Object.fromEntries(COLLECTIONS.map(nom => [
    nom, Object.entries(contenu[nom] ?? {}).map(([id, valeur]) => ({ ...valeur, id })),
  ]));
  dessiner();
}

async function ecrire(collection, id, valeur) {
  recevoir(await depot.ecrire(collection, id, valeur));
}

async function cocherAchat(id, fait) {
  const achat = parId('achats')[id];
  const enregistre = await cocher('achats', id, fait);
  if (!enregistre || !fait) return;

  await mettreEnStock(achat);
  ouvrirFiche('depenses', null, { ...valeursParDefaut('depenses'), libelle: achat.nom, montant: achat.prix });
}

async function mettreEnStock(achat) {
  const article = calcul.nouvelArticle(achat, donnees.stock);
  if (!article) return;
  try {
    await ecrire('stock', achat.id, article);
  } catch (erreur) {
    afficherMessage(messageEchec(erreur, "L'article n'a pas été ajouté au stock. Ajoute-le à la main."));
  }
}

async function cocher(collection, id, fait) {
  const existant = sansId(parId(collection)[id]);
  try {
    await ecrire(collection, id, { ...existant, fait, faitLe: fait ? aujourdhui() : null });
    return true;
  } catch (erreur) {
    afficherMessage(messageEchec(erreur, "La case n'a pas été enregistrée. Réessaie."));
    dessiner();
    return false;
  }
}

async function supprimerFiche() {
  const { collection, id } = fiche;
  $('fiche').close();
  const valeur = sansId(parId(collection)[id]);
  try {
    recevoir(await depot.supprimer(collection, id));
    supprime = { collection, id, valeur };
    afficherMessage('Supprimé.', true);
  } catch (erreur) {
    afficherMessage(messageEchec(erreur, 'La suppression a échoué. Réessaie.'));
  }
}

async function annulerSuppression() {
  try {
    await ecrire(supprime.collection, supprime.id, supprime.valeur);
    $('message').hidden = true;
  } catch {
    afficherMessage("L'annulation a échoué. Réessaie.", true);
  }
}

let minuterieMessage;
function afficherMessage(texte, annulable = false) {
  $('message-texte').textContent = texte;
  $('message-annuler').hidden = !annulable;
  $('message').hidden = false;
  clearTimeout(minuterieMessage);
  minuterieMessage = setTimeout(() => { $('message').hidden = true; }, 8000);
}

function exporter() {
  const contenu = JSON.stringify({ exporteLe: aujourdhui(), plan, ...donnees }, null, 2);
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
  lien.download = `tegbessou-${aujourdhui()}.json`;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}

/* Vues */

function remplacer(id, html) {
  const actif = document.activeElement?.id;
  const ouverts = new Set([...$(id).querySelectorAll('details[open]')].map(d => d.id));
  $(id).innerHTML = html;
  ouverts.forEach(ouvert => $(ouvert)?.setAttribute('open', ''));
  if (actif && $(id).contains($(actif))) $(actif).focus({ preventScroll: true });
}

function caseACocher(collection, id, texte, fait, verrou = false) {
  return `<label><input type="checkbox" id="case-${echapper(id)}" data-coche="${collection}" data-id="${echapper(id)}"
    ${fait ? 'checked' : ''} ${verrou ? 'disabled' : ''}><span>${echapper(texte)}</span></label>`;
}

const boutonModifier = (collection, id) =>
  `<button class="discret" data-action="modifier" data-collection="${collection}" data-id="${echapper(id)}">Modifier</button>`;

const boutonAjouter = (collection, texte) =>
  `<div class="outils"><button data-action="ajouter" data-collection="${collection}">${texte}</button></div>`;

const listeOuVide = (lignes, vide) => lignes.length ? lignes.join('') : `<p class="note">${vide}</p>`;

function calendrier(etape) {
  const retard = calcul.moisDeRetard(etape, aujourdhui());
  if (retard) return `Prévu pour ${mois(etape.fin)}, ${retard} mois de retard : recaler les dates, pas les essais.`;
  return `De ${mois(etape.debut)} à ${mois(etape.fin)}`;
}

function vueMaintenant() {
  const incidents = donnees.journal.filter(e => e.type === 'Incident' && !e.fait);
  const alerte = incidents.length
    ? '<p class="incident">Un incident reste ouvert. Les essais sont arrêtés jusqu\'à ce que la cause soit écrite et corrigée. <a href="#journal" style="color:inherit">Voir le journal</a></p>'
    : '';
  const etape = calcul.etapeCourante(plan.periodes, parId('livrables'));
  if (!etape) return `${alerte}<p class="livrable">Tous les livrables sont validés.</p>`;

  const taches = donnees.taches.filter(t => t.periode === etape.id).sort((a, b) => a.id.localeCompare(b.id));
  const lignes = taches.map(t => `<li class="coche ${t.fait ? 'fait' : ''}">${caseACocher('taches', t.id, t.texte, t.fait)}
    ${boutonModifier('taches', t.id)}</li>`);
  const heures = calcul.heuresDeLaSemaine(donnees.journal, aujourdhui());
  return `${alerte}<p>${calendrier(etape)} · ${echapper(etape.travail)}</p>
    <p class="livrable">${echapper(etape.livrable)}</p>
    <ul>${lignes.join('')}</ul>
    <div class="outils"><button data-action="ajouter" data-collection="taches">Ajouter une tâche</button>
      <button data-action="ajouter" data-collection="journal">Noter une séance</button></div>
    <div class="coche">${caseACocher('livrables', etape.id, 'Livrable obtenu et filmé, passer à la suite', false)}</div>
    <p>${heures.toLocaleString('fr-FR')} h notées cette semaine, sur ${plan.heuresMax} h au maximum</p>`;
}

function vueProgramme() {
  const livrables = parId('livrables');
  const etape = calcul.etapeCourante(plan.periodes, livrables);
  const phaseActive = etape?.phase ?? plan.phases.length + 1;
  const frise = plan.phases.map(p => {
    const duree = calcul.moisDeRetard({ fin: p.debut }, p.fin) + 1;
    const classe = p.numero < phaseActive ? 'finie' : p.numero === phaseActive ? 'active' : '';
    return `<div class="${classe}" style="flex:${duree}">${p.numero}<span> ${echapper(p.nom)}</span></div>`;
  });
  const lignePeriode = p => `<div class="ligne ${p.id === etape?.id ? 'courante' : ''}">
    <small>${mois(p.debut)} - ${mois(p.fin)}</small><p>${echapper(p.travail)}<br><small>${echapper(p.livrable)}</small></p>
    ${livrables[p.id]?.fait ? `<button class="discret" data-action="rouvrir" data-id="${p.id}">Obtenu, rouvrir</button>` : ''}</div>`;
  const blocs = plan.phases.map(p => `<details id="phase-${p.numero}" ${p.numero === phaseActive ? 'open' : ''}>
    <summary>TEG-${p.numero} · ${echapper(p.nom)}, ${mois(p.debut)} - ${mois(p.fin)}</summary>
    ${plan.periodes.filter(x => x.phase === p.numero).map(lignePeriode).join('')}</details>`);
  return `<div class="frise">${frise.join('')}</div>${blocs.join('')}`;
}

function vuePortes() {
  const criteres = parId('criteres');
  const suivante = calcul.porteSuivante(plan.portes, criteres);
  const blocs = plan.portes.map(porte => {
    const verrou = suivante !== null && porte.numero > suivante.numero;
    const lignes = porte.criteres.map((texte, index) => {
      const id = calcul.idCritere(porte, index);
      return `<li class="coche">${caseACocher('criteres', id, texte, criteres[id]?.fait, verrou)}</li>`;
    });
    const statut = calcul.porteFranchie(porte, criteres) ? 'franchie' : verrou ? 'attend la précédente' : 'en cours';
    return `<div class="${verrou ? 'verrou' : ''}"><h3>Porte ${porte.numero}, ${echapper(porte.date)}</h3>
      <p class="note">${statut}</p><ul>${lignes.join('')}</ul></div>`;
  });
  return `<p>Une porte non validée décale la suite. Elle ne se contourne pas.</p><div class="grille">${blocs.join('')}</div>`;
}

function vueAchats() {
  const achats = [...donnees.achats].sort((a, b) => a.id.localeCompare(b.id));
  const lignes = achats.map(a => {
    const lien = a.url?.startsWith('https://') ? ` <a href="${echapper(a.url)}" target="_blank" rel="noopener">Voir l'article</a>` : '';
    return `<li class="coche ${a.fait ? 'fait' : ''}">${caseACocher('achats', a.id, `${a.nom} · ${euros(a.prix)}`, a.fait)}
      ${boutonModifier('achats', a.id)}<p class="note">${echapper(a.note)}${lien}</p></li>`;
  });
  return `<h3>À acheter, ${euros(calcul.totalAAcheter(achats))}</h3>
    <ul class="achats">${listeOuVide(lignes, 'Rien à acheter pour le moment.')}</ul>
    ${boutonAjouter('achats', 'Ajouter un achat')}<h3>Dépenses</h3>`;
}

function vueBudget() {
  const blocs = plan.phases.map(phase => {
    const { depense, reste } = calcul.bilanBudget(phase, donnees.depenses);
    const part = Math.min(100, (depense / phase.budget) * 100);
    const solde = reste < 0 ? `<span class="depasse">dépassé de ${euros(-reste)}</span>` : `reste ${euros(reste)}`;
    return `<div><h3>TEG-${phase.numero} · ${echapper(phase.nom)}</h3><div class="barre"><i class="${reste < 0 ? 'trop' : ''}" style="width:${part}%"></i></div>
      <p>${euros(depense)} sur ${euros(phase.budget)}, ${solde}</p></div>`;
  });
  const lignes = [...donnees.depenses].sort(plusRecentDAbord).map(d => `<div class="ligne"><small>${jour(d.date)} · TEG-${d.phase}</small>
    <p>${echapper(d.libelle)} · <strong>${euros(d.montant)}</strong></p>${boutonModifier('depenses', d.id)}</div>`);
  return `${vueAchats()}${boutonAjouter('depenses', 'Ajouter une dépense')}<div class="grille">${blocs.join('')}</div>
    ${listeOuVide(lignes, 'Aucune dépense notée. Les budgets par phase sont des estimations à remplacer par des devis.')}`;
}

function vueStock() {
  const articles = calcul.articlesVisibles(donnees.stock, $('filtre-stock').value);
  const lignes = articles.map(a => {
    const emplacement = calcul.estARanger(a) ? '<strong>À ranger</strong>' : echapper(a.emplacement);
    const note = a.note ? `<br><small>${echapper(a.note)}</small>` : '';
    return `<div class="ligne"><small>${emplacement} · ${echapper(a.etat)}</small>
      <p>${echapper(a.nom)} · quantité : ${echapper(a.quantite)}${note}</p>${boutonModifier('stock', a.id)}</div>`;
  });
  return listeOuVide(lignes, donnees.stock.length ? 'Aucun article ne correspond à cette recherche.' : 'Le stock est vide. Coche un achat reçu, ou ajoute un article.');
}

const phrasesMasse = {
  cible: 'La cible de 20 kg est tenue.',
  reserve: 'La cible de 20 kg est dépassée, on entame la réserve.',
  depasse: 'Le plafond de 25 kg est dépassé : une pièce doit être allégée ou retirée.',
};

function blocPoussee(masse, dernier) {
  if (!dernier) return '<p>Note ton poids équipé pour calculer la poussée.</p>';
  const { turbines, poussee, piloteMax } = calcul.bilanPoussee(dernier.kilos, masse.projetee);
  const ecart = dernier.kilos - plan.piloteCible;
  return `<p class="chiffre">${kilos(dernier.kilos)}</p>
    <p>Poids équipé, noté le ${jour(dernier.date)}. ${ecart > 0 ? `Encore ${kilos(ecart)} avant l'objectif de ${plan.piloteCible} kg, exigé à la porte 4.` : `Objectif de ${plan.piloteCible} kg atteint.`}</p>
    <p>À ce poids, il faut <strong>${turbines} turbines</strong> de 300 N, pour ${Math.round(poussee).toLocaleString('fr-FR')} N. Six turbines acceptent un pilote de ${kilos(Math.floor(piloteMax * 10) / 10)} au maximum.</p>`;
}

function vueMasse(masse) {
  const pesees = [...donnees.poids].sort(plusRecentDAbord);
  const echelle = 30;
  const position = kg => Math.min(100, (kg / echelle) * 100);
  const lignesPieces = donnees.pieces.map(p => `<div class="ligne"><small>${echapper(plan.parties.find(x => x.id === p.partie)?.nom)} · ${echapper(p.mesure)}</small>
    <p>${echapper(p.nom)} · <strong>${p.grammes.toLocaleString('fr-FR')} g</strong></p>${boutonModifier('pieces', p.id)}</div>`);
  const lignesPoids = pesees.map(p => `<div class="ligne"><small>${jour(p.date)}</small><p>${kilos(p.kilos)}</p>${boutonModifier('poids', p.id)}</div>`);
  return `<div class="grille"><div><h3>Armure</h3><p class="chiffre ${masse.etat}">${kilos(masse.projetee)}</p>
      <div class="barre"><i class="${masse.etat === 'depasse' ? 'trop' : ''}" style="width:${position(masse.projetee)}%"></i>
      <b style="left:${position(calcul.MASSE_CIBLE)}%"></b><b style="left:${position(calcul.MASSE_PLAFOND)}%"></b></div>
      <p class="note">Repères à 20 kg et 25 kg</p>
      <p>${phrasesMasse[masse.etat]} ${kilos(masse.enregistree)} de pièces notées ; le reste compte pour sa masse cible.</p>
      ${boutonAjouter('pieces', 'Ajouter une pièce')}</div>
    <div><h3>Pilote</h3>${blocPoussee(masse, pesees[0])}${boutonAjouter('poids', 'Noter mon poids')}</div></div>
    ${lignesPieces.join('')}<details id="historique-poids"><summary>Historique du poids</summary>${listeOuVide(lignesPoids, 'Aucun poids noté.')}</details>`;
}

function vueJournal() {
  const type = $('filtre-type').value;
  const texte = $('filtre-texte').value.toLocaleLowerCase('fr');
  const visibles = donnees.journal
    .filter(e => !type || e.type === type)
    .filter(e => e.texte.toLocaleLowerCase('fr').includes(texte))
    .sort(plusRecentDAbord);
  const lignes = visibles.map(e => `<div class="ligne"><small>${jour(e.date)} · ${echapper(e.type)}${e.heures ? ` · ${e.heures.toLocaleString('fr-FR')} h` : ''}</small>
    <div><p>${echapper(e.texte)}</p>${e.type === 'Incident' ? `<div class="coche">${caseACocher('journal', e.id, 'Cause écrite et corrigée', e.fait)}</div>` : ''}</div>
    ${boutonModifier('journal', e.id)}</div>`);
  return listeOuVide(lignes, donnees.journal.length ? 'Aucune entrée ne correspond à ce filtre.' : 'Le journal est vide. Note ta première séance.');
}

function dessiner() {
  if (!plan) return;
  const masse = calcul.bilanMasse(plan.parties, donnees.pieces);
  $('armure').innerHTML = dessinerArmure(masse.parPartie);
  remplacer('maintenant', vueMaintenant());
  remplacer('vue-programme', vueProgramme());
  remplacer('vue-portes', vuePortes());
  remplacer('vue-budget', vueBudget());
  remplacer('vue-stock', vueStock());
  remplacer('vue-masse', vueMasse(masse));
  remplacer('vue-journal', vueJournal());
}

/* Démarrage */

const actions = {
  ajouter: ({ collection }) => ouvrirFiche(collection, null, valeursParDefaut(collection)),
  modifier: ({ collection, id }) => ouvrirFiche(collection, id, parId(collection)[id]),
  supprimer: supprimerFiche,
  rouvrir: ({ id }) => cocher('livrables', id, false),
  fermer: () => $('fiche').close(),
  exporter,
  deconnecter,
  'annuler-suppression': annulerSuppression,
};

function brancherLaPage() {
  document.addEventListener('click', evenement => {
    const bouton = evenement.target.closest('[data-action]');
    if (bouton) actions[bouton.dataset.action](bouton.dataset);
  });
  document.addEventListener('change', evenement => {
    const { coche, id } = evenement.target.dataset;
    if (coche === 'achats') cocherAchat(id, evenement.target.checked);
    else if (coche) cocher(coche, id, evenement.target.checked);
  });
  $('fiche-form').addEventListener('submit', evenement => { evenement.preventDefault(); enregistrerFiche(); });
  $('fiche').addEventListener('close', () => { fiche = null; });
  $('filtre-type').addEventListener('change', dessiner);
  $('filtre-texte').addEventListener('input', dessiner);
  $('filtre-stock').addEventListener('input', dessiner);
  $('connexion').addEventListener('submit', evenement => { evenement.preventDefault(); connecter($('jeton').value.trim()); });
  document.addEventListener('visibilitychange', actualiser);
}

// Sur téléphone, le style n'affiche que la vue choisie. Sur grand écran, la page défile.
function choisirVue() {
  const vue = location.hash.slice(1) || 'suivi';
  document.body.dataset.vue = vue;
  for (const lien of document.querySelectorAll('nav a')) {
    if (lien.hash === `#${vue}`) lien.setAttribute('aria-current', 'page');
    else lien.removeAttribute('aria-current');
  }
}

function montrerConnexion(message = '') {
  document.body.classList.add('deconnecte');
  $('connexion').hidden = false;
  $('etat').textContent = message;
}

async function connecter(jeton) {
  $('etat').textContent = 'Chargement des données…';
  const candidat = ouvrirDepot({ depot: DEPOT, jeton });
  try {
    const [planLu, contenu] = await Promise.all([candidat.lirePlan(), candidat.lireDonnees()]);
    localStorage.setItem(CLE_JETON, jeton);
    plan = planLu;
    depot = candidat;
    $('etat').textContent = '';
    $('connexion').hidden = true;
    document.body.classList.remove('deconnecte');
    recevoir(contenu);
  } catch (erreur) {
    montrerConnexion(erreur instanceof AccesRefuse
      ? "GitHub refuse ce jeton. Vérifie qu'il n'a pas expiré et qu'il donne accès au contenu du dépôt."
      : 'Les données ne se chargent pas. Vérifie ta connexion, puis réessaie.');
  }
}

function deconnecter() {
  localStorage.removeItem(CLE_JETON);
  location.reload();
}

async function actualiser() {
  if (document.hidden || !depot || fiche) return;
  try {
    recevoir(await depot.lireDonnees());
  } catch (erreur) {
    afficherMessage(messageEchec(erreur, "Les données affichées ne sont peut-être pas à jour."));
  }
}

brancherLaPage();
choisirVue();
addEventListener('hashchange', choisirVue);
const jetonConnu = localStorage.getItem(CLE_JETON);
if (jetonConnu) connecter(jetonConnu);
else montrerConnexion();
