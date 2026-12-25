import React from 'react';
import { ShoppingBag, PackageCheck, Truck, RotateCcw } from 'lucide-react';

const HOW_IT_WORKS_COPY = {
    en: {
        eyebrow: 'Simple & Transparent',
        title: 'How ordering works',
        subtitle: 'From checkout to your doorstep across Europe in four clear steps.',
        steps: [
            {
                num: '01',
                title: '1. Order',
                desc: 'Pick your essentials and pay securely in EUR with instant order confirmation.',
                icon: ShoppingBag,
            },
            {
                num: '02',
                title: '2. We dispatch',
                desc: 'Your order is packed and handed to our carrier within 24 to 48 business hours.',
                icon: PackageCheck,
            },
            {
                num: '03',
                title: '3. Tracked delivery',
                desc: 'Follow your parcel with a tracking link straight to France, Germany, Belgium, Spain, Italy, or the Netherlands.',
                icon: Truck,
            },
            {
                num: '04',
                title: '4. 14-day returns',
                desc: 'Changed your mind? Request a straightforward return within 14 days of delivery.',
                icon: RotateCcw,
            },
        ],
    },
    fr: {
        eyebrow: 'Simple et transparent',
        title: 'Comment fonctionne votre commande',
        subtitle: 'De la validation du panier à votre porte en Europe, en quatre étapes claires.',
        steps: [
            {
                num: '01',
                title: '1. Commande',
                desc: 'Choisissez vos indispensables et réglez en EUR avec confirmation immédiate.',
                icon: ShoppingBag,
            },
            {
                num: '02',
                title: '2. Expédition',
                desc: 'Votre colis est préparé et remis au transporteur sous 24 à 48 heures ouvrées.',
                icon: PackageCheck,
            },
            {
                num: '03',
                title: '3. Livraison suivie',
                desc: 'Suivez votre colis grâce au lien de suivi vers la France, l’Allemagne, la Belgique, l’Espagne, l’Italie ou les Pays-Bas.',
                icon: Truck,
            },
            {
                num: '04',
                title: '4. Retours sous 14 jours',
                desc: 'Vous changez d’avis ? Demandez un retour simple dans les 14 jours suivant la réception.',
                icon: RotateCcw,
            },
        ],
    },
    de: {
        eyebrow: 'Einfach & Transparent',
        title: 'So funktioniert Ihre Bestellung',
        subtitle: 'Vom Warenkorb bis an Ihre Haustür in Europa in vier klaren Schritten.',
        steps: [
            {
                num: '01',
                title: '1. Bestellen',
                desc: 'Wählen Sie Ihre Alltagshelfer und zahlen Sie sicher in EUR mit sofortiger Bestätigung.',
                icon: ShoppingBag,
            },
            {
                num: '02',
                title: '2. Versand',
                desc: 'Ihre Bestellung wird innerhalb von 24 bis 48 Werktagstunden verpackt und versendet.',
                icon: PackageCheck,
            },
            {
                num: '03',
                title: '3. Sendungsverfolgung',
                desc: 'Verfolgen Sie Ihr Paket per Tracking-Link nach Deutschland, Frankreich, Belgien, Spanien, Italien oder in die Niederlande.',
                icon: Truck,
            },
            {
                num: '04',
                title: '4. 14 Tage Rückgabe',
                desc: 'Nicht das Richtige? Beantragen Sie innerhalb von 14 Tagen nach Lieferung unkompliziert eine Rücksendung.',
                icon: RotateCcw,
            },
        ],
    },
    es: {
        eyebrow: 'Sencillo y transparente',
        title: 'Cómo funciona tu pedido',
        subtitle: 'Desde el pago hasta tu puerta en Europa en cuatro pasos claros.',
        steps: [
            {
                num: '01',
                title: '1. Pedido',
                desc: 'Elige tus imprescindibles y paga de forma segura en EUR con confirmación inmediata.',
                icon: ShoppingBag,
            },
            {
                num: '02',
                title: '2. Envío',
                desc: 'Preparamos y entregamos tu pedido al transportista en 24 a 48 horas laborables.',
                icon: PackageCheck,
            },
            {
                num: '03',
                title: '3. Entrega con seguimiento',
                desc: 'Sigue tu paquete con el enlace de seguimiento en España, Francia, Alemania, Bélgica, Italia o Países Bajos.',
                icon: Truck,
            },
            {
                num: '04',
                title: '4. Devoluciones en 14 días',
                desc: '¿Has cambiado de opinión? Solicita una devolución sencilla en un plazo de 14 días desde la entrega.',
                icon: RotateCcw,
            },
        ],
    },
};

export function HowOrderingWorks({ lang = 'en' }) {
    const copy = HOW_IT_WORKS_COPY[lang] || HOW_IT_WORKS_COPY.en;

    return (
        <section className="how-it-works-section" aria-label={copy.title}>
            <div className="container">
                <div className="section-header-modern center">
                    <span className="section-eyebrow">{copy.eyebrow}</span>
                    <h2 className="section-title-modern">{copy.title}</h2>
                    <p className="section-subtitle-modern">{copy.subtitle}</p>
                </div>

                <div className="how-it-works-grid">
                    {copy.steps.map((step) => {
                        const Icon = step.icon;
                        return (
                            <div key={step.num} className="how-step-card how-step-card--mobile-wrap">
                                <div className="how-step-top">
                                    <div className="how-step-icon-badge" aria-hidden="true">
                                        <Icon size={22} />
                                    </div>
                                    <span className="how-step-num">{step.num}</span>
                                </div>
                                <h3 className="how-step-title">{step.title}</h3>
                                <p className="how-step-desc">{step.desc}</p>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

export default HowOrderingWorks;
