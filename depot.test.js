import test from 'node:test';
import assert from 'node:assert/strict';
import { ouvrirDepot, AccesRefuse, encoder, decoder } from './depot.js';

const reponse = (status, corps) => ({ ok: status < 300, status, json: async () => corps });

function fauxGithub(contenu) {
  const serveur = { contenu, version: 1, avantEcriture: null, ecritures: 0 };
  serveur.fetch = async (url, { method = 'GET', body } = {}) => {
    if (method === 'GET') return reponse(200, { sha: `v${serveur.version}`, content: encoder(JSON.stringify(serveur.contenu)), encoding: 'base64' });
    const { avantEcriture } = serveur;
    serveur.avantEcriture = null;
    avantEcriture?.();
    const envoi = JSON.parse(body);
    if (envoi.sha !== `v${serveur.version}`) return reponse(409, {});
    serveur.contenu = JSON.parse(decoder(envoi.content));
    serveur.version++;
    serveur.ecritures++;
    return reponse(200, { content: { sha: `v${serveur.version}` } });
  };
  return serveur;
}

const ouvrir = serveur => ouvrirDepot({ depot: 'x/y', jeton: 'j', fetch: serveur.fetch });

test('les accents survivent à un aller-retour', () => {
  assert.equal(decoder(encoder('Séance à 5 h, œuvre 🐃')), 'Séance à 5 h, œuvre 🐃');
});

test('une entrée enregistrée se retrouve dans le dépôt', async () => {
  const serveur = fauxGithub({ journal: {} });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  const donnees = await depot.ecrire('journal', 'a', { texte: 'été' });
  assert.deepEqual(donnees.journal, { a: { texte: 'été' } });
  assert.deepEqual(serveur.contenu.journal, { a: { texte: 'été' } });
});

test("une écriture faite entre-temps sur un autre appareil n'est pas perdue", async () => {
  const serveur = fauxGithub({ journal: {} });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  serveur.avantEcriture = () => { serveur.contenu.journal.telephone = { texte: 'autre' }; serveur.version++; };
  await depot.ecrire('journal', 'ordinateur', { texte: 'ici' });
  assert.deepEqual(Object.keys(serveur.contenu.journal).sort(), ['ordinateur', 'telephone']);
});

test('deux enregistrements rapprochés passent l’un après l’autre', async () => {
  const serveur = fauxGithub({ journal: {} });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  await Promise.all([depot.ecrire('journal', 'a', {}), depot.ecrire('journal', 'b', {})]);
  assert.deepEqual(Object.keys(serveur.contenu.journal), ['a', 'b']);
});

test('un échec ne bloque pas les enregistrements suivants', async () => {
  const serveur = fauxGithub({ journal: {} });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  serveur.avantEcriture = () => { throw new Error('réseau coupé'); };
  await assert.rejects(depot.ecrire('journal', 'a', {}));
  await depot.ecrire('journal', 'b', {});
  assert.deepEqual(Object.keys(serveur.contenu.journal), ['b']);
});

test('une suppression retire la seule entrée visée', async () => {
  const serveur = fauxGithub({ journal: { a: {}, b: {} } });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  await depot.supprimer('journal', 'a');
  assert.deepEqual(serveur.contenu.journal, { b: {} });
});

test('un jeton refusé se distingue d’une panne', async () => {
  const depot = ouvrirDepot({ depot: 'x/y', jeton: 'j', fetch: async () => reponse(401, {}) });
  await assert.rejects(depot.lireDonnees(), AccesRefuse);
});

test('un fichier de plus de 1 Mo se lit par son blob', async () => {
  const fetch = async url => url.includes('/git/blobs/')
    ? reponse(200, { content: encoder('{"journal":{}}') })
    : reponse(200, { sha: 'v1', content: '', encoding: 'none' });
  const depot = ouvrirDepot({ depot: 'x/y', jeton: 'j', fetch });
  assert.deepEqual(await depot.lireDonnees(), { journal: {} });
});

test('plusieurs entrées passent en une seule écriture', async () => {
  const serveur = fauxGithub({ achats: { a: {} } });
  const depot = ouvrir(serveur);
  await depot.lireDonnees();
  await depot.ecrireEnsemble([
    { collection: 'achats', id: 'a', valeur: { fait: true } },
    { collection: 'stock', id: 'a', valeur: { nom: 'LED' } },
  ]);
  assert.deepEqual(serveur.contenu, { achats: { a: { fait: true } }, stock: { a: { nom: 'LED' } } });
  assert.equal(serveur.ecritures, 1);
});
