export {};
/*
 * La fenêtre HelcimPay.js partagée (lib/helcim/fenetre.ts) : une seule issue,
 * dans n'importe quel ordre d'événements, et jamais « réessaie » quand le
 * paiement a pu passer.
 * Lancer : npx tsx scripts/test-helcim-fenetre.ts
 */
import { compteur, installerFauxNavigateur, souffler } from './outils/faux-navigateur';

const { check, finir } = compteur();
const nav = installerFauxNavigateur();

const NE_REPAIE_PAS = 'Ton paiement a été reçu mais n’a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca.';
const BRUT = { data: { transactionId: '1' }, hash: 'h' };
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const { ouvrirFenetreHelcim } = await import('../lib/helcim/fenetre');
  type Args = Parameters<typeof ouvrirFenetreHelcim>[0];

  function ouvrir(o: Partial<Args> = {}) {
    nav.etat.ouvertures = [];
    const j = { confirmes: [] as unknown[], abandons: 0, attentes: 0, fermetures: 0, issues: [] as any[] };
    const p = ouvrirFenetreHelcim({
      checkoutToken: 'chk',
      onConfirmation: () => { j.attentes++; },
      onFermeture: () => { j.fermetures++; },
      ...o,
      confirmer: (r) => { j.confirmes.push(r); return (o.confirmer ?? (async () => ({ ok: true })))(r); },
      abandonner: () => { j.abandons++; return (o.abandonner ?? (async () => ({ paye: false })))(); },
    }).then((r) => { j.issues.push(r); return r; });
    return { j, p };
  }
  /** Ouvre, joue les événements dans l'ordre, rend l'issue. */
  async function jouer(evenements: [string, unknown?][], o: Partial<Args> = {}) {
    const { j, p } = ouvrir(o);
    await souffler();
    for (const [s, m] of evenements) nav.envoyer('chk', s, m);
    const issue: any = await p;
    await souffler();
    return { ...j, issue };
  }

  console.log('chargement');
  nav.etat.script = 'echec';
  let r = await jouer([]);
  check('module injoignable : rien n’est débité, on peut réessayer', r.issue.etat === 'annule' && r.abandons === 0 && r.confirmes.length === 0, r.issue);
  check('le processeur n’est jamais nommé', !/helcim|stripe/i.test(r.issue.message), r.issue);
  nav.etat.script = 'vide';
  r = await jouer([]);
  check('module chargé mais absent : pareil', r.issue.etat === 'annule', r.issue);
  nav.etat.script = 'charge';
  r = await jouer([['SUCCESS', BRUT]]);
  await jouer([['SUCCESS', BRUT]]);
  check('module chargé une seule fois', nav.etat.scriptsAjoutes.length === 3, nav.etat.scriptsAjoutes);

  console.log('SUCCESS');
  check('confirmé : approuvé', memes(r.issue, { etat: 'approuve' }) && memes(r.confirmes, [BRUT]) && r.attentes === 1, r);
  check('fenêtre retirée, plus d’écouteur', !nav.etat.iframe && nav.ecouteurs() === 0);
  r = await jouer([['SUCCESS', JSON.stringify({ data: BRUT })]]);
  check('message en texte JSON', memes(r.confirmes, [BRUT]), r.confirmes);
  r = await jouer([['SUCCESS', BRUT]], { confirmer: async () => ({ ok: false }) });
  check('confirmation échouée : ne repaie pas', memes(r.issue, { etat: 'erreur', message: NE_REPAIE_PAS }), r.issue);
  r = await jouer([['SUCCESS', BRUT]], { confirmer: async () => ({ ok: false, message: 'Texte du serveur.' }) });
  check('confirmation échouée : texte du serveur tel quel', memes(r.issue, { etat: 'erreur', message: 'Texte du serveur.' }), r.issue);
  r = await jouer([['SUCCESS', BRUT]], { confirmer: async () => { throw new TypeError('Failed to fetch'); } });
  check('réseau coupé après SUCCESS : ne repaie pas', memes(r.issue, { etat: 'erreur', message: NE_REPAIE_PAS }), r.issue);
  r = await jouer([['SUCCESS', BRUT]], { confirmer: async () => ({ ok: false, refuse: true, message: 'Carte refusée.' }) });
  check('carte refusée à la confirmation : on peut réessayer', memes(r.issue, { etat: 'refuse', message: 'Carte refusée.' }), r.issue);
  r = await jouer([['SUCCESS', 'illisible']]);
  check('réponse illisible : ne repaie pas', memes(r.issue, { etat: 'erreur', message: NE_REPAIE_PAS }) && r.confirmes.length === 0, r);

  console.log('HIDE');
  r = await jouer([['ABORTED'], ['HIDE']]);
  check('refusée puis fermée : refus', r.issue.etat === 'refuse' && r.abandons === 1 && r.fermetures === 1 && r.attentes === 0, r);
  r = await jouer([['HIDE']]);
  check('fermée : annulé', r.issue.etat === 'annule' && r.abandons === 1, r);
  r = await jouer([['HIDE']], { abandonner: async () => ({ paye: true }) });
  check('fermée mais payée : approuvé', memes(r.issue, { etat: 'approuve' }), r.issue);
  r = await jouer([['ABORTED'], ['HIDE']], { abandonner: async () => ({ paye: true }) });
  check('refusée, puis payée, puis fermée : approuvé', memes(r.issue, { etat: 'approuve' }), r.issue);
  r = await jouer([['HIDE']], { abandonner: async () => ({ paye: null, message: 'Ne repaie pas.' }) });
  check('issue inconnue : jamais « annulé », texte du serveur', memes(r.issue, { etat: 'erreur', message: 'Ne repaie pas.' }), r.issue);
  r = await jouer([['ABORTED'], ['HIDE']], { abandonner: async () => { throw new TypeError('Failed to fetch'); } });
  check('réseau coupé à la fermeture : inconnu, ne repaie pas', r.issue.etat === 'erreur' && /ne repaie pas/i.test(r.issue.message) && !/réessa|a été reçu/i.test(r.issue.message), r.issue);

  console.log('une seule issue, dans tous les ordres');
  const E = { SUCCESS: ['SUCCESS', BRUT], ABORTED: ['ABORTED'], HIDE: ['HIDE'] } as Record<string, [string, unknown?]>;
  const ordres = [['SUCCESS', 'ABORTED', 'HIDE'], ['SUCCESS', 'HIDE', 'ABORTED'], ['ABORTED', 'SUCCESS', 'HIDE'], ['ABORTED', 'HIDE', 'SUCCESS'], ['HIDE', 'SUCCESS', 'ABORTED'], ['HIDE', 'ABORTED', 'SUCCESS'], ['SUCCESS', 'SUCCESS', 'HIDE'], ['HIDE', 'HIDE', 'SUCCESS']];
  for (const o of ordres) {
    r = await jouer(o.map((n) => E[n]));
    check(`${o.join(', ')} : approuvé, une confirmation`, memes(r.issues, [{ etat: 'approuve' }]) && r.confirmes.length === 1 && nav.ecouteurs() === 0, r);
  }
  r = await jouer([['SUCCESS', BRUT], ['HIDE']], { confirmer: async () => ({ ok: false }) });
  check('SUCCESS non confirmé puis HIDE : pas une annulation, aucun abandon', r.issue.etat === 'erreur' && r.abandons === 0, r);
  r = await jouer([['HIDE'], ['HIDE']]);
  check('deux HIDE : un abandon', r.abandons === 1 && r.issues.length === 1, r);
  {
    // La réponse arrive pendant qu'on demande au serveur si la fenêtre fermée a été payée.
    let repondre: (v: { paye: boolean }) => void = () => {};
    const { j, p } = ouvrir({ abandonner: () => new Promise((ok) => { repondre = ok; }), confirmer: async () => { repondre({ paye: false }); await souffler(); return { ok: true }; } });
    await souffler();
    nav.envoyer('chk', 'HIDE'); await souffler(); nav.envoyer('chk', 'SUCCESS', BRUT);
    check('SUCCESS pendant l’abandon : la confirmation décide', memes(await p, { etat: 'approuve' }) && j.issues.length === 1, j);
  }

  console.log('messages étrangers');
  {
    const { j, p } = ouvrir();
    await souffler();
    nav.envoyer('autre', 'SUCCESS', BRUT); nav.envoyer('autre', 'HIDE');
    nav.envoyer('chk', 'SUCCESS', BRUT, 'https://autre.example'); nav.envoyer('chk', 'HIDE', undefined, 'https://secure.helcim.app.autre.example');
    await souffler();
    check('autre session et autre origine ignorées', j.issues.length === 0 && j.confirmes.length === 0 && j.abandons === 0 && nav.etat.iframe, j);
    nav.envoyer('chk', 'PING'); await souffler();
    check('statut inconnu ignoré', j.issues.length === 0 && nav.etat.iframe, j);
    nav.envoyer('chk', 'SUCCESS', BRUT);
    check('la bonne session répond encore', memes(await p, { etat: 'approuve' }), j);
  }

  finir();
})();
