/**
 * Kartla ödemesi tamamlanmamış (PayTR sayfasında bırakılmış / reddedilmiş) siparişler.
 * Bunlar sipariş listesinde, raporlarda ve günlük cirolarda görünmez.
 * Ödeme PayTR'den onaylandığında bayrak kalkar ve sipariş normal şekilde listeye düşer.
 */
export function isHiddenCardOrder(o: any): boolean {
  return !!o && (Number(o.awaiting_payment) === 1 || Number(o.abandoned_card) === 1);
}
