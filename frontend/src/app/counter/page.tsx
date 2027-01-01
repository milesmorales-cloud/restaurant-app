"use client";

import {
  useEffect,
  useState,
  useId,
  useSyncExternalStore,
  useCallback,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  getStaffAuth,
  logoutStaff,
  fetchCounterOrders,
  confirmCounterOrder,
  updateCounterOrderStatus,
  voidCounterOrder,
  fetchCounterReservations,
  approveReservation,
  declineReservation,
  fetchCounterMenu,
  toggleCounterItemAvailability,
  fetchCounterFeedback,
  acknowledgeFeedback,
  formatPrice,
  formatEatTime,
} from "@/lib/api";
import { CounterOrder, CounterReservation, CounterMenuItemOut, CounterFeedbackOut } from "@/types/api";
import { RefreshCw, Check, X } from "lucide-react";

type Tab = "orders" | "reservations" | "stock" | "feedback";
type KitchenFilter = "all" | "confirmed" | "preparing" | "ready";

const ETA_PRESETS = [15, 25, 35, 45];

interface ReservationSectionProps {
  title: string;
  count: number;
  note?: string;
  emptyMessage: string;
  children: ReactNode;
}

function ReservationSection({
  title,
  count,
  note,
  emptyMessage,
  children,
}: ReservationSectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-display font-semibold text-lg text-ink">{title}</h3>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface-elevated text-ink border border-border">
            {count}
          </span>
        </div>
        {note && <span className="text-xs text-ink-muted">{note}</span>}
      </div>
      {children}
      {count === 0 && (
        <div className="p-6 bg-surface-elevated border border-dashed border-border rounded-xl text-center text-ink-muted text-sm">
          {emptyMessage}
        </div>
      )}
    </section>
  );
}

interface ReservationCardProps {
  reservation: CounterReservation;
  actionState?: string;
  onApprove: (id: number) => void;
  onDecline: (reservation: CounterReservation) => void;
}

function ReservationCard({
  reservation,
  actionState,
  onApprove,
  onDecline,
}: ReservationCardProps) {
  const isPending = reservation.status === "pending";
  const isApproving = actionState === "approve";
  const isDeclining = actionState === "decline";
  const statusStyles =
    reservation.status === "pending"
      ? "bg-pending text-pending-fg"
      : reservation.status === "confirmed"
        ? "bg-confirmed text-confirmed-fg"
        : reservation.status === "cancelled"
          ? "bg-red-50 text-red-700"
          : "bg-surface-elevated text-ink border border-border";

  return (
    <div
      className={`bg-surface-elevated border rounded-xl p-5 shadow-xs flex flex-col justify-between ${
        isPending ? "border-amber-300/80" : "border-border"
      }`}
    >
      <div>
        {/* Reservation Header */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-surface-elevated text-ink border border-border">
              Table {reservation.table_number}
            </span>
            <h3 className="font-display font-semibold text-base text-ink mt-2">
              {reservation.customer_name}
            </h3>
            <p className="text-xs text-ink-muted tabular-nums">
              {reservation.customer_phone}
            </p>
          </div>

          <div className="text-right">
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${statusStyles}`}
            >
              {reservation.status === "cancelled" ? "Declined" : reservation.status}
            </span>
            <div className="text-xs text-ink-muted mt-1.5 tabular-nums">
              Party of <span className="font-bold text-ink">{reservation.party_size}</span>
            </div>
          </div>
        </div>

        {/* Time slot */}
        <div className="mb-3 p-2.5 bg-surface-elevated rounded-lg text-xs border border-border/60">
          <div className="text-ink-muted mb-0.5 font-medium">Seating Window (EAT):</div>
          <div className="font-semibold text-ink tabular-nums">
            {formatEatTime(reservation.reservation_start)} –{" "}
            {formatEatTime(reservation.reservation_end)}
          </div>
        </div>

        {reservation.special_requests && (
          <div className="mb-3 p-2 bg-amber-50/80 rounded-lg text-xs text-ink italic border border-amber-200/50">
            &ldquo;{reservation.special_requests}&rdquo;
          </div>
        )}

        {reservation.status === "cancelled" && reservation.decline_reason && (
          <div className="mb-3 p-2 bg-red-50/80 rounded-lg text-xs text-red-900 border border-red-200/60">
            <span className="font-semibold not-italic">Decline reason:</span>{" "}
            {reservation.decline_reason}
          </div>
        )}

        {/* Associated Pre-orders */}
        {reservation.preorders && reservation.preorders.length > 0 && (
          <div className="mt-4 pt-3 border-t border-border">
            <div className="text-[11px] font-semibold text-accent uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Kitchen Pre-order</span>
              <span className="text-ink-muted font-normal">
                Order #{reservation.preorders[0].id}
              </span>
            </div>
            {reservation.preorders.map((po) => (
              <div key={po.id} className="space-y-1 text-xs">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="font-semibold uppercase text-[10px] px-1.5 py-0.2 bg-surface-elevated rounded">
                    {po.status}
                  </span>
                  {po.receipt_number && (
                    <span className="font-mono text-[10px] text-ink-muted">
                      {po.receipt_number}
                    </span>
                  )}
                </div>
                {po.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between text-xs text-ink"
                  >
                    <span>
                      {item.quantity}× {item.item_name || `Item #${item.menu_item_id}`}
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {formatPrice(item.line_total_cents, po.currency)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-ink-muted">Reservation #{reservation.id}</span>

        {isPending ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isApproving || isDeclining}
              onClick={() => onApprove(reservation.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {isApproving ? "Approving..." : "Approve"}
            </button>
            <button
              type="button"
              disabled={isApproving || isDeclining}
              onClick={() => onDecline(reservation)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              {isDeclining ? "Declining..." : "Decline"}
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-semibold text-ink-muted capitalize">
            {reservation.status === "cancelled" ? "No further action" : reservation.status}
          </span>
        )}
      </div>
    </div>
  );
}

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

export default function CounterDashboardPage() {
  const router = useRouter();
  const customEtaInputId = useId();

  // Mounted state to ensure identical server & first client render
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Reactive staff auth sync
  const tokenSnapshot = useSyncExternalStore(
    subscribeStorage,
    () => (typeof window !== "undefined" ? localStorage.getItem("staff_auth_counterman_token") : null),
    () => null
  );
  const auth = mounted ? getStaffAuth("counterman") : null;

  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [kitchenFilter, setKitchenFilter] = useState<KitchenFilter>("all");

  const [orders, setOrders] = useState<CounterOrder[]>([]);
  const [reservations, setReservations] = useState<CounterReservation[]>([]);
  const [menuItems, setMenuItems] = useState<CounterMenuItemOut[]>([]);
  const [feedbackList, setFeedbackList] = useState<CounterFeedbackOut[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    // Current date in EAT (UTC+3)
    const now = new Date();
    const eatOffset = 3 * 60; // minutes
    const eatDate = new Date(now.getTime() + (eatOffset + now.getTimezoneOffset()) * 60000);
    return eatDate.toISOString().split("T")[0];
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMenu, setIsLoadingMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Per-order ETA selection state (orderId -> minutes)
  const [selectedEtas, setSelectedEtas] = useState<Record<number, number>>({});
  const [customEtas, setCustomEtas] = useState<Record<number, string>>({});

  // Void modal state
  const [voidModalOrder, setVoidModalOrder] = useState<CounterOrder | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);

  // Action loading state (orderId -> action string)
  const [actionLoading, setActionLoading] = useState<Record<number, string>>({});

  const [reservationActionLoading, setReservationActionLoading] = useState<Record<number, string>>({});
  const [declineModalReservation, setDeclineModalReservation] = useState<CounterReservation | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [isDeclining, setIsDeclining] = useState(false);

  // Auth verification effect
  useEffect(() => {
    if (!mounted) return;
    const currentAuth = getStaffAuth("counterman");
    if (!currentAuth?.token) {
      router.replace("/staff/login");
    }
  }, [mounted, tokenSnapshot, router]);

  // Initial and reactive data load via Promise
  useEffect(() => {
    if (!mounted) return;
    let isMounted = true;
    const currentAuth = getStaffAuth("counterman");
    if (!currentAuth?.token) return;

    Promise.all([
      fetchCounterOrders(),
      fetchCounterReservations(selectedDate),
      fetchCounterFeedback(),
    ])
      .then(([ordersData, reservationsData, feedbackData]) => {
        if (isMounted) {
          setOrders(ordersData);
          setReservations(reservationsData);
          setFeedbackList(feedbackData);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : "Failed to load dashboard data";
          if (msg.includes("log in again") || msg.includes("unauthenticated")) {
            router.replace("/staff/login");
          } else {
            setError(msg);
          }
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [mounted, selectedDate, router]);

  // Load menu stock when stock tab is active
  useEffect(() => {
    if (!mounted || activeTab !== "stock") return;

    let isMounted = true;
    const currentAuth = getStaffAuth("counterman");
    if (!currentAuth?.token) return;

    fetchCounterMenu()
      .then((itemsData) => {
        if (isMounted) {
          setMenuItems(itemsData);
          setIsLoadingMenu(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : "Failed to load menu stock";
          setError(msg);
          setIsLoadingMenu(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [mounted, activeTab, router]);

  // Auto-poll every 10 seconds
  useEffect(() => {
    if (!mounted) return;
    const interval = setInterval(() => {
      if (!getStaffAuth("counterman")?.token) return;
      Promise.all([
        fetchCounterOrders(),
        fetchCounterReservations(selectedDate),
        fetchCounterFeedback(),
      ])
        .then(([ordersData, reservationsData, feedbackData]) => {
          setOrders(ordersData);
          setReservations(reservationsData);
          setFeedbackList(feedbackData);
        })
        .catch(() => {
          // silent polling fail
        });
    }, 10000);

    return () => clearInterval(interval);
  }, [mounted, selectedDate]);

  // Manual refresh callback
  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const [ordersData, reservationsData] = await Promise.all([
        fetchCounterOrders(),
        fetchCounterReservations(selectedDate),
      ]);
      setOrders(ordersData);
      setReservations(reservationsData);
      // Also refresh menu if stock tab is active
      if (activeTab === "stock") {
        const itemsData = await fetchCounterMenu();
        setMenuItems(itemsData);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to refresh data";
      setError(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedDate, activeTab]);

  const refreshReservations = useCallback(async () => {
    const data = await fetchCounterReservations(selectedDate);
    setReservations(data);
  }, [selectedDate]);

  const handleApproveReservation = async (reservationId: number) => {
    setReservationActionLoading((prev) => ({ ...prev, [reservationId]: "approve" }));
    setError(null);
    setSuccessMessage(null);

    try {
      await approveReservation(reservationId);
      setSuccessMessage(`Reservation #${reservationId} approved.`);
      await refreshReservations();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to approve reservation";
      setError(message);
    } finally {
      setReservationActionLoading((prev) => {
        const next = { ...prev };
        delete next[reservationId];
        return next;
      });
    }
  };

  const handleOpenDeclineModal = (reservation: CounterReservation) => {
    setDeclineModalReservation(reservation);
    setDeclineReason("");
  };

  const handleConfirmDecline = async () => {
    if (!declineModalReservation) return;

    setIsDeclining(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await declineReservation(
        declineModalReservation.id,
        declineReason.trim() || undefined
      );
      setSuccessMessage(`Reservation #${declineModalReservation.id} declined.`);
      setDeclineModalReservation(null);
      setDeclineReason("");
      await refreshReservations();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to decline reservation";
      setError(message);
    } finally {
      setIsDeclining(false);
    }
  };

  // Toggle availability action
  const handleToggleAvailability = async (itemId: number, newAvailability: boolean) => {
    setError(null);
    setSuccessMessage(null);
    try {
      await toggleCounterItemAvailability(itemId, newAvailability);
      const status = newAvailability ? "available" : "unavailable";
      setSuccessMessage(`Menu item marked ${status}.`);
      // Refresh menu items to reflect the change
      const itemsData = await fetchCounterMenu();
      setMenuItems(itemsData);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to toggle availability";
      setError(message);
    }
  };

  const handleLogout = async () => {
    await logoutStaff("counterman");
    router.replace("/staff/login");
  };


  // ETA helpers
  const getEtaForOrder = (orderId: number): number => {
    if (selectedEtas[orderId]) return selectedEtas[orderId];
    return 25; // default 25 min
  };

  const setEtaPreset = (orderId: number, minutes: number) => {
    setSelectedEtas((prev) => ({ ...prev, [orderId]: minutes }));
    setCustomEtas((prev) => ({ ...prev, [orderId]: "" }));
  };

  const handleCustomEtaChange = (orderId: number, value: string) => {
    setCustomEtas((prev) => ({ ...prev, [orderId]: value }));
    const parsed = parseInt(value, 10);
    if (!isNaN(parsed) && parsed > 0) {
      setSelectedEtas((prev) => ({ ...prev, [orderId]: parsed }));
    }
  };

  // Confirm order action
  const handleConfirmOrder = async (orderId: number) => {
    const eta = getEtaForOrder(orderId);
    if (!eta || eta <= 0) {
      setError("Please select or enter a valid preparation time in minutes.");
      return;
    }

    setActionLoading((prev) => ({ ...prev, [orderId]: "confirm" }));
    setError(null);
    setSuccessMessage(null);

    try {
      const updated = await confirmCounterOrder(orderId, eta);
      setSuccessMessage(
        `Order #${orderId} confirmed! Receipt ${updated.receipt_number || "issued"} (ETA: ${eta}m)`
      );
      await handleManualRefresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to confirm order";
      setError(message);
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  // Kitchen status advance action
  const handleUpdateStatus = async (
    orderId: number,
    nextStatus: "preparing" | "ready" | "completed"
  ) => {
    setActionLoading((prev) => ({ ...prev, [orderId]: nextStatus }));
    setError(null);
    setSuccessMessage(null);

    try {
      await updateCounterOrderStatus(orderId, nextStatus);
      const label =
        nextStatus === "preparing"
          ? "in preparation"
          : nextStatus === "ready"
          ? "marked ready for pickup"
          : "completed";
      setSuccessMessage(`Order #${orderId} ${label}.`);
      await handleManualRefresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update status";
      setError(message);
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  // Void order action
  const handleOpenVoidModal = (order: CounterOrder) => {
    setVoidModalOrder(order);
    setVoidReason("");
  };

  const handleConfirmVoid = async () => {
    if (!voidModalOrder) return;
    if (!voidReason.trim()) {
      setError("Void reason is required.");
      return;
    }

    setIsVoiding(true);
    setError(null);
    try {
      await voidCounterOrder(voidModalOrder.id, voidReason.trim());
      setSuccessMessage(`Order #${voidModalOrder.id} voided. Receipt preserved in record.`);
      setVoidModalOrder(null);
      await handleManualRefresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to void order";
      setError(message);
    } finally {
      setIsVoiding(false);
    }
  };

  if (!mounted || !auth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <p className="text-ink-muted text-sm font-medium animate-pulse">
          Authenticating station...
        </p>
      </div>
    );
  }

  // Split orders
  const pendingOrders = orders.filter((o) => o.status === "pending");
  const kitchenOrders = orders.filter((o) =>
    ["confirmed", "preparing", "ready"].includes(o.status)
  );
  const filteredKitchenOrders =
    kitchenFilter === "all"
      ? kitchenOrders
      : kitchenOrders.filter((o) => o.status === kitchenFilter);

  const pendingReservations = reservations.filter((r) => r.status === "pending");
  const confirmedReservations = reservations.filter((r) => r.status === "confirmed");
  const otherReservations = reservations.filter(
    (r) => r.status !== "pending" && r.status !== "confirmed"
  );

  return (
    <div className="min-h-screen w-full max-w-7xl mx-auto px-4 sm:px-6 overflow-x-hidden bg-surface pb-16">
      {/* Top Station Bar */}
      <div className="bg-surface-elevated border-b border-border sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-semibold text-xl text-ink">
                  Counter &amp; Kitchen Station
                </h1>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent uppercase tracking-wider">
                  {auth.role}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Operator: <span className="font-medium text-ink">{auth.username}</span> ·{" "}
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse [@media_(prefers-reduced-motion):reduce]_animate-none" aria-hidden="true" />
                  Polling every 10s
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-accent" : "text-ink-muted"}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
            </button>

            <button
              onClick={handleLogout}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-nowrap justify-start items-center gap-6 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden border-b border-border/60 text-sm font-medium">
           <button
             onClick={() => setActiveTab("orders")}
             className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
               activeTab === "orders"
                 ? "border-accent text-accent font-semibold"
                 : "border-transparent text-ink-muted hover:text-ink"
             }`}
           >
             <span>Live Queue &amp; Kitchen</span>
             <span
               className={`text-xs px-2 py-0.5 rounded-full ${
                 pendingOrders.length > 0
                   ? "bg-accent text-white font-bold"
                   : "bg-surface-elevated text-ink"
               }`}
               aria-label={`${pendingOrders.length + kitchenOrders.length} ${pendingOrders.length + kitchenOrders.length === 1 ? "active order" : "active orders"}`}
             >
               {pendingOrders.length + kitchenOrders.length}
             </span>
           </button>
           <button
             onClick={() => setActiveTab("feedback")}
             className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${              activeTab === "feedback"                ? "border-accent text-accent font-semibold"                : "border-transparent text-ink-muted hover:text-ink"            }`}
           >
             <span>Client Feedback</span>
             <span className="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-ink"
               aria-label={`${feedbackList.filter(f => !f.acknowledged_at).length} ${feedbackList.filter(f => !f.acknowledged_at).length === 1 ? "unread feedback item" : "unread feedback items"}`}
             >
               {feedbackList.filter(f => !f.acknowledged_at).length}
             </span>
           </button>
           <button
             onClick={() => setActiveTab("stock")}
             className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${              activeTab === "stock"                ? "border-accent text-accent font-semibold"                : "border-transparent text-ink-muted hover:text-ink"            }`}
           >
             <span>Menu Stock</span>
             <span className="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-ink"
               aria-label={`${menuItems.length} ${menuItems.length === 1 ? "menu item" : "menu items"}`}
             >              {menuItems.length}
             </span>
           </button>

           <button
             onClick={() => setActiveTab("reservations")}
             className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
               activeTab === "reservations"
                 ? "border-accent text-accent font-semibold"
                 : "border-transparent text-ink-muted hover:text-ink"
             }`}
           >
             <span>Today&apos;s Reservations</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  pendingReservations.length > 0
                    ? "bg-accent text-white font-bold"
                    : "bg-surface-elevated text-ink"
                }`}
                aria-label={`${pendingReservations.length} pending ${
                  pendingReservations.length === 1 ? "reservation" : "reservations"
                }`}
              >
                {pendingReservations.length}
              </span>
            </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-alert border-alert-border text-sm text-alert-fg flex justify-between items-center"
          >
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-alert-fg font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mb-6 p-4 rounded-xl bg-success border-success-border text-sm text-success-fg flex justify-between items-center"
          >
            <span>{successMessage}</span>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-success-fg font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="py-24 text-center">
            <div className="inline-block w-8 h-8 border-3 border-accent border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-ink-muted text-sm font-medium">Loading station data...</p>
          </div>
        ) : activeTab === "orders" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Incoming Pending Orders (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-semibold text-lg text-ink">
                    Incoming Orders
                  </h2>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-pending text-pending-fg">
                    {pendingOrders.length} pending
                  </span>
                </div>
                <span className="text-xs text-ink-muted">Awaiting confirmation</span>
              </div>

              {pendingOrders.length === 0 ? (
                <div className="p-8 bg-surface-elevated border border-dashed border-border rounded-xl text-center text-ink-muted text-sm">
                  <p className="font-medium text-ink mb-1">No pending orders</p>
                  <p className="text-xs">New pickup, delivery, and preorder orders will appear here automatically.</p>
                </div>
              ) : (
                pendingOrders.map((order) => {
                  const currentEta = getEtaForOrder(order.id);
                  const isConfirming = actionLoading[order.id] === "confirm";

                  return (
                    <div
                      key={order.id}
                      className="bg-surface-elevated border-2 border-amber-300/80 rounded-xl p-5 shadow-xs transition-shadow hover:shadow-md"
                    >
                      {/* Order Header */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-base text-ink">
                              #{order.id}
                            </span>
                            <span
                              className={`text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                order.order_type === "delivery"
                                  ? "bg-confirmed text-confirmed-fg"
                                  : order.order_type === "reservation_preorder"
                                  ? "bg-preorder text-preorder-fg"
                                  : "bg-pending text-pending-fg"
                              }`}
                            >
                              {order.order_type === "reservation_preorder"
                                ? "Table Pre-order"
                                : order.order_type}
                            </span>
                          </div>
                          <div className="text-sm font-medium text-ink mt-1">
                            {order.customer_name} ·{" "}
                            <span className="text-ink-muted tabular-nums">
                              {order.customer_phone}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-semibold text-base text-ink tabular-nums">
                            {formatPrice(order.total_cents, order.currency)}
                          </div>
                          <div className="text-[11px] text-ink-muted tabular-nums">
                            {formatEatTime(order.created_at)}
                          </div>
                        </div>
                      </div>

                      {/* Order Details: Address or Reservation */}
                      {order.delivery_address && (
                        <div className="mb-3 p-2 bg-surface-elevated rounded-lg text-xs text-ink-muted flex items-start gap-1.5 border border-border/50">
                          <span className="font-semibold text-ink">Delivery to:</span>
                          <span className="text-ink">{order.delivery_address}</span>
                        </div>
                      )}

                      {order.reservation_id && (
                        <div className="mb-3 p-2 bg-purple-50 rounded-lg text-xs text-purple-900 border border-purple-200/60">
                          Linked to Reservation #{order.reservation_id}
                        </div>
                      )}

                      {order.notes && (
                        <div className="mb-3 p-2 bg-amber-50/60 rounded-lg text-xs text-ink italic border border-amber-200/50">
                          &ldquo;{order.notes}&rdquo;
                        </div>
                      )}

                      {/* Item list */}
                      <div className="py-2.5 border-y border-border/80 space-y-1.5 my-3">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between items-center text-xs text-ink"
                          >
                            <span className="font-medium">
                              <span className="font-bold text-accent mr-1.5 tabular-nums">
                                {item.quantity}×
                              </span>
                              {item.item_name || `Item #${item.menu_item_id}`}
                            </span>
                            <span className="text-ink-muted tabular-nums font-mono">
                              {formatPrice(item.line_total_cents, order.currency)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* ETA Selector */}
                      <div className="mt-3 pt-1">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                          Preparation ETA: <span className="text-accent font-bold">{currentEta} min</span>
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5 mb-3">
                          {ETA_PRESETS.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => setEtaPreset(order.id, mins)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all ${
                                currentEta === mins && !customEtas[order.id]
                                  ? "bg-accent text-white border-accent shadow-xs"
                                  : "bg-white border-border text-ink hover:bg-surface-hover"
                              }`}
                            >
                              {mins}m
                            </button>
                          ))}
                          <div className="flex items-center gap-1 ml-auto">
                            <label htmlFor={`${customEtaInputId}-${order.id}`} className="sr-only">
                              Custom preparation ETA in minutes for order #{order.id}
                            </label>
                            <input
                              id={`${customEtaInputId}-${order.id}`}
                              type="number"
                              min="1"
                              max="240"
                              placeholder="Custom m"
                              value={customEtas[order.id] || ""}
                              onChange={(e) => handleCustomEtaChange(order.id, e.target.value)}
                              className="w-20 px-2 py-1 text-xs border border-border rounded-md bg-white text-ink text-center focus:outline-none focus:ring-1 focus:ring-accent"
                            />
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isConfirming}
                            onClick={() => handleConfirmOrder(order.id)}
                            className="flex-1 py-2.5 px-4 bg-accent hover:bg-accent-hover text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            {isConfirming ? (
                              <span>Confirming &amp; Printing...</span>
                            ) : (
                              <>
                                <span>Confirm &amp; Issue Receipt</span>
                                <span className="opacity-80">({currentEta}m)</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenVoidModal(order)}
                            className="py-2.5 px-3 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium rounded-lg transition-colors"
                          >
                            Void
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Column: Active Kitchen Queue (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between pb-2 border-b border-border gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-semibold text-lg text-ink">
                    Kitchen Queue
                  </h2>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-active text-active-fg">
                    {kitchenOrders.length} active
                  </span>
                </div>

                {/* Sub-status filter buttons */}
                <div className="flex items-center gap-1 text-xs bg-surface-elevated p-1 rounded-lg border border-border/60">
                  {(["all", "confirmed", "preparing", "ready"] as KitchenFilter[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setKitchenFilter(tab)}
                      className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors ${
                        kitchenFilter === tab
                          ? "bg-white text-ink shadow-xs"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {filteredKitchenOrders.length === 0 ? (
                <div className="p-12 bg-surface-elevated border border-dashed border-border rounded-xl text-center text-ink-muted text-sm">
                  <p className="font-medium text-ink mb-1">Queue is clear</p>
                  <p className="text-xs">
                    {kitchenFilter === "all"
                      ? "Confirmed orders in preparation will appear here."
                      : `No orders currently in '${kitchenFilter}' status.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredKitchenOrders.map((order) => {
                    const isBusy = !!actionLoading[order.id];

                    return (
                      <div
                        key={order.id}
                        className="bg-surface-elevated border border-border rounded-xl p-5 shadow-xs hover:border-border/80 transition-all"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display font-bold text-base text-ink">
                                #{order.id}
                              </span>
                              {order.receipt_number && (
                                <span className="text-xs font-mono font-semibold px-2 py-0.5 bg-surface-elevated border border-border rounded text-ink">
                                  {order.receipt_number}
                                </span>
                              )}
                              {/* Status Badge */}
                              <span
                                className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                  order.status === "confirmed"
                                    ? "bg-pending text-pending-fg"
                                    : order.status === "preparing"
                                    ? "bg-confirmed text-confirmed-fg"
                                    : "bg-active text-active-fg"
                                }`}
                              >
                                {order.status === "confirmed"
                                  ? "Queued"
                                  : order.status}
                              </span>
                              <span className="text-xs text-ink-muted">
                                ({order.order_type})
                              </span>
                            </div>

                            <div className="text-sm text-ink mt-1">
                              <span className="font-medium">{order.customer_name}</span> ·{" "}
                              <span className="text-ink-muted tabular-nums">
                                {order.customer_phone}
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            {order.estimated_minutes && (
                              <div className="text-xs font-semibold text-accent bg-accent/10 px-2.5 py-1 rounded-md inline-block">
                                ETA: {order.estimated_minutes} min
                              </div>
                            )}
                            <div className="text-[11px] text-ink-muted mt-1 tabular-nums">
                              Ordered at {formatEatTime(order.created_at)}
                            </div>
                          </div>
                        </div>

                        {/* Items list */}
                        <div className="bg-stone-50/70 rounded-lg p-3 my-3 border border-border/50">
                          <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1.5">
                            Ticket Items
                          </div>
                          <div className="space-y-1">
                            {order.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex justify-between items-center text-xs text-ink"
                              >
                                <span>
                                  <span className="font-bold text-accent mr-2 tabular-nums">
                                    {item.quantity}×
                                  </span>
                                  <span className="font-medium">
                                    {item.item_name || `Item #${item.menu_item_id}`}
                                  </span>
                                </span>
                                <span className="text-ink-muted tabular-nums">
                                  {formatPrice(item.line_total_cents, order.currency)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Order Footer with One-Click Progression */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="text-xs font-semibold text-ink tabular-nums">
                            Total: {formatPrice(order.total_cents, order.currency)}
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Step button based on status */}
                            {order.status === "confirmed" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateStatus(order.id, "preparing")}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
                              >
                                {isBusy ? "Updating..." : "Start Preparing →"}
                              </button>
                            )}

                            {order.status === "preparing" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateStatus(order.id, "ready")}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
                              >
                                {isBusy ? "Updating..." : "Mark Ready for Pickup →"}
                              </button>
                            )}

                            {order.status === "ready" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateStatus(order.id, "completed")}
                                className="px-4 py-2 bg-stone-900 hover:bg-black text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
                              >
                                {isBusy ? "Completing..." : "Complete Order ✓"}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenVoidModal(order)}
                              className="px-3 py-2 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium rounded-lg transition-colors"
                            >
                              Void
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === "reservations" ? (
          /* Today's Reservations Panel */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-border">
              <div>
                <h2 className="font-display font-semibold text-xl text-ink">
                  Table Reservations &amp; Pre-orders
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Coordinate kitchen timing with table seating and guest arrival times.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                  Date:
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium border border-border rounded-lg bg-white text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </div>

            {reservations.length === 0 ? (
              <div className="p-16 bg-surface-elevated border border-dashed border-border rounded-xl text-center text-ink-muted text-sm">
                <p className="font-medium text-ink mb-1">No reservations found</p>
                <p className="text-xs">There are no reservations scheduled for {selectedDate}.</p>
              </div>
            ) : (
              <div className="space-y-8">
                <ReservationSection
                  title="Pending Requests"
                  count={pendingReservations.length}
                  note="Awaiting confirmation"
                  emptyMessage="No pending requests for this date."
                >
                  {pendingReservations.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {pendingReservations.map((res) => (
                        <ReservationCard
                          key={res.id}
                          reservation={res}
                          actionState={reservationActionLoading[res.id]}
                          onApprove={handleApproveReservation}
                          onDecline={handleOpenDeclineModal}
                        />
                      ))}
                    </div>
                  )}
                </ReservationSection>

                <ReservationSection
                  title="Confirmed Bookings"
                  count={confirmedReservations.length}
                  note="Ready to seat"
                  emptyMessage="No confirmed bookings for this date."
                >
                  {confirmedReservations.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {confirmedReservations.map((res) => (
                        <ReservationCard
                          key={res.id}
                          reservation={res}
                          onApprove={handleApproveReservation}
                          onDecline={handleOpenDeclineModal}
                        />
                      ))}
                    </div>
                  )}
                </ReservationSection>

                <ReservationSection
                  title="Other / Declined"
                  count={otherReservations.length}
                  note="Not awaiting confirmation"
                  emptyMessage="No declined or other reservations for this date."
                >
                  {otherReservations.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {otherReservations.map((res) => (
                        <ReservationCard
                          key={res.id}
                          reservation={res}
                          onApprove={handleApproveReservation}
                          onDecline={handleOpenDeclineModal}
                        />
                      ))}
                    </div>
                  )}
                </ReservationSection>
              </div>
            )}
          </div>
        ) : activeTab === "feedback" ? (
          <div className="space-y-6">
            {feedbackList.map(fb => (
              <div key={fb.id} className="rounded-2xl border border-stone-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-ink">{fb.customer_name}</p>
                    <p className="text-xs text-ink-muted">{fb.order_type} · {fb.item_names.join(", ")}</p>
                  </div>
                  <div className="text-amber-500">{"★".repeat(fb.rating)}{"☆".repeat(5-fb.rating)}</div>
                </div>
                <p className="text-sm text-ink mt-3">{fb.comment}</p>
                {fb.acknowledged_at ? (
                  <p className="text-xs text-emerald-600 mt-3">Shared with Kitchen by {fb.acknowledged_by}</p>
                ) : (
                  <button onClick={async () => { const updated = await acknowledgeFeedback(fb.id); setFeedbackList(fl => fl.map(x => x.id === fb.id ? updated : x)); }} className="mt-3 px-4 py-2 rounded-lg bg-accent text-white text-sm">
                    Shared with Kitchen
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Menu Stock Panel */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-border">
              <div>
                <h2 className="font-display font-semibold text-xl text-ink">
                  Menu Stock & Availability
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Toggle dish availability in real time. Changes are logged in the audit trail.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleManualRefresh}
                  disabled={isRefreshing || isLoadingMenu}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshing || isLoadingMenu ? "animate-spin text-accent" : "text-ink-muted"}`}
                    aria-hidden="true"
                  />
                  <span>{isRefreshing || isLoadingMenu ? "Refreshing..." : "Refresh Stock"}</span>
                </button>
              </div>
            </div>

            {isLoadingMenu ? (
              <div className="py-24 text-center">
                <div className="inline-block w-8 h-8 border-3 border-accent border-t-transparent rounded-full animate-spin mb-3" />
                <p className="text-ink-muted text-sm font-medium">Loading menu stock...</p>
              </div>
            ) : menuItems.length === 0 ? (
              <div className="p-16 bg-surface-elevated border border-dashed border-border rounded-xl text-center text-ink-muted text-sm">
                <p className="font-medium text-ink mb-1">No menu items found</p>
                <p className="text-xs">No dishes are configured in the menu. Add items from the Admin Controller.</p>
              </div>
            ) : (
              <div className="bg-surface-elevated border border-border rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Menu stock availability: {menuItems.length} items with name, category, price, and availability status</caption>
                    <thead className="bg-surface text-xs font-semibold uppercase text-ink-muted">
                      <tr>
                        <th className="px-5 py-3">Dish</th>
                        <th className="px-5 py-3">Category</th>
                        <th className="px-5 py-3 text-right">Price</th>
                        <th className="px-5 py-3 text-center">Availability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {menuItems.map((item) => (
                        <tr key={item.id} className="hover:bg-surface-hover/70 transition-colors">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-ink">{item.name}</p>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-ink-muted">
                            {item.category_name}
                          </td>
                          <td className="px-5 py-3.5 text-right font-bold tabular-nums text-ink">
                            {formatPrice(item.price_cents, item.currency)}
                          </td>
                          <td className="px-5 py-3.5 text-center">
                            <button
                              role="switch"
                              aria-checked={item.is_available}
                              aria-label={`Toggle ${item.name} availability`}
                              onClick={() => handleToggleAvailability(item.id, !item.is_available)}
                              className="relative inline-flex h-5 w-9 items-center p-1 rounded-full transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                              style={{
                                backgroundColor: item.is_available ? "#3F6212" : "#D6D3D1",
                              }}
                            >
                              <span
                                className="inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-150 ease-out"
                                style={{
                                  transform: item.is_available ? "translateX(100%)" : "translateX(0)",
                                }}
                                aria-hidden="true"
                              />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Void Modal Dialog */}
      {voidModalOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-modal-title"
          aria-describedby="void-reason-input"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface-elevated rounded-2xl border border-border shadow-xl p-6">
            <h3 id="void-modal-title" className="font-display font-semibold text-xl text-ink mb-1">
              Void Order #{voidModalOrder.id}
            </h3>
            <p className="text-xs text-ink-muted mb-4">
              Cancelling this order will preserve the receipt record in database and write an immutable audit log.
            </p>

            <div className="mb-4">
              <label
                htmlFor="void-reason-input"
                className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
              >
                Required Reason for Voiding:
              </label>
              <textarea
                id="void-reason-input"
                rows={3}
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Customer cancelled, kitchen out of key ingredient..."
                className="w-full p-3 text-xs border border-border rounded-lg bg-white text-ink focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isVoiding}
                onClick={() => setVoidModalOrder(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-border text-ink hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isVoiding || !voidReason.trim()}
                onClick={handleConfirmVoid}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {isVoiding ? "Voiding Order..." : "Confirm Void Order"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Reservation Modal Dialog */}
      {declineModalReservation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="decline-modal-title"
          aria-describedby="decline-modal-description"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface-elevated rounded-2xl border border-border shadow-xl p-6">
            <h3 id="decline-modal-title" className="font-display font-semibold text-xl text-ink mb-1">
              Decline Reservation #{declineModalReservation.id}
            </h3>
            <p
              id="decline-modal-description"
              className="text-xs text-ink-muted mb-4"
            >
              {declineModalReservation.customer_name} · Table{" "}
              {declineModalReservation.table_number} · Party of{" "}
              {declineModalReservation.party_size}
            </p>

            <div className="mb-4">
              <label
                htmlFor="decline-reason-input"
                className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
              >
                Decline Reason{" "}
                <span className="normal-case font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="decline-reason-input"
                rows={3}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="e.g. Table unavailable, guest requested a different time..."
                className="w-full p-3 text-xs border border-border rounded-lg bg-white text-ink focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeclining}
                onClick={() => {
                  setDeclineModalReservation(null);
                  setDeclineReason("");
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-border text-ink hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeclining}
                onClick={handleConfirmDecline}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {isDeclining ? "Declining..." : "Confirm Decline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
