'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { getPaymentMethodLabel } from '@/lib/utils/paymentMethod';
import { 
  Printer, Trash2, Eye, Scissors, Package, CheckCircle2, 
  Clock, Phone, Search, X, RefreshCw, AlertTriangle, Receipt, FileText, Send, Truck
} from 'lucide-react';

export default function AdminOrdersManagementPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [statusModalOrder, setStatusModalOrder] = useState<any | null>(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalInvoiceLoading, setModalInvoiceLoading] = useState(false);

  // Sayfalama: siparişler sunucudan 25'er 25'er, en yeni en üstte gelir
  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ all: 0, Hazirlaniyor: 0, Siparis_Alindi: 0, Kargoya_Verildi: 0, Cikti_Alinacak: 0 });
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const v = searchQuery.trim();
      setDebouncedQuery((prev) => {
        if (prev !== v) setPage(1);
        return v;
      });
    }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Filtre değişince ilk sayfaya dön
  const changeFilter = (v: string) => {
    setFilterStatus(v);
    setPage(1);
  };

  const requestSeq = React.useRef(0);

  // Toplu kargoya verme (Navlungo): Aras / PTT / müşterinin seçtiği
  const [bulkShipOpen, setBulkShipOpen] = useState(false);
  const [bulkCarrier, setBulkCarrier] = useState<'customer' | 'aras' | 'ptt'>('customer');
  const [bulkShipRunning, setBulkShipRunning] = useState(false);
  const [bulkShipResults, setBulkShipResults] = useState<
    Array<{ id: string; number: string; ok: boolean; text: string; barcode?: string }>
  >([]);

  const runBulkShip = async () => {
    const list = orders.filter((o) => selectedIds.includes(o.id));
    if (list.length === 0) return;
    setBulkShipRunning(true);
    setBulkShipResults([]);
    for (const o of list) {
      const carrierKey = bulkCarrier === 'customer' ? o.shipping_carrier_key || '' : bulkCarrier;
      try {
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(o.id)}/navlungo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create', carrier_key: carrierKey, package_count: 1, mark_shipped: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
        setBulkShipResults((prev) => [
          ...prev,
          {
            id: o.id,
            number: o.order_number,
            ok: true,
            text: `${data.navlungo?.carrier_name || ''} · ${data.navlungo?.post_number || ''}`,
            barcode: data.navlungo?.barcode_url || '',
          },
        ]);
      } catch (e: any) {
        setBulkShipResults((prev) => [...prev, { id: o.id, number: o.order_number, ok: false, text: e.message || 'Hata' }]);
      }
    }
    setBulkShipRunning(false);
    fetchOrders();
  };

  // Havale "Onayla" düğmesi (kapıda ödemede yok)
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const handleConfirmPayment = async (order: any) => {
    setConfirmingId(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm_payment: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Onaylanamadı.');
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...(data.order || {}), payment_confirmed: 1 } : o)));
    } catch (e: any) {
      alert(e.message || 'Onaylanamadı.');
    } finally {
      setConfirmingId(null);
    }
  };

  const fetchOrders = async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: filterStatus,
        q: debouncedQuery,
        t: String(Date.now()),
      });
      const ordersRes = await fetch(`/api/admin/orders-list?${qs}`, {
        cache: 'no-store',
        headers: {
          Pragma: 'no-cache',
          'Cache-Control': 'no-cache',
        },
      });
      if (seq !== requestSeq.current) return; // daha yeni bir istek var
      if (ordersRes.status === 401) {
        setAuthError(true);
        return;
      }
      if (ordersRes.ok) {
        const oData = await ordersRes.json();
        if (seq !== requestSeq.current) return;
        setOrders(oData.orders || []);
        setItems(oData.items || []);
        setTotal(Number(oData.total) || 0);
        setTotalPages(Number(oData.totalPages) || 1);
        if (oData.counts) setCounts(oData.counts);
        if (oData.page && oData.page !== page) setPage(oData.page);
      }
    } catch (e) {
      console.error('Fetch orders error:', e);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    setSelectedIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterStatus, debouncedQuery]);


  // Format currency as ₺1060.60
  const formatTL = (val: number) => {
    return `₺${Number(val || 0).toFixed(2)}`;
  };

  // Format date as 28.08.2026 03:14
  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}.${month}.${year} ${hours}:${mins}`;
  };

  // Yazdırma: fiş, sayfadan ayrılmadan görünmez bir çerçevede hazırlanır ve yazdırma penceresi
  // doğrudan açılır. Yazdırılan siparişler otomatik "Yazdırıldı / Kesimde" olarak işaretlenir.
  const [printingIds, setPrintingIds] = useState<string[]>([]);
  const printOrders = (ids: string[]) => {
    if (ids.length === 0 || printingIds.length > 0) return;
    setPrintingIds(ids);
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    frame.src = `/admin/siparisler/toplu-yazdir?ids=${encodeURIComponent(ids.join(','))}&auto=1`;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('message', onMessage);
      setTimeout(() => frame.remove(), 500);
      setPrintingIds([]);
      setSelectedIds([]);
      fetchOrders();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.contentWindow) return;
      if (e.data?.type === 'bkd-print-done') cleanup();
    };
    window.addEventListener('message', onMessage);
    document.body.appendChild(frame);
    setTimeout(cleanup, 120000); // güvenlik: 2 dk sonra temizle
  };

  // Action: Print single order
  const handlePrintOrder = (order: any) => printOrders([order.id]);

  // Action: Bulk Print selected orders
  const handleBulkPrint = () => printOrders(selectedIds);

  // Toplu kargo etiketi: seçilen siparişlerin Navlungo etiketleri tek PDF'te
  const [labelsBusy, setLabelsBusy] = useState(false);
  const printLabels = async (ids: string[]) => {
    if (!ids.length || labelsBusy) return;
    // Açılır pencere engeline takılmamak için pencere tıklama anında açılır, PDF hazır olunca içine yüklenir
    const win = window.open('', '_blank');
    if (win) win.document.write('<p style="font-family:sans-serif;padding:24px">Kargo etiketleri hazırlanıyor…</p>');
    setLabelsBusy(true);
    try {
      const res = await fetch('/api/admin/orders/bulk-labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const list = Array.isArray(data.skipped) && data.skipped.length ? `\n\n${data.skipped.join('\n')}` : '';
        throw new Error((data.message || 'Etiketler alınamadı.') + list);
      }
      let skipped: string[] = [];
      try {
        skipped = JSON.parse(decodeURIComponent(res.headers.get('X-Skipped') || '%5B%5D'));
      } catch {}
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url;
      else window.open(url, '_blank');
      if (skipped.length) alert(`Bazı siparişlerin etiketi eklenemedi:\n\n${skipped.join('\n')}`);
    } catch (e: any) {
      if (win) win.close();
      alert(e.message || 'Etiketler alınamadı.');
    } finally {
      setLabelsBusy(false);
    }
  };

  // Action: Toggle select all
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredOrders.map((o) => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  // Action: Toggle single row select
  const handleToggleSelect = (orderId: string) => {
    setSelectedIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  // Action: Delete single order
  const handleDeleteOrder = async (order: any) => {
    if (!window.confirm(`"${order.order_number}" numaralı siparişi kalıcı olarak silmek istediğinize emin misiniz?`)) {
      return;
    }

    const targetId = String(order.id);
    const targetNum = String(order.order_number);

    // Optimistic UI update: instantly remove from state
    const previousOrders = [...orders];
    const previousItems = [...items];
    setOrders((prev) => prev.filter((o) => String(o.id) !== targetId && String(o.order_number) !== targetNum));
    setSelectedIds((prev) => prev.filter((id) => String(id) !== targetId && String(id) !== targetNum));
    if (selectedOrder && (String(selectedOrder.id) === targetId || String(selectedOrder.order_number) === targetNum)) {
      setSelectedOrder(null);
    }

    try {
      const res = await fetch(`/api/admin/orders/${targetId}`, {
        method: 'DELETE',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Sipariş silinemedi.');
      }
      fetchOrders();
    } catch (e: any) {
      alert(e.message || 'Silme işlemi başarısız oldu.');
      // Rollback on failure
      setOrders(previousOrders);
      setItems(previousItems);
    }
  };

  // Action: Bulk Delete selected orders
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (
      !window.confirm(
        `Seçilen ${selectedIds.length} adet siparişi KALICI olarak silmek istediğinize emin misiniz?\nBu işlem geri alınamaz!`
      )
    ) {
      return;
    }

    const idsToDelete = [...selectedIds];
    const idsSet = new Set(idsToDelete.map((id) => String(id)));

    // Optimistic UI update
    const previousOrders = [...orders];
    const previousItems = [...items];
    setOrders((prev) => prev.filter((o) => !idsSet.has(String(o.id)) && !idsSet.has(String(o.order_number))));
    setSelectedIds([]);

    try {
      const res = await fetch('/api/admin/orders/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
        body: JSON.stringify({ ids: idsToDelete }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Toplu silme başarısız oldu.');
      }
      fetchOrders();
    } catch (e: any) {
      alert(e.message || 'Toplu silme işlemi sırasında bir hata oluştu.');
      // Rollback on failure
      setOrders(previousOrders);
      setItems(previousItems);
    }
  };

  // Action: Change order status
  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    try {
      await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          adminName: 'Süper Yönetici',
          notes: `Durum "${newStatus}" olarak güncellendi.`,
        }),
      });
      setStatusModalOrder(null);
      fetchOrders();
    } catch (e) {}
  };

  // Action: Create Park Bulut Invoice for order
  const handleCreateInvoiceForOrder = async (orderId: string) => {
    setModalInvoiceLoading(true);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/invoice`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchOrders();
        // Update selected order if modal is open
        setSelectedOrder((prev: any) => prev ? { ...prev, invoice_status: 'created', invoice_number: data.invoiceNumber } : null);
        alert(data.message || 'Park Bulut faturası başarıyla oluşturuldu!');
      } else {
        alert(data.message || 'Fatura oluşturulurken bir hata oluştu.');
      }
    } catch (e: any) {
      alert('Fatura servisine bağlanılamadı.');
    } finally {
      setModalInvoiceLoading(false);
    }
  };

  // Filtreleme ve arama sunucuda yapılır; burada sadece bu sayfanın siparişleri var
  const filteredOrders = orders;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {printingIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xl flex items-center gap-2">
          <Printer className="w-4 h-4 animate-pulse" /> {printingIds.length} sipariş fişi yazdırmaya hazırlanıyor...
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Sipariş Yönetimi & Kesim Masası
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Gelen siparişlerin durumlarını, ödeme yöntemlerini ve yazdırma fişlerini yönetin.
          </p>
        </div>

        {/* Filter / Search Bar */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="text"
              placeholder="Sipariş no, müşteri veya tel ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 pl-8 py-2 text-xs w-60 shadow-xs focus:outline-none focus:ring-1 focus:ring-blue-900"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={fetchOrders}
            className="p-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-xl transition"
            title="Yenile"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* FILTER BUTTONS & BULK PRINT ACTION BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <button
            onClick={() => changeFilter('all')}
            className={`px-3 py-1.5 rounded-lg border transition ${
              filterStatus === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Tüm Siparişler ({counts.all.toLocaleString('tr-TR')})
          </button>
          <button
            onClick={() => changeFilter('Cikti_Alinacak')}
            title="13 Aralık 2026'dan itibaren gelen, onaylanmış ve henüz yazdırılmamış siparişler"
            className={`px-3 py-1.5 rounded-lg border transition ${
              filterStatus === 'Cikti_Alinacak'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            🖨 Çıktı Alınacaklar ({(counts.Cikti_Alinacak || 0).toLocaleString('tr-TR')})
          </button>
          <button
            onClick={() => changeFilter('Hazirlaniyor')}
            className={`px-3 py-1.5 rounded-lg border transition ${
              filterStatus === 'Hazirlaniyor'
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-50'
            }`}
          >
            ✂ Üretimde / Kesimde ({counts.Hazirlaniyor.toLocaleString('tr-TR')})
          </button>
          <button
            onClick={() => changeFilter('Siparis_Alindi')}
            className={`px-3 py-1.5 rounded-lg border transition ${
              filterStatus === 'Siparis_Alindi'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-50'
            }`}
          >
            Sipariş Alındı ({counts.Siparis_Alindi.toLocaleString('tr-TR')})
          </button>
          <button
            onClick={() => changeFilter('Kargoya_Verildi')}
            className={`px-3 py-1.5 rounded-lg border transition ${
              filterStatus === 'Kargoya_Verildi'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-50'
            }`}
          >
            📦 Kargoya Verildi ({counts.Kargoya_Verildi.toLocaleString('tr-TR')})
          </button>
        </div>

        {/* Dynamic Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-blue-50 border border-blue-200 p-2 sm:px-3 sm:py-1.5 rounded-xl animate-fadeIn">
            <span className="text-xs font-bold text-blue-950">
              {selectedIds.length} Sipariş Seçildi:
            </span>
            <button
              onClick={handleBulkPrint}
              className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-lg shadow transition flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Toplu Çıktı Al (A4 Yazdır)</span>
            </button>
            <button
              onClick={() => {
                setBulkShipResults([]);
                setBulkCarrier('customer');
                setBulkShipOpen(true);
              }}
              className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg shadow transition flex items-center gap-1.5"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Toplu Kargoya Ver</span>
            </button>
            <button
              onClick={() => printLabels(selectedIds)}
              disabled={labelsBusy}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{labelsBusy ? 'Etiketler hazırlanıyor…' : 'Toplu Kargo Etiketi Yazdır'}</span>
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow transition flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Seçilenleri Sil ({selectedIds.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* ORDERS TABLE EXACTLY MATCHING USER SCREENSHOT */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold tracking-tight text-[11px]">
                <th className="p-3.5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.length > 0 && selectedIds.length === filteredOrders.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded text-blue-900 cursor-pointer"
                    title="Tümünü Seç / Kaldır"
                  />
                </th>
                <th className="p-3.5">Sipariş No</th>
                <th className="p-3.5">Müşteri</th>
                <th className="p-3.5">Kalemler</th>
                <th className="p-3.5">Tutar</th>
                <th className="p-3.5">Ödeme Yöntemi</th>
                <th className="p-3.5">Yazdırma Durumu</th>
                <th className="p-3.5">Sipariş Durumu</th>
                <th className="p-3.5">Tarih</th>
                <th className="p-3.5 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    {authError
                      ? 'Oturumunuz sona ermiş. Lütfen yönetici olarak tekrar giriş yapın.'
                      : loading
                        ? 'Siparişler yükleniyor...'
                        : 'Sipariş bulunamadı.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const isSelected = selectedIds.includes(order.id);
                  const orderItemsList = items.filter((it) => it.order_id === order.id);
                  const firstItem = orderItemsList[0];
                  const itemCountLabel =
                    orderItemsList.length > 0
                      ? `${orderItemsList.length} Kumaş (${orderItemsList.reduce((a, b) => a + (b.meter_quantity || 0), 0)}m)`
                      : '1 Ürün';

                  const itemSummary = firstItem
                    ? `${firstItem.product_name} ${firstItem.variant_title ? `(${firstItem.variant_title})` : ''}`
                    : 'Kumaş Kesim Siparişi';

                  const shippingCity =
                    typeof order.shipping_address === 'object'
                      ? order.shipping_address?.city || 'Bursa'
                      : 'Bursa';

                  const isPaid = order.payment_status === 'paid';
                  const isPrinted = order.print_status === 'Yazdırıldı';

                  return (
                    <tr
                      key={order.id}
                      className={`transition group ${
                        isSelected
                          ? 'bg-blue-100/60'
                          : order.status === 'Kargoya_Verildi' || order.status === 'Teslim_Edildi'
                            ? 'bg-sky-50 hover:bg-sky-100/70'
                            : isPrinted
                              ? 'bg-emerald-50 hover:bg-emerald-100/70'
                              : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(order.id)}
                          className="rounded text-blue-900 cursor-pointer"
                        />
                      </td>

                      {/* 1. Sipariş No */}
                      <td className="p-3.5">
                        <Link
                          href={`/admin/siparisler/${order.id}`}
                          className="font-bold text-blue-600 hover:text-blue-800 hover:underline transition font-sans"
                        >
                          {order.order_number}
                        </Link>
                        {Number(order.transparent_cargo) === 1 && (
                          <div
                            className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black border bg-slate-900 text-white border-slate-900 mr-1"
                            title="Müşteri şeffaf kargo istedi"
                          >
                            ŞEFFAF
                          </div>
                        )}
                        {order.order_source === 'kumas_danismani' && (
                          <div
                            className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black border bg-rose-50 text-rose-800 border-rose-300 mr-1"
                            title="Bu sipariş sitedeki Kumaş Danışmanı sohbetinden verildi"
                          >
                            DANIŞMAN
                          </div>
                        )}
                        {(() => {
                          const key = String(order.navlungo?.carrier_key || order.shipping_carrier_key || '').toLowerCase();
                          const name = order.navlungo?.carrier_name || order.carrier_name || '';
                          // Navlungo'da MNG yok: MNG seçmiş ama henüz gönderilmemiş siparişler Aras ile gider
                          // Henüz kargolanmamış siparişlerde PTT dışındaki her seçim (aras, eski mng/dhl) Aras ile gider
                          const shipped = Boolean(order.navlungo?.post_number) || /Kargoya|Teslim/.test(String(order.status || ''));
                          const label = key === 'ptt' || (shipped && /ptt/i.test(name))
                            ? 'PTT'
                            : !shipped
                              ? 'ARAS'
                              : /dhl/i.test(name)
                                ? 'DHL'
                                : /aras/i.test(name)
                                  ? 'ARAS'
                                  : /mng/i.test(name)
                                    ? 'MNG'
                                    : '';
                          if (!label) return null;
                          return (
                            <div
                              className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black border ${
                                label === 'DHL'
                                  ? 'bg-red-50 text-red-700 border-red-300'
                                  : label === 'PTT'
                                  ? 'bg-yellow-50 text-yellow-800 border-yellow-300'
                                  : label === 'ARAS'
                                    ? 'bg-blue-50 text-blue-800 border-blue-300'
                                    : 'bg-orange-50 text-orange-800 border-orange-300'
                              }`}
                              title="Müşterinin seçtiği / gönderilen kargo firması"
                            >
                              <Truck className="w-3 h-3" /> {label}
                            </div>
                          );
                        })()}
                      </td>

                      {/* 2. Müşteri & Fatura */}
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900 text-xs leading-snug flex items-center gap-1.5">
                          <span>{order.customer_name}</span>
                          {(() => {
                            const billing = typeof order.billing_address === 'string'
                              ? JSON.parse(order.billing_address)
                              : (order.billing_address || order.shipping_address);
                            return Boolean(billing?.isCorporate || billing?.companyName) ? (
                              <span className="text-[9px] font-black bg-purple-100 text-purple-800 px-1.5 py-0.2 rounded border border-purple-200">
                                Kurumsal
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{order.customer_phone} • {shippingCity}</span>
                        </div>
                        {order.invoice_status === 'created' || order.invoice_number ? (
                          <div className="mt-1">
                            <a
                              href={`/api/admin/orders/${order.id}/invoice-pdf`}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200 transition"
                              title="Park Bulut E-Faturayı Görüntüle / İndir"
                            >
                              <Receipt className="w-2.5 h-2.5" />
                              <span>{order.invoice_number || 'E-Fatura Kesildi'}</span>
                            </a>
                          </div>
                        ) : null}
                      </td>

                      {/* 3. Kalemler */}
                      <td className="p-3.5 max-w-[200px]">
                        <div className="font-bold text-slate-900 text-xs">
                          {itemCountLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate" title={itemSummary}>
                          {itemSummary}
                        </div>
                      </td>

                      {/* 4. Tutar */}
                      <td className="p-3.5 font-extrabold text-slate-900 text-xs tracking-tight">
                        {formatTL(order.grand_total)}
                      </td>

                      {/* 5. Ödeme Yöntemi */}
                      <td className="p-3.5">
                        {(() => {
                          const label = getPaymentMethodLabel(order.payment_method);
                          // Kapıda ödemede onay düğmesi yok: tahsilat teslimatta
                          if (/kap[ıi]da/i.test(label) && !/havale|eft/i.test(label)) {
                            return <div className="text-[11px] font-black text-slate-900 uppercase tracking-wide">{label}</div>;
                          }
                          const needsConfirm = /havale|eft/i.test(label);
                          if (!needsConfirm) return null;
                          const confirmed = order.payment_confirmed === 1 || isPaid;
                          return (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-black text-slate-900 uppercase tracking-wide">{label}</div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {confirmed ? (
                                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-300">
                                    ✓ Onaylandı
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={confirmingId === order.id}
                                    onClick={() => handleConfirmPayment(order)}
                                    className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-60"
                                  >
                                    {confirmingId === order.id ? '…' : '✓ Onayla'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                        {!/havale|eft|kap[ıi]da/i.test(getPaymentMethodLabel(order.payment_method)) && (
                        <>
                        <div className="text-xs font-semibold text-slate-800">
                          {getPaymentMethodLabel(order.payment_method)}
                        </div>
                        <div className="text-[11px] font-bold flex items-center gap-1 mt-0.5">
                          {isPaid ? (
                            <span className="text-emerald-700 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />
                              <span>Ödendi</span>
                            </span>
                          ) : (
                            <span className="text-amber-700 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600 inline-block" />
                              <span>Bekliyor</span>
                            </span>
                          )}
                        </div>
                        </>
                        )}
                      </td>

                      {/* 6. Yazdırma Durumu */}
                      <td className="p-3.5">
                        {isPrinted ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-emerald-300 text-emerald-700 bg-emerald-50/80">
                            <Printer className="w-3.5 h-3.5" />
                            <span>Yazdırıldı</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-slate-200 text-slate-500 bg-slate-50">
                            <span>Bekliyor</span>
                          </span>
                        )}
                      </td>

                      {/* 7. Sipariş Durumu */}
                      <td className="p-3.5">
                        <button
                          onClick={() => setStatusModalOrder(order)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition ${
                            order.status === 'Hazirlaniyor' || order.status === 'Uretimde'
                              ? 'border-purple-300 text-purple-700 bg-purple-50/80 hover:bg-purple-100'
                              : order.status === 'Kargoya_Verildi'
                              ? 'border-blue-300 text-blue-700 bg-blue-50/80 hover:bg-blue-100'
                              : order.status === 'Teslim_Edildi'
                              ? 'border-emerald-300 text-emerald-700 bg-emerald-50/80 hover:bg-emerald-100'
                              : 'border-amber-300 text-amber-800 bg-amber-50/80 hover:bg-amber-100'
                          }`}
                          title="Durumu Değiştirmek İçin Tıklayın"
                        >
                          {order.status === 'Hazirlaniyor' || order.status === 'Uretimde' ? (
                            <>
                              <Scissors className="w-3.5 h-3.5 text-purple-600" />
                              <span>Üretimde</span>
                            </>
                          ) : order.status === 'Kargoya_Verildi' ? (
                            <>
                              <Package className="w-3.5 h-3.5 text-blue-600" />
                              <span>Kargoda</span>
                            </>
                          ) : order.status === 'Teslim_Edildi' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Teslim Edildi</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>Sipariş Alındı</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* 8. Tarih */}
                      <td className="p-3.5 text-slate-500 text-xs whitespace-nowrap font-medium">
                        {formatDate(order.created_at)}
                      </td>

                      {/* 9. İşlemler (3 Buttons: Eye, Print, Trash) */}
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Eye / View Modal */}
                          <button
                            onClick={() => setSelectedOrder(order)}
                            className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition"
                            title="Sipariş Detayı Görüntüle"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Print / Yazdır */}
                          <button
                            onClick={() => handlePrintOrder(order)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                            title="Yazdır / Sipariş Çıktısı"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {/* Trash / Sil */}
                          <button
                            onClick={() => handleDeleteOrder(order)}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition"
                            title="Siparişi Sil"
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* SAYFALAMA */}
        {total > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-semibold">
              {((page - 1) * PAGE_SIZE + 1).toLocaleString('tr-TR')}–{Math.min(page * PAGE_SIZE, total).toLocaleString('tr-TR')} /{' '}
              {total.toLocaleString('tr-TR')} sipariş {loading && <span className="text-blue-800">· yükleniyor...</span>}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(1)}
                disabled={page <= 1 || loading}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold disabled:opacity-40"
              >
                « İlk
              </button>
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold disabled:opacity-40"
              >
                ‹ Önceki
              </button>
              {Array.from({ length: 5 }, (_, i) => page - 2 + i)
                .filter((n) => n >= 1 && n <= totalPages)
                .map((n) => (
                  <button
                    key={n}
                    onClick={() => setPage(n)}
                    disabled={loading}
                    className={`min-w-[34px] px-2 py-1.5 rounded-lg border font-bold ${
                      n === page ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold disabled:opacity-40"
              >
                Sonraki ›
              </button>
              <button
                onClick={() => setPage(totalPages)}
                disabled={page >= totalPages || loading}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold disabled:opacity-40"
              >
                Son »
              </button>
            </div>
          </div>
        )}
      </div>

      {/* QUICK STATUS CHANGE MODAL */}
      {/* TOPLU KARGOYA VER MODALI */}
      {bulkShipOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-sky-600" /> Toplu Kargoya Ver ({selectedIds.length} sipariş)
              </h3>
              {!bulkShipRunning && (
                <button onClick={() => setBulkShipOpen(false)} className="p-1 rounded hover:bg-slate-100">
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {bulkShipResults.length === 0 && !bulkShipRunning && (
              <>
                <p className="text-xs text-slate-600">
                  Seçilen siparişler için Navlungo üzerinden kargo kaydı açılır (1 desi) ve siparişler <b>Kargoya Verildi</b> yapılır. Müşteriye kargo e-postası gider.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['customer', 'Müşterinin Seçtiği'],
                    ['aras', 'Hepsi Aras Kargo'],
                    ['ptt', 'Hepsi PTT Kargo'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => setBulkCarrier(k)}
                      className={`px-2 py-3 rounded-xl border text-xs font-bold ${bulkCarrier === k ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-500 max-h-32 overflow-y-auto border border-slate-100 rounded-lg p-2 space-y-0.5">
                  {orders
                    .filter((o) => selectedIds.includes(o.id))
                    .map((o) => {
                      const ck = String(o.shipping_carrier_key || '').toLowerCase();
                      const k = bulkCarrier === 'customer'
                        ? ck === 'ptt'
                          ? 'PTT'
                          : 'ARAS'
                        : bulkCarrier.toUpperCase();
                      return (
                        <div key={o.id} className="flex justify-between">
                          <span>#{o.order_number} · {o.customer_name}</span>
                          <span className="font-bold">{k}</span>
                        </div>
                      );
                    })}
                </div>
                <button
                  onClick={runBulkShip}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold"
                >
                  Kargo Kayıtlarını Oluştur
                </button>
              </>
            )}

            {(bulkShipRunning || bulkShipResults.length > 0) && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  {bulkShipRunning
                    ? `İşleniyor… ${bulkShipResults.length} / ${selectedIds.length}`
                    : `Bitti: ${bulkShipResults.filter((r) => r.ok).length} başarılı, ${bulkShipResults.filter((r) => !r.ok).length} hatalı`}
                </div>
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {bulkShipResults.map((r) => (
                    <div
                      key={r.id}
                      className={`text-[11px] px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${r.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}
                    >
                      <span className="font-bold">#{r.number}</span>
                      <span className="flex-1 truncate">{r.text}</span>
                      {r.ok && r.barcode && (
                        <a href={r.barcode} target="_blank" rel="noopener noreferrer" className="font-bold underline">
                          Barkod
                        </a>
                      )}
                    </div>
                  ))}
                </div>
                {!bulkShipRunning && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => printLabels(bulkShipResults.filter((r) => r.ok).map((r) => r.id))}
                      disabled={labelsBusy || !bulkShipResults.some((r) => r.ok)}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <Printer className="w-4 h-4" /> {labelsBusy ? 'Etiketler hazırlanıyor…' : 'Kargo Etiketlerini Yazdır'}
                    </button>
                    <button
                      onClick={() => printOrders(bulkShipResults.filter((r) => r.ok).map((r) => r.id))}
                      disabled={!bulkShipResults.some((r) => r.ok)}
                      className="flex-1 py-2 rounded-xl bg-blue-900 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <Printer className="w-4 h-4" /> Kargolananların İş Kağıdını Yazdır
                    </button>
                    <button onClick={() => setBulkShipOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">
                      Kapat
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {statusModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Sipariş Durumunu Değiştir</h3>
                <span className="text-xs text-blue-900 font-mono">#{statusModalOrder.order_number}</span>
              </div>
              <button
                onClick={() => setStatusModalOrder(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="space-y-2 text-xs font-semibold">
              <button
                onClick={() => handleUpdateStatus(statusModalOrder.id, 'Siparis_Alindi')}
                className="w-full p-2.5 text-left rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 flex items-center gap-2"
              >
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Sipariş Alındı (Ödeme Onaylandı)</span>
              </button>

              <button
                onClick={() => handleUpdateStatus(statusModalOrder.id, 'Hazirlaniyor')}
                className="w-full p-2.5 text-left rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-900 flex items-center gap-2"
              >
                <Scissors className="w-4 h-4 text-purple-600" />
                <span>Üretimde / Kesimde (Masaya Alındı)</span>
              </button>

              <button
                onClick={() => handleUpdateStatus(statusModalOrder.id, 'Kargoya_Verildi')}
                className="w-full p-2.5 text-left rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 flex items-center gap-2"
              >
                <Package className="w-4 h-4 text-blue-600" />
                <span>Kargoya Verildi</span>
              </button>

              <button
                onClick={() => handleUpdateStatus(statusModalOrder.id, 'Teslim_Edildi')}
                className="w-full p-2.5 text-left rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Teslim Edildi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK VIEW ORDER MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <span className="text-[10px] font-bold uppercase text-blue-900 bg-blue-50 px-2 py-0.5 rounded">
                  Sipariş Detayı
                </span>
                <h3 className="font-black text-lg text-slate-900 mt-0.5">
                  #{selectedOrder.order_number}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePrintOrder(selectedOrder)}
                  className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Yazdır</span>
                </button>

                <button
                  onClick={() => handleDeleteOrder(selectedOrder)}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                  title="Siparişi Kalıcı Olarak Sil"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Sil</span>
                </button>

                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Customer, Shipping & Billing Details */}
            {(() => {
              const billing = typeof selectedOrder.billing_address === 'string'
                ? JSON.parse(selectedOrder.billing_address)
                : (selectedOrder.billing_address || selectedOrder.shipping_address);
              const isCorp = Boolean(billing?.isCorporate || billing?.companyName);
              const hasInvoice = selectedOrder.invoice_status === 'created' || Boolean(selectedOrder.invoice_number);

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Müşteri</div>
                    <div className="font-bold text-slate-900 text-sm mt-0.5">{selectedOrder.customer_name}</div>
                    <div className="text-slate-600">{selectedOrder.customer_phone}</div>
                    <div className="text-slate-600 truncate">{selectedOrder.customer_email}</div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Teslimat Adresi</div>
                    <div className="text-slate-800 mt-0.5 leading-relaxed">
                      {typeof selectedOrder.shipping_address === 'string'
                        ? selectedOrder.shipping_address
                        : `${selectedOrder.shipping_address?.addressLine}, ${selectedOrder.shipping_address?.district} / ${selectedOrder.shipping_address?.city}`}
                    </div>
                  </div>

                  {/* Fatura & Park Bulut Section */}
                  <div className="bg-white p-3 rounded-xl border border-blue-200/80 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                        <span className="text-[10px] font-black text-blue-900 uppercase">Fatura Bilgisi</span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                            isCorp ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {isCorp ? 'Kurumsal' : 'Bireysel'}
                        </span>
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {isCorp && (
                          <div className="font-bold text-slate-900 text-[11px] truncate">
                            {billing?.companyName}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-600">
                          VKN/TCKN: <strong>{billing?.taxNumber || (isCorp ? 'Belirtilmedi' : '11111111111')}</strong>
                        </div>
                        {billing?.taxOffice && (
                          <div className="text-[10px] text-slate-500">V.D.: {billing.taxOffice}</div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2">
                      {hasInvoice ? (
                        <a
                          href={`/api/admin/orders/${selectedOrder.id}/invoice-pdf`}
                          target="_blank"
                          className="w-full py-1.5 text-center bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Faturayı Gör ({selectedOrder.invoice_number})</span>
                        </a>
                      ) : (
                        <button
                          onClick={() => handleCreateInvoiceForOrder(selectedOrder.id)}
                          disabled={modalInvoiceLoading}
                          className="w-full py-1.5 text-center bg-blue-900 hover:bg-blue-800 disabled:bg-slate-400 text-white rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition"
                        >
                          <Send className="w-3 h-3" />
                          <span>{modalInvoiceLoading ? 'Fatura Kesiliyor...' : 'Park Bulut E-Fatura Kes'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Items */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                Kesilecek Kumaşlar
              </h4>
              <div className="divide-y divide-slate-100">
                {items
                  .filter((it) => it.order_id === selectedOrder.id)
                  .map((it) => (
                    <div key={it.id} className="py-2.5 flex items-center gap-3">
                      <img
                        src={it.product_image}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }}
                        alt={it.product_name}
                        className="w-12 h-12 rounded-lg object-cover border"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 text-xs">{it.product_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {it.variant_title && `${it.variant_title} • `}
                          <strong>{it.meter_quantity} Metre</strong>
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 text-xs">
                        {formatTL(it.total_price)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Total */}
            <div className="pt-3 border-t flex justify-between items-center text-sm font-black text-slate-900">
              <span>Toplam Sipariş Tutarı:</span>
              <span className="text-blue-900 text-base">{formatTL(selectedOrder.grand_total)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
