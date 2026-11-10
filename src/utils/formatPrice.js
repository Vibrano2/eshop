export const formatPrice = (price) => {
  if (price == null || isNaN(price)) return '0,00 €';
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR'
  }).format(price);
};
