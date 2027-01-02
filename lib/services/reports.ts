import { isHiddenCardOrder } from '../utils/orderFlags';
import { dbRepo } from '../db/repo';

export interface DashboardStats {
  todaySales: number;
  /** Bugünkü siparişlerden ödemesi alınmış olan kısım (kart + onaylı havale) */
  todayPaidSales: number;
  todayOrdersCount: number;
  yesterdaySales: number;
  thisWeekSales: number;
  thisMonthSales: number;
  thisYearSales: number;
  totalOrdersCount: number;
  pendingOrdersCount: number;
  preparingOrdersCount: number;
  shippedOrdersCount: number;
  completedOrdersCount: number;
  totalMetersSold: number;
  averageOrderValue: number;
}

export interface FabricSalesReportItem {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  totalMetersSold: number;
  orderCount: number;
  averageUnitPrice: number;
  totalRevenue: number;
  mainImage: string;
}

/** Türkiye saatine (UTC+3) göre gün / ay / yıl başlangıcı — sunucu saat dilimi ne olursa olsun */
function trPeriodStarts(nowMs = Date.now()) {
  const TR = 3 * 3600 * 1000;
  const t = new Date(nowMs + TR); // UTC alanları Türkiye saatini gösterir
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth();
  const d = t.getUTCDate();
  const todayStart = Date.UTC(y, m, d) - TR;
  return {
    todayStart,
    monthStart: Date.UTC(y, m, 1) - TR,
    yearStart: Date.UTC(y, 0, 1) - TR,
  };
}

const isCancelled = (o: any) => {
  const s = String(o.status || '');
  return s.startsWith('Iptal') || s.startsWith('Iade');
};

export function getDashboardStats(): DashboardStats {
  // Hızlı yol: veritabanını kopyalamadan son yazılan siparişler kullanılır
  const db: any = dbRepo.readOrderSlices() || dbRepo.read();
  // Kartla ödemesi tamamlanmamış siparişler ciroya ve sayılara katılmaz
  const orders = (db.orders || []).filter((o: any) => !isHiddenCardOrder(o));
  const orderItems = db.order_items || [];

  const { todayStart, monthStart, yearStart } = trPeriodStarts();
  const yesterdayStart = todayStart - 24 * 3600 * 1000;
  const weekStart = todayStart - 7 * 24 * 3600 * 1000;

  let todaySales = 0;
  let todayPaidSales = 0;
  let todayOrdersCount = 0;
  let yesterdaySales = 0;
  let thisWeekSales = 0;
  let thisMonthSales = 0;
  let thisYearSales = 0;
  let totalRevenue = 0;

  let pendingCount = 0;
  let preparingCount = 0;
  let shippedCount = 0;
  let completedCount = 0;

  for (const o of orders) {
    // Ciro = verilen siparişlerin toplamı (kart, havale, kapıda ödeme). İptal / iade edilenler hariç.
    if (!isCancelled(o)) {
      const oTime = new Date(o.created_at).getTime();
      const amount = Number(o.grand_total || 0);
      const paid = o.payment_status === 'paid' || o.payment_status === 'success';

      totalRevenue += amount;
      if (oTime >= todayStart) {
        todaySales += amount;
        todayOrdersCount++;
        if (paid) todayPaidSales += amount;
      }
      if (oTime >= yesterdayStart && oTime < todayStart) yesterdaySales += amount;
      if (oTime >= weekStart) thisWeekSales += amount;
      if (oTime >= monthStart) thisMonthSales += amount;
      if (oTime >= yearStart) thisYearSales += amount;
    }

    if (o.status === 'Siparis_Alindi' || o.status === 'Odeme_Onaylandi') pendingCount++;
    if (o.status === 'Hazirlaniyor' || o.status === 'Cikti_Alindi') preparingCount++;
    if (o.status === 'Kargoya_Verildi') shippedCount++;
    if (o.status === 'Teslim_Edildi') completedCount++;
  }

  let totalMeters = 0;
  for (const item of orderItems) {
    totalMeters += Number(item.meter_quantity || 0);
  }

  const averageOrderValue = orders.length > 0 ? totalRevenue / orders.length : 0;

  return {
    todaySales: Number(todaySales.toFixed(2)),
    todayPaidSales: Number(todayPaidSales.toFixed(2)),
    todayOrdersCount,
    yesterdaySales: Number(yesterdaySales.toFixed(2)),
    thisWeekSales: Number(thisWeekSales.toFixed(2)),
    thisMonthSales: Number(thisMonthSales.toFixed(2)),
    thisYearSales: Number(thisYearSales.toFixed(2)),
    totalOrdersCount: orders.length,
    pendingOrdersCount: pendingCount,
    preparingOrdersCount: preparingCount,
    shippedOrdersCount: shippedCount,
    completedOrdersCount: completedCount,
    totalMetersSold: Number(totalMeters.toFixed(2)),
    averageOrderValue: Number(averageOrderValue.toFixed(2)),
  };
}

export interface HourlyPoint {
  hour: number;
  revenue: number;
  orders: number;
}

export interface HourlyComparison {
  /** Türkiye saatiyle şu an (saat, dakika) */
  nowHour: number;
  nowMinute: number;
  today: HourlyPoint[];
  yesterday: HourlyPoint[];
  /** Dünün, bugünkü saat ve dakikaya kadar olan kısmı */
  yesterdaySameTime: { revenue: number; orders: number };
  generatedAt: string;
}

/** Bugün ve dün, Türkiye saatine göre saat saat ciro ve sipariş adedi (iptal / iade / ödenmemiş kart hariç) */
export function getHourlyComparison(nowMs = Date.now()): HourlyComparison {
  const db: any = dbRepo.readOrderSlices() || dbRepo.read();
  const HOUR = 3600 * 1000;
  const { todayStart } = trPeriodStarts(nowMs);
  const yesterdayStart = todayStart - 24 * HOUR;
  const elapsed = nowMs - todayStart;
  const empty = () => Array.from({ length: 24 }, (_, hour) => ({ hour, revenue: 0, orders: 0 }));
  const today = empty();
  const yesterday = empty();
  const same = { revenue: 0, orders: 0 };

  for (const o of db.orders || []) {
    if (isHiddenCardOrder(o) || isCancelled(o)) continue;
    const t = new Date(o.created_at).getTime();
    if (!(t >= yesterdayStart && t <= nowMs)) continue;
    const amount = Number(o.grand_total || 0);
    if (t >= todayStart) {
      const h = Math.min(23, Math.floor((t - todayStart) / HOUR));
      today[h].revenue += amount;
      today[h].orders++;
    } else {
      const h = Math.min(23, Math.floor((t - yesterdayStart) / HOUR));
      yesterday[h].revenue += amount;
      yesterday[h].orders++;
      if (t - yesterdayStart <= elapsed) {
        same.revenue += amount;
        same.orders++;
      }
    }
  }
  const round = (arr: HourlyPoint[]) => arr.map((p) => ({ ...p, revenue: Number(p.revenue.toFixed(2)) }));
  const trNow = new Date(nowMs + 3 * HOUR);
  return {
    nowHour: trNow.getUTCHours(),
    nowMinute: trNow.getUTCMinutes(),
    today: round(today),
    yesterday: round(yesterday),
    yesterdaySameTime: { revenue: Number(same.revenue.toFixed(2)), orders: same.orders },
    generatedAt: new Date(nowMs).toISOString(),
  };
}

export function getFabricSalesReport(startDate?: string, endDate?: string): FabricSalesReportItem[] {
  const db = dbRepo.read();
  const products = db.products || [];
  const categories = db.categories || [];
  const orderItems = db.order_items || [];
  const orders = db.orders || [];

  // Filter valid paid orders in date range
  const validOrderIds = new Set<string>();
  for (const o of orders) {
    if (o.payment_status === 'paid' || o.payment_status === 'success') {
      const oDate = new Date(o.created_at).getTime();
      let matches = true;
      if (startDate && oDate < new Date(startDate).getTime()) matches = false;
      if (endDate && oDate > new Date(endDate).getTime() + 24 * 3600 * 1000) matches = false;
      if (matches) validOrderIds.add(o.id);
    }
  }

  const productMap: Record<string, FabricSalesReportItem> = {};

  for (const p of products) {
    const cat = categories.find((c: any) => c.id === p.category_id);
    productMap[p.id] = {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      categoryName: cat ? cat.name : 'Genel',
      totalMetersSold: 0,
      orderCount: 0,
      averageUnitPrice: p.discount_price || p.base_price,
      totalRevenue: 0,
      mainImage: p.main_image_url,
    };
  }

  for (const item of orderItems) {
    if (validOrderIds.has(item.order_id) && productMap[item.product_id]) {
      const entry = productMap[item.product_id];
      entry.totalMetersSold += Number(item.meter_quantity || 0);
      entry.orderCount += 1;
      entry.totalRevenue += Number(item.total_price || 0);
    }
  }

  return Object.values(productMap)
    .map((item) => ({
      ...item,
      totalMetersSold: Number(item.totalMetersSold.toFixed(2)),
      totalRevenue: Number(item.totalRevenue.toFixed(2)),
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue);
}
