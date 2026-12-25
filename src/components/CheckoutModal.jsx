import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Truck,
  ShieldCheck,
  Lock,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Gift,
  UserCheck,
  RefreshCw,
  Mail,
  ExternalLink
} from 'lucide-react';
import { loadStripe } from '@stripe/stripe-js';
import { apiCreateCheckoutSession, apiCreatePaymentIntent, apiVerifyCheckoutSession } from '../services/api';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';

const stripePublishableKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_STRIPE_PUBLISHABLE_KEY) || '';
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

const EU_COUNTRIES_DATA = [
  {
    code: 'FR',
    dialCode: '+33',
    phonePlaceholder: '+33 6 12 34 56 78',
    names: { de: 'Frankreich', en: 'France', fr: 'France (Métropolitaine)', es: 'Francia' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Jean',
      lastName: 'Dupont',
      address: '12 Rue de la Paix',
      postalCode: '75001',
      city: 'Paris'
    }
  },
  {
    code: 'BE',
    dialCode: '+32',
    phonePlaceholder: '+32 470 12 34 56',
    names: { de: 'Belgien', en: 'Belgium', fr: 'Belgique', es: 'Bélgica' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Lucas',
      lastName: 'Dubois',
      address: 'Avenue Louise 45',
      postalCode: '1000',
      city: 'Bruxelles'
    }
  },
  {
    code: 'DE',
    dialCode: '+49',
    phonePlaceholder: '+49 170 1234567',
    names: { de: 'Deutschland', en: 'Germany', fr: 'Allemagne (Deutschland)', es: 'Alemania' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Max',
      lastName: 'Mustermann',
      address: 'Musterstraße 12',
      postalCode: '10115',
      city: 'Berlin'
    }
  },
  {
    code: 'NL',
    dialCode: '+31',
    phonePlaceholder: '+31 6 12345678',
    names: { de: 'Niederlande', en: 'Netherlands', fr: 'Pays-Bas (Nederland)', es: 'Países Bajos' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Jan',
      lastName: 'de Vries',
      address: 'Keizersgracht 100',
      postalCode: '1015 CJ',
      city: 'Amsterdam'
    }
  },
  {
    code: 'LU',
    dialCode: '+352',
    phonePlaceholder: '+352 621 123 456',
    names: { de: 'Luxemburg', en: 'Luxembourg', fr: 'Luxembourg', es: 'Luxemburgo' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Pierre',
      lastName: 'Schmit',
      address: 'Grand-Rue 24',
      postalCode: '1660',
      city: 'Luxembourg'
    }
  },
  {
    code: 'ES',
    dialCode: '+34',
    phonePlaceholder: '+34 612 34 56 78',
    names: { de: 'Spanien', en: 'Spain', fr: 'Espagne', es: 'España' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Carlos',
      lastName: 'García',
      address: 'Calle Gran Vía 28',
      postalCode: '28013',
      city: 'Madrid'
    }
  },
  {
    code: 'IT',
    dialCode: '+39',
    phonePlaceholder: '+39 312 345 6789',
    names: { de: 'Italien', en: 'Italy', fr: 'Italie', es: 'Italia' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Marco',
      lastName: 'Rossi',
      address: 'Via Roma 15',
      postalCode: '00185',
      city: 'Roma'
    }
  },
  {
    code: 'AT',
    dialCode: '+43',
    phonePlaceholder: '+43 664 1234567',
    names: { de: 'Österreich', en: 'Austria', fr: 'Autriche', es: 'Austria' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Lukas',
      lastName: 'Gruber',
      address: 'Kärntner Straße 18',
      postalCode: '1010',
      city: 'Wien'
    }
  },
  {
    code: 'CH',
    dialCode: '+41',
    phonePlaceholder: '+41 79 123 45 67',
    names: { de: 'Schweiz', en: 'Switzerland', fr: 'Suisse', es: 'Suiza' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'Thomas',
      lastName: 'Müller',
      address: 'Bahnhofstrasse 10',
      postalCode: '8001',
      city: 'Zürich'
    }
  },
  {
    code: 'PT',
    dialCode: '+351',
    phonePlaceholder: '+351 912 345 678',
    names: { de: 'Portugal', en: 'Portugal', fr: 'Portugal', es: 'Portugal' },
    minDays: 5,
    maxDays: 9,
    delays: { de: '5 bis 9 Werktage', en: '5 to 9 business days', fr: '5 à 9 jours ouvrés', es: '5 a 9 días laborables' },
    placeholders: {
      firstName: 'João',
      lastName: 'Silva',
      address: 'Avenida da Liberdade 120',
      postalCode: '1250-142',
      city: 'Lisboa'
    }
  }
];

export default function CheckoutModal({
  isOpen,
  onClose,
  initialStep = 1,
  onStepChange,
  items = [],
  subtotal = 0,
  shippingFee = 0,
  isFreeShipping = false,
  totalAmount = 0,
  discountCode = '',
  discountAmount = 0,
  onApplyPromo,
  onOrderSuccess,
  onOpenTracking,
  currentUser = null,
  lang = 'de'
}) {
  const [step, setStep] = useState(initialStep || 1);

  // Sync step if initialStep prop changes from parent
  useEffect(() => {
    if (initialStep && initialStep !== step) {
      setStep(initialStep);
    }
  }, [initialStep]);

  // Synchronize step changes to parent (and URL history)
  useEffect(() => {
    if (isOpen && onStepChange) {
      onStepChange(step);
    }
  }, [isOpen, step, onStepChange]);

  const [formData, setFormData] = useState({
    email: currentUser?.email || '',
    firstName: currentUser?.firstName || '',
    lastName: currentUser?.lastName || '',
    address: currentUser?.address || '',
    postalCode: currentUser?.postalCode || '',
    city: currentUser?.city || '',
    country: currentUser?.countryCode || 'FR',
    phone: currentUser?.phone || '',
    paymentMethod: 'stripe'
  });

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tc = t.checkout || {};

  const [shippingMethod, setShippingMethod] = useState('standard');
  const effectiveShippingFee = shippingMethod === 'priority' ? 6.9 : (isFreeShipping ? 0 : shippingFee);
  const effectiveTotal = Math.round(Math.max(0, subtotal - discountAmount + effectiveShippingFee) * 100) / 100;

  // One pending order per checkout attempt: the idempotency key is keyed by a
  // cart+email signature in sessionStorage, reused across remounts/retries,
  // and regenerated when the cart (or email/discount/shipping) changes.
  const checkoutSignature = useMemo(() => JSON.stringify({
    items: items.map((i) => [i.id, i.quantity, i.selectedSize || '', i.selectedColor || '']),
    email: (formData.email || '').trim().toLowerCase(),
    discountCode: discountCode || '',
    shippingMethod
  }), [items, formData.email, discountCode, shippingMethod]);

  const getIdempotencyKey = () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('eshop_checkout_idempotency') || 'null');
      if (saved && saved.signature === checkoutSignature && saved.key) return saved.key;
      const key = (window.crypto?.randomUUID ? window.crypto.randomUUID() : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      sessionStorage.setItem('eshop_checkout_idempotency', JSON.stringify({ signature: checkoutSignature, key }));
      return key;
    } catch {
      return window.crypto?.randomUUID ? window.crypto.randomUUID() : `chk-${Date.now()}`;
    }
  };

  const buildOrderPayload = () => ({
    customer: { ...formData },
    items: items.map((i) => ({
      id: i.id,
      sku: i.sku,
      quantity: i.quantity,
      selectedSize: i.selectedSize || null,
      selectedColor: i.selectedColor || null
    })),
    discountCode: discountCode || undefined,
    shippingMethod,
    countryCode: selectedCountry.code,
    idempotencyKey: getIdempotencyKey()
  });

  const EU_COUNTRIES = useMemo(() => {
    return EU_COUNTRIES_DATA.map((c) => ({
      code: c.code,
      dialCode: c.dialCode,
      phonePlaceholder: c.phonePlaceholder,
      name: c.names[lang] || c.names.en || c.names.de,
      minDays: c.minDays,
      maxDays: c.maxDays,
      delayText: c.delays[lang] || c.delays.en || c.delays.de,
      placeholders: c.placeholders
    }));
  }, [lang]);

  const selectedCountry = useMemo(() => {
    return EU_COUNTRIES.find((c) => c.code === formData.country) || EU_COUNTRIES[0];
  }, [EU_COUNTRIES, formData.country]);

  // Dynamic calculated delivery dates based on shipping method
  const deliveryDatesRange = useMemo(() => {
    const now = new Date();
    const minOffset = selectedCountry.minDays;
    const maxOffset = selectedCountry.maxDays;
    const startDate = new Date(now);
    startDate.setDate(now.getDate() + minOffset);
    const endDate = new Date(now);
    endDate.setDate(now.getDate() + maxOffset);

    const localeCode = lang === 'en' ? 'en-US' : lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'de-DE';
    const formatOpts = { day: 'numeric', month: 'long' };
    const startStr = startDate.toLocaleDateString(localeCode, formatOpts);
    const endStr = endDate.toLocaleDateString(localeCode, { ...formatOpts, year: 'numeric' });
    if (lang === 'en') return `Between ${startStr} and ${endStr}`;
    if (lang === 'fr') return `Entre le ${startStr} et le ${endStr}`;
    if (lang === 'es') return `Entre el ${startStr} y el ${endStr}`;
    return `Zwischen dem ${startStr} und dem ${endStr}`;
  }, [selectedCountry, shippingMethod, lang]);

  // Wallet availability reported directly by Stripe SDK (Apple Pay, Google Pay)
  const [stripeWallets, setStripeWallets] = useState({
    applePay: false,
    googlePay: false
  });

  // Stripe Payment Element integration state
  const paymentMountRef = useRef(null);
  const [paymentIntentData, setPaymentIntentData] = useState(null);
  const [isInitializingStripe, setIsInitializingStripe] = useState(false);
  const [elementsInstance, setElementsInstance] = useState(null);

  // Form, promo, order & UI states
  const [formErrors, setFormErrors] = useState({});
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(true);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [paymentUnavailable, setPaymentUnavailable] = useState(false);
  const [promoNotice, setPromoNotice] = useState('');
  const intentCacheRef = useRef(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  // Ask Stripe if Apple Pay / Google Pay are actually available for this device, merchant & currency
  useEffect(() => {
    if (!isOpen || !stripePromise) return;
    let isMounted = true;

    stripePromise.then(async (stripe) => {
      if (!stripe || !isMounted) return;
      try {
        const pr = stripe.paymentRequest({
          country: selectedCountry?.code || 'FR',
          currency: 'eur',
          total: {
            label: 'Commande eshopstore.shop',
            amount: Math.max(100, Math.round(effectiveTotal * 100))
          },
          requestPayerName: true,
          requestPayerEmail: true
        });

        const res = await pr.canMakePayment();
        if (isMounted) {
          setStripeWallets({
            applePay: Boolean(res && res.applePay),
            googlePay: Boolean(res && res.googlePay)
          });
        }
      } catch {
        if (isMounted) {
          setStripeWallets({ applePay: false, googlePay: false });
        }
      }
    }).catch(() => {
      if (isMounted) setStripeWallets({ applePay: false, googlePay: false });
    });

    return () => {
      isMounted = false;
    };
  }, [isOpen, selectedCountry?.code, effectiveTotal]);

  // Mount official Stripe Payment Element when entering Step 2
  useEffect(() => {
    if (!isOpen || step !== 2) return;

    // Require shipping address & email before creating PaymentIntent (prevents blank /payment direct-entry error)
    if (!formData.email.trim() || !formData.address.trim()) {
      setStep(1);
      return;
    }

    let isCancelled = false;
    let mountedPaymentElement = null;

    async function initStripeElements() {
      setIsInitializingStripe(true);
      setPaymentError('');
      setPaymentUnavailable(false);

      if (!stripePromise) {
        setPaymentUnavailable(true);
        setPaymentError(lang === 'fr'
          ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.'
          : lang === 'en'
            ? 'Payment is currently unavailable. Please try again later.'
            : lang === 'es'
              ? 'El pago no está disponible en este momento. Inténtalo más tarde.'
              : 'Zahlung derzeit nicht verfügbar. Bitte später erneut versuchen.');
        setIsInitializingStripe(false);
        return;
      }

      try {
        // Reuse the intent for this exact checkout attempt on remount/retry;
        // the server also dedupes via the idempotency key.
        let res = intentCacheRef.current?.signature === checkoutSignature
          ? intentCacheRef.current.res
          : null;
        if (!res) {
          res = await apiCreatePaymentIntent(buildOrderPayload());
          if (res?.success && res.clientSecret) {
            intentCacheRef.current = { signature: checkoutSignature, res };
          }
        }
        if (isCancelled) return;

        if (!res || !res.success || !res.clientSecret) {
          if (res?.status === 503) {
            setPaymentUnavailable(true);
            setPaymentError(lang === 'fr'
              ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.'
              : 'Payment is currently unavailable. Please try again later.');
          } else if (res?.error) {
            setPaymentError(res.error);
          }
          setIsInitializingStripe(false);
          return;
        }

        setPaymentIntentData(res);
        const stripe = await stripePromise;
        if (isCancelled) return;

        if (!stripe || !paymentMountRef.current) {
          setPaymentUnavailable(true);
          setPaymentError(lang === 'fr' ? 'Paiement indisponible pour le moment.' : 'Payment is currently unavailable.');
          setIsInitializingStripe(false);
          return;
        }

        const elements = stripe.elements({
          clientSecret: res.clientSecret,
          appearance: {
            theme: 'flat',
            variables: {
              colorPrimary: '#2272FF',
              colorBackground: '#FFFFFF',
              colorText: '#1A1F2B',
              colorDanger: '#E8660A',
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
              borderRadius: '10px'
            }
          }
        });

        mountedPaymentElement = elements.create('payment', {
          layout: 'tabs',
          fields: {
            billingDetails: {
              name: 'auto',
              email: 'auto'
            }
          }
        });

        paymentMountRef.current.innerHTML = '';
        mountedPaymentElement.mount(paymentMountRef.current);
        mountedPaymentElement.on('ready', () => {
          if (!isCancelled) {
            setIsInitializingStripe(false);
          }
        });
        mountedPaymentElement.on('change', (ev) => {
          if (ev.error) {
            setPaymentError(ev.error.message);
          } else {
            setPaymentError('');
          }
        });
        setElementsInstance(elements);
      } catch (err) {
        if (!isCancelled) {
          console.error('Error mounting Stripe Payment Element:', err);
          setIsInitializingStripe(false);
        }
      }
    }

    initStripeElements();

    return () => {
      isCancelled = true;
      if (mountedPaymentElement) {
        try {
          mountedPaymentElement.unmount();
        } catch {}
      }
    };
  }, [isOpen, step]);

  // Re-sync with currentUser if modal opened while already logged in or state updated
  useEffect(() => {
    if (currentUser) {
      setFormData((prev) => ({
        ...prev,
        email: prev.email || currentUser.email || '',
        firstName: prev.firstName || currentUser.firstName || '',
        lastName: prev.lastName || currentUser.lastName || '',
        address: prev.address || currentUser.address || '',
        postalCode: prev.postalCode || currentUser.postalCode || '',
        city: prev.city || currentUser.city || '',
        country: prev.country || currentUser.countryCode || 'FR',
        phone: prev.phone || currentUser.phone || ''
      }));
    }
  }, [currentUser]);

  if (!isOpen) return null;


  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === 'country') {
      const oldCountry = EU_COUNTRIES.find((c) => c.code === formData.country);
      const newCountry = EU_COUNTRIES.find((c) => c.code === value);
      let updatedPhone = formData.phone;
      if (oldCountry && newCountry && updatedPhone && updatedPhone.startsWith(oldCountry.dialCode)) {
        updatedPhone = newCountry.dialCode + updatedPhone.slice(oldCountry.dialCode.length);
      }
      setFormData((prev) => ({ ...prev, country: value, phone: updatedPhone }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
    // Clear inline error on change
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateShippingForm = () => {
    const errors = {};
    const msg = lang === 'fr'
      ? {
          emailRequired: 'Veuillez saisir votre adresse email.',
          emailInvalid: 'Veuillez saisir une adresse email valide.',
          firstName: 'Veuillez renseigner votre prénom.',
          lastName: 'Veuillez renseigner votre nom.',
          address: 'Veuillez renseigner votre adresse de livraison.',
          postalRequired: 'Veuillez renseigner votre code postal.',
          postalShort: 'Code postal trop court.',
          city: 'Veuillez renseigner votre ville.'
        }
      : lang === 'en'
      ? {
          emailRequired: 'Please enter your email address.',
          emailInvalid: 'Please enter a valid email address.',
          firstName: 'Please enter your first name.',
          lastName: 'Please enter your last name.',
          address: 'Please enter your shipping address.',
          postalRequired: 'Please enter your postal code.',
          postalShort: 'Postal code is too short.',
          city: 'Please enter your city.'
        }
      : lang === 'es'
      ? {
          emailRequired: 'Introduce tu dirección de correo electrónico.',
          emailInvalid: 'Introduce una dirección de correo válida.',
          firstName: 'Introduce tu nombre.',
          lastName: 'Introduce tu apellido.',
          address: 'Introduce tu dirección de envío.',
          postalRequired: 'Introduce tu código postal.',
          postalShort: 'El código postal es demasiado corto.',
          city: 'Introduce tu ciudad.'
        }
      : {
          emailRequired: 'Bitte geben Sie Ihre E-Mail-Adresse ein.',
          emailInvalid: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.',
          firstName: 'Bitte geben Sie Ihren Vornamen ein.',
          lastName: 'Bitte geben Sie Ihren Nachnamen ein.',
          address: 'Bitte geben Sie Ihre Lieferadresse ein.',
          postalRequired: 'Bitte geben Sie Ihre Postleitzahl ein.',
          postalShort: 'Postleitzahl ist zu kurz.',
          city: 'Bitte geben Sie Ihre Stadt ein.'
        };

    if (!formData.email.trim()) {
      errors.email = msg.emailRequired;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = msg.emailInvalid;
    }

    if (!formData.firstName.trim()) {
      errors.firstName = msg.firstName;
    }
    if (!formData.lastName.trim()) {
      errors.lastName = msg.lastName;
    }
    if (!formData.address.trim()) {
      errors.address = msg.address;
    }
    if (!formData.postalCode.trim()) {
      errors.postalCode = msg.postalRequired;
    } else if (formData.postalCode.trim().length < 4) {
      errors.postalCode = msg.postalShort;
    }
    if (!formData.city.trim()) {
      errors.city = msg.city;
    }

    setFormErrors(errors);
    const firstErrorField = ['email', 'firstName', 'lastName', 'address', 'postalCode', 'city']
      .find((field) => errors[field]);
    if (firstErrorField) {
      const fieldIds = {
        email: 'checkout-email',
        firstName: 'checkout-firstname',
        lastName: 'checkout-lastname',
        address: 'checkout-address',
        postalCode: 'checkout-postal',
        city: 'checkout-city'
      };
      requestAnimationFrame(() => {
        const el = document.getElementById(fieldIds[firstErrorField]);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus({ preventScroll: true });
        }
      });
    }
    return Object.keys(errors).length === 0;
  };

  const handleNextToPayment = async (e) => {
    e.preventDefault();
    if (!validateShippingForm()) return;
    setPromoNotice('');
    if (discountCode && onApplyPromo) {
      const res = await onApplyPromo(discountCode, formData.email.trim());
      if (!res?.valid) {
        setPromoNotice(res?.message || 'Code promo invalide pour cette commande.');
        return;
      }
    }
    setStep(2);
  };

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    if (isProcessingPayment) return;
    if (paymentUnavailable || !stripePromise) {
      setPaymentError(lang === 'fr' ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.' : 'Payment is currently unavailable. Please try again later.');
      return;
    }
    setIsProcessingPayment(true);
    setPaymentError('');

    const orderPayload = buildOrderPayload();

    if (elementsInstance && paymentIntentData?.orderNumber) {
      try {
        const stripe = await stripePromise;
        const returnUrl = `${window.location.origin}/?payment_status=success&session_id=${paymentIntentData.paymentIntentId || ''}&order_number=${paymentIntentData.orderNumber}`;

        const { error, paymentIntent } = await stripe.confirmPayment({
          elements: elementsInstance,
          redirect: 'if_required',
          confirmParams: {
            return_url: returnUrl,
            receipt_email: formData.email,
            payment_method_data: {
              billing_details: {
                name: `${formData.firstName} ${formData.lastName}`.trim() || undefined,
                email: formData.email,
                phone: formData.phone || undefined,
                address: {
                  line1: formData.address || undefined,
                  postal_code: formData.postalCode || undefined,
                  city: formData.city || undefined,
                  country: selectedCountry.code || 'FR'
                }
              }
            }
          }
        });

        if (error) {
          setPaymentError(error.message || 'La transaction n\'a pas pu être validée.');
          setIsProcessingPayment(false);
          return;
        }

        // No redirect happened: only show success after the server verifies
        // the payment as paid.
        const verifyId = paymentIntent?.id || paymentIntentData.paymentIntentId;
        const verification = await apiVerifyCheckoutSession(verifyId, paymentIntentData.orderNumber);
        if (verification?.success && verification.paid) {
          const order = {
            orderNumber: verification.order?.order_number || verification.order?.orderNumber || paymentIntentData.orderNumber,
            totalAmount: verification.order?.total_amount ?? verification.order?.totalAmount ?? paymentIntentData.totalAmount ?? effectiveTotal,
            customer: { ...formData },
            carrier: verification.order?.carrier || null,
            estimatedDelivery: deliveryDatesRange,
            trackingSteps: [
              { title: lang === 'fr' ? 'Commande confirmée' : 'Order confirmed', date: '', done: true },
              { title: lang === 'fr' ? 'Préparation' : 'Preparing', date: '', done: false },
              { title: lang === 'fr' ? 'Expédition' : 'Shipped', date: '', done: false },
              { title: lang === 'fr' ? 'Livraison' : 'Delivered', date: '', done: false }
            ]
          };
          try {
            sessionStorage.removeItem('eshop_checkout_idempotency');
            localStorage.removeItem('eshop_pending_order');
          } catch {}
          setCreatedOrder(order);
          setStep(3);
          if (onOrderSuccess) onOrderSuccess(order);
        } else {
          setPaymentError(lang === 'fr'
            ? 'Paiement en cours de confirmation. Ne payez pas à nouveau : vérifiez le statut de votre commande dans quelques instants.'
            : 'Payment is being confirmed. Do not pay again: check your order status in a few moments.');
        }
        setIsProcessingPayment(false);
        return;
      } catch (err) {
        console.error('Stripe Payment Element confirmation error:', err);
        setPaymentError('Erreur de communication avec Stripe. Vous pouvez également régler via la page hébergée Stripe Checkout.');
        setIsProcessingPayment(false);
        return;
      }
    } else {
      // Fallback to Stripe Hosted Checkout (same idempotency key)
      try {
        const sessionRes = await apiCreateCheckoutSession(orderPayload);
        if (sessionRes && sessionRes.success && sessionRes.url) {
          localStorage.setItem('eshop_pending_order', sessionRes.orderNumber);
          window.location.href = sessionRes.url;
          return;
        }
        if (sessionRes?.status === 503) setPaymentUnavailable(true);
        setPaymentError(sessionRes?.status === 503
          ? (lang === 'fr' ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.' : 'Payment is currently unavailable. Please try again later.')
          : (sessionRes?.error || 'Impossible d’initialiser le paiement sécurisé Stripe. Veuillez réessayer.'));
        setIsProcessingPayment(false);
        return;
      } catch (sessionErr) {
        console.error('Stripe Checkout connection error:', sessionErr);
        setPaymentError('Erreur de communication avec la passerelle Stripe. Veuillez vérifier votre connexion.');
        setIsProcessingPayment(false);
        return;
      }
    }
  };

  const handleHostedCheckoutRedirect = async () => {
    if (isProcessingPayment) return;
    if (paymentUnavailable || !stripePromise) {
      setPaymentError(lang === 'fr' ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.' : 'Payment is currently unavailable. Please try again later.');
      return;
    }
    setIsProcessingPayment(true);
    setPaymentError('');
    try {
      const sessionRes = await apiCreateCheckoutSession(buildOrderPayload());
      if (sessionRes && sessionRes.success && sessionRes.url) {
        localStorage.setItem('eshop_pending_order', sessionRes.orderNumber);
        window.location.href = sessionRes.url;
      } else {
        if (sessionRes?.status === 503) setPaymentUnavailable(true);
        setPaymentError(sessionRes?.status === 503
          ? (lang === 'fr' ? 'Paiement indisponible pour le moment. Veuillez réessayer plus tard.' : 'Payment is currently unavailable. Please try again later.')
          : (sessionRes?.error || 'Impossible d\'initialiser Stripe Checkout.'));
        setIsProcessingPayment(false);
      }
    } catch (err) {
      console.error('Stripe redirect error:', err);
      setPaymentError('Erreur de connexion avec Stripe.');
      setIsProcessingPayment(false);
    }
  };

  const copyOrderNumber = () => {
    if (createdOrder) {
      navigator.clipboard.writeText(createdOrder.orderNumber);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  if (!items || items.length === 0) {
    if (step !== 3 || !createdOrder) {
      return (
        <div className="modal-backdrop" onClick={onClose}>
          <div className="checkout-modal checkout-empty-modal" onClick={(e) => e.stopPropagation()} style={{ width: '100%', boxSizing: 'border-box', textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <button className="checkout-header-close" onClick={onClose} aria-label={t.common?.close || 'Fermer'}>
              <X size={20} />
            </button>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem auto' }}>
              <ShoppingBag size={32} color="#2563eb" />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem', color: '#0f172a' }}>
              {lang === 'fr' ? 'Votre panier est vide' : lang === 'en' ? 'Your cart is empty' : lang === 'es' ? 'Tu carrito está vacío' : 'Ihr Warenkorb ist leer'}
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
              {lang === 'fr'
                ? 'Veuillez ajouter des articles à votre panier pour accéder au paiement sécurisé.'
                : lang === 'en'
                ? 'Please add items to your cart before proceeding to checkout.'
                : 'Bitte legen Sie zuerst Artikel in Ihren Warenkorb, um zur Kasse zu gehen.'}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block btn-lg"
              onClick={() => {
                onClose();
                window.location.href = '/shop';
              }}
            >
              {lang === 'fr' ? 'Découvrir nos produits' : lang === 'en' ? 'Explore Products' : 'Produkte entdecken'}
            </button>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="checkout-modal" onClick={(e) => e.stopPropagation()}>
        {/* Step Indicator Header */}
        <div className="checkout-steps-bar">
          <div
            className={`step-indicator ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}
            aria-current={step === 1 ? 'step' : undefined}
            onClick={() => {
              if (step === 2) setStep(1);
            }}
            style={{ cursor: step === 2 ? 'pointer' : 'default' }}
            title={step === 2 ? (lang === 'fr' ? 'Revenir à la livraison' : 'Back to shipping') : undefined}
          >
            <span className="step-num">1</span>
            <span>{tc.steps?.shipping || (lang === 'fr' ? 'Livraison UE' : lang === 'en' ? 'Shipping' : lang === 'es' ? 'Envío' : 'Versand')}</span>
          </div>
          <span className="step-separator" aria-hidden="true">›</span>
          <div className={`step-indicator ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`} aria-current={step === 2 ? 'step' : undefined}>
            <span className="step-num">2</span>
            <span>{tc.steps?.payment || (lang === 'fr' ? 'Paiement' : lang === 'en' ? 'Payment' : lang === 'es' ? 'Pago' : 'Bezahlung')}</span>
          </div>
          <span className="step-separator" aria-hidden="true">›</span>
          <div className={`step-indicator ${step === 3 ? 'active' : ''}`} aria-current={step === 3 ? 'step' : undefined}>
            <span className="step-num">3</span>
            <span>{lang === 'fr' ? 'Confirmation' : lang === 'en' ? 'Confirmation' : lang === 'es' ? 'Confirmación' : 'Bestätigung'}</span>
          </div>

          <button
            className="checkout-header-close"
            onClick={onClose}
            aria-label={t.common?.close || 'Fermer'}
          >
            <X size={20} />
          </button>
        </div>

        {/* STEP 1: SHIPPING DETAILS */}
        {step === 1 && (
          <form onSubmit={handleNextToPayment} className="checkout-form" noValidate>
              <div className="checkout-section-header">
                <div>
                  <h3 className="checkout-section-title">
                    {lang === 'fr' ? 'Adresse de livraison' : lang === 'en' ? 'Shipping Address' : 'Lieferadresse'}
                  </h3>
                  <p className="checkout-section-subtitle">
                    {lang === 'fr'
                      ? 'Livraison suivie en Europe'
                      : lang === 'en'
                      ? 'Tracked delivery across Europe'
                      : 'Sendungsverfolgung in ganz Europa'}
                  </p>
                </div>
                <span className="stock-eu-badge">
                  <Truck size={14} /> {lang === 'fr' ? 'Livraison suivie' : lang === 'en' ? 'Tracked delivery' : 'Versand mit Tracking'}
                </span>
              </div>

              {currentUser && (
                <div className="checkout-logged-banner">
                  <UserCheck size={16} color="#10b981" />
                  <span>
                    {lang === 'fr' ? (
                      <>Connecté en tant que <strong>{currentUser.firstName} {currentUser.lastName}</strong>  : vos informations sont pré-remplies.</>
                    ) : lang === 'en' ? (
                      <>Signed in as <strong>{currentUser.firstName} {currentUser.lastName}</strong> : details prefilled.</>
                    ) : (
                      <>Angemeldet als <strong>{currentUser.firstName} {currentUser.lastName}</strong> : Daten vorausgefüllt.</>
                    )}
                  </span>
                </div>
              )}

              {/* Email */}
              <div className={`form-group ${formErrors.email ? 'has-error' : ''}`}>
                <label className="form-label" htmlFor="checkout-email">
                  {tc.email || 'E-Mail'} <span className="req">*</span>
                  <span className="label-subtext">
                    {lang === 'fr' ? '(Pour recevoir le lien de suivi en direct)' : lang === 'en' ? '(For live order tracking)' : '(Für Live-Sendungsverfolgung)'}
                  </span>
                </label>
                <input
                  id="checkout-email"
                  aria-invalid={Boolean(formErrors.email)}
                  type="email"
                  name="email"
                  className="form-input"
                  placeholder="contact@example.com"
                  value={formData.email}
                  onChange={handleInputChange}
                />
                {formErrors.email && (
                  <div className="form-inline-error">
                    <AlertCircle size={13} />
                    <span>{formErrors.email}</span>
                  </div>
                )}
              </div>

              {/* First & Last Name */}
              <div className="form-grid-2">
                <div className={`form-group ${formErrors.firstName ? 'has-error' : ''}`}>
                  <label className="form-label" htmlFor="checkout-firstname">
                    {tc.firstName || 'Vorname'} <span className="req">*</span>
                  </label>
                  <input
                    id="checkout-firstname"
                  aria-invalid={Boolean(formErrors.firstName)}
                    type="text"
                    name="firstName"
                    className="form-input"
                    placeholder={selectedCountry?.placeholders?.firstName || 'Jean'}
                    value={formData.firstName}
                    onChange={handleInputChange}
                  />
                  {formErrors.firstName && (
                    <div className="form-inline-error">
                      <AlertCircle size={13} />
                      <span>{formErrors.firstName}</span>
                    </div>
                  )}
                </div>

                <div className={`form-group ${formErrors.lastName ? 'has-error' : ''}`}>
                  <label className="form-label" htmlFor="checkout-lastname">
                    {tc.lastName || 'Nachname'} <span className="req">*</span>
                  </label>
                  <input
                    id="checkout-lastname"
                  aria-invalid={Boolean(formErrors.lastName)}
                    type="text"
                    name="lastName"
                    className="form-input"
                    placeholder={selectedCountry?.placeholders?.lastName || 'Dupont'}
                    value={formData.lastName}
                    onChange={handleInputChange}
                  />
                  {formErrors.lastName && (
                    <div className="form-inline-error">
                      <AlertCircle size={13} />
                      <span>{formErrors.lastName}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Street Address */}
              <div className={`form-group ${formErrors.address ? 'has-error' : ''}`}>
                <label className="form-label" htmlFor="checkout-address">
                  {tc.address || 'Straße und Hausnummer'} <span className="req">*</span>
                </label>
                <input
                  id="checkout-address"
                  aria-invalid={Boolean(formErrors.address)}
                  type="text"
                  name="address"
                  className="form-input"
                  placeholder={selectedCountry?.placeholders?.address || '12 Rue de la Paix'}
                  value={formData.address}
                  onChange={handleInputChange}
                />
                {formErrors.address && (
                  <div className="form-inline-error">
                    <AlertCircle size={13} />
                    <span>{formErrors.address}</span>
                  </div>
                )}
              </div>

              {/* Postal Code & City */}
              <div className="form-grid-2">
                <div className={`form-group ${formErrors.postalCode ? 'has-error' : ''}`}>
                  <label className="form-label" htmlFor="checkout-postal">
                    {tc.postalCode || 'Postleitzahl'} <span className="req">*</span>
                  </label>
                  <input
                    id="checkout-postal"
                  aria-invalid={Boolean(formErrors.postalCode)}
                    type="text"
                    name="postalCode"
                    className="form-input"
                    placeholder={selectedCountry?.placeholders?.postalCode || '75001'}
                    value={formData.postalCode}
                    onChange={handleInputChange}
                  />
                  {formErrors.postalCode && (
                    <div className="form-inline-error">
                      <AlertCircle size={13} />
                      <span>{formErrors.postalCode}</span>
                    </div>
                  )}
                </div>

                <div className={`form-group ${formErrors.city ? 'has-error' : ''}`}>
                  <label className="form-label" htmlFor="checkout-city">
                    {tc.city || 'Stadt'} <span className="req">*</span>
                  </label>
                  <input
                    id="checkout-city"
                  aria-invalid={Boolean(formErrors.city)}
                    type="text"
                    name="city"
                    className="form-input"
                    placeholder={selectedCountry?.placeholders?.city || 'Paris'}
                    value={formData.city}
                    onChange={handleInputChange}
                  />
                  {formErrors.city && (
                    <div className="form-inline-error">
                      <AlertCircle size={13} />
                      <span>{formErrors.city}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Country & Phone */}
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="checkout-country">
                    {tc.country || 'Land'}
                  </label>
                  <select
                    id="checkout-country"
                    name="country"
                    className="form-select"
                    value={formData.country}
                    onChange={handleInputChange}
                  >
                    {EU_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.delayText})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="checkout-phone">
                    {tc.phone || 'Telefonnummer'} <span className="label-subtext">({lang === 'fr' ? 'Pour le livreur' : lang === 'en' ? 'For courier' : 'Für den Zusteller'})</span>
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    name="phone"
                    className="form-input"
                    placeholder={selectedCountry?.phonePlaceholder || '+33 6 12 34 56 78'}
                    value={formData.phone}
                    onChange={handleInputChange}
                  />
                </div>
              </div>

              {/* Shipping Method Selector */}
              <div className="form-group" style={{ marginTop: '0.5rem', marginBottom: '0.85rem' }}>
                <label className="form-label" style={{ display: 'block', marginBottom: '0.5rem' }}>
                  {tc.shippingMethod || 'Shipping Method'}
                </label>
                <div className="checkout-shipping-methods" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '0.65rem' }}>
                  <label
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '10px',
                      border: shippingMethod === 'standard' ? '2px solid #2272FF' : '1px solid #E4E9F2',
                      background: shippingMethod === 'standard' ? '#EAF2FF' : '#FFFFFF',
                      cursor: 'pointer',
                      minWidth: 0,
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', fontWeight: 700, color: '#1A1F2B' }}>
                      <span>
                        <input
                          type="radio"
                          name="shippingMethod"
                          value="standard"
                          checked={shippingMethod === 'standard'}
                          onChange={() => setShippingMethod('standard')}
                          style={{ marginRight: '0.4rem', accentColor: '#2272FF' }}
                        />
                        {lang === 'fr' ? 'Livraison standard suivie (5 à 9 jours ouvrés)' : lang === 'en' ? 'Standard tracked delivery (5 to 9 business days)' : lang === 'es' ? 'Envío estándar con seguimiento (5 a 9 días laborables)' : 'Standardversand mit Tracking (5 bis 9 Werktage)'}
                      </span>
                      <span>{isFreeShipping ? (tc.free || 'Free') : formatPrice(shippingFee)}</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#667085' }}>
                      {tc.shippingStandardDesc || 'Tracked EU parcel • Free €40+'}
                    </span>
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '10px',
                      border: shippingMethod === 'priority' ? '2px solid #2272FF' : '1px solid #E4E9F2',
                      background: shippingMethod === 'priority' ? '#EAF2FF' : '#FFFFFF',
                      cursor: 'pointer',
                      minWidth: 0,
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', fontWeight: 700, color: '#1A1F2B' }}>
                      <span>
                        <input
                          type="radio"
                          name="shippingMethod"
                          value="priority"
                          checked={shippingMethod === 'priority'}
                          onChange={() => setShippingMethod('priority')}
                          style={{ marginRight: '0.4rem', accentColor: '#2272FF' }}
                        />
                        {lang === 'fr' ? 'Livraison prioritaire suivie (5 à 9 jours ouvrés)' : lang === 'en' ? 'Priority tracked delivery (5 to 9 business days)' : lang === 'es' ? 'Envío prioritario con seguimiento (5 a 9 días laborables)' : 'Prioritätsversand mit Tracking (5 bis 9 Werktage)'}
                      </span>
                      <span>{formatPrice(6.9)}</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#667085' }}>
                      {tc.shippingPriorityDesc || 'Expedited handling & tracking'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Dynamic Delivery Date Banner */}
              <div className="checkout-delivery-callout">
                <div className="delivery-callout-icon">
                  <Truck size={20} />
                </div>
                <div className="delivery-callout-text">
                  <div className="delivery-date-title">
                    {lang === 'fr' ? (
                      <>Livraison suivie estimée : <strong>{deliveryDatesRange}</strong></>
                    ) : lang === 'en' ? (
                      <>Estimated tracked delivery: <strong>{deliveryDatesRange}</strong></>
                    ) : (
                      <>Voraussichtliche Lieferung: <strong>{deliveryDatesRange}</strong></>
                    )}
                  </div>
                  <div className="delivery-date-sub">
                    {selectedCountry.delayText} · {lang === 'fr' ? 'Numéro de suivi inclus par e-mail' : lang === 'en' ? 'Parcel tracking link emailed upon dispatch' : lang === 'es' ? 'Seguimiento por correo electrónico incluido' : 'Sendungsverfolgung per E-Mail inklusive'}
                  </div>
                </div>
              </div>

              {/* Order Recap Preview Accordion (Mobile & Desktop) */}
              <div className="checkout-recap-box">
                <button
                  type="button"
                  className="checkout-recap-toggle"
                  onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShoppingBag size={16} color="#1e3a8a" />
                    <span>{tc.orderSummary || 'Bestellübersicht'} ({items.reduce((acc, i) => acc + i.quantity, 0)} {lang === 'fr' ? 'articles' : lang === 'en' ? 'items' : 'Artikel'})</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <strong style={{ color: '#0f172a' }}>{formatPrice(effectiveTotal)}</strong>
                    {isSummaryExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {isSummaryExpanded && (
                  <div className="checkout-recap-content">
                    <div className="checkout-items-list">
                      {items.map((it) => (
                        <div key={it.key || it.id} className="checkout-recap-item">
                          <img src={it.image} alt={it.name} className="recap-thumb" />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="recap-name">{it.name}</div>
                            {(it.selectedSize || it.selectedColor) && (
                              <div className="recap-variant">
                                {it.selectedSize && `${lang === 'fr' ? 'Taille' : lang === 'en' ? 'Size' : 'Größe'}: ${it.selectedSize} `}
                                {it.selectedColor && `• ${lang === 'fr' ? 'Couleur' : lang === 'en' ? 'Color' : 'Farbe'}: ${it.selectedColor}`}
                              </div>
                            )}
                            <div className="recap-qty">{lang === 'fr' ? 'Qté' : lang === 'en' ? 'Qty' : 'Menge'}: {it.quantity}</div>
                          </div>
                          <div className="recap-price">
                            {formatPrice((it.price * it.quantity))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="checkout-pricing-summary">
                      <div className="summary-row">
                        <span>{tc.subtotal || 'Zwischensumme'}</span>
                        <span>{formatPrice(subtotal)}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="summary-row promo">
                          <span>{tc.discount || 'Rabatt'} ({discountCode})</span>
                          <span>-{formatPrice(discountAmount)}</span>
                        </div>
                      )}
                      <div className="summary-row">
                        <span>{tc.shipping || 'Versand'}</span>
                        <span>
                          {effectiveShippingFee === 0 ? (
                            <strong style={{ color: '#059669' }}>{tc.free || 'Kostenlos'}</strong>
                          ) : (
                            `${formatPrice(effectiveShippingFee)}`
                          )}
                        </span>
                      </div>
                      <div className="summary-row" style={{ fontWeight: 800, color: '#0f172a', borderTop: '1px solid #e2e8f0', paddingTop: '0.4rem' }}>
                        <span>{lang === 'fr' ? 'Total' : lang === 'en' ? 'Total' : lang === 'es' ? 'Total' : 'Gesamt'}</span>
                        <span>{formatPrice(effectiveTotal)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {promoNotice && (
                <div className="checkout-payment-error-box" role="alert" style={{ marginBottom: '0.75rem' }}>
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <p style={{ margin: 0 }}>{promoNotice}</p>
                </div>
              )}
              <button type="submit" className="btn btn-primary btn-block btn-lg checkout-continue-btn">
                <span>{tc.nextBtn || (lang === 'fr' ? 'Continuer vers le paiement sécurisé' : lang === 'en' ? 'Continue to secure payment' : 'Weiter zur sicheren Zahlung')}</span>
                <ArrowRight size={18} />
              </button>
            </form>
        )}

        {/* STEP 2: PAYMENT METHOD & REVIEW */}
        {step === 2 && (
          <form onSubmit={handleProcessPayment} className="checkout-form">
            <div className="checkout-section-header">
              <div>
                <h3 className="checkout-section-title">
                  {lang === 'fr' ? 'Paiement sécurisé' : lang === 'en' ? 'Secure Payment' : 'Sichere Bezahlung'}
                </h3>
                <p className="checkout-section-subtitle">
                  {lang === 'fr'
                    ? 'Votre paiement est traité de manière sécurisée par Stripe.'
                    : lang === 'en'
                    ? 'Your payment is processed securely via Stripe.'
                    : 'Ihre Zahlung wird sicher über Stripe abgewickelt.'}
                </p>
              </div>
              <span style={{ fontSize: '0.75rem', color: '#059669', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                <Lock size={14} /> {lang === 'fr' ? 'Paiement sécurisé par Stripe' : lang === 'en' ? 'Secure Stripe Payment' : 'Sicher bezahlen mit Stripe'}
              </span>
            </div>

            {/* Payment & Inventory Error Banner */}
            {paymentError && !paymentUnavailable && (
              <div className="checkout-payment-error-box" role="alert">
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1 }}>
                  <strong>
                    {paymentError.includes('panier') || paymentError.includes('disponible') || paymentError.includes('stock')
                      ? (lang === 'fr' ? 'Disponibilité des articles' : lang === 'en' ? 'Item Availability' : 'Artikelverfügbarkeit')
                      : (lang === 'fr' ? 'Validation du paiement' : lang === 'en' ? 'Payment Validation' : 'Zahlungsvalidierung')}
                  </strong>
                  <p style={{ marginTop: '0.25rem', lineHeight: 1.45 }}>{paymentError}</p>
                  {(paymentError.includes('panier') || paymentError.includes('disponible') || paymentError.includes('stock')) && (
                    <div style={{ marginTop: '0.6rem' }}>
                      <button
                        type="button"
                        onClick={onClose}
                        className="btn btn-sm btn-outline"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', borderColor: '#ef4444', color: '#b91c1c' }}
                      >
                        {lang === 'fr' ? 'Modifier mon panier' : lang === 'en' ? 'Edit my cart' : 'Warenkorb bearbeiten'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}


            {/* Order summary, always visible before payment */}
            <div className="checkout-recap-box checkout-payment-summary" style={{ marginTop: 0, marginBottom: '1rem' }}>
              <div className="checkout-recap-content" style={{ borderTop: 'none' }}>
                <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', paddingTop: '0.5rem' }}>
                  {tc.orderSummary || (lang === 'fr' ? 'Récapitulatif de commande' : lang === 'en' ? 'Order summary' : lang === 'es' ? 'Resumen del pedido' : 'Bestellübersicht')}
                </div>
                <div className="checkout-items-list">
                  {items.map((it) => (
                    <div key={it.key || it.id} className="checkout-recap-item">
                      <img src={it.image} alt={it.name} className="recap-thumb" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="recap-name">{it.name}</div>
                        <div className="recap-qty">{lang === 'fr' ? 'Qté' : lang === 'en' ? 'Qty' : lang === 'es' ? 'Cant.' : 'Menge'}: {it.quantity}</div>
                      </div>
                      <div className="recap-price" style={{ flexShrink: 0 }}>{formatPrice(it.price * it.quantity)}</div>
                    </div>
                  ))}
                </div>
                <div className="checkout-pricing-summary">
                  <div className="summary-row">
                    <span>{tc.subtotal || (lang === 'fr' ? 'Sous-total' : lang === 'en' ? 'Subtotal' : lang === 'es' ? 'Subtotal' : 'Zwischensumme')}</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="summary-row promo">
                      <span>{tc.discount || (lang === 'fr' ? 'Remise' : lang === 'en' ? 'Discount' : lang === 'es' ? 'Descuento' : 'Rabatt')} ({discountCode})</span>
                      <span>-{formatPrice(discountAmount)}</span>
                    </div>
                  )}
                  <div className="summary-row">
                    <span>{tc.shipping || (lang === 'fr' ? 'Livraison' : lang === 'en' ? 'Shipping' : lang === 'es' ? 'Envío' : 'Versand')}</span>
                    <span>{effectiveShippingFee === 0 ? (tc.free || (lang === 'fr' ? 'Offerte' : lang === 'en' ? 'Free' : lang === 'es' ? 'Gratis' : 'Kostenlos')) : formatPrice(effectiveShippingFee)}</span>
                  </div>
                  <div className="summary-row" style={{ fontWeight: 800, color: '#0f172a', borderTop: '1px solid #e2e8f0', paddingTop: '0.4rem' }}>
                    <span>{lang === 'fr' ? 'Total' : lang === 'en' ? 'Total' : lang === 'es' ? 'Total' : 'Gesamt'}</span>
                    <span>{formatPrice(effectiveTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            {(paymentUnavailable || !stripePromise) ? (
              <div
                className="checkout-payment-unavailable"
                role="status"
                aria-disabled="true"
                style={{
                  padding: '1rem',
                  marginBottom: '1.25rem',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#475569',
                  fontSize: '0.875rem',
                  lineHeight: 1.5,
                  textDecoration: 'none',
                  cursor: 'not-allowed',
                  overflowWrap: 'anywhere'
                }}
              >
                <strong style={{ display: 'block', color: '#334155', marginBottom: '0.25rem' }}>
                  {lang === 'fr' ? 'Paiement indisponible pour le moment' : lang === 'en' ? 'Payment currently unavailable' : lang === 'es' ? 'Pago no disponible en este momento' : 'Zahlung derzeit nicht verfügbar'}
                </strong>
                <span>
                  {lang === 'fr'
                    ? 'Les commandes ne peuvent pas être payées pour le moment. Veuillez réessayer plus tard, aucun montant ne vous sera débité.'
                    : lang === 'en'
                      ? 'Orders cannot be paid right now. Please try again later, you will not be charged.'
                      : lang === 'es'
                        ? 'Los pedidos no se pueden pagar en este momento. Inténtalo más tarde, no se te cobrará nada.'
                        : 'Bestellungen können derzeit nicht bezahlt werden. Bitte später erneut versuchen, es wird nichts abgebucht.'}
                </span>
              </div>
            ) : (
            <div className="real-stripe-payment-card" style={{ marginBottom: '1.25rem', width: '100%', boxSizing: 'border-box', minWidth: 0 }}>
              <div className="stripe-header-badge">
                <div className="stripe-official-logo">
                  <span className="stripe-brand-text">stripe</span>
                  <span className="stripe-certified-tag">{lang === 'fr' ? 'PAIEMENT SÉCURISÉ' : lang === 'en' ? 'SECURE PAYMENT' : 'SICHERE ZAHLUNG'}</span>
                </div>
                <span className="stripe-secure-indicator">
                  <Lock size={13} color="#059669" /> {lang === 'fr' ? '100% Chiffré & 3D Secure' : lang === 'en' ? '100% Encrypted & 3D Secure' : '100% Verschlüsselt & 3D Secure'}
                </span>
              </div>

              <div className="accepted-cards-row" style={{ marginBottom: '1rem' }}>
                <span className="accepted-card-pill">💳 {lang === 'fr' ? 'Carte Bancaire' : lang === 'en' ? 'Credit Card' : 'Kreditkarte'}</span>
                <span className="accepted-card-pill">Visa</span>
                <span className="accepted-card-pill">Mastercard</span>
                <span className="accepted-card-pill">Amex</span>
                {stripeWallets.applePay && (
                  <span className="accepted-card-pill" style={{ color: '#0f172a', fontWeight: 700 }}>
                     Apple Pay
                  </span>
                )}
                {stripeWallets.googlePay && (
                  <span className="accepted-card-pill" style={{ color: '#0f172a', fontWeight: 700 }}>
                    Google Pay
                  </span>
                )}
              </div>

              {/* Stripe Payment Element Mount */}
              {isInitializingStripe && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '2rem 1rem', color: '#64748b', fontSize: '0.875rem' }}>
                  <RefreshCw size={18} className="spin-icon" color="#1e3a8a" />
                  <span>{lang === 'fr' ? 'Chargement du formulaire Stripe sécurisé...' : lang === 'en' ? 'Loading secure Stripe form...' : 'Sicheres Stripe-Zahlungsformular wird geladen...'}</span>
                </div>
              )}

              <div ref={paymentMountRef} id="stripe-payment-element-mount" style={{ minHeight: isInitializingStripe ? '0px' : '150px' }} />

              <div style={{ textAlign: 'center', marginTop: '0.85rem', paddingTop: '0.65rem', borderTop: '1px dashed #e2e8f0' }}>
                <button
                  type="button"
                  onClick={handleHostedCheckoutRedirect}
                  disabled={isProcessingPayment || paymentUnavailable}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    fontSize: '0.8125rem',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    padding: '0.2rem'
                  }}
                >
                  {lang === 'fr'
                    ? 'Ou payer sur la page sécurisée Stripe Checkout →'
                    : lang === 'en'
                    ? 'Or pay on secure Stripe Checkout page →'
                    : 'Oder auf der sicheren Stripe Checkout-Seite bezahlen →'}
                </button>
              </div>
            </div>
            )}

            {/* Delivery address & total recap summary */}
            <div className="checkout-final-recap">
              <div className="recap-line">
                <span>{lang === 'fr' ? 'Adresse de livraison :' : lang === 'en' ? 'Shipping address:' : 'Lieferadresse:'}</span>
                <strong>{formData.firstName} {formData.lastName}, {formData.address}, {formData.postalCode} {formData.city} ({selectedCountry.name})</strong>
              </div>
              <div className="recap-line">
                <span>{lang === 'fr' ? 'Date estimée :' : lang === 'en' ? 'Estimated delivery:' : 'Voraussichtliche Lieferung:'}</span>
                <strong>{deliveryDatesRange} ({selectedCountry.delayText})</strong>
              </div>
              <div className="recap-total-line">
                <span>{lang === 'fr' ? 'Montant total à débiter :' : lang === 'en' ? 'Total amount:' : 'Gesamtbetrag:'}</span>
                <strong className="final-price-tag">{formatPrice(effectiveTotal)}</strong>
              </div>
            </div>

            <div className="checkout-actions-row" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: '0 1 auto', minWidth: 0, whiteSpace: 'normal' }}
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={16} />
                <span>{tc.backBtn || (lang === 'fr' ? "Modifier l'adresse" : lang === 'en' ? 'Change address' : lang === 'es' ? 'Cambiar la dirección' : 'Adresse ändern')}</span>
              </button>

              <button
                type="submit"
                disabled={isProcessingPayment || paymentUnavailable || isInitializingStripe}
                className="btn btn-primary btn-lg checkout-pay-btn"
                aria-disabled={isProcessingPayment || paymentUnavailable || isInitializingStripe}
                style={{ flex: '1 1 180px', minWidth: 0, whiteSpace: 'normal', textAlign: 'center' }}
              >
                {isProcessingPayment ? (
                  <>
                    <RefreshCw size={18} className="spin-icon" />
                    <span>{lang === 'fr' ? 'Paiement en cours...' : lang === 'en' ? 'Processing payment...' : lang === 'es' ? 'Procesando el pago...' : 'Zahlung läuft...'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    <span>{lang === 'fr' ? `Payer ${formatPrice(effectiveTotal)}` : lang === 'en' ? `Pay ${formatPrice(effectiveTotal)}` : lang === 'es' ? `Pagar ${formatPrice(effectiveTotal)}` : `${formatPrice(effectiveTotal)} bezahlen`}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: ORDER CONFIRMED & TRACKING HANDOFF */}
        {step === 3 && createdOrder && (
          <div className="checkout-form checkout-success-view">
            <div className="success-icon-pulse">
              <CheckCircle2 size={54} color="#10b981" />
            </div>

            <h3 className="success-heading">
              {lang === 'fr' ? 'Merci pour votre commande !' : lang === 'en' ? 'Thank you for your order!' : 'Vielen Dank für Ihre Bestellung!'}
            </h3>
            <p className="success-subtitle">
              {lang === 'fr' ? (
                <>Votre commande a bien été enregistrée. Un accusé de réception a été envoyé à <strong>{createdOrder.customer.email}</strong>.</>
              ) : lang === 'en' ? (
                <>Your order has been placed. A confirmation email was sent to <strong>{createdOrder.customer.email}</strong>.</>
              ) : (
                <>Ihre Bestellung wurde erfolgreich erfasst. Eine Bestätigung wurde an <strong>{createdOrder.customer.email}</strong> gesendet.</>
              )}
            </p>

            {/* Stripe Payment Confirmation Seal */}
            <div className="success-3ds-seal">
              <ShieldCheck size={20} color="#059669" />
              <div>
                <strong>{lang === 'fr' ? 'Paiement sécurisé par Stripe validé' : lang === 'en' ? 'Secure Stripe Payment Verified' : 'Sichere Zahlung über Stripe verifiziert'}</strong>
                <p>
                  {lang === 'fr'
                    ? 'Votre transaction a été traitée directement et en toute sécurité par la passerelle Stripe.'
                    : lang === 'en'
                    ? 'Your transaction was processed directly and securely by the Stripe gateway.'
                    : 'Ihre Transaktion wurde sicher über das Stripe-Zahlungsgateway abgewickelt.'}
                </p>
              </div>
            </div>

            {/* Order Number Box */}
            <div className="success-order-box">
              <div>
                <span className="order-box-label">{lang === 'fr' ? 'NUMÉRO DE COMMANDE' : lang === 'en' ? 'ORDER NUMBER' : 'BESTELLNUMMER'}</span>
                <div className="order-number-display">{createdOrder.orderNumber}</div>
              </div>
              <button
                className="copy-order-btn"
                onClick={copyOrderNumber}
                title={lang === 'fr' ? 'Copier le numéro de commande' : lang === 'en' ? 'Copy order number' : 'Bestellnummer kopieren'}
              >
                {isCopied ? (
                  <>
                    <Check size={16} color="#059669" />
                    <span style={{ color: '#059669' }}>{lang === 'fr' ? 'Copié !' : lang === 'en' ? 'Copied!' : 'Kopiert!'}</span>
                  </>
                ) : (
                  <>
                    <Copy size={16} />
                    <span>{lang === 'fr' ? 'Copier' : lang === 'en' ? 'Copy' : 'Kopieren'}</span>
                  </>
                )}
              </button>
            </div>

            {/* Delivery Promise Card */}
            <div className="success-delivery-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                <Truck size={18} color="#1e3a8a" />
                <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#0f172a' }}>
                  {lang === 'fr' ? `Livraison prévue : ${createdOrder.estimatedDelivery}` : lang === 'en' ? `Estimated delivery: ${createdOrder.estimatedDelivery}` : `Voraussichtliche Lieferung: ${createdOrder.estimatedDelivery}`}
                </span>
              </div>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: 0 }}>
                {lang === 'fr'
                  ? createdOrder.carrier ? `Expédié via ${createdOrder.carrier} à l'adresse : ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}).` : `Livraison à l'adresse : ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}). Le transporteur et le suivi vous seront communiqués à l'expédition.`
                  : lang === 'en'
                  ? createdOrder.carrier ? `Shipped via ${createdOrder.carrier} to: ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}).` : `Delivery to: ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}). Carrier and tracking will be shared at dispatch.`
                  : createdOrder.carrier ? `Versand über ${createdOrder.carrier} an: ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}).` : `Lieferung an: ${createdOrder.customer.address}, ${createdOrder.customer.postalCode} ${createdOrder.customer.city} (${selectedCountry.name}). Versanddienstleister und Tracking werden beim Versand mitgeteilt.`}
              </p>
            </div>

            {/* Email Notification & Web Preview Card */}
            <div className="success-delivery-card" style={{ borderLeft: '4px solid #2563eb', background: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Mail size={18} color="#2563eb" />
                  <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#0f172a' }}>
                    {lang === 'fr' ? 'Email de confirmation & facture' : lang === 'en' ? 'Confirmation email & invoice' : 'Bestellbestätigung & Rechnung'}
                  </span>
                </div>
                <span style={{ fontSize: '0.75rem', background: '#ecfdf5', color: '#059669', padding: '0.2rem 0.6rem', borderRadius: '9999px', fontWeight: 600 }}>
                  {lang === 'fr' ? '✓ Facture acquittée & TVA' : lang === 'en' ? '✓ Paid Invoice & VAT' : '✓ Bezahlte Rechnung & MwSt.'}
                </span>
              </div>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 0.5rem 0' }}>
                {lang === 'fr' ? (
                  <>Un récapitulatif détaillé avec facture et lien de suivi sera envoyé à <strong>{createdOrder.customer?.email}</strong>.</>
                ) : lang === 'en' ? (
                  <>A detailed receipt with invoice and tracking link will be sent to <strong>{createdOrder.customer?.email}</strong>.</>
                ) : (
                  <>Eine detaillierte Bestellübersicht mit Rechnung und Sendungsverfolgung wird an <strong>{createdOrder.customer?.email}</strong> gesendet.</>
                )}
              </p>
              {createdOrder.emailPreviewUrl && (
                <div style={{ marginTop: '0.25rem' }}>
                  <a
                    href={createdOrder.emailPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.8125rem',
                      color: '#2563eb',
                      borderColor: '#93c5fd',
                      background: '#ffffff',
                      textDecoration: 'none',
                      fontWeight: 600
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>{lang === 'fr' ? "Voir l'aperçu de l'email" : lang === 'en' ? 'View email receipt' : 'E-Mail-Beleg ansehen'}</span>
                  </a>
                </div>
              )}
            </div>

            {/* Loyalty Points Earned Card */}
            <div className="success-loyalty-card">
              <div className="loyalty-card-icon-wrap">
                <Gift size={20} color="#ec4899" />
              </div>
              <div>
                <h5 className="success-loyalty-title">
                  {lang === 'fr' ? 'Points fidélité crédités' : lang === 'en' ? 'Loyalty points credited' : 'Treuepunkte gutgeschrieben'}
                </h5>
                <p className="success-loyalty-desc">
                  {lang === 'fr'
                    ? 'Le paiement étant confirmé, vos points fidélité sont crédités sur votre compte. Utilisez-les pour débloquer des bons de réduction lors de votre prochain achat.'
                    : lang === 'en'
                    ? 'Your loyalty balance has been updated. Use points to redeem reward vouchers on future orders.'
                    : 'Ihre Treuepunkte wurden gutgeschrieben. Lösen Sie diese bei Ihren nächsten Einkäufen gegen Rabatte ein.'}
                </p>
              </div>
            </div>

            {/* Tracking Steps Preview */}
            <div className="success-steps-card">
              <h4 style={{ fontSize: '0.875rem', fontWeight: 700, marginBottom: '0.75rem', color: '#0f172a' }}>
                {lang === 'fr' ? 'Progression logistique en temps réel :' : lang === 'en' ? 'Real-time shipment progress:' : 'Sendungsfortschritt in Echtzeit:'}
              </h4>
              <div className="tracking-timeline">
                {createdOrder.trackingSteps.map((s, idx) => (
                  <div
                    key={idx}
                    className={`timeline-step ${s.done ? 'completed' : idx === 2 ? 'active' : ''}`}
                  >
                    <div className="timeline-dot">
                      {s.done ? '✓' : idx + 1}
                    </div>
                    <div style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{s.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{s.date}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="success-actions-row">
              <button
                className="btn btn-primary btn-lg"
                style={{ flex: 1 }}
                onClick={() => {
                  if (onOpenTracking) {
                    onOpenTracking(createdOrder.orderNumber);
                  } else {
                    onClose();
                  }
                }}
              >
                <Truck size={18} />
                <span>{lang === 'fr' ? 'Suivre ma commande en direct ➔' : lang === 'en' ? 'Track my order live ➔' : 'Sendung live verfolgen ➔'}</span>
              </button>

              <button className="btn btn-outline" onClick={onClose}>
                {lang === 'fr' ? 'Continuer mes achats' : lang === 'en' ? 'Continue shopping' : 'Weiter einkaufen'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
