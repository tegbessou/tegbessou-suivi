const API = 'https://api.github.com';
const BRANCHE_DONNEES = 'donnees';
const FICHIER_DONNEES = 'donnees.json';
const FICHIER_PLAN = 'suivi/plan.json';
const TENTATIVES = 4;

export class AccesRefuse extends Error {}
class VersionPerimee extends Error {}

export function encoder(texte) {
  const octets = new TextEncoder().encode(texte);
  let binaire = '';
  for (const octet of octets) binaire += String.fromCharCode(octet);
  return btoa(binaire);
}

export function decoder(base64) {
  const binaire = atob(base64.replace(/\s/g, ''));
  const octets = Uint8Array.from(binaire, caractere => caractere.charCodeAt(0));
  return new TextDecoder().decode(octets);
}

function avecEntree(donnees, { collection, id, valeur }) {
  return { ...donnees, [collection]: { ...donnees[collection], [id]: valeur } };
}

export function ouvrirDepot({ depot, jeton, fetch = globalThis.fetch.bind(globalThis) }) {
  let version = null;
  let donnees = null;
  let file = Promise.resolve();

  async function appeler(chemin, options = {}) {
    const reponse = await fetch(`${API}/repos/${depot}/${chemin}`, {
      ...options,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json' },
    });
    // GitHub répond 404, et non 403, quand le jeton ne donne pas accès à un dépôt privé.
    if ([401, 403, 404].includes(reponse.status)) throw new AccesRefuse(`GitHub a répondu ${reponse.status}`);
    if (reponse.status === 409) throw new VersionPerimee();
    if (!reponse.ok) throw new Error(`GitHub a répondu ${reponse.status}`);
    return reponse.json();
  }

  async function lireFichier(chemin, branche) {
    const fichier = await appeler(`contents/${chemin}?ref=${branche}`);
    // Au-delà de 1 Mo, GitHub renvoie un contenu vide.
    const { content } = fichier.content ? fichier : await appeler(`git/blobs/${fichier.sha}`);
    return { version: fichier.sha, contenu: JSON.parse(decoder(content)) };
  }

  async function lireDonnees() {
    const fichier = await lireFichier(FICHIER_DONNEES, BRANCHE_DONNEES);
    version = fichier.version;
    donnees = fichier.contenu;
    return donnees;
  }

  async function envoyer(suivantes, message) {
    const resultat = await appeler(`contents/${FICHIER_DONNEES}`, {
      method: 'PUT',
      body: JSON.stringify({
        message,
        branch: BRANCHE_DONNEES,
        sha: version,
        content: encoder(`${JSON.stringify(suivantes, null, 2)}\n`),
      }),
    });
    version = resultat.content.sha;
    donnees = suivantes;
    return donnees;
  }

  async function appliquer(modification, message) {
    for (let tentative = 1; ; tentative++) {
      try {
        return await envoyer(modification(donnees), message);
      } catch (erreur) {
        if (!(erreur instanceof VersionPerimee) || tentative === TENTATIVES) throw erreur;
        await lireDonnees();
      }
    }
  }

  function enchainer(operation) {
    const resultat = file.then(operation);
    file = resultat.catch(() => {});
    return resultat;
  }

  function ecrireEnsemble(entrees) {
    const cibles = entrees.map(({ collection, id }) => `${collection}/${id}`).join(', ');
    return enchainer(() => appliquer(actuelles => entrees.reduce(avecEntree, actuelles), `docs(suivi): save ${cibles}`));
  }

  return {
    lirePlan: async () => (await lireFichier(FICHIER_PLAN, 'main')).contenu,
    lireDonnees: () => enchainer(lireDonnees),
    ecrireEnsemble,
    ecrire: (collection, id, valeur) => ecrireEnsemble([{ collection, id, valeur }]),
    supprimer: (collection, id) => enchainer(() => appliquer(actuelles => {
      const { [id]: _, ...restantes } = actuelles[collection] ?? {};
      return { ...actuelles, [collection]: restantes };
    }, `docs(suivi): delete ${collection}/${id}`)),
  };
}
