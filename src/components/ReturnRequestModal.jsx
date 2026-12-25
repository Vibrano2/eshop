import React, { useState } from 'react';
import {
  RotateCcw,
  X,
  Package,
  CheckCircle,
  Truck,
  Printer,
  Download,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  Gift,
  HelpCircle,
  Calendar,
  Check
} from 'lucide-react';
import { apiCreateReturnRequest } from '../services/api';
import { formatPrice } from '../utils/formatPrice';

const RETURN_REASONS = [
  { id: 'satisfaction_30d', label: 'Droit de rétractation légal (14 jours)' },
  { id: 'defective', label: 'Article défectueux ou panne constatée' },
  { id: 'not_as_described', label: 'Non conforme à la description ou aux photos' },
  { id: 'wrong_item', label: 'Mauvaise référence, taille ou coloris reçu' },
  { id: 'damaged_delivery', label: 'Colis ou article endommagé pendant le transport' },
  { id: 'other', label: 'Autre motif' }
];

export default function ReturnRequestModal({
  order = {},
  currentUser,
  onClose,
  onReturnCreated,
  existingReturn = null
}) {
  const [step, setStep] = useState(existingReturn ? 4 : 1); // 1: items, 2: reason, 3: refund, 4: label
  const [selectedItems, setSelectedItems] = useState(() => {
    if (existingReturn) return {};
    // Default: select all items with max quantity
    const initial = {};
    (order.items || []).forEach((item, index) => {
      initial[item.product_id || item.id || index] = {
        selected: true,
        quantity: item.quantity || 1,
        maxQuantity: item.quantity || 1,
        name: item.product_name || item.name,
        price: Number(item.unit_price || item.price || 0),
        image: item.product_image || item.image || '',
        variant: item.variant || null,
        id: item.product_id || item.id || index
      };
    });
    return initial;
  });

  const [reason, setReason] = useState('satisfaction_30d');
  const [details, setDetails] = useState('');
  const [refundMode, setRefundMode] = useState('original_payment'); // 'original_payment' | 'store_credit_bonus'

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [createdRma, setCreatedRma] = useState(existingReturn);

  // Toggle item selection
  const handleToggleItem = (itemId) => {
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        selected: !prev[itemId].selected
      }
    }));
  };

  // Change quantity
  const handleQuantityChange = (itemId, qty) => {
    const validQty = Math.max(1, Math.min(selectedItems[itemId].maxQuantity, Number(qty) || 1));
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        quantity: validQty
      }
    }));
  };

  // Compute refund subtotal
  const selectedList = Object.values(selectedItems).filter((i) => i.selected);
  const rawSubtotal = selectedList.reduce((sum, i) => sum + i.quantity * i.price, 0);
  const finalRefundAmount = refundMode === 'store_credit_bonus'
    ? Number((rawSubtotal * 1.05).toFixed(2))
    : Number(rawSubtotal.toFixed(2));
  const bonusDiff = Number((finalRefundAmount - rawSubtotal).toFixed(2));

  // Handle Form Submission
  const handleSubmitReturn = async () => {
    if (!selectedList.length) {
      setErrorMessage('Veuillez sélectionner au moins un article à retourner.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const payload = {
        items: selectedList.map((i) => ({
          productId: i.id,
          productName: i.name,
          quantity: i.quantity,
          unitPrice: i.price,
          variant: i.variant,
          image: i.image
        })),
        reason: RETURN_REASONS.find((r) => r.id === reason)?.label || reason,
        details,
        refundMode,
        customerEmail: order.customer_email || order.customerEmail || currentUser?.email,
        customerName: `${order.customer_first_name || order.customerFirstName || ''} ${order.customer_last_name || order.customerLastName || ''}`.trim()
      };

      const res = await apiCreateReturnRequest(order.order_number || order.orderNumber, payload);
      if (res.success && res.returnRequest) {
        setCreatedRma(res.returnRequest);
        setStep(4);
        if (onReturnCreated) onReturnCreated(res.returnRequest);
      } else {
        setErrorMessage(res.error || 'Une erreur est survenue lors de la création de votre retour.');
      }
    } catch (err) {
      console.error('Submit return error:', err);
      setErrorMessage('Impossible d’enregistrer le retour. Veuillez réessayer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="return-modal-overlay" onClick={onClose}>
      <div className="return-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <header className="return-modal-header">
          <div className="return-header-title">
            <div className="return-header-icon">
              <RotateCcw size={20} />
            </div>
            <div>
              <h3>Portail Retours & SAV Client</h3>
              <span className="return-header-sub">
                Commande #{order.order_number || order.orderNumber} • Droit de rétractation 14 jours
              </span>
            </div>
          </div>
          <button className="return-modal-close" onClick={onClose} title="Fermer">
            <X size={20} />
          </button>
        </header>

        {/* Stepper (Steps 1 to 3) */}
        {step < 4 && (
          <div className="return-stepper">
            <div className={`return-step-pill ${step >= 1 ? 'active' : ''}`}>
              <span className="step-num">1</span>
              <span className="step-txt">Articles</span>
            </div>
            <div className="return-step-divider" />
            <div className={`return-step-pill ${step >= 2 ? 'active' : ''}`}>
              <span className="step-num">2</span>
              <span className="step-txt">Motif</span>
            </div>
            <div className="return-step-divider" />
            <div className={`return-step-pill ${step >= 3 ? 'active' : ''}`}>
              <span className="step-num">3</span>
              <span className="step-txt">Remboursement</span>
            </div>
          </div>
        )}

        {/* Modal Body */}
        <div className="return-modal-body">
          {errorMessage && (
            <div className="return-error-alert">
              <AlertCircle size={18} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* STEP 1: SELECT ITEMS */}
          {step === 1 && (
            <div className="return-step-content">
              <div className="return-section-intro">
                <h4>Quels articles souhaitez-vous retourner ?</h4>
                <p>Cochez les produits et indiquez la quantité à renvoyer dans le colis.</p>
              </div>

              <div className="return-items-list">
                {(order.items || []).map((item, idx) => {
                  const itemId = item.product_id || item.id || idx;
                  const itemState = selectedItems[itemId] || { selected: false, quantity: 1, maxQuantity: 1 };

                  return (
                    <div
                      key={itemId}
                      className={`return-item-card ${itemState.selected ? 'selected' : ''}`}
                      onClick={() => handleToggleItem(itemId)}
                    >
                      <div className="return-item-checkbox">
                        <input
                          type="checkbox"
                          checked={itemState.selected}
                          onChange={() => {}} // handled by parent onClick
                          aria-label="Sélectionner pour retour"
                        />
                      </div>
                      <img
                        src={item.product_image || item.image || item.image_url || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=160&auto=format&fit=crop&q=80'}
                        alt={item.product_name || item.name}
                        className="return-item-thumb"
                      />
                      <div className="return-item-info">
                        <span className="return-item-title">{item.product_name || item.name}</span>
                        {item.variant && <span className="return-item-variant">Option : {item.variant}</span>}
                        <span className="return-item-unit-price">
                          Prix unitaire : {formatPrice(Number(item.unit_price || item.price || 0))}
                        </span>
                      </div>

                      {itemState.selected && (
                        <div className="return-item-qty-control" onClick={(e) => e.stopPropagation()}>
                          <label>Qté :</label>
                          <select
                            value={itemState.quantity}
                            onChange={(e) => handleQuantityChange(itemId, Number(e.target.value))}
                          >
                            {Array.from({ length: itemState.maxQuantity }, (_, i) => i + 1).map((q) => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="return-summary-preview">
                <span>Articles sélectionnés : <strong>{selectedList.length}</strong></span>
                <span>Montant estimé : <strong className="return-amount-highlight">{formatPrice(rawSubtotal)}</strong></span>
              </div>
            </div>
          )}

          {/* STEP 2: REASON & DETAILS */}
          {step === 2 && (
            <div className="return-step-content">
              <div className="return-section-intro">
                <h4>Quel est le motif de votre retour ?</h4>
                <p>Ces précisions nous permettent d'améliorer nos produits et d'accélérer le traitement logistique.</p>
              </div>

              <div className="return-reasons-grid">
                {RETURN_REASONS.map((r) => (
                  <label
                    key={r.id}
                    className={`return-reason-option ${reason === r.id ? 'active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="returnReason"
                      value={r.id}
                      checked={reason === r.id}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <span>{r.label}</span>
                  </label>
                ))}
              </div>

              <div className="return-details-group">
                <label htmlFor="returnDetails">Commentaires ou détails supplémentaires (optionnel) :</label>
                <textarea
                  id="returnDetails"
                  rows="3"
                  placeholder="Décrivez l'état de l'article ou toute information utile pour notre équipe de contrôle qualité..."
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* STEP 3: REFUND MODE */}
          {step === 3 && (
            <div className="return-step-content">
              <div className="return-section-intro">
                <h4>Choisissez votre modalité de dédommagement</h4>
                <p>Choisissez le mode de remboursement. Le montant final est confirmé après validation de votre demande et réception des articles.</p>
              </div>

              <div className="return-refund-options">
                {/* Option 1: Store Credit with +5% bonus */}
                <div
                  className={`refund-option-card bonus-card ${refundMode === 'store_credit_bonus' ? 'active' : ''}`}
                  onClick={() => setRefundMode('store_credit_bonus')}
                >
                  <div className="refund-card-radio">
                    <input
                      type="radio"
                      name="refundMode"
                      checked={refundMode === 'store_credit_bonus'}
                      onChange={() => {}}
                    />
                  </div>
                  <div className="refund-card-body">
                    <div className="refund-card-header">
                      <Gift size={20} className="bonus-icon" />
                      <h5>Avoir boutique (+5% de bonus, si confirmé)</h5>
                      <span className="bonus-pill">Recommandé</span>
                    </div>
                    <p className="refund-card-desc">
                      Bon d'achat utilisable sur la boutique, avec <strong>+5% de bonus</strong> sous réserve de confirmation lors de la validation.
                    </p>
                    <div className="refund-card-calc">
                      <span>Montant estimé :</span>
                      <strong className="refund-card-total bonus-amount">
                        {formatPrice(finalRefundAmount)}
                      </strong>
                      <span className="bonus-detail">
                        ({formatPrice(rawSubtotal)} + {formatPrice(bonusDiff)} offerts)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Option 2: Original Payment */}
                <div
                  className={`refund-option-card ${refundMode === 'original_payment' ? 'active' : ''}`}
                  onClick={() => setRefundMode('original_payment')}
                >
                  <div className="refund-card-radio">
                    <input
                      type="radio"
                      name="refundMode"
                      checked={refundMode === 'original_payment'}
                      onChange={() => {}}
                    />
                  </div>
                  <div className="refund-card-body">
                    <div className="refund-card-header">
                      <CreditCard size={20} />
                      <h5>Remboursement bancaire d'origine</h5>
                    </div>
                    <p className="refund-card-desc">
                      Remboursement sur le moyen de paiement d'origine après réception et contrôle des articles retournés.
                    </p>
                    <div className="refund-card-calc">
                      <span>Montant estimé :</span>
                      <strong className="refund-card-total">
                        {formatPrice(rawSubtotal)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Guarantees Reminder */}
              <div className="return-guarantees-bar">
                <div className="return-guarantee-item">
                  <Truck size={16} />
                  <span>Étiquette et adresse de retour envoyées après validation</span>
                </div>
                <div className="return-guarantee-item">
                  <ShieldCheck size={16} />
                  <span>Traitement après réception du colis</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: RETURN REQUEST CONFIRMATION (label only if server issued one) */}
          {step === 4 && createdRma && (
            <div className="return-step-content step-label-generated">
              <div className="return-success-banner">
                <CheckCircle size={24} color="#059669" />
                <div>
                  <h4>Votre demande de retour est enregistrée.</h4>
                  <p>
                    Dossier N° <strong>{createdRma.id}</strong>
                    {createdRma.status ? <> • Statut : {createdRma.status}</> : null}
                  </p>
                </div>
              </div>

              {(createdRma.warehouse || createdRma.returnLabelBarcode || createdRma.labelUrl) ? (
                <div className="colissimo-return-label-container" id="printableReturnLabel">
                  <div className="colissimo-label-header">
                    <div className="colissimo-logo-block">
                      <span className="colissimo-badge">{createdRma.carrier || 'RETOUR'}</span>
                      <span className="colissimo-return-type">RETOUR MARCHANDISE</span>
                    </div>
                    <div className="colissimo-rma-block">
                      <span className="rma-title">N° AUTORISATION (RMA)</span>
                      <strong className="rma-code font-mono">{createdRma.id}</strong>
                      <span className="rma-order-ref">Cde #{createdRma.orderNumber || createdRma.order_number}</span>
                    </div>
                  </div>
                  {createdRma.warehouse && (
                    <div className="colissimo-addresses-grid">
                      <div className="colissimo-address-box dest">
                        <span className="box-role">DESTINATAIRE :</span>
                        {createdRma.warehouse.name && <p className="box-name font-bold">{createdRma.warehouse.name}</p>}
                        {createdRma.warehouse.address && <p className="box-street">{createdRma.warehouse.address}</p>}
                        <p className="box-city font-bold">
                          {[createdRma.warehouse.postalCode, createdRma.warehouse.city, createdRma.warehouse.country].filter(Boolean).join(' ')}
                        </p>
                      </div>
                    </div>
                  )}
                  {createdRma.returnLabelBarcode && (
                    <div className="colissimo-barcode-box">
                      <span className="barcode-number font-mono font-bold">{createdRma.returnLabelBarcode}</span>
                    </div>
                  )}
                  {createdRma.labelUrl && (
                    <p>
                      <a href={createdRma.labelUrl} target="_blank" rel="noopener noreferrer">
                        Télécharger l'étiquette de retour
                      </a>
                    </p>
                  )}
                </div>
              ) : (
                <div className="return-instructions-card">
                  <p style={{ margin: 0 }}>
                    Étiquette et adresse de retour envoyées après validation de votre demande.
                    Ne renvoyez pas les articles avant d'avoir reçu ces instructions.
                  </p>
                </div>
              )}

              <div className="colissimo-packing-slip-snippet">
                <div className="slip-header">
                  <strong>ARTICLES DE LA DEMANDE DE RETOUR</strong>
                  {createdRma.refundAmount != null && (
                    <span>Montant : <strong>{formatPrice(Number(createdRma.refundAmount))}</strong></span>
                  )}
                </div>
                <ul className="slip-items">
                  {(createdRma.items || []).map((it, i) => (
                    <li key={i}>
                      {it.quantity} × {it.productName || it.name || it.product_name} {it.variant ? `(${it.variant})` : ''}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="return-label-actions">
                {(createdRma.warehouse || createdRma.returnLabelBarcode || createdRma.labelUrl) && (
                  <button className="return-btn-print" onClick={handlePrint}>
                    <Printer size={16} />
                    <span>Imprimer le bon de retour</span>
                  </button>
                )}
                <button className="return-btn-done" onClick={onClose}>
                  <Check size={16} />
                  <span>J'ai compris, fermer</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls (Steps 1 to 3) */}
        {step < 4 && (
          <footer className="return-modal-footer">
            {step > 1 ? (
              <button
                className="return-btn-back"
                onClick={() => setStep((s) => s - 1)}
                disabled={isSubmitting}
              >
                Précédent
              </button>
            ) : (
              <button className="return-btn-cancel" onClick={onClose}>
                Annuler
              </button>
            )}

            {step < 3 ? (
              <button
                className="return-btn-next"
                onClick={() => {
                  if (step === 1 && !selectedList.length) {
                    setErrorMessage('Veuillez sélectionner au moins un article.');
                    return;
                  }
                  setErrorMessage('');
                  setStep((s) => s + 1);
                }}
              >
                <span>Continuer</span>
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="return-btn-submit"
                onClick={handleSubmitReturn}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span>Enregistrement de la demande...</span>
                ) : (
                  <>
                    <Truck size={16} />
                    <span>Confirmer ma demande de retour</span>
                  </>
                )}
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
