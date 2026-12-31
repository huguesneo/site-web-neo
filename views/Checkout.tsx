'use client';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Loader2, CheckCircle, AlertCircle, Lock, Package, Tag, Gift, Store, MapPin } from 'lucide-react';
import { useCart, cartLineId, itemUnitPrice, itemImage } from '../contexts/CartContext';
import { supabase } from '../services/supabaseClient';
import Section from '../components/Section';
import { isDigitalProduct } from '../constants';
import { CLINIC_ADDRESS, CLINIC_HOURS_LABEL, PICKUP_SHIPPING_TITLE, pickupReadyMessage } from '../lib/pickup';
import { altProduit } from '../lib/marques';
import { finirCommandeGratuite, memeEssai, type EnAttente } from '../lib/boutique/gratuite';
import { montantsDuDevis, type Devis } from '../lib/boutique/devis';
import StripeCardForm, { type StripeCardFormHandle } from '../components/checkout/StripeCardForm';
import { payWithHelcim } from '../components/checkout/HelcimCheckout';

// ─── Moneris Hosted Tokenization (iframe sécurisée) ─────────────────────────────
const HT_IS_PROD = process.env.NEXT_PUBLIC_MONERIS_ENV === 'prod';
const HT_HOST = HT_IS_PROD ? 'https://www3.moneris.com' : 'https://esqa.moneris.com';
const HT_ORIGIN = `${HT_HOST}/HPPtoken/index.php`;
const HT_PROFILE_ID = process.env.NEXT_PUBLIC_MONERIS_HT_PROFILE_ID || '';

// URL de l'iframe Hosted Tokenization : labels FR, champs stylés, responsive.
// Doc Moneris : pan_label/exp_label/cvd_label (texte), css_* (style), enable_*_formatting.
const HT_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const HT_INPUT_CSS =
  `box-sizing:border-box;width:100%;margin:0 0 4px;padding:13px 14px;` +
  `font-size:16px;font-family:${HT_FONT};color:#111827;background:#fff;` +
  `border:1px solid #d1d5db;border-radius:12px;outline:none;`;
const HT_LABEL_CSS =
  `display:block;margin:14px 0 6px;font-size:13px;font-weight:600;` +
  `color:#374151;font-family:${HT_FONT};`;

const HT_IFRAME_SRC = (() => {
  const p = new URLSearchParams({
    id: HT_PROFILE_ID,
    pmmsg: 'true',
    enable_exp: '1',
    enable_cvd: '1',
    enable_cc_formatting: '1',
    enable_exp_formatting: '1',
    display_labels: '1',
    pan_label: 'Numéro de carte',
    exp_label: 'Expiration (MM/AA)',
    cvd_label: 'Code de sécurité (CVD)',
    css_body: `margin:0;padding:0;background:transparent;font-family:${HT_FONT};`,
    css_input_label: HT_LABEL_CSS,
    css_textbox: HT_INPUT_CSS,
    css_textbox_pan: HT_INPUT_CSS,
    css_textbox_exp: HT_INPUT_CSS,
    css_textbox_cvd: HT_INPUT_CSS,
  });
  return `${HT_HOST}/HPPtoken/index.php?${p.toString()}`;
})();

interface FormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  notes: string;
}

// Label affiché → code ISO requis par WooCommerce
const PROVINCES: { label: string; code: string }[] = [
  { label: 'Alberta',                    code: 'AB' },
  { label: 'Colombie-Britannique',       code: 'BC' },
  { label: 'Manitoba',                   code: 'MB' },
  { label: 'Nouveau-Brunswick',          code: 'NB' },
  { label: 'Terre-Neuve-et-Labrador',    code: 'NL' },
  { label: 'Nouvelle-Écosse',            code: 'NS' },
  { label: 'Ontario',                    code: 'ON' },
  { label: 'Île-du-Prince-Édouard',      code: 'PE' },
  { label: 'Québec',                     code: 'QC' },
  { label: 'Saskatchewan',              code: 'SK' },
];

const Checkout: React.FC = () => {
  const { items, subtotal, isClient, clientDiscount, giftCardDiscount, promoDiscount, shipping, coupon, couponNotice, applyCoupon, removeCoupon, clearCart, hydrated } = useCart();
  const router = useRouter();

  const [couponInput, setCouponInput] = useState('');
  const [couponStatus, setCouponStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [couponError, setCouponError] = useState('');

  // ── Carte-cadeau (paiement) ──────────────────────────────────────────────────
  // Le solde est validé côté serveur (/api/gift-card/validate — les clés restent
  // sur le serveur). Le montant est appliqué APRÈS taxes et livraison, comme de
  // l'argent comptant, et la carte n'est débitée qu'après paiement approuvé.
  const [giftCard, setGiftCard] = useState<{ number: string; balance: number } | null>(null);
  const [giftInput, setGiftInput] = useState('');
  const [giftStatus, setGiftStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [giftError, setGiftError] = useState('');
  // Le client estimait 0 $ à payer mais le serveur exige un montant → on ré-affiche
  // le formulaire de carte bancaire.
  const [forceCardForm, setForceCardForm] = useState(false);

  async function handleApplyGiftCard() {
    if (!giftInput.trim()) return;
    setGiftStatus('loading');
    setGiftError('');
    try {
      const res = await fetch('/api/gift-card/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: giftInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Carte-cadeau invalide.');
      setGiftCard({ number: data.number, balance: Number(data.balance) || 0 });
      setGiftStatus('idle');
      setGiftInput('');
    } catch (e: unknown) {
      setGiftError(e instanceof Error ? e.message : 'Carte-cadeau invalide.');
      setGiftStatus('error');
    }
  }

  function removeGiftCard() {
    setGiftCard(null);
    setGiftError('');
    setGiftStatus('idle');
    setForceCardForm(false);
  }

  async function handleApplyCoupon() {
    if (!couponInput.trim()) return;
    setCouponStatus('loading');
    setCouponError('');
    try {
      await applyCoupon(couponInput);
      setCouponStatus('idle');
      setCouponInput('');
    } catch (e: unknown) {
      setCouponError(e instanceof Error ? e.message : 'Code invalide.');
      setCouponStatus('error');
    }
  }

  const [form, setForm] = useState<FormData>({
    firstName: '', lastName: '', email: '', phone: '',
    address: '', city: '', province: 'QC', postalCode: '', notes: '',
  });
  // ── Cueillette en clinique ───────────────────────────────────────────────────
  // Retire les frais de livraison (le serveur fait de même — /api/checkout/create-order).
  // Proposée seulement s'il y a au moins un produit physique à remettre.
  const [pickup, setPickup] = useState(false);
  const hasPhysical = items.some((i) => !isDigitalProduct(i.product));
  const isPickup = pickup && hasPhysical;
  const shippingFee = isPickup ? 0 : shipping;

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  // Helcim a approuvé, le serveur enregistre la commande (≈ 4 s) : écran d'attente.
  const [confirming, setConfirming] = useState(false);
  // Le message d'erreur est sous le bloc paiement, loin du bouton : on le ramène à l'écran.
  const errorRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (status === 'error' && errorMsg) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [status, errorMsg]);
  // La confirmation remplace le formulaire : sans ça, le client reste au bas de la page.
  useEffect(() => {
    if (status === 'success') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [status]);
  const [orderInfo, setOrderInfo] = useState<{ orderId: number; total: number; giftApplied?: number; pickup?: boolean } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  // Fournisseur de paiement actif (interrupteur serveur PAYMENT_PROVIDER). null = en chargement.
  const [provider, setProvider] = useState<'moneris' | 'stripe' | 'helcim' | null>(null);
  const stripeRef = useRef<StripeCardFormHandle | null>(null);
  // Vrai prix calculé par NEO Hub (taxes de la province, livraison, rabais). null : on garde l'estimation.
  const [avecDevis, setAvecDevis] = useState(false);
  const [devis, setDevis] = useState<Devis | null>(null);
  const [devisErreur, setDevisErreur] = useState('');
  // Le panier dont la réponse est arrivée : le bouton attend le vrai prix avant de laisser payer.
  const [devisRecu, setDevisRecu] = useState('');
  useEffect(() => {
    let mounted = true;
    fetch('/api/checkout/provider', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (mounted) setAvecDevis(d?.devis === true); if (mounted) setProvider(d?.provider === 'stripe' || d?.provider === 'helcim' ? d.provider : 'moneris'); })
      .catch(() => { if (mounted) setProvider('moneris'); });
    return () => { mounted = false; };
  }, []);
  const providerName = provider === 'stripe' ? 'Stripe' : provider === 'helcim' ? 'Helcim' : 'Moneris';
  // Contexte de la commande en cours, lu par le gestionnaire de message de l'iframe
  const pendingRef = useRef<{
    orderId: number;
    total: number;
    giftApplied?: number;
    pickup?: boolean;
    customer: { firstName: string; lastName: string; email: string; phone: string };
  } | null>(null);
  const finalizedRef = useRef(false);
  // Commande payée par carte-cadeau restée sans réponse : on la redemande au prochain clic.
  const enAttenteRef = useRef<EnAttente | null>(null);

  // Estimation affichée avant soumission. Le montant RÉEL facturé est celui que
  // WooCommerce recalcule côté serveur (prix réels + taxes + rabais).
  // Une carte-cadeau achetée avec une autre carte-cadeau n'a pas le rabais client (même règle côté serveur).
  const rabaisCarte = giftCard ? 0 : giftCardDiscount;
  const totalDiscount = clientDiscount + rabaisCarte + (coupon?.discountValue ?? 0) + promoDiscount;
  const netGoods = subtotal - totalDiscount;
  // Seuls les produits physiques sont taxables (carte-cadeau et suivis exclus).
  const digitalSubtotal = items
    .filter((i) => isDigitalProduct(i.product))
    .reduce((s, i) => s + itemUnitPrice(i) * i.quantity, 0);
  const taxableBase = Math.max(0, netGoods - digitalSubtotal) + shippingFee;
  const taxesEstimees = taxableBase * 0.14975;
  // Ce que la page affiche : le devis de NEO Hub s'il est là, sinon l'estimation.
  const vu = devis ? montantsDuDevis(devis) : {
    sousTotal: subtotal, rabaisCode: coupon?.discountValue ?? 0, rabaisClient: clientDiscount, rabaisCarte,
    promo: promoDiscount, livraison: shippingFee, taxes: [{ nom: 'TPS + TVQ', montant: taxesEstimees }], total: netGoods + shippingFee + taxesEstimees,
  };
  const { total } = vu;
  // Carte-cadeau : appliquée en dernier, sur le total taxes+livraison incluses
  // (comme de l'argent comptant). Le montant RÉEL est recalculé côté serveur.
  const giftApplied = giftCard ? (devis ? devis.carte_cents / 100 : Math.min(giftCard.balance, Math.round(total * 100) / 100)) : 0;
  const totalToPay = Math.max(0, total - giftApplied);
  const cardFormNeeded = !giftCard || totalToPay > 0.005 || forceCardForm;

  const panierEnvoye = {
    items: items.map((i) => ({
      product_id: parseInt(i.product.id),
      ...(i.variation ? { variation_id: i.variation.id } : {}),
      quantity: i.quantity,
    })),
    couponCode: coupon?.code ?? null,
    giftCardNumber: giftCard?.number ?? null,
    pickup: isPickup,
  };
  // Redemandé à chaque changement qui touche le prix, une fois la frappe finie.
  const cleDevis = JSON.stringify({ ...panierEnvoye, billing: { email: form.email.trim(), state: form.province } });
  const cleDevisRef = useRef(cleDevis);
  cleDevisRef.current = cleDevis;
  const attendPrix = avecDevis && devisRecu !== cleDevis;
  useEffect(() => {
    if (!avecDevis || !hydrated || items.length === 0 || status === 'success') return;
    let courant = true;
    const attente = setTimeout(async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const r = await fetch('/api/checkout/devis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...JSON.parse(cleDevis), accessToken: data.session?.access_token ?? null }),
      }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!courant) return;
      setDevis(r?.devis ?? null);
      setDevisErreur(r?.erreur ?? '');
      setDevisRecu(cleDevis);
    }, 500);
    return () => { courant = false; clearTimeout(attente); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avecDevis, hydrated, cleDevis, isClient]);

  useEffect(() => {
    if (hydrated && items.length === 0 && status === 'idle') {
      router.push('/boutique');
    }
  }, [hydrated, items.length, status, router]);

  // Pré-remplit les coordonnées avec celles du compte connecté (sans écraser une
  // saisie en cours) : courriel (depuis Supabase Auth) puis prénom, nom et
  // téléphone (depuis la fiche `clients`, associée par courriel — même donnée
  // que l'application de suivi). Garantit aussi que la commande sera reliée à
  // l'espace client, où le client retrouve l'historique de ses commandes.
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      const accountEmail = data.session?.user?.email;
      if (!mounted || !accountEmail) return;

      // 1) Courriel du compte tout de suite.
      setForm((prev) => (prev.email.trim() ? prev : { ...prev, email: accountEmail }));

      // 2) Prénom / nom / téléphone depuis la fiche client (si elle existe ;
      //    une personne sans dossier clinique n'aura pas de ligne ici).
      const { data: client } = await supabase
        .from('clients')
        .select('first_name, last_name, phone')
        .eq('email', accountEmail)
        .maybeSingle();
      if (!mounted || !client) return;

      setForm((prev) => ({
        ...prev,
        firstName: prev.firstName.trim() ? prev.firstName : (client.first_name ?? '').trim(),
        lastName: prev.lastName.trim() ? prev.lastName : (client.last_name ?? '').trim(),
        phone: prev.phone.trim() ? prev.phone : (client.phone ?? '').trim(),
      }));
    });

    return () => {
      mounted = false;
    };
  }, []);

  // ─── Écoute la réponse de l'iframe Hosted Tokenization ──────────────────────
  // (placé ici, avant tout return anticipé, pour respecter l'ordre des hooks)
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (!e.origin.includes('moneris.com')) return;
      let resp: { responseCode?: string[] | string; dataKey?: string; errorMessage?: string };
      try {
        resp = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch { return; }
      if (!resp || (resp.dataKey === undefined && resp.responseCode === undefined)) return;

      const codes = Array.isArray(resp.responseCode) ? resp.responseCode : [resp.responseCode];
      const success = !!resp.dataKey && codes.every((c) => Number(c) < 50);

      if (success && resp.dataKey) {
        payWithToken(resp.dataKey);
      } else {
        finalizedRef.current = false;
        setErrorMsg(resp.errorMessage || 'Carte invalide. Vérifie le numéro, la date et le code de sécurité.');
        setStatus('error');
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (hydrated && items.length === 0 && status === 'idle') {
    return null;
  }

  // ─── Écran de confirmation après paiement approuvé ───────────────────────────
  if (status === 'success' && orderInfo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center px-4">
        <div className="text-center max-w-md w-full animate-fade-in">
          <div className="w-20 h-20 bg-green-500/15 border border-green-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle size={38} className="text-green-400" />
          </div>

          <h1 className="text-2xl font-bold text-white mb-1">Paiement réussi !</h1>
          <p className="text-gray-400 text-sm mb-1">Commande #{orderInfo.orderId}</p>
          <p className={`text-neo text-2xl font-extrabold tracking-tight ${(orderInfo.giftApplied ?? 0) > 0 ? 'mb-1' : 'mb-6'}`}>
            {orderInfo.total.toFixed(2)} $
          </p>
          {(orderInfo.giftApplied ?? 0) > 0 && (
            <p className="text-gray-400 text-xs mb-6 flex items-center justify-center gap-1.5">
              <Gift size={13} className="text-neo" /> Carte-cadeau utilisée : −{(orderInfo.giftApplied ?? 0).toFixed(2)} $
            </p>
          )}
          {orderInfo.pickup ? (
            <div className="bg-white/5 border border-neo/30 rounded-2xl p-5 mb-8 text-left">
              <p className="text-white font-semibold text-sm flex items-center gap-2 mb-2">
                <Store size={16} className="text-neo" /> {PICKUP_SHIPPING_TITLE}
              </p>
              <p className="text-gray-300 text-sm mb-3">{pickupReadyMessage()}</p>
              <p className="text-gray-400 text-xs flex items-start gap-1.5">
                <MapPin size={13} className="text-neo shrink-0 mt-0.5" /> {CLINIC_ADDRESS}
              </p>
              <p className="text-gray-500 text-xs mt-1 pl-5">{CLINIC_HOURS_LABEL}</p>
            </div>
          ) : (
            <p className="text-gray-400 text-sm mb-8">
              Merci pour ta commande ! Un courriel de confirmation te sera envoyé. Expédition sous 24/48h.
            </p>
          )}

          <button
            onClick={() => router.push('/boutique')}
            className="inline-flex items-center gap-2 bg-neo hover:bg-neo-600 text-white font-bold px-8 py-3.5 rounded-xl transition-colors shadow-lg shadow-neo/25 mb-6"
          >
            Retour à la boutique
          </button>

          <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-neo" /> Chiffrement SSL
            </span>
            <span className="flex items-center gap-1.5">
              <Lock size={12} className="text-neo" /> {providerName} sécurisé
            </span>
            {!orderInfo.pickup && (
              <span className="flex items-center gap-1.5">
                <Package size={12} className="text-neo" /> Expédition 24/48h
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  // ─── Étape 3 : encaisser avec le token reçu de l'iframe ─────────────────────
  async function payWithToken(temporaryToken: string) {
    const ctx = pendingRef.current;
    if (!ctx || finalizedRef.current) return;
    finalizedRef.current = true;
    try {
      // Aucun montant envoyé : le serveur relit le total réel depuis WooCommerce.
      const payRes = await fetch('/api/moneris/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temporaryToken,
          orderId: ctx.orderId,
          customer: ctx.customer,
        }),
      });
      const pay = await payRes.json();
      if (!payRes.ok || !pay.approved) {
        throw new Error(pay.error || 'Le paiement a été refusé.');
      }
      // La commande est marquée payée côté serveur après encaissement.

      clearCart();
      setOrderInfo({ orderId: ctx.orderId, total: ctx.total, giftApplied: ctx.giftApplied, pickup: ctx.pickup });
      setStatus('success');
    } catch (e: unknown) {
      finalizedRef.current = false;
      setErrorMsg(e instanceof Error ? e.message : 'Erreur lors du paiement.');
      setStatus('error');
    }
  }


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Le Profile ID Moneris n'est requis que si un paiement bancaire est nécessaire
    // (une commande entièrement couverte par une carte-cadeau s'en passe).
    if (provider !== 'stripe' && provider !== 'helcim' && !HT_PROFILE_ID && cardFormNeeded) {
      setErrorMsg('Configuration de paiement incomplète (Profile ID Moneris manquant).');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setErrorMsg('');
    finalizedRef.current = false;

    // Stripe : on valide la carte AVANT de créer la commande (carte incomplète = aucune commande).
    if (provider === 'stripe' && cardFormNeeded) {
      const cardError = await stripeRef.current?.validate();
      if (cardError) {
        setErrorMsg(cardError);
        setStatus('error');
        return;
      }
    }

    const billing = {
      first_name: form.firstName,
      last_name:  form.lastName,
      email:      form.email,
      phone:      form.phone,
      address_1:  form.address,
      city:       form.city,
      state:      form.province,   // code ISO 2 lettres (QC, ON…)
      postcode:   form.postalCode,
      country:    'CA',            // code ISO pays
    };
    const shipping = {
      first_name: form.firstName,
      last_name:  form.lastName,
      address_1:  form.address,
      city:       form.city,
      state:      form.province,
      postcode:   form.postalCode,
      country:    'CA',
    };

    try {
      // Jeton de session : preuve qu'il s'agit d'un client connecté (→ rabais -13 %).
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token ?? null;

      // 1) Créer la commande CÔTÉ SERVEUR. Le serveur vérifie la session,
      //    applique les rabais et laisse WooCommerce calculer le vrai total.
      const demande = { ...panierEnvoye, billing, shipping, customer_note: form.notes };
      const cle = JSON.stringify(demande);
      const finirGratuite = async (id: number, applique: number, preuve?: string) => {
        const fin = await finirCommandeGratuite(id, fetch, preuve);
        enAttenteRef.current = fin.etat === 'incertaine' ? { orderId: id, giftApplied: applique, cle, preuve } : null;
        if (fin.etat !== 'payee') throw new Error(fin.erreur);
        clearCart();
        setOrderInfo({ orderId: id, total: 0, giftApplied: applique, pickup: isPickup });
        setStatus('success');
      };
      // Le dernier essai est resté sans réponse : la carte-cadeau l'a peut-être déjà payé.
      const attente = memeEssai(enAttenteRef.current, cle);
      if (attente) return await finirGratuite(attente.orderId, attente.giftApplied, attente.preuve);

      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Le total montré : NEO Hub refuse de créer la commande si le vrai est différent.
        body: JSON.stringify({ ...demande, accessToken, totalVuCents: Math.round(total * 100) }),
      });

      const order = await res.json();
      if (!res.ok) {
        // Total différent : on montre le vrai, et la cliente confirme de nouveau.
        if (order.devis && cleDevisRef.current === cleDevis) setDevis(order.devis);
        throw new Error(order.error || `Erreur ${res.status}`);
      }

      const orderId: number = order.id ?? order.orderId;
      const authoritativeTotal: number = Number.isFinite(order.total) ? order.total : total;
      const serverGiftApplied: number = Number(order.giftCardApplied) || 0;

      // Commande de NEO Hub dont la carte-cadeau couvre moins que prévu : on montre le vrai montant.
      const preuve: string | undefined = order.preuve;
      if (preuve && giftCard && authoritativeTotal > totalToPay + 0.005) {
        setGiftCard({ ...giftCard, balance: serverGiftApplied });
        setDevis((d) => d && { ...d, carte_cents: Math.round(serverGiftApplied * 100), a_payer_cents: Math.round(authoritativeTotal * 100) });
        throw new Error(`Le solde de ta carte-cadeau a changé : il reste ${authoritativeTotal.toFixed(2)} $ à payer par carte bancaire. Vérifie le total, puis confirme de nouveau.`);
      }

      // 2a) Commande ENTIÈREMENT couverte par la carte-cadeau (ou, dans NEO Hub, par un code) → aucun paiement
      //     Moneris : le serveur débite la carte et marque la commande payée.
      if ((giftCard || preuve) && authoritativeTotal <= 0.005) {
        return await finirGratuite(orderId, serverGiftApplied, preuve);
      }

      // Le client estimait 0 $ à payer (formulaire de carte masqué) mais le total
      // autoritatif exige un paiement → on ré-affiche le formulaire de carte.
      if (!cardFormNeeded) {
        setForceCardForm(true);
        throw new Error(
          `Il reste ${authoritativeTotal.toFixed(2)} $ à payer par carte bancaire. Entre les informations de ta carte, puis confirme de nouveau.`,
        );
      }

      // 2b-Stripe) Paiement sur place avec le formulaire Stripe (le serveur relit le montant).
      if (provider === 'stripe') {
        const result = await stripeRef.current?.pay({
          orderId,
          customer: { firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone },
          amountCents: Math.round(authoritativeTotal * 100) - Math.round(serverGiftApplied * 100),
        });
        if (!result) throw new Error('Le paiement a échoué. Réessaie.');
        if (result.approved === false) throw new Error(result.error || 'Le paiement a échoué. Réessaie.');
        clearCart();
        setOrderInfo({ orderId, total: authoritativeTotal, giftApplied: serverGiftApplied, pickup: isPickup });
        setStatus('success');
        return;
      }

      // 2b-Helcim) Fenêtre HelcimPay.js par-dessus la page (le serveur relit le montant).
      if (provider === 'helcim') {
        const result = await payWithHelcim({
          orderId,
          preuve,
          onConfirming: () => { setConfirming(true); window.scrollTo({ top: 0, behavior: 'auto' }); },
        }).finally(() => setConfirming(false));
        if (result.approved === false) throw new Error(result.error);
        clearCart();
        setOrderInfo({ orderId, total: authoritativeTotal, giftApplied: serverGiftApplied, pickup: isPickup });
        setStatus('success');
        return;
      }

      // 2b) Mémoriser le contexte puis demander à l'iframe de tokeniser la carte.
      //     La réponse arrive dans le gestionnaire de message (-> payWithToken).
      pendingRef.current = {
        orderId,
        total: authoritativeTotal,
        giftApplied: serverGiftApplied,
        pickup: isPickup,
        customer: { firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone },
      };
      setOrderInfo({ orderId, total: authoritativeTotal, giftApplied: serverGiftApplied, pickup: isPickup });

      const frame = iframeRef.current?.contentWindow;
      if (!frame) throw new Error('Formulaire de carte non chargé. Recharge la page.');
      frame.postMessage('tokenize', HT_ORIGIN);
    } catch (err: unknown) {
      finalizedRef.current = false;
      setErrorMsg(err instanceof Error ? err.message : 'Une erreur est survenue.');
      setStatus('error');
    }
  }

  return (
    <>
      {confirming && (
        <div role="status" aria-live="polite" className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-4 bg-white/95 px-6 text-center">
          <Loader2 size={40} className="animate-spin text-neo" />
          <p className="text-lg font-bold text-gray-900">Paiement approuvé</p>
          <p className="text-sm text-gray-500">Confirmation de ta commande… ne ferme pas cette page.</p>
        </div>
      )}
      <div className="bg-gray-50 pt-32 pb-10">
        <div className="container mx-auto px-4">
          <h1 className="text-4xl font-bold text-gray-900">Paiement</h1>
          <p className="text-gray-500 mt-2 flex items-center gap-1.5">
            <ShieldCheck size={16} className="text-neo" /> Commande sécurisée
          </p>
        </div>
      </div>

      <Section className="py-12">
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

            {/* Formulaire livraison */}
            <div className="lg:col-span-2 flex flex-col gap-8">
              {/* Cueillette en clinique : bouton bien visible, en tête du formulaire. */}
              {hasPhysical && (
                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-2">Veux-tu récupérer ta commande en clinique ?</p>
                  <button
                    type="button"
                    onClick={() => setPickup((p) => !p)}
                    aria-pressed={isPickup}
                    className={`w-full text-left rounded-2xl border-2 p-5 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 transition-colors ${
                      isPickup
                        ? 'border-neo bg-neo/5'
                        : 'border-gray-200 bg-white hover:border-neo/60 shadow-sm'
                    }`}
                  >
                    <span className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${isPickup ? 'bg-neo text-white' : 'bg-neo/10 text-neo'}`}>
                      {isPickup ? <CheckCircle size={24} /> : <Store size={24} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-base font-bold text-gray-900">
                        {isPickup ? 'Cueillette en clinique sélectionnée' : 'Récupérer ma commande en clinique'}
                      </span>
                      <span className="block text-sm text-gray-500 mt-0.5">
                        {isPickup
                          ? `Aucuns frais de livraison · ${CLINIC_ADDRESS}`
                          : `Gratuit · ${CLINIC_ADDRESS}`}
                      </span>
                      {isPickup && <span className="block text-xs text-gray-400 mt-1">{CLINIC_HOURS_LABEL}</span>}
                    </span>
                    <span className={`text-sm font-semibold shrink-0 basis-full sm:basis-auto pl-16 sm:pl-0 ${isPickup ? 'text-gray-500 underline' : 'text-neo'}`}>
                      {isPickup ? 'Me la faire livrer' : 'Choisir'}
                    </span>
                  </button>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-5">{isPickup ? 'Tes coordonnées' : 'Informations de livraison'}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Prénom" name="firstName" value={form.firstName} onChange={handleChange} required />
                  <Field label="Nom"    name="lastName"  value={form.lastName}  onChange={handleChange} required />
                  <Field label="Courriel" name="email" type="email" value={form.email} onChange={handleChange} required className="sm:col-span-2" />
                  <Field label="Téléphone" name="phone" type="tel" value={form.phone} onChange={handleChange} />
                  <Field label="Adresse" name="address" value={form.address} onChange={handleChange} required className="sm:col-span-2" placeholder="123 Rue Exemple" />
                  <Field label="Ville" name="city" value={form.city} onChange={handleChange} required />

                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-700">Province</label>
                    <select
                      name="province"
                      value={form.province}
                      onChange={handleChange}
                      className="border border-gray-200 rounded-xl px-4 py-2.5 focus:border-neo focus:ring-2 focus:ring-neo/20 outline-none text-gray-900"
                    >
                      {PROVINCES.map((p) => (
                        <option key={p.code} value={p.code}>{p.label}</option>
                      ))}
                    </select>
                  </div>

                  <Field label="Code postal" name="postalCode" value={form.postalCode} onChange={handleChange} required placeholder="H0H 0H0" />

                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label className="text-sm font-medium text-gray-700">Notes (optionnel)</label>
                    <textarea
                      name="notes"
                      value={form.notes}
                      onChange={handleChange}
                      rows={3}
                      placeholder="Instructions spéciales pour ta commande..."
                      className="border border-gray-200 rounded-xl px-4 py-2.5 focus:border-neo focus:ring-2 focus:ring-neo/20 outline-none text-gray-900 resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Paiement — formulaire de carte sécurisé (Moneris ou Stripe). Avec Helcim,
                  le bloc disparaît : « Confirmer et payer » ouvre la fenêtre de carte.
                  Si la carte-cadeau couvre tout le total, on l'indique ici. */}
              {!(provider === 'helcim' && cardFormNeeded) && (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-1">Paiement par carte</h2>
                {cardFormNeeded ? (
                  <>
                    <p className="text-xs text-gray-500 mb-4 flex items-center gap-1.5">
                      <Lock size={13} className="text-neo" /> Tes informations de carte sont saisies dans un formulaire sécurisé {providerName} et ne transitent jamais par nos serveurs.
                    </p>
                    {provider === 'stripe' ? (
                      <StripeCardForm ref={stripeRef} estimatedCents={Math.round(totalToPay * 100)} />
                    ) : provider === 'moneris' ? (
                      <iframe
                        ref={iframeRef}
                        title="Paiement sécurisé Moneris"
                        src={HT_IFRAME_SRC}
                        scrolling="no"
                        className="w-full h-[290px] border-0 bg-transparent"
                      />
                    ) : (
                      <div className="h-[120px] flex items-center justify-center text-gray-400"><Loader2 className="animate-spin" size={22} /></div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl p-4 text-green-700 mt-3">
                    <Gift size={20} className="shrink-0" />
                    <p className="text-sm">
                      Ta carte-cadeau couvre la totalité de la commande — aucun paiement par carte bancaire n’est requis.
                    </p>
                  </div>
                )}
              </div>
              )}

              {status === 'error' && (
                <div ref={errorRef} role="alert" className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 scroll-mt-32">
                  <AlertCircle size={20} className="shrink-0" />
                  <p className="text-sm">{errorMsg}</p>
                </div>
              )}
            </div>

            {/* Résumé commande */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sticky top-28">
                <h2 className="text-lg font-bold text-gray-900 mb-5">Votre commande</h2>

                <div className="flex flex-col gap-3 mb-5">
                  {items.map((item) => {
                    const { product, quantity, variation } = item;
                    const img = itemImage(item);
                    return (
                    <div key={cartLineId(product.id, variation?.id)} className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-gray-50 overflow-hidden shrink-0">
                        {img && <img src={img} alt={altProduit(product.name)} className="w-full h-full object-contain p-1" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 line-clamp-1">{product.name}</p>
                        <p className="text-xs text-gray-400">{variation ? `${variation.label} · ` : ''}x{quantity}</p>
                      </div>
                      <span className="text-sm font-bold text-gray-900 shrink-0">
                        {(itemUnitPrice(item) * quantity).toFixed(2)} $
                      </span>
                    </div>
                    );
                  })}
                </div>

                {/* Code promo */}
                <div className="border-t border-gray-100 pt-4 mb-4">
                  {coupon ? (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2.5">
                      <span className="text-sm font-semibold text-green-700 flex items-center gap-1.5">
                        <Tag size={14} /> {coupon.code}
                      </span>
                      <button
                        type="button"
                        onClick={removeCoupon}
                        className="text-xs text-gray-500 hover:text-red-600 font-medium"
                      >
                        Retirer
                      </button>
                    </div>
                  ) : (
                    <>
                      <label className="text-xs font-medium text-gray-500 mb-1.5 block">Code promo</label>
                      <div className="flex gap-2">
                        <input
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyCoupon(); } }}
                          placeholder="Entre ton code"
                          className="flex-1 min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-sm uppercase focus:border-neo focus:ring-2 focus:ring-neo/20 outline-none text-gray-900"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          disabled={couponStatus === 'loading' || !couponInput.trim()}
                          className="px-4 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 shrink-0"
                        >
                          {couponStatus === 'loading' ? '…' : 'Appliquer'}
                        </button>
                      </div>
                      {couponStatus === 'error' && (
                        <p className="text-xs text-red-600 mt-1.5">{couponError}</p>
                      )}
                    </>
                  )}
                  {couponNotice && (
                    <p className="text-xs text-amber-600 mt-1.5">{couponNotice}</p>
                  )}
                </div>

                {/* Carte-cadeau (paiement) */}
                <div className="border-t border-gray-100 pt-4 mb-4">
                  {giftCard && giftCardDiscount > 0 && (
                    <p className="text-xs text-gray-600 mb-2">Le rabais client ne s’applique pas à une carte-cadeau payée avec une autre carte-cadeau.</p>
                  )}
                  {giftCard ? (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2.5">
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-green-700 flex items-center gap-1.5">
                          <Gift size={14} /> Carte-cadeau …{giftCard.number.slice(-4)}
                        </span>
                        <span className="text-xs text-green-600">Solde : {giftCard.balance.toFixed(2)} $</span>
                      </div>
                      <button
                        type="button"
                        onClick={removeGiftCard}
                        className="text-xs text-gray-500 hover:text-red-600 font-medium shrink-0"
                      >
                        Retirer
                      </button>
                    </div>
                  ) : (
                    <>
                      <label className="text-xs font-medium text-gray-500 mb-1.5 block">Carte-cadeau</label>
                      <div className="flex gap-2">
                        <input
                          value={giftInput}
                          onChange={(e) => setGiftInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyGiftCard(); } }}
                          placeholder="XXXX-XXXX-XXXX-XXXX"
                          autoComplete="off"
                          className="flex-1 min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-sm uppercase focus:border-neo focus:ring-2 focus:ring-neo/20 outline-none text-gray-900"
                        />
                        <button
                          type="button"
                          onClick={handleApplyGiftCard}
                          disabled={giftStatus === 'loading' || !giftInput.trim()}
                          className="px-4 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 shrink-0"
                        >
                          {giftStatus === 'loading' ? '…' : 'Appliquer'}
                        </button>
                      </div>
                      {giftStatus === 'error' && (
                        <p className="text-xs text-red-600 mt-1.5">{giftError}</p>
                      )}
                    </>
                  )}
                </div>

                <div className="border-t border-gray-100 pt-4 flex flex-col gap-2 text-sm text-gray-600">
                  <div className="flex justify-between">
                    <span>Sous-total</span>
                    <span className="font-medium text-gray-900">{vu.sousTotal.toFixed(2)} $</span>
                  </div>
                  {isClient && vu.rabaisClient > 0 && (
                    <div className="flex justify-between text-neo">
                      <span className="font-medium">Rabais client (−13 %)</span>
                      <span className="font-medium">-{vu.rabaisClient.toFixed(2)} $</span>
                    </div>
                  )}
                  {isClient && vu.rabaisCarte > 0 && (
                    <div className="flex justify-between text-neo">
                      <span className="font-medium">Rabais carte-cadeau client</span>
                      <span className="font-medium">-{vu.rabaisCarte.toFixed(2)} $</span>
                    </div>
                  )}
                  {coupon && vu.rabaisCode > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Rabais ({coupon.code})</span>
                      <span className="font-medium">-{vu.rabaisCode.toFixed(2)} $</span>
                    </div>
                  )}
                  {vu.promo > 0 && (
                    <div className="flex justify-between text-neo">
                      <span className="font-medium">Promo : 2e produit à -50 %</span>
                      <span className="font-medium">-{vu.promo.toFixed(2)} $</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{isPickup ? PICKUP_SHIPPING_TITLE : 'Livraison'}</span>
                    {vu.livraison > 0 ? (
                      <span className="font-medium text-gray-900">{vu.livraison.toFixed(2)} $</span>
                    ) : (
                      <span className="font-bold text-neo">Gratuite</span>
                    )}
                  </div>
                  {vu.taxes.map((t) => (
                    <div key={t.nom} className="flex justify-between">
                      <span>{t.nom}</span>
                      <span className="font-medium text-gray-900">{t.montant.toFixed(2)} $</span>
                    </div>
                  ))}
                  {giftCard && giftApplied > 0 && (
                    <>
                      <div className="flex justify-between text-gray-500 border-t border-gray-100 pt-2 mt-1">
                        <span>Sous-total (taxes incl.)</span>
                        <span className="font-medium">{total.toFixed(2)} $</span>
                      </div>
                      <div className="flex justify-between text-green-600">
                        <span className="flex items-center gap-1"><Gift size={13} /> Carte-cadeau (…{giftCard.number.slice(-4)})</span>
                        <span className="font-medium">-{giftApplied.toFixed(2)} $</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between font-bold text-gray-900 text-base border-t border-gray-100 pt-2 mt-1">
                    <span>{giftCard && giftApplied > 0 ? 'Total à payer' : 'Total'}</span>
                    <span>{totalToPay.toFixed(2)} $</span>
                  </div>
                </div>

                {devisErreur && <p role="alert" className="mt-4 text-sm text-amber-700">{devisErreur}</p>}

                <button
                  type="submit"
                  disabled={status === 'loading' || attendPrix}
                  className="mt-6 w-full bg-neo text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-neo-600 transition-colors shadow-lg shadow-neo/20 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {status === 'loading'
                    ? <><Loader2 size={20} className="animate-spin" /> Traitement…</>
                    : attendPrix
                      ? <><Loader2 size={20} className="animate-spin" /> Calcul du total…</>
                    : cardFormNeeded
                      ? <><Lock size={18} /> Confirmer et payer</>
                      : <><Gift size={18} /> Confirmer la commande</>
                  }
                </button>

                <p className="mt-3 text-center text-xs text-gray-400 flex items-center justify-center gap-1">
                  <ShieldCheck size={13} /> Paiement sécurisé par {providerName}
                </p>
              </div>
            </div>
          </div>
        </form>
      </Section>
    </>
  );
};

interface FieldProps {
  label: string; name: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string; required?: boolean; placeholder?: string; className?: string;
}
function Field({ label, name, value, onChange, type = 'text', required, placeholder, className = '' }: FieldProps) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label className="text-sm font-medium text-gray-700">
        {label}{required && <span className="text-neo ml-0.5">*</span>}
      </label>
      <input
        type={type} name={name} value={value} onChange={onChange}
        required={required} placeholder={placeholder}
        className="border border-gray-200 rounded-xl px-4 py-2.5 focus:border-neo focus:ring-2 focus:ring-neo/20 outline-none text-gray-900"
      />
    </div>
  );
}

export default Checkout;
