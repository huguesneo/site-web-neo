export {};
/*
 * Paiement d'une commande quand NEO Hub tient les cartes et les codes (BOUTIQUE_CARTES=hub) :
 * juste avant de payer, après le paiement, commande payée par la carte seule, reprises et
 * deux confirmations en même temps. Réseau simulé.
 * Lancer : npx tsx scripts/test-boutique-paiement.ts
 */
import { compteur } from './outils/faux-navigateur';
import { CARTE, ecouterJournal, installerFausseBoutique, requete, V100, V360, VARIABLES } from './outils/fausse-boutique';

Object.assign(process.env, VARIABLES, { BOUTIQUE_CARTES: 'hub', HELCIM_WEBHOOK_VERIFIER_TOKEN: Buffer.from('cle-test').toString('base64') });
const b = installerFausseBoutique();
const journal = ecouterJournal();
const { check, finir } = compteur();
const memes = (a: unknown, x: unknown) => JSON.stringify(a) === JSON.stringify(x);
const N = 'ABCD-1234-EFGH-5678';
const carteMetas = [{ key: '_neo_gift_card_number', value: N }, { key: '_neo_gift_card_id', value: '77' }, { key: '_neo_gift_card_amount', value: '40.00' }];
const codeMeta = [{ key: '_neo_code_promo', value: 'rabais10' }];
const achat = (variation_id: number, quantity: number, metas: any[] = [{ key: '_pw_gift_cards_created', value: 'hub' }, { key: '_neo_carte_valeur_cents', value: variation_id === V360 ? '36000' : '10000' }]) => ({ product_id: CARTE, variation_id, quantity, total: '1.00', subtotal: '1.00', meta_data: metas });
const debit = () => b.meta(1, '_neo_gift_card_debited');
const cmd = () => b.commandes.get('1')!;
const metasLigne = (i = 0, cle = 'pw_gift_card_number') => cmd().line_items[i].meta_data.filter((m: any) => m.key === cle).map((m: any) => m.value);
const payees = () => b.appels.filter((a) => a.corps?.set_paid).length;

/** Un Hub qui se souvient : un seul débit par commande, les mêmes cartes à chaque appel. */
let debits: Record<number, number> = {};
let creees: Record<string, { numero: string; cents: number }> = {};
function vider() {
  b.vider(); debits = {}; creees = {};
  b.hub.confirmer = (c) => { const deja = c.commande in debits; if (!deja) debits[c.commande] = c.carte_cents ?? 0; return { deja, solde_cents: 0 }; };
  b.hub.cartes_achat = (c) => ({ cartes: c.cartes.map((v: any) => {
    const cle = `${c.commande}:${v.ligne}:${v.rang}`;
    creees[cle] ??= { numero: `CADO-0000-0000-000${Object.keys(creees).length + 1}`, cents: v.montant_cents };
    return { ligne: v.ligne, rang: v.rang, numero: creees[cle].numero };
  }) });
}

(async () => {
  const f = await import('../lib/payments/finalize');
  const payer = (order: any) => f.finalizePaidOrder({ orderId: 1, order, transactionId: 't1', providerLabel: 'Helcim', amountCents: 6000 });

  console.log('juste avant de payer');
  vider(); let o = b.poser({ meta_data: [...carteMetas, ...codeMeta] });
  let p: any = await f.prepareGiftCard(1, o, 10000);
  check('tenue : montant − carte', p.ok && p.amountCents === 6000 && memes(b.caisse, [{ op: 'tenir', commande: 1, carte: N, carte_cents: 4000 }]) && b.appels.length === 0, { p, c: b.caisse });
  vider(); o = b.poser({ meta_data: codeMeta });
  p = await f.prepareGiftCard(1, o, 10000);
  check('code seul : tenu aussi', p.ok && p.amountCents === 10000 && memes(b.caisse, [{ op: 'tenir', commande: 1 }]), b.caisse);
  vider(); o = b.poser({});
  p = await f.prepareGiftCard(1, o, 10000);
  check('ni carte ni code : le Hub n’est pas dérangé', p.ok && b.caisse.length === 0);
  vider(); o = b.poser({ meta_data: carteMetas }); b.hub.tenir = { ok: false, motif: 'solde_change', erreur: 'Le solde de ta carte a changé.' };
  p = await f.prepareGiftCard(1, o, 10000);
  check('refus : phrase du Hub, annulée, relâchée', p.ok === false && p.status === 402 && p.error === 'Le solde de ta carte a changé.' && cmd().status === 'cancelled' && memes(b.ops(), ['tenir', 'relacher']), { p, ops: b.ops() });
  check('note sans numéro complet', b.notes.length === 1 && b.notes[0].includes('5678') && !b.notes[0].includes('ABCD'), b.notes);
  vider(); o = b.poser({ meta_data: carteMetas }); b.hub.tenir = 'panne';
  p = await f.prepareGiftCard(1, o, 10000);
  check('panne : 502, commande intacte', p.ok === false && p.status === 502 && cmd().status === 'pending' && b.notes.length === 0, p);
  vider(); o = b.poser({ total: '40.00', meta_data: carteMetas });
  p = await f.prepareGiftCard(1, o, 4000);
  check('entièrement couverte : 400, comme avant', p.ok === false && p.status === 400 && b.caisse.length === 0);

  console.log('après le paiement');
  vider(); o = b.poser({ meta_data: [...carteMetas, ...codeMeta] });
  let r = await payer(o);
  check('débitée puis payée', !r.alreadyPaid && debit() === 'yes' && cmd().status === 'processing' && payees() === 1 && debits[1] === 4000, { d: debit(), debits });
  check('corps de confirmer', memes(b.caisse, [{ op: 'confirmer', commande: 1, carte: N, carte_cents: 4000, courriel: 'cliente@exemple.test' }]), b.caisse);
  check('aucun débit dans WordPress', b.debitsPw === 0);
  r = await payer(o);
  check('deuxième confirmation : rien de plus', r.alreadyPaid && b.caisse.length === 1 && payees() === 1 && b.notes.length === 1);
  vider(); await payer(b.poser({ meta_data: codeMeta }));
  check('code seul : utilisation confirmée', memes(b.caisse, [{ op: 'confirmer', commande: 1, courriel: 'cliente@exemple.test' }]) && cmd().status === 'processing' && debit() === 'yes', b.caisse);
  vider(); await payer(b.poser({ meta_data: carteMetas, coupon_lines: [{ code: 'vieux' }] }));
  check('commande d’avant la bascule : débitée dans le Hub avec ses métas', debits[1] === 4000 && b.debitsPw === 0);
  vider(); await payer(b.poser({}));
  check('ni carte ni code : aucune méta, aucun appel', b.caisse.length === 0 && debit() === undefined && cmd().status === 'processing');
  vider(); b.hub.confirmer = 'panne'; o = b.poser({ meta_data: carteMetas }); r = await payer(o);
  check('panne : payée quand même, A-REPRENDRE', !r.alreadyPaid && cmd().status === 'processing' && debit() === 'A-REPRENDRE', debit());
  b.hub.confirmer = {}; r = await payer(o);
  check('le webhook suivant reprend le débit', r.alreadyPaid && debit() === 'yes' && payees() === 1);
  const n = b.caisse.length; await payer(o);
  check('puis plus rien', b.caisse.length === n);
  vider(); b.hub.confirmer = { ok: false, motif: 'carte_introuvable', erreur: 'x' }; await payer(b.poser({ meta_data: carteMetas }));
  check('carte introuvable : à débiter à la main', debit() === 'ECHEC-A-DEBITER-MANUELLEMENT' && cmd().status === 'processing');
  vider(); b.hub.confirmer = { ok: false, motif: 'pas_en_service' }; await payer(b.poser({ meta_data: carteMetas }));
  check('caisse pas en service : A-REPRENDRE', debit() === 'A-REPRENDRE');

  console.log('cartes-cadeaux achetées');
  vider(); o = b.poser({ total: '360.00', line_items: [achat(V360, 1)] }); await payer(o);
  check('une carte : numéro écrit, puis « completed »', memes(metasLigne(), ['CADO-0000-0000-0001']) && cmd().status === 'completed', cmd().line_items);
  check('corps de cartes_achat', memes(b.caisse, [{ op: 'cartes_achat', commande: 1, courriel: 'cliente@exemple.test', nom: 'Hélène Côté', cartes: [{ ligne: o.line_items[0].id, rang: 1, montant_cents: 36000 }] }]), b.caisse);
  const ecrit = b.appels.findIndex((a) => a.corps?.line_items); const paye = b.appels.findIndex((a) => a.corps?.set_paid);
  check('le numéro est écrit AVANT le statut payé', ecrit >= 0 && ecrit < paye);
  check('la ligne n’est ni doublée ni changée de prix', cmd().line_items.length === 1 && cmd().line_items[0].total === '1.00' && b.appels[ecrit].corps.line_items.every((l: any) => memes(Object.keys(l), ['id', 'meta_data'])) && memes(Object.keys(b.appels[ecrit].corps), ['line_items']), b.appels[ecrit]);
  check('valeur lue sur la ligne : variantes jamais relues', !b.appels.some((a) => a.chemin.includes('/variations')));
  vider(); await payer(b.poser({ line_items: [achat(V360, 3), achat(V100, 1)] }));
  check('trois cartes sur une ligne : trois numéros, aucune méta de passage', memes([...metasLigne(0)].sort(), ['CADO-0000-0000-0001', 'CADO-0000-0000-0002', 'CADO-0000-0000-0003']) && metasLigne(1).length === 1 && !cmd().line_items[0].meta_data.some((m: any) => m.key.startsWith('_neo_carte_') && m.key !== '_neo_carte_valeur_cents') && cmd().status === 'completed', cmd().line_items);
  vider(); await payer(b.poser({ line_items: [achat(V360, 1), { product_id: 102, quantity: 1 }], meta_data: carteMetas }));
  check('commande mixte : carte créée tout de suite, statut « processing »', metasLigne().length === 1 && cmd().status === 'processing' && memes(b.ops(), ['confirmer', 'cartes_achat']), b.ops());
  vider(); await payer(b.poser({ line_items: [achat(V360, 1, [])] }));
  check('commande d’avant la bascule : valeur lue dans la variante, ligne marquée hub', Object.values(creees)[0]?.cents === 36000 && memes(metasLigne(0, '_pw_gift_cards_created'), ['hub']) && cmd().status === 'completed', creees);
  vider(); b.hub.cartes_achat = 'panne'; await payer(b.poser({ line_items: [achat(V360, 1, [])] }));
  check('commande d’avant la bascule et panne : ligne marquée et chiffrée, la reprise du Hub la trouvera', memes(metasLigne(0, '_pw_gift_cards_created'), ['hub']) && memes(metasLigne(0, '_neo_carte_valeur_cents'), ['36000']) && cmd().status === 'processing', cmd().line_items);
  vider(); await payer(b.poser({ line_items: [achat(V360, 1, [{ key: '_pw_gift_cards_created', value: 'yes' }])] }));
  check('déjà créée par WordPress : pas de deuxième carte', b.caisse.length === 0 && cmd().status === 'completed');
  vider(); await payer(b.poser({ line_items: [achat(V360, 1, [{ key: '_pw_gift_cards_created', value: 'hub' }, { key: 'pw_gift_card_number', value: 'X' }])] }));
  check('numéro déjà là : rien à créer', b.caisse.length === 0 && cmd().status === 'completed');
  vider(); b.hub.cartes_achat = 'panne'; o = b.poser({ line_items: [achat(V360, 1)] }); await payer(o);
  check('panne : « processing », jamais « completed », avec une note', cmd().status === 'processing' && b.notes.some((x) => x.includes('NEO Hub')) && metasLigne().length === 0, b.notes);
  b.hub.cartes_achat = (c) => ({ cartes: c.cartes.map((v: any) => ({ ...v, numero: 'CADO-R' })) }); await payer(o);
  check('le webhook suivant crée la carte, puis termine la commande', memes(metasLigne(), ['CADO-R']) && cmd().status === 'completed' && payees() === 1, cmd());
  vider(); b.bloquer = (_m, _c, x) => (x?.line_items ? 500 : undefined); await payer(b.poser({ line_items: [achat(V360, 1)] }));
  check('numéro impossible à écrire : « processing » avec une note', cmd().status === 'processing' && b.notes.some((x) => x.includes('NEO Hub')));
  vider(); await payer(b.poser({ line_items: [achat(999, 1, [])] }));
  check('valeur inconnue : « processing », aucune carte au hasard', cmd().status === 'processing' && b.caisse.length === 0);
  vider(); await payer(b.poser({ line_items: [achat(V360, 2, [{ key: '_pw_gift_cards_created', value: 'hub' }, { key: '_neo_carte_valeur_cents', value: '36000' }, { key: 'pw_gift_card_number', value: 'CADO-0000-0000-0001' }])] }));
  check('un numéro sur deux déjà là : le deuxième s’ajoute sans effacer le premier', memes([...metasLigne()].sort(), ['CADO-0000-0000-0001', 'CADO-0000-0000-0002']), cmd().line_items);
  for (const [status, dit] of [['refunded', 'remboursée'], ['cancelled', 'annulée']]) {
    vider(); await payer(b.poser({ status, date_paid: 'x', line_items: [achat(V360, 1)], meta_data: [...carteMetas, { key: '_neo_gift_card_debited', value: 'A-REPRENDRE' }] }));
    check(`commande payée puis ${dit} : aucune reprise`, b.caisse.length === 0 && cmd().status === status);
  }
  vider(); await payer(b.poser({ status: 'processing', date_paid: 'x', line_items: [achat(V360, 1, [])] }));
  check('payée avant la bascule, carte pas encore créée : laissée à WordPress', b.caisse.length === 0);

  console.log('confirm et webhook en même temps');
  vider(); o = b.poser({ line_items: [achat(V360, 2)], meta_data: carteMetas });
  await Promise.all([payer(o), payer(o), payer(o)]);
  check('un débit, deux cartes, terminée', Object.keys(debits).length === 1 && Object.keys(creees).length === 2 && new Set(metasLigne()).size === 2 && metasLigne().length === 2 && cmd().status === 'completed', { l: cmd().line_items[0].meta_data, creees });
  vider(); o = b.poser({ line_items: [achat(V360, 1)] });
  let tour = 0; let finPremier: Promise<unknown> | undefined;
  b.pendant = async (op) => { if (op === 'cartes_achat' && ++tour === 1) { finPremier = payer(o); await finPremier; b.hub.cartes_achat = 'panne'; } };
  await payer(o);
  check('l’autre appel a déjà terminé la commande : on ne la recule pas', cmd().status === 'completed' && memes(metasLigne(), ['CADO-0000-0000-0001']) && payees() === 1, { s: cmd().status, p: payees() });

  console.log('commande payée par la carte seule');
  const gratuit = await import('../app/api/checkout/complete-free-order/route');
  const finirGratuit = async () => { const x = await gratuit.POST(requete({ orderId: 1 })); return { s: x.status, j: await x.json() }; };
  vider(); b.poser({ total: '40.00', meta_data: carteMetas, line_items: [achat(V360, 1)] });
  let g = await finirGratuit();
  check('débit strict, carte créée, payée', g.s === 200 && memes(g.j, { approved: true, giftCardApplied: 40 }) && b.caisse[0].strict === true && debits[1] === 4000 && debit() === 'yes' && metasLigne().length === 1 && cmd().status === 'completed' && cmd().transaction_id === 'carte-cadeau-5678', { g, c: b.caisse });
  g = await finirGratuit();
  check('refait : déjà payée, comme avant', g.s === 400 && payees() === 1 && b.ops().filter((x) => x === 'confirmer').length === 1);
  vider(); b.poser({ total: '40.00', meta_data: carteMetas, line_items: [achat(V360, 1)] });
  let passe = 0;
  b.pendant = async (op) => { if (op === 'cartes_achat' && ++passe === 1) { await finirGratuit(); b.hub.cartes_achat = 'panne'; } };
  g = await finirGratuit();
  check('double clic : la commande terminée par l’autre appel n’est pas reculée', g.s === 200 && cmd().status === 'completed' && payees() === 1, { s: cmd().status, p: payees() });
  vider(); b.poser({ total: '40.00', meta_data: carteMetas }); b.hub.confirmer = { ok: false, motif: 'solde_change', erreur: 'Le solde de ta carte a changé.' };
  g = await finirGratuit();
  check('solde changé : 402, annulée et relâchée', g.s === 402 && g.j.error === 'Le solde de ta carte a changé.' && cmd().status === 'cancelled' && b.ops().at(-1) === 'relacher' && b.notes.length === 1 && !b.notes[0].includes('ABCD'), g);
  vider(); b.poser({ total: '40.00', meta_data: carteMetas }); let essais = 0; b.hub.confirmer = () => (++essais === 1 ? 'panne' : { deja: true });
  g = await finirGratuit();
  check('réponse perdue une fois : redemandée, un seul débit', g.s === 200 && essais === 2 && cmd().status === 'processing', g);
  vider(); b.poser({ total: '40.00', meta_data: carteMetas }); b.hub.confirmer = 'panne';
  g = await finirGratuit();
  check('panne : 502, pas payée, une note', g.s === 502 && cmd().status === 'pending' && b.notes.length === 1, g);
  vider(); b.poser({ total: '50.00', meta_data: carteMetas });
  check('pas entièrement couverte : 400, aucun débit', (await finirGratuit()).s === 400 && b.caisse.length === 0);

  console.log('routes Helcim');
  const h = await import('../lib/helcim/server');
  h.setHelcimForTests({ initialize: async () => ({ checkoutToken: 'chk_1', secretToken: 'S' }), getCardTransaction: async () => ({ transactionId: '777', status: 'APPROVED', type: 'purchase', amount: '60.00', currency: 'CAD', invoiceNumber: 'NEO-1' }) as any });
  const init = await import('../app/api/hcm/initialize/route');
  const abandon = await import('../app/api/hcm/abandon/route');
  const confirm = await import('../app/api/hcm/confirm/route');
  const hook = await import('../app/api/hcm/webhook/route');
  vider(); b.poser({ meta_data: carteMetas });
  let x: Response = await init.POST(requete({ orderId: 1 }));
  check('ouverture : tenue, 60 $ à payer', x.status === 200 && (await x.json()).amountCents === 6000 && memes(b.ops(), ['tenir']));
  x = await abandon.POST(requete({ orderId: 1, checkoutToken: 'chk_1' }));
  check('fenêtre fermée : annulée et relâchée', cmd().status === 'cancelled' && memes(b.ops(), ['tenir', 'relacher']));
  const { createHmac } = await import('node:crypto');
  const sonner = () => {
    const corps = JSON.stringify({ id: '777', type: 'cardTransaction' });
    const sig = createHmac('sha256', Buffer.from(process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN!, 'base64')).update(`m.1.${corps}`).digest('base64');
    return hook.POST(new Request('https://site.test', { method: 'POST', body: corps, headers: { 'webhook-id': 'm', 'webhook-timestamp': '1', 'webhook-signature': `v1,${sig}` } }) as any);
  };
  const enRetard = () => { vider(); b.poser({ status: 'processing', date_paid: 'x', meta_data: [...carteMetas, { key: '_neo_gift_card_debited', value: 'A-REPRENDRE' }] }); };
  enRetard(); x = await sonner();
  check('webhook sur une commande payée : reprend le débit', x.status === 200 && debit() === 'yes' && debits[1] === 4000 && payees() === 0);
  enRetard(); x = await confirm.POST(requete({ orderId: 1, rawDataResponse: { data: {}, hash: 'x' } }));
  check('confirm sur une commande payée : reprend aussi', x.status === 200 && debit() === 'yes');

  const dit = journal.lignes.join('\n');
  check('journal : aucun numéro complet, ni courriel, ni clé', !/ABCD|CADO|@|cle-du-site/.test(dit), dit);
  finir();
})();
