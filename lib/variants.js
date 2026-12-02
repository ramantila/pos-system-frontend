import { getProducts } from '@/services/products';
import { isBlank } from './format';

// Flattens every active product's active variants into pickable rows, for the line-item
// editors on purchases, sales and stock adjustments (one row = one size/colour SKU).
export async function loadVariantOptions() {
    const products = await getProducts({ status: 'ACTIVE' });
    return products.flatMap(p => (p.variants || []).filter(v => v.active).map(v => {
        const attrs = [v.size, v.color].filter(Boolean).join(' / ');
        const code = v.sku || v.barcode;
        return {
            value: v.id,
            label: [p.productName, attrs, code].filter(Boolean).join(' · '),
            productId: p.id,
            productName: p.productName,
            imageUrl: p.imageUrl || null,
            // Usual buying prices: fill in a purchase line's unit cost (TZS) and RMB price.
            buyingPrice: isBlank(v.effectiveBuyingPrice) ? (isBlank(v.buyingPrice) ? p.buyingPrice : v.buyingPrice) : v.effectiveBuyingPrice,
            buyingPriceRmb: p.buyingPriceRmb,
            wholesalePrice: v.effectiveWholesalePrice,
            price: isBlank(v.effectivePrice) ? (isBlank(v.price) ? p.price : v.price) : v.effectivePrice,
            size: v.size,
            color: v.color,
            sku: v.sku,
        };
    }));
}
