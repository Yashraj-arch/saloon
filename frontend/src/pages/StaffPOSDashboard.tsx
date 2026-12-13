import React, { useState, useEffect, useRef } from 'react';
import {
  Scissors,
  UserPlus,
  Search,
  Trash2,
  Receipt,
  Plus,
  AlertTriangle,
  ShoppingBag,
  Printer,
  Image as ImageIcon,
  FileText,
  X,
  Share2,
  Send,
  Clock
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type { Customer, Service, Bill, SelectedOption, AttendanceRecord, NavSection, PreBooking, AppNotification } from '../types';
import { api } from '../services/api';
import { PreBookingsSection } from '../components/bookings/PreBookingsSection';
import { NotificationsSection } from '../components/notifications/NotificationsSection';

interface StaffPOSDashboardProps {
  activeSection: NavSection;
  onSelectSection: (sec: NavSection) => void;
  onOpenNotificationTarget?: (notif: AppNotification) => void;
  inspectNotificationId?: number | null;
  onClearInspectNotification?: () => void;
  focusBookingId?: number | null;
  onClearFocusBooking?: () => void;
  onRefreshShellBadges?: () => void;
}

export const StaffPOSDashboard: React.FC<StaffPOSDashboardProps> = ({
  activeSection,
  onSelectSection,
  onOpenNotificationTarget,
  inspectNotificationId,
  onClearInspectNotification,
  focusBookingId,
  onClearFocusBooking,
  onRefreshShellBadges
}) => {
  const activeTab: 'pos' | 'customers' | 'history' =
    activeSection === 'customers' || activeSection === 'history' ? activeSection : 'pos';
  const [linkedBookingId, setLinkedBookingId] = useState<number | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [recentBills, setRecentBills] = useState<Bill[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<Customer | null>(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);

  // New Customer Form
  const [newCust, setNewCust] = useState({
    full_name: '',
    phone: '',
    email: '',
    gender: 'Female',
    notes: ''
  });

  // POS Billing Cart State
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [cartItems, setCartItems] = useState<{
    service: Service;
    selectedOptions: SelectedOption[];
  }[]>([]);
  const [submittingBill, setSubmittingBill] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  // QR Code & WhatsApp Modal State (Phase 2)
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [whatsAppPhone, setWhatsAppPhone] = useState('');
  const [whatsAppMessage, setWhatsAppMessage] = useState('');

  // Attendance State (Phase 2)
  const [attendanceRecord, setAttendanceRecord] = useState<AttendanceRecord | null>(null);

  const loadAttendance = async () => {
    try {
      const records = await api.attendance.today();
      if (records.length > 0) {
        setAttendanceRecord(records[0]);
      } else {
        setAttendanceRecord(null);
      }
    } catch (err) {
      console.error('Failed to load attendance:', err);
    }
  };

  const handleClockIn = async () => {
    try {
      const rec = await api.attendance.clockIn();
      setAttendanceRecord(rec);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error clocking in';
      alert(msg);
    }
  };

  const handleClockOut = async () => {
    try {
      const rec = await api.attendance.clockOut(attendanceRecord?.id);
      setAttendanceRecord(rec);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error clocking out';
      alert(msg);
    }
  };

  const handleToggleBreak = async () => {
    if (!attendanceRecord) return;
    const nextStatus = attendanceRecord.status === 'ON_FLOOR' ? 'ON_BREAK' : 'ON_FLOOR';
    try {
      const rec = await api.attendance.updateStatus(attendanceRecord.id, nextStatus);
      setAttendanceRecord(rec);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error updating status';
      alert(msg);
    }
  };

  useEffect(() => {
    loadAttendance();
  }, []);

  useEffect(() => {
    if (receiptBill) {
      const verifyUrl = `${window.location.origin}/verify?invoice=${receiptBill.invoice_number}`;
      QRCode.toDataURL(verifyUrl, { width: 140, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
        .then(setQrCodeDataUrl)
        .catch(console.error);

      const servicesList = receiptBill.items.map(i => `• ${i.service_name} (₹${Number(i.final_price).toFixed(2)})`).join('\n');
      const msg = `✨ LUX SALON & SPA ✨\nDear ${receiptBill.customer_name || 'Valued Client'},\nThank you for choosing Lux!\n\n🧾 Invoice No: ${receiptBill.invoice_number}\n✂️ Services Rendered:\n${servicesList}\n💵 Total Paid: ₹${Number(receiptBill.total_amount).toLocaleString()}\n💳 Tender: ${receiptBill.payment_method}\n📅 Date: ${new Date(receiptBill.billed_at).toLocaleString()}\n\n🔗 Official Digital Verification:\n${verifyUrl}\n\nWe look forward to welcoming you back!`;
      setWhatsAppMessage(msg);

      const cust = customers.find(c => c.id === receiptBill.customer_id);
      setWhatsAppPhone(cust?.phone || '');
    } else {
      setQrCodeDataUrl('');
    }
  }, [receiptBill, customers]);

  const handleSendWhatsApp = () => {
    const clean = whatsAppPhone.replace(/[^0-9]/g, '');
    if (!clean || clean.length < 10) {
      alert('Please select or enter a valid 10-digit phone number.');
      return;
    }
    const formatted = clean.startsWith('91') && clean.length === 12 ? clean : clean.length === 10 ? `91${clean}` : clean;
    window.open(`https://wa.me/${formatted}?text=${encodeURIComponent(whatsAppMessage)}`, '_blank');
  };

  const handlePrint = () => {
    if (!receiptRef.current) return;
    const printWindow = window.open('', '_blank', 'width=450,height=650');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Lux Invoice - ${receiptBill?.invoice_number || ''}</title>
            <style>
              body {
                font-family: 'Courier New', Courier, monospace, sans-serif;
                padding: 24px;
                color: #0f172a;
                background: #ffffff;
                margin: 0;
              }
              .receipt-container {
                max-width: 320px;
                margin: 0 auto;
              }
              @media print {
                body { padding: 0; }
              }
            </style>
          </head>
          <body>
            <div class="receipt-container">
              ${receiptRef.current.innerHTML}
            </div>
            <script>
              window.onload = function() {
                window.focus();
                window.print();
                setTimeout(function() { window.close(); }, 500);
              };
            </script>
          </body>
        </html>
      `);
      printWindow.document.close();
    } else {
      window.print();
    }
  };

  const handleDownloadPDF = async () => {
    if (!receiptRef.current || !receiptBill) return;
    try {
      setIsExporting(true);
      const canvas = await html2canvas(receiptRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });
      const imgData = canvas.toDataURL('image/png');
      const imgWidth = 80;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [imgWidth, Math.max(120, imgHeight + 10)]
      });
      pdf.addImage(imgData, 'PNG', 0, 5, imgWidth, imgHeight);
      pdf.save(`Lux-Invoice-${receiptBill.invoice_number}.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadImage = async () => {
    if (!receiptRef.current || !receiptBill) return;
    try {
      setIsExporting(true);
      const canvas = await html2canvas(receiptRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });
      const link = document.createElement('a');
      link.download = `Lux-Invoice-${receiptBill.invoice_number}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Image export error:', err);
      alert('Failed to generate image. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const loadData = async () => {
    try {
      const [custs, srvs, bills] = await Promise.all([
        api.customers.list(searchQuery),
        api.services.list(),
        api.billing.list(20)
      ]);
      setCustomers(custs);
      setServices(srvs);
      setRecentBills(bills);
      if (custs.length > 0 && !selectedCustomerId) {
        setSelectedCustomerId(custs[0].id);
      }
    } catch (err) {
      console.error('Failed to load staff portal data:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [searchQuery]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.customers.create(newCust);
      setShowAddCustomerModal(false);
      setNewCust({ full_name: '', phone: '', email: '', gender: 'Female', notes: '' });
      setSelectedCustomerId(created.id);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error creating customer');
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!deleteCustomerTarget) return;
    if (!deletionReason || deletionReason.trim().length < 5) {
      alert('A valid deletion reason (min 5 characters) is mandatory.');
      return;
    }

    try {
      await api.customers.softDelete(deleteCustomerTarget.id, deletionReason.trim());
      setDeleteCustomerTarget(null);
      setDeletionReason('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error soft-deleting customer');
    }
  };

  const handleAddToCart = (srv: Service) => {
    // Pick default options if any
    const defaultOpts: SelectedOption[] = srv.options
      .filter((o) => o.is_default)
      .map((o) => ({
        group_name: o.group_name,
        option_name: o.option_name,
        extra_price: Number(o.extra_price)
      }));

    setCartItems([...cartItems, { service: srv, selectedOptions: defaultOpts }]);
  };

  const handleToggleOption = (cartIndex: number, opt: any) => {
    const updated = [...cartItems];
    const currentSelected = updated[cartIndex].selectedOptions;
    const existsIndex = currentSelected.findIndex(
      (o) => o.group_name === opt.group_name && o.option_name === opt.option_name
    );

    if (existsIndex >= 0) {
      currentSelected.splice(existsIndex, 1);
    } else {
      currentSelected.push({
        group_name: opt.group_name,
        option_name: opt.option_name,
        extra_price: Number(opt.extra_price)
      });
    }

    setCartItems(updated);
  };

  const handleRemoveFromCart = (cartIndex: number) => {
    const updated = [...cartItems];
    updated.splice(cartIndex, 1);
    setCartItems(updated);
  };

  const subtotal = cartItems.reduce((acc, item) => {
    const base = Number(item.service.base_price);
    const extras = item.selectedOptions.reduce((oAcc, o) => oAcc + o.extra_price, 0);
    return acc + base + extras;
  }, 0);

  const total = Math.max(0, subtotal - discountAmount);

  const handleCheckoutBill = async () => {
    if (!selectedCustomerId) {
      alert('Please select a customer for this bill.');
      return;
    }
    if (cartItems.length === 0) {
      alert('Please add at least one service to checkout.');
      return;
    }

    try {
      setSubmittingBill(true);
      const payload = {
        customer_id: selectedCustomerId,
        staff_id: null,
        items: cartItems.map((item) => ({
          service_id: item.service.id,
          selected_options: item.selectedOptions
        })),
        discount_amount: discountAmount,
        payment_method: paymentMethod,
        ...(linkedBookingId ? { booking_id: linkedBookingId } : {})
      };

      const bill = await api.billing.create(payload);
      setReceiptBill(bill);
      setCartItems([]);
      setDiscountAmount(0);
      setLinkedBookingId(null);
      loadData();
      onRefreshShellBadges?.();
    } catch (err: any) {
      alert(err.message || 'Error processing billing');
    } finally {
      setSubmittingBill(false);
    }
  };

  const selectedCustObj = customers.find((c) => c.id === selectedCustomerId);

  const handleConvertBookingToPOS = (bk: PreBooking) => {
    if (bk.customer_id) {
      setSelectedCustomerId(bk.customer_id);
    }
    const matchedSrv = services.find((s) => s.id === bk.service_id);
    if (matchedSrv) {
      handleAddToCart(matchedSrv);
    }
    if (Number(bk.advance_paid) > 0) {
      setDiscountAmount(Number(bk.advance_paid));
    }
    setLinkedBookingId(bk.id);
    onSelectSection('pos');
  };

  if (activeSection === 'bookings') {
    return (
      <PreBookingsSection
        role="STAFF"
        focusBookingId={focusBookingId}
        onClearFocusBooking={onClearFocusBooking}
        onRefreshShellBadges={onRefreshShellBadges}
        onConvertToPOS={handleConvertBookingToPOS}
      />
    );
  }

  if (activeSection === 'notifications') {
    return (
      <NotificationsSection
        role="STAFF"
        onNavigateSection={onSelectSection}
        onOpenNotificationTarget={onOpenNotificationTarget}
        initialNotificationId={inspectNotificationId}
        onClearInitialNotification={onClearInspectNotification}
        onRefreshShellBadges={onRefreshShellBadges}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <Scissors className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--text-main)] font-['Outfit']">
              Front Desk & POS
            </h1>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Register clients, select services + modifiers, manage advance pre-bookings, and generate invoices.
          </p>

          {/* Stylist Attendance Shift Widget (Phase 2) */}
          <div className="mt-3 inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-2xl bg-sky-500/5 dark:bg-white/[0.03] border border-[var(--bento-card-border)] text-xs">
            <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span className="text-[var(--text-muted)] font-medium">Floor Shift:</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                attendanceRecord?.status === 'ON_FLOOR'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : attendanceRecord?.status === 'ON_BREAK'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  : 'bg-slate-200 dark:bg-white/10 text-[var(--text-muted)]'
              }`}
            >
              {attendanceRecord ? attendanceRecord.status.replace('_', ' ') : 'OFF DUTY'}
            </span>

            <div className="flex flex-wrap items-center gap-1.5 sm:ml-2">
              {!attendanceRecord || attendanceRecord.status === 'OFF_DUTY' ? (
                <button
                  type="button"
                  onClick={handleClockIn}
                  className="px-2.5 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shadow-sm transition cursor-pointer"
                >
                  Clock In to Floor
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleBreak}
                    className="px-2 py-0.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-[10px] border border-amber-500/20 transition cursor-pointer"
                  >
                    {attendanceRecord.status === 'ON_FLOOR' ? 'Take Break' : 'Resume Floor'}
                  </button>
                  <button
                    type="button"
                    onClick={handleClockOut}
                    className="px-2 py-0.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold text-[10px] border border-rose-500/20 transition cursor-pointer"
                  >
                    Clock Out
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectSection('bookings')}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            Advance Bookings
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('customers')}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-[var(--text-main)] border border-[var(--bento-card-border)] text-xs font-bold transition cursor-pointer"
          >
            Clients ({customers.length})
          </button>
        </div>
      </div>

      {activeTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Service Selection & Modifiers */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bento-card p-4 sm:p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--bento-card-border)]">
                <h3 className="text-sm font-bold text-[var(--text-main)] font-['Outfit'] flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  Select Services & Add-on Modifiers
                </h3>
                <span className="text-xs text-[var(--text-muted)]">{services.length} services available</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 hover:border-sky-500/40 transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                          {srv.category}
                        </span>
                        <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          ₹{Number(srv.base_price)}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-[var(--text-main)] mt-1.5">{srv.name}</h4>
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">{srv.description}</p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-[var(--bento-card-border)] flex items-center justify-between">
                      <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium">
                        {srv.options.length} modifier options
                      </span>
                      <button
                        onClick={() => handleAddToCart(srv)}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1 transition shadow-sm"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Cart & Checkout Drawer */}
          <div className="bento-card p-4 sm:p-5 flex flex-col justify-between h-full">
            <div>
              {/* Customer Selector */}
              <div className="pb-3 border-b border-[var(--bento-card-border)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[var(--text-main)]">Select Customer *</label>
                  <button
                    onClick={() => setShowAddCustomerModal(true)}
                    className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-bold flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" />
                    New Client
                  </button>
                </div>

                <select
                  value={selectedCustomerId || ''}
                  onChange={(e) => setSelectedCustomerId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500 cursor-pointer"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.phone})
                    </option>
                  ))}
                </select>

                {selectedCustObj && (
                  <div className="mt-2 p-2 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-500/20 text-[11px] text-sky-900 dark:text-sky-200">
                    <span className="font-semibold">{selectedCustObj.full_name}</span>
                    {selectedCustObj.notes && (
                      <span className="block text-[10px] text-[var(--text-muted)] italic">
                        Note: {selectedCustObj.notes}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Items in Cart */}
              <div className="mt-4">
                {linkedBookingId && (
                  <div className="mb-2.5 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">
                    <span>Fulfilling Advance Pre-Booking #{linkedBookingId}</span>
                    <button
                      type="button"
                      onClick={() => setLinkedBookingId(null)}
                      className="text-xs px-1.5 py-0.5 rounded hover:bg-emerald-500/20 cursor-pointer"
                    >
                      Unlink
                    </button>
                  </div>
                )}
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Order Items ({cartItems.length})
                </h4>

                {cartItems.length === 0 ? (
                  <div className="py-8 text-center text-[var(--text-muted)] text-xs">
                    Cart is empty. Click "+ Add" on any service.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                    {cartItems.map((item, idx) => {
                      const itemBase = Number(item.service.base_price);
                      const itemExtras = item.selectedOptions.reduce((acc, o) => acc + o.extra_price, 0);
                      const itemLineTotal = itemBase + itemExtras;

                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[var(--text-main)]">{item.service.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-[var(--text-main)]">₹{itemLineTotal}</span>
                              <button
                                onClick={() => handleRemoveFromCart(idx)}
                                className="text-rose-500 hover:text-rose-600 p-0.5 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Configurable Modifiers (Shampoos, Lengths, Add-ons) */}
                          {item.service.options.length > 0 && (
                            <div className="pt-2 border-t border-[var(--bento-card-border)] space-y-1">
                              <span className="text-[10px] text-[var(--text-muted)] font-semibold block">
                                Choose Modifiers / Options:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {item.service.options.map((opt) => {
                                  const isSelected = item.selectedOptions.some(
                                    (o) => o.group_name === opt.group_name && o.option_name === opt.option_name
                                  );

                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleToggleOption(idx, opt)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition ${
                                        isSelected
                                          ? 'bg-sky-600 text-white font-bold shadow-sm'
                                          : 'bg-slate-200 dark:bg-white/5 text-[var(--text-muted)] hover:bg-slate-300 dark:hover:bg-white/10'
                                      }`}
                                    >
                                      {opt.option_name} (+₹{opt.extra_price})
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Checkout Controls */}
            <div className="mt-4 pt-4 border-t border-[var(--bento-card-border)] space-y-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Subtotal:</span>
                <span className="font-semibold text-[var(--text-main)]">₹{subtotal}</span>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Discount (₹):</span>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Number(e.target.value))}
                  className="w-20 px-2 py-1 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-xs text-right text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-between text-sm font-extrabold text-[var(--text-main)] pt-2 border-t border-[var(--bento-card-border)]">
                <span>Total Due:</span>
                <span className="text-xl text-emerald-600 dark:text-emerald-400 font-black">₹{total}</span>
              </div>

              {/* Payment Methods */}
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-1 text-[11px] font-bold">
                  {['UPI', 'CASH', 'CARD', 'SPLIT'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`py-1.5 rounded-xl transition ${
                        paymentMethod === m
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleCheckoutBill}
                disabled={submittingBill || cartItems.length === 0}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 transition disabled:opacity-40"
              >
                {submittingBill ? 'Processing Invoice...' : `Complete Checkout • ₹${total}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer CRM Tab */}
      {activeTab === 'customers' && (
        <div className="bento-card p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--bento-card-border)]">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
                Customer Directory & Client Profiles
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Manage client profiles, contact numbers, and preferences.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name or phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none w-full sm:w-64 focus:border-sky-500"
                />
              </div>

              <button
                onClick={() => setShowAddCustomerModal(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/25 transition"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Customer
              </button>
            </div>
          </div>

          <div className="overflow-x-auto mt-4">
            <table className="w-full min-w-[640px] text-left text-xs text-[var(--text-main)]">
              <thead className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--bento-card-border)] bg-slate-50 dark:bg-white/[0.01]">
                <tr>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Contact Phone</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Gender</th>
                  <th className="py-3 px-4">Special Notes</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bento-card-border)]">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition">
                    <td className="py-3.5 px-4 font-bold text-[var(--text-main)]">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs font-bold border border-sky-500/20 flex-shrink-0">
                          {c.full_name.charAt(0)}
                        </div>
                        <span>{c.full_name}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[var(--text-muted)]">{c.phone}</td>
                    <td className="py-3.5 px-4 text-[var(--text-muted)]">{c.email || '—'}</td>
                    <td className="py-3.5 px-4 text-[var(--text-muted)]">{c.gender || '—'}</td>
                    <td className="py-3.5 px-4 text-[var(--text-muted)] max-w-xs truncate">
                      {c.notes || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => {
                          setDeleteCustomerTarget(c);
                          setDeletionReason('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold transition"
                      >
                        Soft Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Invoices Tab */}
      {activeTab === 'history' && (
        <div className="bento-card p-4 sm:p-6">
          <h2 className="text-lg font-bold text-[var(--text-main)] font-['Outfit'] pb-3 border-b border-[var(--bento-card-border)]">
            Recent Invoices Stream
          </h2>

          <div className="space-y-3 mt-4">
            {recentBills.map((b) => (
              <div
                key={b.id}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-500/30 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span className="text-xs font-bold text-[var(--text-main)]">{b.invoice_number}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold">
                      {b.status}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1">
                    Client: <strong className="text-[var(--text-main)]">{b.customer_name}</strong> • Method: {b.payment_method}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-extrabold text-[var(--text-main)]">
                    ₹{Number(b.total_amount).toLocaleString()}
                  </span>
                  <button
                    onClick={() => setReceiptBill(b)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
                    title="View Receipt"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mandatory Soft-Delete Customer Modal */}
      {deleteCustomerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0c121e] border border-rose-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 text-rose-500 mb-2">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
                Soft-Delete Customer Record
              </h3>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              You are deleting client <strong className="text-[var(--text-main)]">{deleteCustomerTarget.full_name}</strong>.
              In accordance with CRM audit rules, <strong>this client will not be permanently deleted</strong>; they will be archived in the Owner Audit Vault.
            </p>

            <div className="mt-4">
              <label className="text-xs font-bold text-rose-600 dark:text-rose-400 block mb-1">
                Mandatory Deletion Reason * (min 5 characters)
              </label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Client requested account removal / Duplicate contact number..."
                value={deletionReason}
                onChange={(e) => setDeletionReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/15 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-rose-500"
              />
              <span className="text-[10px] text-[var(--text-muted)] mt-1 block">
                {deletionReason.trim().length < 5
                  ? `Need ${5 - deletionReason.trim().length} more characters to enable deletion.`
                  : '✓ Reason provided meets audit compliance.'}
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--bento-card-border)] mt-4">
              <button
                type="button"
                onClick={() => setDeleteCustomerTarget(null)}
                className="px-4 py-2 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSoftDelete}
                disabled={deletionReason.trim().length < 5}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md shadow-rose-600/25 transition disabled:opacity-40"
              >
                Confirm Soft Deletion
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0c121e] border border-slate-200 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
              Register New Customer
            </h3>

            <form onSubmit={handleCreateCustomer} className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Natasha Romanoff"
                  value={newCust.full_name}
                  onChange={(e) => setNewCust({ ...newCust, full_name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Phone *</label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98000 00000"
                    value={newCust.phone}
                    onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Gender</label>
                  <select
                    value={newCust.gender}
                    onChange={(e) => setNewCust({ ...newCust, gender: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Email</label>
                <input
                  type="email"
                  placeholder="natasha@example.com"
                  value={newCust.email}
                  onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Preferences / Stylist Notes</label>
                <textarea
                  rows={2}
                  placeholder="Scalp sensitivity, favorite hair serum, etc."
                  value={newCust.notes}
                  onChange={(e) => setNewCust({ ...newCust, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--bento-card-border)]">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-4 py-2 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/25 transition"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Receipt Modal */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 animate-fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-white/10 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Official Invoice
              </span>
              <button
                onClick={() => setReceiptBill(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable & Exportable Voucher Slip Container */}
            <div
              ref={receiptRef}
              className="p-5 bg-white text-slate-900 rounded-2xl border border-dashed border-slate-300 font-mono text-xs shadow-inner"
            >
              <div className="text-center pb-4 border-b border-dashed border-slate-300">
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block"></span>
                  <h3 className="text-2xl font-black tracking-widest font-sans text-slate-900">
                    LUX
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 font-sans tracking-wide">Client Invoice Receipt</p>
                <p className="text-[10px] text-slate-400 mt-1 font-mono">{receiptBill.invoice_number}</p>
              </div>

              <div className="py-3 border-b border-dashed border-slate-300 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Client:</span>
                  <span className="font-bold text-slate-900">{receiptBill.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Method:</span>
                  <span className="font-semibold text-slate-800">{receiptBill.payment_method}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date:</span>
                  <span className="text-slate-700">{new Date(receiptBill.billed_at).toLocaleString()}</span>
                </div>
              </div>

              {/* Line items */}
              <div className="py-3 border-b border-dashed border-slate-300 space-y-2">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Services Rendered</div>
                {receiptBill.items.map((item) => (
                  <div key={item.id} className="flex justify-between items-start">
                    <span className="text-slate-800 pr-2">{item.service_name}</span>
                    <span className="font-bold text-slate-900 whitespace-nowrap">₹{Number(item.final_price).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 space-y-1">
                <div className="flex justify-between font-bold text-sm">
                  <span className="text-slate-900">TOTAL PAID:</span>
                  <span className="text-emerald-700 font-black">₹{Number(receiptBill.total_amount).toLocaleString()}</span>
                </div>
              </div>

              {/* Dynamic QR Code for Digital Invoice Verification (Phase 2) */}
              {qrCodeDataUrl && (
                <div className="pt-3 pb-1 text-center border-t border-dashed border-slate-300">
                  <img src={qrCodeDataUrl} alt="Verify QR" className="w-20 h-20 mx-auto" />
                  <p className="text-[9px] text-slate-500 mt-1 font-sans">Scan to verify digital invoice</p>
                </div>
              )}

              <div className="text-center pt-3 text-[10px] text-slate-400 font-sans">
                Thank you for choosing Lux!
              </div>
            </div>

            {/* Action Buttons: WhatsApp Share, Print, PDF Download, Image Download */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 space-y-2 font-sans">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/25 transition cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share via WhatsApp
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  disabled={isExporting}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/25 transition disabled:opacity-50 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {isExporting ? 'Exporting...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  disabled={isExporting}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs shadow-md shadow-violet-600/25 transition disabled:opacity-50 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  {isExporting ? 'Exporting...' : 'Download Image'}
                </button>
              </div>

              <button
                type="button"
                onClick={handlePrint}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 dark:text-slate-900 text-white font-bold text-xs shadow-sm transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>

              <button
                type="button"
                onClick={() => setReceiptBill(null)}
                className="w-full py-2 text-center text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Custom Share Modal (Phase 2 - Zero External APIs) */}
      {showWhatsAppModal && receiptBill && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 animate-fade-in font-sans">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-white/10 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-main)] font-['Outfit']">Share Invoice via WhatsApp</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">Zero API Keys • Universal Browser Protocol</p>
                </div>
              </div>
              <button
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Recipient Quick Chips */}
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1.5">
                Select Recipient or Enter Phone Number
              </label>
              <div className="flex flex-wrap gap-1.5">
                {receiptBill.customer_name && (
                  <button
                    type="button"
                    onClick={() => {
                      const cust = customers.find((c) => c.id === receiptBill.customer_id);
                      if (cust?.phone) setWhatsAppPhone(cust.phone);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 text-[11px] font-semibold hover:bg-sky-500/20 transition cursor-pointer"
                  >
                    👤 Client ({receiptBill.customer_name})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWhatsAppPhone('+919763038822')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold hover:bg-amber-500/20 transition cursor-pointer"
                >
                  👑 Dad (Primary: 97630 38822)
                </button>
                <button
                  type="button"
                  onClick={() => setWhatsAppPhone('+917796611974')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold hover:bg-amber-500/20 transition cursor-pointer"
                >
                  👑 Dad (2nd: 77966 11974)
                </button>
              </div>

              <input
                type="text"
                placeholder="+91 98765 43210"
                value={whatsAppPhone}
                onChange={(e) => setWhatsAppPhone(e.target.value)}
                className="w-full mt-2 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-emerald-500 font-mono"
              />
            </div>

            {/* Editable Message Template */}
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">
                Invoice Message Text (Editable)
              </label>
              <textarea
                rows={7}
                value={whatsAppMessage}
                onChange={(e) => setWhatsAppMessage(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-[var(--text-main)] font-mono outline-none focus:border-emerald-500 leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/25 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Open in WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
