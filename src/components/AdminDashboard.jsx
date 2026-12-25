import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Boxes,
  Users,
  TrendingUp,
  Euro,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  ArrowUpRight,
  ExternalLink,
  Download,
  Eye,
  Plus,
  ArrowLeft,
  ShieldAlert,
  Loader2,
  X,
  ChevronRight,
  Mail,
  RotateCcw,
  Lock
} from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import {
  apiLogin,
  apiGetAdminStats,
  apiGetAdminOrders,
  apiUpdateOrderStatus,
  apiGetAdminProducts,
  apiUpdateProductStock,
  apiGetAdminSubscribers,
  apiResendOrderEmail,
  apiDownloadInvoicePdf,
  apiGetAdminReturns,
  apiUpdateReturnStatus,
  exportToCsv
} from '../services/api';

const STATUS_CONFIG = {
  'Confirmée & en préparation': { label: 'En préparation', color: '#f59e0b', bg: '#fef3c7', icon: Clock },
  'Expédiée': { label: 'Expédiée', color: '#3b82f6', bg: '#eff6ff', icon: Truck },
  'En cours de livraison': { label: 'En livraison', color: '#8b5cf6', bg: '#f5f3ff', icon: Package },
  'Livrée': { label: 'Livrée', color: '#10b981', bg: '#ecfdf5', icon: CheckCircle2 },
  'Annulée': { label: 'Annulée', color: '#ef4444', bg: '#fef2f2', icon: AlertTriangle }
};

export default function AdminDashboard({ onNavigateHome, currentUser, onAuthSuccess, onLogout, onOpenTrackingWithOrder }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'orders' | 'stocks' | 'subscribers'
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState('');

  // Admin Login gate state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState('');

  // Stats state
  const [stats, setStats] = useState(null);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [adminEmailPreviewUrl, setAdminEmailPreviewUrl] = useState(null);

  // Products & Stock state
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'low' | 'out'
  const [updatingStockId, setUpdatingStockId] = useState(null);

  // Subscribers state
  const [subscribers, setSubscribers] = useState([]);

  // Returns state
  const [returns, setReturns] = useState([]);
  const [returnStatusFilter, setReturnStatusFilter] = useState('all');
  const [returnSearch, setReturnSearch] = useState('');
  const [updatingReturnId, setUpdatingReturnId] = useState(null);

  // Commerce tab state (products/promos/customers/reviews/shipping/audit).
  // Fetched directly here with credentials; api.js is untouched.
  const [commerceProducts, setCommerceProducts] = useState([]);
  const [commercePromos, setCommercePromos] = useState([]);
  const [commerceCustomers, setCommerceCustomers] = useState([]);
  const [commerceReviews, setCommerceReviews] = useState([]);
  const [commerceShipping, setCommerceShipping] = useState([]);
  const [commerceAudit, setCommerceAudit] = useState([]);
  const [commerceLoading, setCommerceLoading] = useState(false);
  const [commerceError, setCommerceError] = useState('');
  const [promoForm, setPromoForm] = useState({
    code: '', discountPercent: '', fixedDiscount: '', minAmount: '',
    maxUses: '', maxUsesPerEmail: '', expiresAt: ''
  });

  const commerceFetch = async (url, options = {}) => {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.success === false) {
      throw new Error((data && data.error) || 'Erreur serveur.');
    }
    return data;
  };

  const loadCommerce = async () => {
    setCommerceLoading(true);
    setCommerceError('');
    try {
      const [productsData, promosData, customersData, reviewsData, shippingData, auditData] = await Promise.all([
        commerceFetch('/api/admin/products?limit=100'),
        commerceFetch('/api/admin/promos?limit=100'),
        commerceFetch('/api/admin/customers?limit=100'),
        commerceFetch('/api/admin/reviews?status=pending&limit=100'),
        commerceFetch('/api/admin/shipping-rates'),
        commerceFetch('/api/admin/audit-log?limit=50')
      ]);
      setCommerceProducts(productsData.products || []);
      setCommercePromos(promosData.promos || []);
      setCommerceCustomers(customersData.customers || []);
      setCommerceReviews(reviewsData.reviews || []);
      setCommerceShipping(shippingData.rates || []);
      setCommerceAudit(auditData.entries || []);
    } catch (err) {
      setCommerceError(err.message || 'Erreur de chargement du commerce.');
    } finally {
      setCommerceLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'commerce' && currentUser?.role === 'admin') {
      loadCommerce();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, currentUser?.role]);

  const handleCommerceProductSave = async (prod) => {
    try {
      const price = Number(document.getElementById(`price-${prod.id}`)?.value);
      const stock = Number(document.getElementById(`stock-${prod.id}`)?.value);
      await commerceFetch(`/api/admin/products/${encodeURIComponent(prod.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ price, stock })
      });
      showToast(`Produit ${prod.name} mis à jour.`);
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const handleCommerceProductToggle = async (prod) => {
    try {
      const isActive = !(prod.isActive === false || prod.is_active === 0);
      await commerceFetch(`/api/admin/products/${encodeURIComponent(prod.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !isActive })
      });
      showToast(isActive ? 'Produit désactivé.' : 'Produit réactivé.');
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const handleCommercePromoCreate = async (e) => {
    e.preventDefault();
    try {
      const body = { code: promoForm.code.trim() };
      if (promoForm.discountPercent) body.discountPercent = Number(promoForm.discountPercent);
      if (promoForm.fixedDiscount) body.fixedDiscount = Number(promoForm.fixedDiscount);
      if (promoForm.minAmount) body.minAmount = Number(promoForm.minAmount);
      if (promoForm.maxUses) body.maxUses = Number(promoForm.maxUses);
      if (promoForm.maxUsesPerEmail) body.maxUsesPerEmail = Number(promoForm.maxUsesPerEmail);
      if (promoForm.expiresAt) body.expiresAt = promoForm.expiresAt;
      await commerceFetch('/api/admin/promos', { method: 'POST', body: JSON.stringify(body) });
      setPromoForm({ code: '', discountPercent: '', fixedDiscount: '', minAmount: '', maxUses: '', maxUsesPerEmail: '', expiresAt: '' });
      showToast('Code promo créé.');
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const handleCommercePromoDeactivate = async (code) => {
    try {
      await commerceFetch(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' });
      showToast(`Code ${code} désactivé.`);
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const handleCommerceReviewModerate = async (id, status) => {
    try {
      await commerceFetch(`/api/admin/reviews/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      showToast(status === 'approved' ? 'Avis approuvé.' : 'Avis rejeté.');
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const handleCommerceShippingSave = async (rate) => {
    try {
      const fee = Number(document.getElementById(`ship-fee-${rate.id}`)?.value);
      const freeRaw = document.getElementById(`ship-free-${rate.id}`)?.value;
      await commerceFetch(`/api/admin/shipping-rates/${rate.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fee, freeThreshold: freeRaw === '' ? null : Number(freeRaw) })
      });
      showToast('Tarif de livraison mis à jour.');
      loadCommerce();
    } catch (err) {
      setCommerceError(err.message);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Load dashboard data only for authorized admins
  const loadData = async () => {
    setLoading(true);
    try {
      const [statsData, ordersData, productsData, subscribersData, returnsData] = await Promise.all([
        apiGetAdminStats(),
        apiGetAdminOrders(),
        apiGetAdminProducts(),
        apiGetAdminSubscribers(),
        apiGetAdminReturns()
      ]);

      if (statsData) setStats(statsData);
      if (ordersData) setOrders(ordersData);
      if (productsData) setProducts(productsData);
      if (subscribersData) setSubscribers(subscribersData);
      if (returnsData) setReturns(returnsData);
    } catch (err) {
      console.error('Error loading admin dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      loadData();
    }
  }, [currentUser?.role]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAdminLoginLoading(true);
    setAdminLoginError('');
    try {
      const res = await apiLogin(adminEmail, adminPassword);
      if (res && res.success && res.user) {
        if (res.user.role !== 'admin') {
          setAdminLoginError('Ce compte ne possède pas les privilèges administrateur.');
        } else {
          if (typeof onAuthSuccess === 'function') {
            onAuthSuccess(res.user);
          }
          showToast('Connexion administrateur réussie.');
        }
      } else {
        setAdminLoginError(res?.error || 'Identifiants administrateur incorrects.');
      }
    } catch (err) {
      setAdminLoginError('Erreur de connexion au serveur.');
    } finally {
      setAdminLoginLoading(false);
    }
  };

  // Update order status handler
  const handleStatusChange = async (orderNumber, newStatus) => {
    setUpdatingOrderId(orderNumber);
    try {
      const res = await apiUpdateOrderStatus(orderNumber, {
        status: newStatus,
        note: 'Mis à jour depuis le Back-office'
      });
      if (res && res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.orderNumber === orderNumber
              ? { ...o, status: newStatus, steps: res.order?.steps || o.steps }
              : o
          )
        );
        if (selectedOrder && selectedOrder.orderNumber === orderNumber) {
          setSelectedOrder((prev) => ({
            ...prev,
            status: newStatus,
            steps: res.order?.steps || prev.steps
          }));
        }
        showToast(`Commande ${orderNumber} passée au statut "${newStatus}".`);
      } else {
        showToast('Impossible de mettre à jour le statut.');
      }
    } catch (err) {
      showToast('Erreur lors de la mise à jour.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Resend order confirmation email handler
  const handleResendEmailAdmin = async (orderNumber) => {
    setResendingEmail(true);
    try {
      const res = await apiResendOrderEmail(orderNumber);
      if (res && res.success) {
        showToast(`Email de confirmation & facture renvoyé pour #${orderNumber} !`);
        if (res.previewUrl) {
          setAdminEmailPreviewUrl(res.previewUrl);
        }
      } else {
        showToast(res?.error || 'Erreur lors du renvoi de l’email.');
      }
    } catch (err) {
      showToast('Erreur lors du renvoi de l’email.');
    } finally {
      setResendingEmail(false);
    }
  };

  // Quick replenish stock handler (+10, +50, or custom)
  const handleReplenishStock = async (productId, delta) => {
    setUpdatingStockId(productId);
    try {
      const res = await apiUpdateProductStock(productId, { delta });
      if (res && res.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, stock: res.stock } : p))
        );
        showToast(`Stock rechargé : +${delta} unités (${res.name}).`);
      }
    } catch (err) {
      showToast('Erreur de réapprovisionnement.');
    } finally {
      setUpdatingStockId(null);
    }
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const q = orderSearch.toLowerCase().trim();
      const matchesQuery =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerEmail && o.customerEmail.toLowerCase().includes(q)) ||
        (o.lastName && o.lastName.toLowerCase().includes(q)) ||
        (o.city && o.city.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      let matchesStock = true;
      if (stockFilter === 'low') matchesStock = p.stock > 0 && p.stock < 10;
      if (stockFilter === 'out') matchesStock = p.stock <= 0;

      const q = productSearch.toLowerCase().trim();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q));

      return matchesStock && matchesQuery;
    });
  }, [products, stockFilter, productSearch]);

  // Export orders to CSV
  const handleExportOrders = () => {
    exportToCsv(
      `commandes-eshop-${new Date().toISOString().slice(0, 10)}`,
      orders,
      [
        { label: 'N° Commande', key: 'orderNumber' },
        { label: 'Date', key: 'date' },
        { label: 'Email Client', key: 'customerEmail' },
        { label: 'Nom', key: (r) => `${r.firstName || ''} ${r.lastName || ''}`.trim() },
        { label: 'Ville', key: 'city' },
        { label: 'Pays', key: 'countryCode' },
        { label: 'Montant Total (€)', key: 'totalAmount' },
        { label: 'Statut', key: 'status' },
        { label: 'Transporteur', key: 'carrier' }
      ]
    );
    showToast('Export CSV des commandes téléchargé !');
  };

  // Export subscribers to CSV
  const handleExportSubscribers = () => {
    exportToCsv(
      `abonnes-newsletter-${new Date().toISOString().slice(0, 10)}`,
      subscribers,
      [
        { label: 'Email', key: 'email' },
        { label: 'Code Promo Offert', key: 'promo_code' },
        { label: 'Date d’inscription', key: 'created_at' }
      ]
    );
    showToast('Export CSV des abonnés téléchargé !');
  };

  // Update return status handler
  const handleUpdateReturnStatus = async (rmaId, newStatus) => {
    setUpdatingReturnId(rmaId);
    try {
      const res = await apiUpdateReturnStatus(rmaId, newStatus);
      if (res && res.success) {
        setReturns((prev) => prev.map((r) => (r.id === rmaId ? { ...r, status: newStatus } : r)));
        showToast(`Dossier ${rmaId} : ${newStatus}`);
      }
    } catch (err) {
      showToast('Erreur lors de la mise à jour du statut du retour.');
    } finally {
      setUpdatingReturnId(null);
    }
  };

  // Filtered Returns
  const filteredReturns = useMemo(() => {
    return returns.filter((r) => {
      const matchesStatus = returnStatusFilter === 'all' || r.status === returnStatusFilter;
      const q = returnSearch.toLowerCase().trim();
      const matchesQuery =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.orderNumber.toLowerCase().includes(q) ||
        (r.customerEmail && r.customerEmail.toLowerCase().includes(q)) ||
        (r.customerName && r.customerName.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [returns, returnStatusFilter, returnSearch]);

  // Export returns to CSV
  const handleExportReturns = () => {
    exportToCsv(
      `retours-rma-${new Date().toISOString().slice(0, 10)}`,
      returns,
      [
        { label: 'N° Dossier RMA', key: 'id' },
        { label: 'N° Commande', key: 'orderNumber' },
        { label: 'Date', key: 'createdAt' },
        { label: 'Client', key: 'customerName' },
        { label: 'Email', key: 'customerEmail' },
        { label: 'Motif', key: 'reason' },
        { label: 'Montant Remboursable (€)', key: 'refundAmount' },
        { label: 'Mode Remboursement', key: 'refundMode' },
        { label: 'Code-barres retour', key: 'returnLabelBarcode' },
        { label: 'Statut', key: 'status' }
      ]
    );
    showToast('Export CSV des retours téléchargé !');
  };

  if (currentUser?.role !== 'admin') {
    return (
      <div className="admin-layout" style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <div style={{ maxWidth: '440px', width: '100%', background: 'var(--bg-surface, #ffffff)', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '16px', padding: '2.5rem', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem auto' }}>
              <Lock size={28} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary, #0f172a)', margin: '0 0 0.5rem 0' }}>
              Back-Office Administrateur
            </h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary, #64748b)', margin: 0 }}>
              Accès strictement réservé aux gestionnaires de la boutique eshopstore.shop.
            </p>
          </div>

          {currentUser && currentUser.role !== 'admin' && (
            <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '10px', padding: '1rem', marginBottom: '1.5rem', color: '#991b1b', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '700', marginBottom: '0.25rem' }}>
                <ShieldAlert size={16} />
                Accès non autorisé
              </div>
              Connecté en tant que client ({currentUser.email}). Ce rôle ne permet pas d'accéder aux fonctions d'administration.
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={onNavigateHome}
                  style={{ flex: 1, padding: '0.5rem 0.75rem', background: '#2563eb', color: '#ffffff', borderRadius: '6px', border: 'none', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}
                >
                  Retourner à la boutique
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  style={{ padding: '0.5rem 0.75rem', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px', border: 'none', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  Se déconnecter
                </button>
              </div>
            </div>
          )}

          {(!currentUser || currentUser.role !== 'admin') && (
            <form onSubmit={handleAdminLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {adminLoginError && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem' }}>
                  {adminLoginError}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '0.4rem', color: 'var(--text-primary, #0f172a)' }}>
                  Email Administrateur
                </label>
                <input
                  type="email"
                  required
                  placeholder="admin@eshopstore.shop"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '0.4rem', color: 'var(--text-primary, #0f172a)' }}>
                  Mot de passe
                </label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', boxSizing: 'border-box' }}
                />
              </div>

              <button
                type="submit"
                disabled={adminLoginLoading}
                style={{ width: '100%', padding: '0.85rem', background: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '0.95rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.5rem' }}
              >
                {adminLoginLoading ? <Loader2 size={18} className="spin" /> : <Lock size={16} />}
                <span>Connexion Back-Office</span>
              </button>
            </form>
          )}

          <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
            <button
              onClick={onNavigateHome}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.875rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <ArrowLeft size={15} />
              <span>Retourner à la boutique</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="admin-toast-banner">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Admin Bar */}
      <header className="admin-header-bar">
        <div className="admin-header-left">
          <button onClick={onNavigateHome} className="admin-back-btn" title="Retourner à la boutique">
            <ArrowLeft size={16} />
            <span>Boutique</span>
          </button>
          <div className="admin-title-wrap">
            <div className="admin-badge-role">ADMINISTRATEUR</div>
            <h1 className="admin-site-title">eshopstore.shop — Back-Office</h1>
          </div>
        </div>

        <div className="admin-header-right">
          <div className="admin-server-status">
            <span className="server-dot-online" />
            <span>Serveur SQLite Actif</span>
          </div>

          <button
            onClick={loadData}
            className="admin-action-refresh-btn"
            title="Actualiser les données"
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Actualiser</span>
          </button>

          <div className="admin-user-pill">
            <div className="admin-user-avatar">
              {currentUser?.firstName ? currentUser.firstName.charAt(0) : 'A'}
            </div>
            <span className="admin-user-name">{currentUser?.firstName || 'Directeur'}</span>
          </div>
        </div>
      </header>

      {/* Main Admin Content Layout */}
      <div className="admin-body-container">
        {/* Navigation Tabs Bar */}
        <nav className="admin-tabs-nav" aria-label="Onglets Administration">
          <button
            className={`admin-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <LayoutDashboard size={18} />
            <span>Vue d'ensemble</span>
          </button>

          <button
            className={`admin-tab-item ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <ShoppingBag size={18} />
            <span>Commandes</span>
            <span className="admin-count-pill">{orders.length}</span>
          </button>

          <button
            className={`admin-tab-item ${activeTab === 'stocks' ? 'active' : ''}`}
            onClick={() => setActiveTab('stocks')}
          >
            <Boxes size={18} />
            <span>Gestion des Stocks</span>
            <span className="admin-count-pill">{products.length}</span>
          </button>

          <button
            className={`admin-tab-item ${activeTab === 'subscribers' ? 'active' : ''}`}
            onClick={() => setActiveTab('subscribers')}
          >
            <Users size={18} />
            <span>Clients & Newsletter</span>
            <span className="admin-count-pill">{subscribers.length}</span>
          </button>

          <button
            className={`admin-tab-item ${activeTab === 'returns' ? 'active' : ''}`}
            onClick={() => setActiveTab('returns')}
          >
            <RotateCcw size={18} />
            <span>Retours & SAV (RMA)</span>
            <span className="admin-count-pill">{returns.length}</span>
          </button>

          <button
            className={`admin-tab-item ${activeTab === 'commerce' ? 'active' : ''}`}
            onClick={() => setActiveTab('commerce')}
            style={{ minHeight: 44 }}
          >
            <Package size={18} />
            <span>Commerce</span>
          </button>
        </nav>

        {/* ------------------------------------------------------------------
            TAB 1: VUE D'ENSEMBLE (KPIs & ANALYTICS)
            ------------------------------------------------------------------ */}
        {activeTab === 'overview' && (
          <div className="admin-tab-content">
            {/* 4 Metric Cards */}
            <div className="admin-kpis-grid">
              <div className="admin-kpi-card">
                <div className="kpi-icon-wrap revenue">
                  <Euro size={22} />
                </div>
                <div className="kpi-info">
                  <span className="kpi-label">Chiffre d'Affaires Global</span>
                  <div className="kpi-value">{stats ? stats.totalRevenue.toFixed(2) : '0.00'} €</div>
                  <span className="kpi-subtext">Aujourd'hui : +{stats ? stats.todayRevenue.toFixed(2) : '0.00'} €</span>
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="kpi-icon-wrap orders">
                  <ShoppingBag size={22} />
                </div>
                <div className="kpi-info">
                  <span className="kpi-label">Commandes Passées</span>
                  <div className="kpi-value">{stats ? stats.ordersCount : 0}</div>
                  <span className="kpi-subtext">Panier moyen : {stats ? stats.averageCart.toFixed(2) : '0.00'} €</span>
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="kpi-icon-wrap customers">
                  <Users size={22} />
                </div>
                <div className="kpi-info">
                  <span className="kpi-label">Comptes Clients & Inscrits</span>
                  <div className="kpi-value">{stats ? stats.customersCount : 0}</div>
                  <span className="kpi-subtext">Newsletter : {stats ? stats.subscribersCount : 0} contacts</span>
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className={`kpi-icon-wrap stocks ${stats && stats.lowStockCount > 0 ? 'warning' : ''}`}>
                  <AlertTriangle size={22} />
                </div>
                <div className="kpi-info">
                  <span className="kpi-label">Alertes Rupture de Stock</span>
                  <div className="kpi-value">{stats ? stats.lowStockCount : 0}</div>
                  <span className="kpi-subtext">{stats && stats.lowStockCount > 0 ? 'Articles avec stock < 10' : 'Tous stocks approvisionnés'}</span>
                </div>
              </div>
            </div>

            {/* Quick Status Breakdown & Recent Orders Split */}
            <div className="admin-overview-columns">
              {/* Left Column: Status Breakdown */}
              <div className="admin-card-box">
                <h3 className="admin-card-title">Répartition des Commandes</h3>
                <div className="admin-status-bars-list">
                  {Object.entries(STATUS_CONFIG).map(([statusKey, cfg]) => {
                    const count = (stats?.statusBreakdown && stats.statusBreakdown[statusKey]) || 0;
                    const total = stats?.ordersCount || 1;
                    const pct = Math.round((count / total) * 100);
                    const IconComp = cfg.icon;

                    return (
                      <div key={statusKey} className="admin-status-bar-row">
                        <div className="admin-status-bar-header">
                          <span className="admin-status-badge" style={{ color: cfg.color, backgroundColor: cfg.bg }}>
                            <IconComp size={13} />
                            <span>{statusKey}</span>
                          </span>
                          <span className="admin-status-count">{count} commandes ({pct}%)</span>
                        </div>
                        <div className="admin-progress-track">
                          <div
                            className="admin-progress-fill"
                            style={{ width: `${pct}%`, backgroundColor: cfg.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: 5 Latest Orders */}
              <div className="admin-card-box">
                <div className="admin-card-header-row">
                  <h3 className="admin-card-title">Dernières Commandes</h3>
                  <button onClick={() => setActiveTab('orders')} className="admin-link-action">
                    <span>Tout voir</span>
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="admin-recent-orders-list">
                  {orders.slice(0, 5).map((o) => {
                    const cfg = STATUS_CONFIG[o.status] || STATUS_CONFIG['Confirmée & en préparation'];
                    return (
                      <div
                        key={o.orderNumber}
                        className="admin-recent-order-item"
                        onClick={() => {
                          setSelectedOrder(o);
                        }}
                      >
                        <div className="recent-order-main">
                          <span className="recent-order-num">{o.orderNumber}</span>
                          <span className="recent-order-client">{o.firstName} {o.lastName}</span>
                        </div>
                        <div className="recent-order-meta">
                          <span className="recent-order-amount">{formatPrice(o.totalAmount)}</span>
                          <span className="admin-status-pill small" style={{ color: cfg.color, backgroundColor: cfg.bg }}>
                            {cfg.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 2: GESTION DES COMMANDES (ORDER MANAGER)
            ------------------------------------------------------------------ */}
        {activeTab === 'orders' && (
          <div className="admin-tab-content">
            {/* Actions & Filters Bar */}
            <div className="admin-toolbar-row">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Rechercher par N° commande, email, nom, ville..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                {orderSearch && (
                  <button onClick={() => setOrderSearch('')} className="admin-search-clear">
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Status Filter Buttons */}
              <div className="admin-filter-pills-group">
                <button
                  className={`admin-filter-pill ${orderStatusFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setOrderStatusFilter('all')}
                >
                  Toutes ({orders.length})
                </button>
                {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
                  const count = orders.filter((o) => o.status === key).length;
                  return (
                    <button
                      key={key}
                      className={`admin-filter-pill ${orderStatusFilter === key ? 'active' : ''}`}
                      onClick={() => setOrderStatusFilter(key)}
                    >
                      {cfg.label} ({count})
                    </button>
                  );
                })}
              </div>

              <button onClick={handleExportOrders} className="btn btn-secondary admin-export-btn">
                <Download size={15} />
                <span>Exporter CSV</span>
              </button>
            </div>

            {/* Orders Data Table */}
            <div className="admin-table-container">
              <table className="admin-data-table">
                <thead>
                  <tr>
                    <th>N° Commande</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Destination</th>
                    <th>Articles</th>
                    <th>Montant Total</th>
                    <th>Transporteur</th>
                    <th>Statut Colis</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="admin-table-empty">
                        Aucune commande ne correspond aux critères de recherche.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => {
                      const cfg = STATUS_CONFIG[o.status] || STATUS_CONFIG['Confirmée & en préparation'];
                      const isUpdating = updatingOrderId === o.orderNumber;

                      return (
                        <tr key={o.orderNumber}>
                          <td>
                            <strong className="order-number-text">{o.orderNumber}</strong>
                          </td>
                          <td className="order-date-text">
                            {new Date(o.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                          </td>
                          <td>
                            <div className="client-cell">
                              <span className="client-name">{o.firstName} {o.lastName}</span>
                              <span className="client-email">{o.customerEmail}</span>
                            </div>
                          </td>
                          <td>
                            <span className="country-badge">
                              {o.countryCode || 'FR'} • {o.city}
                            </span>
                          </td>
                          <td>
                            <span className="items-count-badge">
                              {o.items?.length || 1} art.
                            </span>
                          </td>
                          <td>
                            <strong className="order-price">{formatPrice(o.totalAmount)}</strong>
                          </td>
                          <td>
                            <span className="carrier-badge">
                              <Truck size={12} />
                              <span>{o.carrier}</span>
                            </span>
                          </td>
                          <td>
                            {/* Inline Status Dropdown */}
                            <select
                              className="admin-status-select"
                              value={o.status}
                              disabled={isUpdating}
                              onChange={(e) => handleStatusChange(o.orderNumber, e.target.value)}
                              style={{ color: cfg.color, borderColor: cfg.color }}
                            >
                              {Object.keys(STATUS_CONFIG).map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <button
                                onClick={() => setSelectedOrder(o)}
                                className="admin-icon-btn"
                                title="Voir les détails de la commande"
                              >
                                <Eye size={15} />
                              </button>
                              <button
                                onClick={() => onOpenTrackingWithOrder && onOpenTrackingWithOrder(o.orderNumber)}
                                className="admin-icon-btn tracking"
                                title="Ouvrir la vue Suivi Colis Client"
                              >
                                <ExternalLink size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 3: GESTION DES STOCKS DU CATALOGUE (110 SKUs)
            ------------------------------------------------------------------ */}
        {activeTab === 'stocks' && (
          <div className="admin-tab-content">
            <div className="admin-toolbar-row">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Rechercher par nom d'article, référence SKU, catégorie..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
                {productSearch && (
                  <button onClick={() => setProductSearch('')} className="admin-search-clear">
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="admin-filter-pills-group">
                <button
                  className={`admin-filter-pill ${stockFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStockFilter('all')}
                >
                  Tous ({products.length})
                </button>
                <button
                  className={`admin-filter-pill ${stockFilter === 'low' ? 'active' : ''}`}
                  onClick={() => setStockFilter('low')}
                >
                  Stock Faible &lt; 10 ({products.filter((p) => p.stock > 0 && p.stock < 10).length})
                </button>
                <button
                  className={`admin-filter-pill ${stockFilter === 'out' ? 'active' : ''}`}
                  onClick={() => setStockFilter('out')}
                >
                  Rupture ({products.filter((p) => p.stock <= 0).length})
                </button>
              </div>
            </div>

            {/* Products Table */}
            <div className="admin-table-container">
              <table className="admin-data-table">
                <thead>
                  <tr>
                    <th>Article</th>
                    <th>Catégorie</th>
                    <th>Prix Vente</th>
                    <th>Niveau de Stock</th>
                    <th>Statut</th>
                    <th>Réapprovisionnement Rapide</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.slice(0, 40).map((p) => {
                    const isLow = p.stock > 0 && p.stock < 10;
                    const isOut = p.stock <= 0;
                    const isUpdating = updatingStockId === p.id;

                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="product-table-cell">
                            <img
                              src={p.image}
                              alt={p.name}
                              className="product-table-thumb"
                              loading="lazy"
                            />
                            <div>
                              <div className="product-table-name">{p.name}</div>
                              <span className="product-table-sku">{p.sku || p.id}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="category-tag">{p.category}</span>
                        </td>
                        <td>
                          <strong>{formatPrice(p.price)}</strong>
                        </td>
                        <td>
                          <div className="stock-level-cell">
                            <span className={`stock-number ${isOut ? 'out' : isLow ? 'low' : 'good'}`}>
                              {p.stock} unités
                            </span>
                          </div>
                        </td>
                        <td>
                          {isOut ? (
                            <span className="stock-pill out">Rupture</span>
                          ) : isLow ? (
                            <span className="stock-pill low">Critique (&lt;10)</span>
                          ) : (
                            <span className="stock-pill good">En stock</span>
                          )}
                        </td>
                        <td>
                          <div className="replenish-buttons-row">
                            <button
                              className="replenish-btn"
                              disabled={isUpdating}
                              onClick={() => handleReplenishStock(p.id, 10)}
                            >
                              +10
                            </button>
                            <button
                              className="replenish-btn plus50"
                              disabled={isUpdating}
                              onClick={() => handleReplenishStock(p.id, 50)}
                            >
                              +50 UE
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredProducts.length > 40 && (
              <p className="admin-pagination-note">
                Affichage des 40 premiers produits sur {filteredProducts.length}. Utilisez la recherche pour cibler un article.
              </p>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 4: CLIENTS & ABONNÉS NEWSLETTER
            ------------------------------------------------------------------ */}
        {activeTab === 'subscribers' && (
          <div className="admin-tab-content">
            <div className="admin-toolbar-row">
              <div>
                <h3 className="admin-card-title">Abonnés Newsletter & Prospects</h3>
                <p className="admin-card-subtitle">
                  Liste des adresses e-mails inscrites via le pied de page et éligibles aux campagnes promotionnelles.
                </p>
              </div>

              <button onClick={handleExportSubscribers} className="btn btn-secondary admin-export-btn">
                <Download size={15} />
                <span>Exporter les Contacts (CSV)</span>
              </button>
            </div>

            <div className="admin-table-container">
              <table className="admin-data-table">
                <thead>
                  <tr>
                    <th>Adresse E-mail</th>
                    <th>Code Promotionnel Attribué</th>
                    <th>Date d'Inscription</th>
                    <th>Statut Opt-in RGPD</th>
                  </tr>
                </thead>
                <tbody>
                  {subscribers.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="admin-table-empty">
                        Aucun abonné enregistré pour le moment.
                      </td>
                    </tr>
                  ) : (
                    subscribers.map((sub, idx) => (
                      <tr key={idx}>
                        <td>
                          <strong>{sub.email}</strong>
                        </td>
                        <td>
                          <span className="promo-badge-tag">{sub.promo_code || '—'}</span>
                        </td>
                        <td>{sub.created_at || 'Récent'}</td>
                        <td>
                          <span className="rgpd-badge">
                            <CheckCircle2 size={13} />
                            <span>Vérifié & Actif</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 5: GESTION DES RETOURS (RMA)
            ------------------------------------------------------------------ */}
        {activeTab === 'returns' && (
          <div className="admin-tab-content">
            <div className="admin-toolbar-row">
              <div>
                <h3 className="admin-card-title">Gestion des Retours & SAV (RMA)</h3>
                <p className="admin-card-subtitle">
                  Inspectez les demandes de rétractation et SAV et validez les remboursements.
                </p>
              </div>

              <div className="admin-toolbar-actions">
                <button onClick={handleExportReturns} className="btn btn-secondary admin-export-btn">
                  <Download size={15} />
                  <span>Exporter les Retours (CSV)</span>
                </button>
              </div>
            </div>

            {/* Filters Bar */}
            <div className="admin-filters-bar">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Rechercher par N° RMA, commande, client, email..."
                  value={returnSearch}
                  onChange={(e) => setReturnSearch(e.target.value)}
                />
                {returnSearch && (
                  <button className="clear-search-btn" onClick={() => setReturnSearch('')}>
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="admin-filter-group">
                <Filter size={15} />
                <select
                  value={returnStatusFilter}
                  onChange={(e) => setReturnStatusFilter(e.target.value)}
                  className="admin-select-filter"
                >
                  <option value="all">Tous les statuts ({returns.length})</option>
                  <option value="En attente de dépôt">En attente de dépôt</option>
                  <option value="Colis retour en transit">Colis retour en transit</option>
                  <option value="Réceptionné & inspecté">Réceptionné & inspecté</option>
                  <option value="Remboursé">Remboursé</option>
                  <option value="Refusé">Refusé</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="admin-table-container">
              <table className="admin-data-table">
                <thead>
                  <tr>
                    <th>N° Dossier RMA</th>
                    <th>Commande</th>
                    <th>Client</th>
                    <th>Articles & Motif</th>
                    <th>Montant Remboursable</th>
                    <th>Code retour</th>
                    <th>Statut Actuel</th>
                    <th>Action SAV</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReturns.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="admin-table-empty">
                        Aucun dossier de retour trouvé avec ces critères.
                      </td>
                    </tr>
                  ) : (
                    filteredReturns.map((ret) => {
                      const isBonus = ret.refundMode === 'store_credit_bonus';
                      const isUpdating = updatingReturnId === ret.id;

                      return (
                        <tr key={ret.id}>
                          <td>
                            <strong className="font-mono text-indigo-600">{ret.id}</strong>
                            <div className="text-xs text-slate-400">
                              {ret.createdAt ? new Date(ret.createdAt).toLocaleDateString('fr-FR') : 'Récent'}
                            </div>
                          </td>
                          <td>
                            <span className="font-mono font-medium">#{ret.orderNumber}</span>
                          </td>
                          <td>
                            <div className="admin-customer-cell">
                              <strong>{ret.customerName || 'Client'}</strong>
                              <span className="text-xs text-slate-500">{ret.customerEmail}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-return-items-cell">
                              <span className="text-xs font-semibold text-slate-700">
                                {(ret.items || []).map((it) => `${it.quantity}× ${it.productName || it.name}`).join(', ')}
                              </span>
                              <span className="text-xs text-slate-500 block italic">
                                Motif : {ret.reason}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-refund-cell">
                              <strong className="text-emerald-700 font-mono text-base">
                                {ret.refundAmount} €
                              </strong>
                              <span className={`text-xs block ${isBonus ? 'text-purple-600 font-semibold' : 'text-slate-500'}`}>
                                {isBonus ? '🎁 Avoir +5%' : '💳 Carte bancaire'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className="font-mono text-xs bg-slate-100 px-2 py-1 rounded border border-slate-200">
                              {ret.returnLabelBarcode || '8R9283748293FR'}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`status-badge ${
                                ret.status === 'Remboursé'
                                  ? 'delivered'
                                  : ret.status === 'Refusé'
                                  ? 'cancelled'
                                  : 'pending'
                              }`}
                            >
                              {ret.status}
                            </span>
                          </td>
                          <td>
                            <div className="admin-action-select-wrapper">
                              {isUpdating ? (
                                <Loader2 size={16} className="spin-icon" />
                              ) : (
                                <select
                                  value={ret.status}
                                  onChange={(e) => handleUpdateReturnStatus(ret.id, e.target.value)}
                                  className="admin-status-select-sm"
                                >
                                  <option value="En attente de dépôt">En attente de dépôt</option>
                                  <option value="Colis retour en transit">Colis retour en transit</option>
                                  <option value="Réceptionné & inspecté">Réceptionné & inspecté</option>
                                  <option value="Remboursé">✓ Valider Remboursement</option>
                                  <option value="Refusé">✕ Refuser le retour</option>
                                </select>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {activeTab === 'commerce' && (
          <div className="admin-tab-content" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', minWidth: 0, boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Commerce : produits, promos, clients, avis, livraison, audit</h2>
              <button type="button" onClick={loadCommerce} disabled={commerceLoading} style={{ minHeight: 44, padding: '0.5rem 1rem', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                {commerceLoading ? 'Chargement...' : 'Actualiser'}
              </button>
            </div>
            {commerceError && (
              <p style={{ color: '#b91c1c', background: '#fef2f2', padding: '0.75rem', borderRadius: 8, margin: 0 }}>{commerceError}</p>
            )}

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Produits : prix, stock, actif</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {commerceProducts.slice(0, 30).map((prod) => (
                  <div key={prod.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.6rem', boxSizing: 'border-box' }}>
                    <span style={{ flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600, fontSize: '0.875rem' }}>
                      {prod.name} {prod.isActive === false || prod.is_active === 0 ? '(inactif)' : ''}
                    </span>
                    <label style={{ fontSize: '0.8125rem' }}>
                      Prix EUR
                      <input type="number" step="0.01" min="0" defaultValue={prod.price} id={`price-${prod.id}`} style={{ display: 'block', minHeight: 44, width: 110, boxSizing: 'border-box' }} />
                    </label>
                    <label style={{ fontSize: '0.8125rem' }}>
                      Stock
                      <input type="number" step="1" min="0" defaultValue={prod.stock} id={`stock-${prod.id}`} style={{ display: 'block', minHeight: 44, width: 90, boxSizing: 'border-box' }} />
                    </label>
                    <button type="button" style={{ minHeight: 44, padding: '0.5rem 0.9rem', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer', fontWeight: 700 }} onClick={() => handleCommerceProductSave(prod)}>
                      Enregistrer
                    </button>
                    <button type="button" style={{ minHeight: 44, padding: '0.5rem 0.9rem', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600 }} onClick={() => handleCommerceProductToggle(prod)}>
                      {prod.isActive === false || prod.is_active === 0 ? 'Réactiver' : 'Désactiver'}
                    </button>
                  </div>
                ))}
                {commerceProducts.length === 0 && <p style={{ color: '#64748b' }}>Aucun produit chargé.</p>}
              </div>
            </section>

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Codes promo</h3>
              <form onSubmit={handleCommercePromoCreate} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <input required placeholder="CODE" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} style={{ minHeight: 44, flex: '1 1 130px', minWidth: 0, boxSizing: 'border-box' }} />
                <input type="number" min="1" max="90" placeholder="% remise" value={promoForm.discountPercent} onChange={(e) => setPromoForm({ ...promoForm, discountPercent: e.target.value })} style={{ minHeight: 44, width: 110, boxSizing: 'border-box' }} />
                <input type="number" min="0" step="0.01" placeholder="Montant fixe" value={promoForm.fixedDiscount} onChange={(e) => setPromoForm({ ...promoForm, fixedDiscount: e.target.value })} style={{ minHeight: 44, width: 130, boxSizing: 'border-box' }} />
                <input type="number" min="0" step="0.01" placeholder="Panier min." value={promoForm.minAmount} onChange={(e) => setPromoForm({ ...promoForm, minAmount: e.target.value })} style={{ minHeight: 44, width: 120, boxSizing: 'border-box' }} />
                <input type="number" min="1" placeholder="Usages max" value={promoForm.maxUses} onChange={(e) => setPromoForm({ ...promoForm, maxUses: e.target.value })} style={{ minHeight: 44, width: 120, boxSizing: 'border-box' }} />
                <input type="number" min="1" placeholder="Max / email" value={promoForm.maxUsesPerEmail} onChange={(e) => setPromoForm({ ...promoForm, maxUsesPerEmail: e.target.value })} style={{ minHeight: 44, width: 120, boxSizing: 'border-box' }} />
                <input type="date" aria-label="Date d’expiration" value={promoForm.expiresAt} onChange={(e) => setPromoForm({ ...promoForm, expiresAt: e.target.value })} style={{ minHeight: 44, boxSizing: 'border-box' }} />
                <button type="submit" style={{ minHeight: 44, padding: '0.5rem 1rem', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>
                  Créer le code
                </button>
              </form>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {commercePromos.map((promo) => (
                  <div key={promo.code} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.6rem', boxSizing: 'border-box' }}>
                    <strong style={{ overflowWrap: 'anywhere' }}>{promo.code}</strong>
                    <span style={{ fontSize: '0.8125rem', color: '#475569' }}>
                      {promo.discountPercent ? `-${promo.discountPercent}%` : promo.fixedDiscount ? `-${promo.fixedDiscount} EUR` : promo.isFreeShipping ? 'Livraison offerte' : ''}
                      {' · '}utilisé {promo.usedCount}{promo.maxUses ? ` / ${promo.maxUses}` : ''}
                      {promo.expiresAt ? ` · expire ${promo.expiresAt}` : ''}
                      {promo.isActive ? '' : ' · inactif'}
                    </span>
                    {promo.isActive && (
                      <button type="button" style={{ minHeight: 44, padding: '0.5rem 0.9rem', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600 }} onClick={() => handleCommercePromoDeactivate(promo.code)}>
                        Désactiver
                      </button>
                    )}
                  </div>
                ))}
                {commercePromos.length === 0 && <p style={{ color: '#64748b' }}>Aucun code promo.</p>}
              </div>
            </section>

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Avis en attente de modération</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {commerceReviews.map((rev) => (
                  <div key={rev.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.75rem', boxSizing: 'border-box' }}>
                    <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                      {rev.rating}/5 · {rev.authorName} · {rev.productName || rev.productId}
                      {rev.isVerifiedBuyer ? ' · achat vérifié' : ''}
                    </div>
                    {rev.title && <div style={{ fontWeight: 600 }}>{rev.title}</div>}
                    <p style={{ margin: '0.35rem 0', color: '#475569', overflowWrap: 'anywhere' }}>{rev.comment}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <button type="button" style={{ minHeight: 44, padding: '0.5rem 1rem', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', cursor: 'pointer', fontWeight: 700 }} onClick={() => handleCommerceReviewModerate(rev.id, 'approved')}>
                        Approuver
                      </button>
                      <button type="button" style={{ minHeight: 44, padding: '0.5rem 1rem', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', cursor: 'pointer', fontWeight: 700 }} onClick={() => handleCommerceReviewModerate(rev.id, 'rejected')}>
                        Rejeter
                      </button>
                    </div>
                  </div>
                ))}
                {commerceReviews.length === 0 && <p style={{ color: '#64748b' }}>Aucun avis en attente.</p>}
              </div>
            </section>

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Clients</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {commerceCustomers.map((cust) => (
                  <div key={cust.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.6rem', boxSizing: 'border-box' }}>
                    <strong style={{ overflowWrap: 'anywhere' }}>{cust.email || `Client ${cust.id}`}</strong>
                    <span style={{ fontSize: '0.8125rem', color: '#475569' }}>
                      {[cust.firstName, cust.lastName].filter(Boolean).join(' ')} · {cust.role}
                      {cust.emailVerified ? ' · email vérifié' : ''}
                    </span>
                  </div>
                ))}
                {commerceCustomers.length === 0 && <p style={{ color: '#64748b' }}>Aucun client chargé.</p>}
              </div>
            </section>

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Tarifs de livraison</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {commerceShipping.map((rate) => (
                  <div key={rate.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.6rem', boxSizing: 'border-box' }}>
                    <span style={{ flex: '1 1 170px', minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600, fontSize: '0.875rem' }}>
                      {rate.zoneName} ({rate.countryCode}) · {rate.method === 'priority' ? 'Prioritaire' : 'Standard'}
                      {rate.isActive ? '' : ' · inactif'}
                    </span>
                    <label style={{ fontSize: '0.8125rem' }}>
                      Tarif EUR
                      <input type="number" step="0.01" min="0" defaultValue={rate.fee} id={`ship-fee-${rate.id}`} style={{ display: 'block', minHeight: 44, width: 110, boxSizing: 'border-box' }} />
                    </label>
                    <label style={{ fontSize: '0.8125rem' }}>
                      Offerte dès
                      <input type="number" step="0.01" min="0" defaultValue={rate.freeThreshold ?? ''} id={`ship-free-${rate.id}`} style={{ display: 'block', minHeight: 44, width: 110, boxSizing: 'border-box' }} />
                    </label>
                    <button type="button" style={{ minHeight: 44, padding: '0.5rem 0.9rem', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer', fontWeight: 700 }} onClick={() => handleCommerceShippingSave(rate)}>
                      Enregistrer
                    </button>
                  </div>
                ))}
                {commerceShipping.length === 0 && <p style={{ color: '#64748b' }}>Aucun tarif chargé.</p>}
              </div>
            </section>

            <section style={{ minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.75rem' }}>Journal d’audit</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {commerceAudit.map((entry) => (
                  <div key={entry.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.6rem', boxSizing: 'border-box', fontSize: '0.8125rem', overflowWrap: 'anywhere' }}>
                    <strong>{entry.action}</strong> · {entry.entityType} {entry.entityId || ''}
                    {' · '}{entry.actorEmail || entry.actorRole || ''}
                    {' · '}{entry.createdAt ? new Date(entry.createdAt).toLocaleString('fr-FR') : ''}
                  </div>
                ))}
                {commerceAudit.length === 0 && <p style={{ color: '#64748b' }}>Aucune entrée d’audit.</p>}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------------
          ORDER DETAILS POPUP MODAL
          ------------------------------------------------------------------ */}
      {selectedOrder && (
        <div className="admin-modal-backdrop" onClick={() => setSelectedOrder(null)}>
          <div className="admin-order-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div>
                <span className="modal-eyebrow">Détail Commande Client</span>
                <h2 className="admin-modal-title">{selectedOrder.orderNumber}</h2>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="admin-modal-close"
                aria-label="Fermer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="admin-modal-body">
              {/* Order Meta Bar */}
              <div className="order-details-summary-card">
                <div>
                  <span className="sum-label">Client</span>
                  <strong>{selectedOrder.firstName} {selectedOrder.lastName}</strong>
                  <span className="sum-email">{selectedOrder.customerEmail}</span>
                </div>
                <div>
                  <span className="sum-label">Adresse de livraison</span>
                  <div>{selectedOrder.shippingAddress}</div>
                  <div>{selectedOrder.postalCode} {selectedOrder.city}, {selectedOrder.countryCode}</div>
                </div>
                <div>
                  <span className="sum-label">Transporteur</span>
                  <strong>{selectedOrder.carrier}</strong>
                  <span className="sum-sub">{selectedOrder.estimatedDelivery}</span>
                </div>
                <div>
                  <span className="sum-label">Total Payé</span>
                  <strong className="sum-price">{formatPrice(selectedOrder.totalAmount)}</strong>
                </div>
              </div>

              {/* Status Selector in Modal */}
              <div className="modal-status-edit-row">
                <label>Changer le statut d'expédition :</label>
                <select
                  value={selectedOrder.status}
                  onChange={(e) => handleStatusChange(selectedOrder.orderNumber, e.target.value)}
                  className="admin-status-select large"
                >
                  {Object.keys(STATUS_CONFIG).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Email Confirmation Dispatch Card */}
              <div style={{
                marginTop: '1rem',
                marginBottom: '1.25rem',
                padding: '0.85rem 1.15rem',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '0.625rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Mail size={16} color="#2563eb" />
                    <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>Email & Facture Client</strong>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Destinataire : {selectedOrder.customerEmail}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => apiDownloadInvoicePdf(selectedOrder.orderNumber)}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8125rem' }}
                    title="Télécharger la facture officielle PDF certifiée"
                  >
                    <Download size={14} />
                    <span>Facture PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleResendEmailAdmin(selectedOrder.orderNumber)}
                    disabled={resendingEmail}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8125rem' }}
                  >
                    {resendingEmail ? (
                      <>
                        <Loader2 size={14} className="spin-icon" />
                        <span>Envoi...</span>
                      </>
                    ) : (
                      <>
                        <Mail size={14} />
                        <span>Renvoyer l'email de confirmation</span>
                      </>
                    )}
                  </button>
                  {adminEmailPreviewUrl && (
                    <a
                      href={adminEmailPreviewUrl}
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
                        background: '#eff6ff',
                        textDecoration: 'none',
                        fontWeight: 600
                      }}
                    >
                      <ExternalLink size={13} />
                      <span>Aperçu Web Sandbox</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Items List */}
              <h4 className="modal-section-subtitle">Articles Commandés ({selectedOrder.items?.length || 0})</h4>
              <div className="modal-items-list">
                {selectedOrder.items && selectedOrder.items.map((it, idx) => (
                  <div key={idx} className="modal-item-row">
                    <img
                      src={it.product_image || it.image || 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=200'}
                      alt={it.product_name || it.name}
                      className="modal-item-thumb"
                    />
                    <div className="modal-item-info">
                      <span className="modal-item-title">{it.product_name || it.name}</span>
                      <span className="modal-item-qty">Quantité : {it.quantity}</span>
                    </div>
                    <span className="modal-item-price">{formatPrice((it.unit_price || it.price || 0))}</span>
                  </div>
                ))}
              </div>

              {/* Tracking Timeline in Modal */}
              <h4 className="modal-section-subtitle">Historique des Étapes de Suivi</h4>
              <div className="modal-tracking-steps">
                {selectedOrder.steps && selectedOrder.steps.map((step, idx) => (
                  <div key={idx} className="modal-tracking-step-row">
                    <div className="step-bullet-icon">
                      <CheckCircle2 size={16} color="#10b981" />
                    </div>
                    <div>
                      <span className="step-title-text">{step.title}</span>
                      <span className="step-date-text">{step.date}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
