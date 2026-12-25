import React, { useState } from 'react';
import {
  X,
  Gift,
  Share2,
  Copy,
  Check,
  Award,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Mail,
  MessageCircle,
  Tag,
  CheckCircle2
} from 'lucide-react';
import { LOYALTY_REWARDS } from '../data/loyalty';
import { TRANSLATIONS } from '../data/translations';

export default function LoyaltyModal({
  isOpen,
  onClose,
  loyaltyState,
  onClaimReward,
  onApplyPromoCode,
  currentUser = null,
  onOpenAuth,
  lang = 'fr'
}) {
  const [activeTab, setActiveTab] = useState('referral'); // 'referral' | 'rewards'
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCoupon, setCopiedCoupon] = useState(null);
  const [claimMessage, setClaimMessage] = useState('');
  const [claimingId, setClaimingId] = useState(null);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang]?.loyalty || TRANSLATIONS.fr.loyalty;

  const referralCode = loyaltyState.referralCode || '';
  const referralLink = referralCode ? `https://eshopstore.shop?ref=${referralCode}` : 'https://eshopstore.shop';

  const handleCopyCode = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyCoupon = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCoupon(code);
    setTimeout(() => setCopiedCoupon(null), 2500);
  };

  // WhatsApp share
  const whatsappShareText = encodeURIComponent(
    `Hello ! Découvre eshopstore.shop, la boutique de gadgets pratiques du quotidien. Utilise mon code parrainage ${referralCode} lors de ta première commande : ${referralLink}`
  );
  const whatsappUrl = `https://api.whatsapp.com/send?text=${whatsappShareText}`;

  // Email share
  const emailSubject = encodeURIComponent('Découvre eshopstore.shop !');
  const emailBody = encodeURIComponent(
    `Bonjour,\n\nJe t'invite à découvrir la boutique eshopstore.shop spécialisée dans les gadgets utiles.\n\nUtilise mon code parrainage ${referralCode} lors de ta première commande :\n${referralLink}\n\nÀ bientôt !`
  );
  const emailUrl = `mailto:?subject=${emailSubject}&body=${emailBody}`;

  // Next tier computation
  const nextReward = LOYALTY_REWARDS.find((r) => r.pointsRequired > loyaltyState.points);
  const pointsToNext = nextReward ? nextReward.pointsRequired - loyaltyState.points : 0;
  const progressPercent = nextReward
    ? Math.min(100, Math.round((loyaltyState.points / nextReward.pointsRequired) * 100))
    : 100;

  return (
    <div className="modal-backdrop-fade" onClick={onClose} role="dialog" aria-modal="true">
      <div className="loyalty-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="loyalty-modal-header">
          <div className="loyalty-header-info">
            <div className="loyalty-pill-badge">
              <Gift size={14} />
              <span>{t.modalTitle}</span>
            </div>
            <h2 className="loyalty-modal-title">{t.modalTitle}</h2>
            <p className="loyalty-modal-subtitle">{t.modalSubtitle}</p>
          </div>

          <div className="loyalty-header-right">
            <div className="loyalty-balance-pill">
              <span className="balance-val">{loyaltyState.points}</span>
              <span className="balance-unit">{t.pointsSuffix}</span>
            </div>
            <button className="loyalty-close-btn" onClick={onClose} aria-label="Fermer">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="loyalty-tabs-nav">
          <button
            className={`loyalty-tab-btn ${activeTab === 'referral' ? 'active' : ''}`}
            onClick={() => setActiveTab('referral')}
          >
            <Share2 size={16} />
            <span>{t.tabReferral}</span>
          </button>
          <button
            className={`loyalty-tab-btn ${activeTab === 'rewards' ? 'active' : ''}`}
            onClick={() => setActiveTab('rewards')}
          >
            <Award size={16} />
            <span>{t.tabRewards}</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="loyalty-modal-body">
          {!currentUser && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
              <span>{lang === 'fr' ? 'Connectez-vous pour voir vos points et échanger vos récompenses.' : lang === 'de' ? 'Melden Sie sich an, um Ihre Punkte zu sehen und Prämien einzulösen.' : lang === 'es' ? 'Inicia sesión para ver tus puntos y canjear recompensas.' : 'Sign in to see your points and redeem rewards.'}</span>
              {onOpenAuth && (
                <button type="button" className="btn btn-primary" onClick={onOpenAuth}>
                  {lang === 'fr' ? 'Se connecter' : lang === 'de' ? 'Anmelden' : lang === 'es' ? 'Iniciar sesión' : 'Sign in'}
                </button>
              )}
            </div>
          )}
          {currentUser && !currentUser.emailVerified && (
            <div role="status" style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem', color: '#7c2d12' }}>
              {lang === 'fr' ? 'Vérifiez votre adresse e-mail pour échanger vos points.' : lang === 'de' ? 'Bestätigen Sie Ihre E-Mail-Adresse, um Punkte einzulösen.' : lang === 'es' ? 'Verifica tu correo electrónico para canjear tus puntos.' : 'Verify your email address to redeem your points.'}
            </div>
          )}
          {claimMessage && (
            <div role="status" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
              {claimMessage}
            </div>
          )}
          {activeTab === 'referral' ? (
            /* TAB 1: PARRAINAGE */
            <div className="referral-tab-content">
              {/* Hero Banner */}
              <div className="referral-hero-banner">
                <div className="hero-gift-circle">
                  <Gift size={32} color="#2563eb" />
                </div>
                <div>
                  <h3 className="referral-hero-title">{t.referralHeroTitle}</h3>
                  <p className="referral-hero-desc">{t.referralHeroSubtitle}</p>
                </div>
              </div>

              {/* Code Box */}
              <div className="referral-codes-grid">
                <div className="referral-box">
                  <label className="referral-box-label">{t.yourCodeLabel}</label>
                  <div className="referral-input-group">
                    <span className="referral-code-highlight">{referralCode || '—'}</span>
                    <button className="copy-action-btn" onClick={handleCopyCode} disabled={!referralCode}>
                      {copiedCode ? (
                        <>
                          <Check size={15} color="#059669" />
                          <span className="copied-text">{t.copiedNotice}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={15} />
                          <span>{t.copyCodeBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="referral-box">
                  <label className="referral-box-label">{t.yourLinkLabel}</label>
                  <div className="referral-input-group">
                    <span className="referral-link-preview">{referralLink}</span>
                    <button className="copy-action-btn" onClick={handleCopyLink}>
                      {copiedLink ? (
                        <>
                          <Check size={15} color="#059669" />
                          <span className="copied-text">{t.copiedNotice}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={15} />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Share Buttons */}
              <div className="referral-share-buttons">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="share-social-btn whatsapp-btn"
                >
                  <MessageCircle size={16} />
                  <span>{t.shareWhatsapp}</span>
                </a>
                <a href={emailUrl} className="share-social-btn email-btn">
                  <Mail size={16} />
                  <span>{t.shareEmail}</span>
                </a>
              </div>

              {/* 3 Steps Explanation */}
              <div className="referral-steps-container">
                <h4 className="referral-steps-heading">{t.howItWorksTitle}</h4>
                <div className="referral-steps-grid">
                  <div className="step-card">
                    <span className="step-badge">1</span>
                    <h5 className="step-title">{t.step1Title}</h5>
                    <p className="step-desc">{t.step1Desc}</p>
                  </div>
                  <div className="step-card">
                    <span className="step-badge">2</span>
                    <h5 className="step-title">{t.step2Title}</h5>
                    <p className="step-desc">{t.step2Desc}</p>
                  </div>
                  <div className="step-card">
                    <span className="step-badge">3</span>
                    <h5 className="step-title">{t.step3Title}</h5>
                    <p className="step-desc">{t.step3Desc}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 2: RECOMPENSES & POINTS */
            <div className="rewards-tab-content">
              {/* Points Progress Box */}
              <div className="points-status-box">
                <div className="points-status-header">
                  <div>
                    <span className="points-label-small">{t.pointsBalanceLabel}</span>
                    <div className="points-large-display">
                      <span className="points-number">{loyaltyState.points}</span>
                      <span className="points-unit">{t.pointsSuffix}</span>
                    </div>
                  </div>
                  {nextReward && (
                    <div className="points-next-target">
                      <span>Prochain palier :</span>
                      <strong>{nextReward.pointsRequired} pts ({nextReward.discountAmount} €)</strong>
                      <span className="points-remaining">Plus que {pointsToNext} points</span>
                    </div>
                  )}
                </div>

                <div className="points-progress-bar-wrap">
                  <div
                    className="points-progress-fill"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Reward Tiers List */}
              <div className="rewards-catalog-section">
                <h4 className="rewards-section-title">{t.rewardsCatalogLabel}</h4>
                <div className="rewards-cards-grid">
                  {LOYALTY_REWARDS.map((reward) => {
                    const canAfford = loyaltyState.points >= reward.pointsRequired;
                    const rewardTitle = reward.title[lang] || reward.title.fr;
                    const rewardDesc = reward.description[lang] || reward.description.fr;

                    return (
                      <div
                        key={reward.id}
                        className={`reward-tier-card ${canAfford ? 'is-available' : 'is-locked'}`}
                      >
                        <div className="reward-tier-header">
                          <div className="reward-tier-icon">
                            <Tag size={18} />
                          </div>
                          <div>
                            <h5 className="reward-tier-title">{rewardTitle}</h5>
                            <p className="reward-tier-desc">{rewardDesc}</p>
                          </div>
                          <span className="reward-points-badge">
                            {reward.pointsRequired} pts
                          </span>
                        </div>

                        <div className="reward-tier-action">
                          <button
                            className={`claim-reward-btn ${canAfford && currentUser?.emailVerified ? 'can-claim' : 'disabled'}`}
                            disabled={!canAfford || claimingId === reward.id}
                            onClick={async () => {
                              setClaimMessage('');
                              setClaimingId(reward.id);
                              try {
                                const res = await onClaimReward?.(reward);
                                if (res?.success) {
                                  setClaimMessage(res.code
                                    ? (lang === 'fr' ? `Bon d'achat généré : ${res.code} (appliqué au panier si éligible).` : `Voucher generated: ${res.code}`)
                                    : (lang === 'fr' ? 'Récompense échangée.' : 'Reward redeemed.'));
                                } else {
                                  setClaimMessage(res?.error || (lang === 'fr' ? "L'échange n'a pas pu être effectué." : 'Redemption failed.'));
                                }
                              } finally {
                                setClaimingId(null);
                              }
                            }}
                          >
                            {canAfford ? (
                              <>
                                <Sparkles size={14} />
                                <span>{t.claimBtn} {reward.pointsRequired} pts</span>
                              </>
                            ) : (
                              <span>{t.notEnoughPoints} ({reward.pointsRequired} pts)</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {Array.isArray(loyaltyState.claimedCoupons) && loyaltyState.claimedCoupons.length > 0 && (
                <div className="points-history-section">
                  <h4 className="rewards-section-title">{t.claimedBtn || 'Codes débloqués :'}</h4>
                  <div className="points-history-list">
                    {loyaltyState.claimedCoupons.map((coupon, i) => {
                      const code = typeof coupon === 'string' ? coupon : coupon.code;
                      if (!code) return null;
                      return (
                        <div key={`${code}-${i}`} className="points-history-row">
                          <span className="history-label"><strong>{code}</strong></span>
                          <span style={{ display: 'flex', gap: '0.5rem' }}>
                            <button type="button" className="copy-action-btn" onClick={() => handleCopyCoupon(code)}>
                              {copiedCoupon === code ? <Check size={14} color="#059669" /> : <Copy size={14} />}
                            </button>
                            <button
                              type="button"
                              className="apply-coupon-btn"
                              onClick={async () => {
                                const res = await onApplyPromoCode?.(code);
                                setClaimMessage(res?.valid
                                  ? (res.message || (lang === 'fr' ? 'Code appliqué au panier.' : 'Code applied to cart.'))
                                  : (res?.message || (lang === 'fr' ? 'Code non applicable pour le moment.' : 'Code not applicable right now.')));
                                if (res?.valid) onClose();
                              }}
                            >
                              {lang === 'fr' ? 'Appliquer au panier' : 'Apply to cart'}
                            </button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* History Table */}
              <div className="points-history-section">
                <h4 className="rewards-section-title">{t.pointsHistoryLabel}</h4>
                <div className="points-history-list">
                  {loyaltyState.history.map((item) => (
                    <div key={item.id} className="points-history-row">
                      <div className="history-info">
                        <span className="history-label">{item.label}</span>
                        <span className="history-date">{item.date}</span>
                      </div>
                      <span className={`history-points ${item.type === 'debit' ? 'debit' : 'credit'}`}>
                        {item.type === 'debit' ? '-' : '+'}{item.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="loyalty-modal-footer">
          <p className="loyalty-footer-note">
            💡 1 € dépensé = 1 point fidélité, crédité après confirmation du paiement. Parrainage : vous gagnez des points lorsque votre filleul passe une commande payée.
          </p>
        </div>
      </div>
    </div>
  );
}
