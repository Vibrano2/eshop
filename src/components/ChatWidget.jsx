import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Bot, User, Sparkles, Package, Truck, ArrowRight, ShieldCheck, Tag } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { useLegal } from '../hooks/useLegal';

const CHAT_MINIMIZED_KEY = 'eshop_chat_launcher_minimized';

export default function ChatWidget({
  lang = 'fr',
  isCheckoutOpen = false,
  isSuppressed = false,
  onOpenTracking,
  onOpenShop,
  onOpenReassurance
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(() => {
    try {
      return sessionStorage.getItem(CHAT_MINIMIZED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hasUnread, setHasUnread] = useState(true);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const t = TRANSLATIONS[lang]?.chat || TRANSLATIONS.fr.chat;
  const legal = useLegal();

  const launcherLabel = lang === 'fr' ? 'Aide & Chat' : lang === 'de' ? 'Hilfe & Chat' : lang === 'es' ? 'Ayuda y chat' : 'Help & Chat';
  const justNowLabel = lang === 'fr' ? 'À l’instant' : lang === 'de' ? 'Gerade eben' : lang === 'es' ? 'Ahora mismo' : 'Just now';
  const trackOrderBtnLabel = lang === 'fr' ? 'Ouvrir le suivi de colis' : lang === 'de' ? 'Sendungsverfolgung öffnen' : lang === 'es' ? 'Abrir el seguimiento del pedido' : 'Open Order Tracking';
  const guaranteesBtnLabel = lang === 'fr' ? 'Consulter les garanties UE' : lang === 'de' ? 'EU-Garantien ansehen' : lang === 'es' ? 'Ver las garantías UE' : 'View EU Guarantees';
  const shopBtnLabel = lang === 'fr' ? 'Explorer la boutique' : lang === 'de' ? 'Shop entdecken' : lang === 'es' ? 'Explorar la tienda' : 'Explore Shop';
  const supportLabel = lang === 'fr' ? 'Support client en ligne' : lang === 'de' ? 'Online-Kundenservice' : lang === 'es' ? 'Atención al cliente en línea' : 'Online customer support';
  const panelLabel = lang === 'fr' ? 'Fenêtre de chat de support' : lang === 'de' ? 'Support-Chatfenster' : lang === 'es' ? 'Ventana de chat de soporte' : 'Support chat window';
  const closeLabel = lang === 'fr' ? 'Fermer la fenêtre de chat' : lang === 'de' ? 'Chatfenster schließen' : lang === 'es' ? 'Cerrar la ventana de chat' : 'Close chat window';
  const minimizeLabel = lang === 'fr' ? 'Réduire le bouton de chat' : lang === 'de' ? 'Chat-Schaltfläche minimieren' : lang === 'es' ? 'Minimizar el botón de chat' : 'Minimize chat button';
  const restoreLabel = lang === 'fr' ? 'Ouvrir le chat d’aide' : lang === 'de' ? 'Hilfe-Chat öffnen' : lang === 'es' ? 'Abrir el chat de ayuda' : 'Open help chat';

  const initialMessages = [
    {
      id: 1,
      sender: 'bot',
      text: t.welcomeMessage,
      time: justNowLabel
    }
  ];

  const [messages, setMessages] = useState(initialMessages);
  const messagesEndRef = useRef(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (isOpen && !isCheckoutOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping, isOpen, isCheckoutOpen]);

  // Hidden while checkout is open, and while the parent suppresses the
  // launcher (product, cart, auth, legal, tracking, menu, etc. open).
  if (isCheckoutOpen) return null;
  if (isSuppressed && !isOpen) return null;

  const handleOpenChat = () => {
    setIsOpen(true);
    setHasUnread(false);
    setIsMinimized(false);
    try {
      sessionStorage.removeItem(CHAT_MINIMIZED_KEY);
    } catch {
      // Session storage unavailable: launcher simply stays visible.
    }
  };

  const handleMinimizeLauncher = () => {
    setIsMinimized(true);
    try {
      sessionStorage.setItem(CHAT_MINIMIZED_KEY, '1');
    } catch {
      // Session storage unavailable: minimized for this render only.
    }
  };

  const handleBotReply = (userQuery) => {
    setIsTyping(true);

    setTimeout(() => {
      const q = userQuery.toLowerCase().trim();
      let reply = '';
      let actionType = null;

      if (q.includes('livraison') || q.includes('delai') || q.includes('délai') || q.includes('frais') || q.includes('shipping') || q.includes('lieferung') || q.includes('envío') || q.includes('envio') || q.includes('plazo')) {
        reply = lang === 'de'
          ? "🚚 Standardversand mit Sendungsverfolgung: 5 bis 9 Werktage in Europa. Ab 40 € ist der Versand kostenlos (sonst 3,90 €)."
          : lang === 'en'
          ? "🚚 Tracked standard delivery takes 5 to 9 business days in Europe. Free shipping on orders over €40 (otherwise €3.90)."
          : lang === 'es'
          ? "🚚 Envío estándar con seguimiento en 5 a 9 días laborables en Europa. Gratis en pedidos superiores a 40 € (3,90 € en caso contrario)."
          : "🚚 Livraison standard suivie en 5 à 9 jours ouvrés en Europe. Elle est offerte dès 40 € d'achat (3,90 € sinon).";
      } else if (q.includes('suivi') || q.includes('colis') || q.includes('track') || q.includes('commande') || q.includes('bestellung') || q.includes('pedido') || q.includes('seguimiento')) {
        reply = lang === 'de'
          ? "📦 Sie können den Fortschritt Ihres Pakets in Echtzeit über unser Tracking-Tool verfolgen. Haben Sie eine Bestellnummer?"
          : lang === 'en'
          ? "📦 You can track your parcel in real-time with our tracking portal. Do you have your order number ready?"
          : lang === 'es'
          ? "📦 Puedes seguir tu paquete en tiempo real con nuestro portal de seguimiento. ¿Tienes a mano tu número de pedido?"
          : "📦 Vous pouvez suivre l’acheminement de votre colis en temps réel avec notre module de suivi dédié. Cliquez ci-dessous pour ouvrir le suivi :";
        actionType = 'tracking';
      } else if (q.includes('retour') || q.includes('remboursement') || q.includes('retractation') || q.includes('return') || q.includes('rückgabe') || q.includes('devolución') || q.includes('devolucion') || q.includes('reembolso')) {
        reply = lang === 'de'
          ? "🔄 Gemäß den EU-Vorschriften haben Sie 14 Tage ab Erhalt Zeit, um Ihre Meinung ohne Begründung zu ändern. Retourenlabel und Rücksendeadresse werden nach Prüfung Ihrer Anfrage übermittelt."
          : lang === 'en'
          ? "🔄 In compliance with EU law, you have 14 days from delivery to return any item without justification. The return label and address are sent after your request is validated."
          : lang === 'es'
          ? "🔄 Según la normativa europea, tienes 14 días desde la entrega para devolver un artículo sin justificación. La etiqueta y la dirección de devolución se envían tras validar tu solicitud."
          : "🔄 Conformément à la législation européenne, vous disposez de 14 jours dès réception pour changer d'avis sans motif. Étiquette et adresse de retour envoyées après validation de votre demande.";
      } else if (q.includes('promo') || q.includes('code') || q.includes('reduction') || q.includes('rabatt') || q.includes('discount') || q.includes('descuento')) {
        reply = lang === 'de'
          ? "🎁 Aktionscodes sind persönlich (Newsletter oder Treueprogramm) und werden im Warenkorb geprüft. Es gibt keinen öffentlichen Rabattcode."
          : lang === 'en'
          ? "🎁 Promo codes are personal (newsletter or loyalty programme) and are validated in your cart. There is no public discount code."
          : lang === 'es'
          ? "🎁 Los códigos promocionales son personales (boletín o programa de fidelidad) y se validan en tu cesta. No hay ningún código de descuento público."
          : "🎁 Les codes promo sont personnels (newsletter ou programme de fidélité) et sont validés dans votre panier. Il n'y a pas de code de réduction public.";
      } else if (q.includes('garantie') || q.includes('ce') || q.includes('panne') || q.includes('warranty') || q.includes('garantía') || q.includes('garantia')) {
        reply = lang === 'de'
          ? "🛡️ Alle unsere Produkte entsprechen den strengen CE-Normen und beinhalten 2 Jahre gesetzliche EU-Garantie mit reaktionsschnellem Ersatz."
          : lang === 'en'
          ? "🛡️ All our products comply with European CE safety standards and carry a 2-year statutory EU warranty with full replacement or refund support."
          : lang === 'es'
          ? "🛡️ Todos nuestros productos cumplen las normas europeas CE y tienen 2 años de garantía legal UE."
          : "🛡️ Tous nos produits sont certifiés conformes aux normes européennes CE et bénéficient de la garantie légale de conformité de 2 ans.";
        actionType = 'reassurance';
      } else if (q.includes('contact') || q.includes('humain') || q.includes('conseiller') || q.includes('email') || q.includes('support')) {
        reply = legal?.supportEmail
          ? (lang === 'de'
            ? `💬 Unser Kundenteam erreichen Sie unter ${legal.supportEmail}.`
            : lang === 'en'
              ? `💬 You can contact our support team at ${legal.supportEmail}.`
              : lang === 'es'
                ? `💬 Puedes contactar con nuestro equipo en ${legal.supportEmail}.`
                : `💬 Notre équipe est à votre disposition par e-mail à ${legal.supportEmail}.`)
          : (lang === 'de'
            ? "💬 Die Kontaktinformationen finden Sie im Impressum der Website."
            : lang === 'en'
              ? "💬 Contact details are available in the site's legal notice."
              : lang === 'es'
                ? "💬 Los datos de contacto figuran en el aviso legal del sitio."
                : "💬 Les coordonnées de contact figurent dans les mentions légales du site.");
      } else {
        reply = lang === 'de'
          ? "Ich habe Ihre Anfrage notiert. Sie können unseren Katalog mit über 110 praktischen Produkten durchsuchen oder eine Option unten auswählen."
          : lang === 'en'
          ? "I've noted your request. Feel free to browse our 110+ smart everyday gadgets or select a quick topic below."
          : lang === 'es'
          ? "He anotado tu pregunta. Puedes explorar nuestra selección de más de 110 productos prácticos o elegir un tema rápido abajo."
          : "J'ai bien noté votre question. Vous pouvez explorer notre sélection de 110 gadgets astucieux ou choisir l'un des sujets rapides ci-dessous :";
        actionType = 'shop';
      }

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: 'bot',
          text: reply,
          actionType,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      setIsTyping(false);
    }, 450);
  };

  const handleSendMessage = (e) => {
    e?.preventDefault();
    if (!inputText.trim()) return;

    const userText = inputText;
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: 'user',
        text: userText,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setInputText('');
    handleBotReply(userText);
  };

  const handleQuickTopic = (topicKey, topicLabel) => {
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: 'user',
        text: topicLabel,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    handleBotReply(topicKey);
  };

  return (
    <aside className="chat-widget-wrapper" aria-label={supportLabel}>
      {/* Floating Launcher Button (icon only on mobile via CSS) */}
      {!isOpen && !isMinimized && (
        <div className="chat-launcher-wrap">
          <button
            type="button"
            className="chat-launcher-btn chat-launcher-btn--icon-only-mobile"
            onClick={handleOpenChat}
            title={t.launcherTooltip}
            aria-label={launcherLabel}
            aria-expanded="false"
          >
            <span className="chat-launcher-icon-wrap">
              <MessageCircle size={24} color="#ffffff" />
              {hasUnread && <span className="chat-notification-dot" />}
            </span>
            <span className="chat-launcher-label chat-launcher-label--hide-mobile">{launcherLabel}</span>
          </button>
          <button
            type="button"
            className="chat-launcher-dismiss"
            onClick={handleMinimizeLauncher}
            title={minimizeLabel}
            aria-label={minimizeLabel}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Minimized launcher: small restore control, remembered per session */}
      {!isOpen && isMinimized && (
        <button
          type="button"
          className="chat-launcher-minimized"
          onClick={handleOpenChat}
          title={restoreLabel}
          aria-label={restoreLabel}
          aria-expanded="false"
        >
          <MessageCircle size={18} />
          {hasUnread && <span className="chat-notification-dot" />}
        </button>
      )}

      {/* Chat Window Panel */}
      {isOpen && (
        <div className="chat-window-panel" role="region" aria-label={panelLabel}>
          {/* Chat Header */}
          <div className="chat-header">
            <div className="chat-header-profile">
              <div className="chat-avatar-badge">
                <Bot size={20} color="#2563eb" />
                <span className="chat-online-status" />
              </div>
              <div>
                <h4 className="chat-title">{t.headerTitle}</h4>
                <span className="chat-subtitle">{t.status}</span>
              </div>
            </div>
            <button
              className="chat-close-btn"
              onClick={() => setIsOpen(false)}
              aria-label={closeLabel}
            >
              <X size={18} />
            </button>
          </div>

          {/* Messages Body */}
          <div className="chat-messages-container">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-message-row ${msg.sender === 'user' ? 'row-user' : 'row-bot'}`}
              >
                {msg.sender === 'bot' && (
                  <div className="msg-bot-avatar">
                    <Bot size={14} color="#2563eb" />
                  </div>
                )}
                <div className={`chat-bubble ${msg.sender === 'user' ? 'bubble-user' : 'bubble-bot'}`}>
                  <p className="msg-text">{msg.text}</p>
                  <span className="msg-time">{msg.time}</span>

                  {/* Interactive In-Message Actions */}
                  {msg.actionType === 'tracking' && onOpenTracking && (
                    <button
                      className="chat-action-btn"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenTracking();
                      }}
                    >
                      <Package size={14} />
                      <span>{trackOrderBtnLabel}</span>
                    </button>
                  )}
                  {msg.actionType === 'reassurance' && onOpenReassurance && (
                    <button
                      className="chat-action-btn"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenReassurance();
                      }}
                    >
                      <ShieldCheck size={14} />
                      <span>{guaranteesBtnLabel}</span>
                    </button>
                  )}
                  {msg.actionType === 'shop' && onOpenShop && (
                    <button
                      className="chat-action-btn"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenShop('all');
                      }}
                    >
                      <Truck size={14} />
                      <span>{shopBtnLabel}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Simulated typing animation */}
            {isTyping && (
              <div className="chat-message-row row-bot">
                <div className="msg-bot-avatar">
                  <Bot size={14} color="#2563eb" />
                </div>
                <div className="chat-bubble bubble-bot typing-bubble">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Topics Carousel */}
          <div className="chat-quick-topics">
            <span className="quick-topics-label">{t.quickTopicsTitle}</span>
            <div className="quick-topics-pills chat-quick-topics-wrap">
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('livraison', t.topicDelivery)}
              >
                {t.topicDelivery}
              </button>
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('suivi', t.topicTracking)}
              >
                {t.topicTracking}
              </button>
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('retours', t.topicReturns)}
              >
                {t.topicReturns}
              </button>
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('promo', t.topicPromo)}
              >
                {t.topicPromo}
              </button>
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('garantie', t.topicWarranty)}
              >
                {t.topicWarranty}
              </button>
              <button
                className="quick-pill"
                onClick={() => handleQuickTopic('contact', t.topicHuman)}
              >
                {t.topicHuman}
              </button>
            </div>
          </div>

          {/* Input Form */}
          <form className="chat-input-form" onSubmit={handleSendMessage}>
            <input
              type="text"
              className="chat-input-field"
              placeholder={t.inputPlaceholder}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
            <button
              type="submit"
              className="chat-send-btn"
              disabled={!inputText.trim()}
              aria-label={t.send}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
