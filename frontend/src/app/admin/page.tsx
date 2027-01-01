"use client";

import { useEffect, useState, useSyncExternalStore, useCallback, useId } from "react";
import { useRouter } from "next/navigation";
import {
  getStaffAuth,
  logoutStaff,
  fetchAdminFinanceSummary,
  fetchAdminExpenses,
  createAdminExpense,
  deleteAdminExpense,
  fetchAdminReceipts,
  fetchAdminAuditLogs,
  fetchAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  fetchAdminMenuItems,
  createAdminMenuItem,
  updateAdminMenuItem,
  uploadMenuImage,
  deleteAdminCategory,
  deleteAdminMenuItem,
  formatPrice,
  formatEatTime,
} from "@/lib/api";
import {
  FinanceSummary,
  DailyExpenseItem,
  AdminReceipt,
  AdminAuditLog,
  AdminCategory,
  AdminMenuItem,
  ImageUploadResponse,
} from "@/types/api";
import { RefreshCw, Layout, Receipt, LayoutGrid, AlertCircle, Check } from "lucide-react";

type Tab = "pnl" | "receipts" | "menu";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getTodayEat(): string {
  const now = new Date();
  const eatOffset = 3 * 60; // EAT is UTC+3
  const eatDate = new Date(now.getTime() + (eatOffset + now.getTimezoneOffset()) * 60000);
  return eatDate.toISOString().split("T")[0];
}

const EXPENSE_CATEGORIES = [
  "Produce & Vegetables",
  "Meat & Seafood",
  "Cooking Gas & Fuel",
  "Dairy & Bakery",
  "Beverages & Bar",
  "Packaging & Takeout Supplies",
  "Utilities (Power & Water)",
  "Staff Wages & Daily Allowances",
  "Repairs & Maintenance",
  "Cleaning & Sanitation",
  "Miscellaneous",
];

export default function AdminDashboardPage() {
  const router = useRouter();

  // Mounted state to ensure identical server & first client render
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Auth sync
  const tokenSnapshot = useSyncExternalStore(
    subscribeStorage,
    () => (typeof window !== "undefined" ? localStorage.getItem("staff_auth_admin_token") : null),
    () => null
  );
  const auth = mounted ? getStaffAuth("admin") : null;

  const [activeTab, setActiveTab] = useState<Tab>("pnl");
  const [selectedDate, setSelectedDate] = useState<string>(getTodayEat);

  // Loading & notification states
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Tab 1: P&L & Expenses Data
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary | null>(null);
  const [expenses, setExpenses] = useState<DailyExpenseItem[]>([]);
  const [isSubmittingExpense, setIsSubmittingExpense] = useState(false);
  const [newExpenseCategory, setNewExpenseCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [newExpenseAmount, setNewExpenseAmount] = useState("");
  const [newExpenseDesc, setNewExpenseDesc] = useState("");

  // Tab 2: Receipts & Audit Log Data
  const [receipts, setReceipts] = useState<AdminReceipt[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Tab 3: Menu Controller Data
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [menuItems, setMenuItems] = useState<AdminMenuItem[]>([]);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Category modal / form
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryOrder, setNewCategoryOrder] = useState("0");
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false);

  // Menu item modal / form
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminMenuItem | null>(null);
  const [itemCategoryId, setItemCategoryId] = useState<number>(0);
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPrice, setItemPrice] = useState(""); // in TZS
  const [itemCost, setItemCost] = useState(""); // in TZS
  const [itemDietary, setItemDietary] = useState<string[]>([]);
  const [itemImageUrl, setItemImageUrl] = useState("");
  const [itemIsAvailable, setItemIsAvailable] = useState(true);
  const [isSubmittingItem, setIsSubmittingItem] = useState(false);

  // Image upload state
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);

  // Delete confirmations
  const [deleteCategoryId, setDeleteCategoryId] = useState<number | null>(null);
  const [deleteItemId, setDeleteItemId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Form IDs for accessibility
  const dateInputId = useId();

  // Guard: Redirect to /staff/login if unauthenticated or role !== admin
  useEffect(() => {
    if (!mounted) return;
    const currentAuth = getStaffAuth();
    if (!currentAuth?.token || currentAuth.role !== "admin") {
      router.replace("/staff/login");
    }
  }, [mounted, tokenSnapshot, router]);

  // Flash message clear timer
  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  // Initial and reactive data load via Promise
  useEffect(() => {
    if (!mounted) return;
    let isMounted = true;
    const currentAuth = getStaffAuth("admin");
    if (!currentAuth?.token || currentAuth.role !== "admin") return;

    Promise.all([
      fetchAdminFinanceSummary(selectedDate),
      fetchAdminExpenses(selectedDate),
      fetchAdminReceipts(selectedDate),
      fetchAdminAuditLogs(50),
      fetchAdminCategories(),
      fetchAdminMenuItems(),
    ])
      .then(
        ([summaryData, expensesData, receiptsData, auditData, categoriesData, itemsData]) => {
          if (isMounted) {
            setFinanceSummary(summaryData);
            setExpenses(expensesData);
            setReceipts(receiptsData);
            setAuditLogs(auditData);
            setCategories(categoriesData);
            setMenuItems(itemsData);
            setIsLoading(false);
          }
        }
      )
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

  // Comprehensive data fetcher for actions & manual refresh
  const loadData = useCallback(
    async (isBackground = false) => {
      const currentAuth = getStaffAuth("admin");
      if (!currentAuth?.token || currentAuth.role !== "admin") return;

      if (!isBackground) {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        const [summaryData, expensesData, receiptsData, auditData, categoriesData, itemsData] =
          await Promise.all([
            fetchAdminFinanceSummary(selectedDate),
            fetchAdminExpenses(selectedDate),
            fetchAdminReceipts(selectedDate),
            fetchAdminAuditLogs(50),
            fetchAdminCategories(),
            fetchAdminMenuItems(),
          ]);

        setFinanceSummary(summaryData);
        setExpenses(expensesData);
        setReceipts(receiptsData);
        setAuditLogs(auditData);
        setCategories(categoriesData);
        setMenuItems(itemsData);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to load dashboard data";
        if (msg.includes("log in again") || msg.includes("unauthenticated")) {
          router.replace("/staff/login");
        } else {
          setError(msg);
        }
      } finally {
        setIsLoading(false);
        if (!isBackground) {
          setIsRefreshing(false);
        }
      }
    },
    [selectedDate, router]
  );

  // 10s auto-polling (silent in-dashboard update, zero phone alerts)
  useEffect(() => {
    if (!mounted) return;
    const interval = setInterval(() => {
      loadData(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [mounted, loadData]);

  const handleLogout = async () => {
    await logoutStaff("admin");
    router.replace("/staff/login");
  };

  // Handlers for Tab 1: Expenses
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountVal = parseFloat(newExpenseAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      setError("Please enter a valid expense amount in TZS.");
      return;
    }

    setIsSubmittingExpense(true);
    setError(null);
    try {
      await createAdminExpense({
        category: newExpenseCategory,
        amount_cents: Math.round(amountVal * 100),
        description: newExpenseDesc.trim() || undefined,
        expense_date: selectedDate,
      });
      setNewExpenseAmount("");
      setNewExpenseDesc("");
      setSuccessMessage("Daily expense recorded successfully.");
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to record expense");
    } finally {
      setIsSubmittingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: number) => {
    if (!confirm("Are you sure you want to delete this expense record?")) return;
    try {
      await deleteAdminExpense(expenseId);
      setSuccessMessage("Expense removed.");
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete expense");
    }
  };

  // Handlers for Tab 3: Categories & Items
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    setIsSubmittingCategory(true);
    setError(null);
    try {
      await createAdminCategory({
        name: newCategoryName.trim(),
        display_order: parseInt(newCategoryOrder, 10) || 0,
        is_active: true,
      });
      setNewCategoryName("");
      setNewCategoryOrder("0");
      setShowCategoryModal(false);
      setSuccessMessage("Category created successfully.");
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create category");
    } finally {
      setIsSubmittingCategory(false);
    }
  };

  const handleToggleCategoryActive = async (category: AdminCategory) => {
    try {
      await updateAdminCategory(category.id, { is_active: !category.is_active });
      setSuccessMessage(`Category ${category.is_active ? "hidden" : "activated"}.`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update category status");
    }
  };

  const openAddItemModal = () => {
    setEditingItem(null);
    setItemCategoryId(categories[0]?.id || 0);
    setItemName("");
    setItemDescription("");
    setItemPrice("");
    setItemCost("");
    setItemDietary([]);
    setItemImageUrl("");
    setItemIsAvailable(true);
    setShowItemModal(true);
  };

  const openEditItemModal = (item: AdminMenuItem) => {
    setEditingItem(item);
    setItemCategoryId(item.category_id);
    setItemName(item.name);
    setItemDescription(item.description || "");
    setItemPrice((item.price_cents / 100).toString());
    setItemCost((item.cost_cents / 100).toString());
    setItemDietary(item.dietary_tags || []);
    setItemImageUrl(item.image_url || "");
    setItemIsAvailable(item.is_available);
    setShowItemModal(true);
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(itemPrice);
    const costNum = itemCost ? parseFloat(itemCost) : 0;

    if (isNaN(priceNum) || priceNum < 0) {
      setError("Please enter a valid price in TZS.");
      return;
    }
    if (isNaN(costNum) || costNum < 0) {
      setError("Please enter a valid cost of goods in TZS.");
      return;
    }

    setIsSubmittingItem(true);
    setError(null);
    try {
      const price_cents = Math.round(priceNum * 100);
      const cost_cents = Math.round(costNum * 100);

      if (editingItem) {
        await updateAdminMenuItem(editingItem.id, {
          category_id: itemCategoryId,
          name: itemName.trim(),
          description: itemDescription.trim() || undefined,
          price_cents,
          cost_cents,
          dietary_tags: itemDietary,
          image_url: itemImageUrl.trim() || undefined,
          is_available: itemIsAvailable,
        });
        setSuccessMessage(`Updated dish "${itemName}".`);
      } else {
        await createAdminMenuItem({
          category_id: itemCategoryId,
          name: itemName.trim(),
          description: itemDescription.trim() || undefined,
          price_cents,
          cost_cents,
          dietary_tags: itemDietary,
          image_url: itemImageUrl.trim() || undefined,
          is_available: itemIsAvailable,
        });
        setSuccessMessage(`Added new dish "${itemName}".`);
      }
      setShowItemModal(false);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save menu item");
    } finally {
      setIsSubmittingItem(false);
    }
  };

  const handleToggleItemAvailability = async (item: AdminMenuItem) => {
    try {
      await updateAdminMenuItem(item.id, { is_available: !item.is_available });
      setSuccessMessage(
        `"${item.name}" marked ${!item.is_available ? "Available" : "Sold Out"}.`
      );
      // Fast optimistic update
      setMenuItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, is_available: !i.is_available } : i))
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to toggle availability");
      await loadData();
    }
  };

  // Image upload handlers
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setUploadError("Please select a valid image file (JPEG, PNG, WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Image must be smaller than 5MB.");
      return;
    }

    setImageFile(file);
    setUploadError(null);
    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);
  };

  const handleUploadImage = async () => {
    if (!imageFile) {
      setUploadError("No image selected.");
      return;
    }

    setUploadingImage(true);
    setUploadError(null);
    try {
      const response: ImageUploadResponse = await uploadMenuImage(imageFile);
      setItemImageUrl(response.url);
      setSuccessMessage("Image uploaded successfully!");
      // Keep preview for visual confirmation
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveImage = () => {
    setItemImageUrl("");
    setImagePreview(null);
    setImageFile(null);
    // Clear the file input
    const fileInput = document.getElementById("menuImageUpload") as HTMLInputElement;
    if (fileInput) fileInput.value = "";
  };

  // Delete handlers with 409 conflict handling
  const handleDeleteCategory = async (categoryId: number) => {
    if (!confirm("Are you sure you want to delete this category? This action cannot be undone.")) return;
    setDeleteCategoryId(categoryId);
    setDeleteError(null);
    try {
      await deleteAdminCategory(categoryId);
      setSuccessMessage("Category deleted successfully.");
      await loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete category";
      if (message.includes("409") || message.includes("contains menu items")) {
        setDeleteError("Cannot delete category: it contains menu items. Please delete or move all items first.");
      } else {
        setError(message);
      }
    } finally {
      setDeleteCategoryId(null);
    }
  };

  const handleDeleteMenuItem = async (itemId: number) => {
    if (!confirm("Are you sure you want to delete this menu item? This action cannot be undone.")) return;
    setDeleteItemId(itemId);
    setDeleteError(null);
    try {
      await deleteAdminMenuItem(itemId);
      setSuccessMessage("Menu item deleted successfully.");
      await loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete menu item";
      if (message.includes("409") || message.includes("order history") || message.includes("referenced")) {
        setDeleteError("Cannot delete item: it has order history. Mark as unavailable instead.");
      } else {
        setError(message);
      }
    } finally {
      setDeleteItemId(null);
    }
  };

  if (!mounted || !auth || auth.role !== "admin" || (isLoading && !financeSummary)) {
    return (
      <div className="min-h-screen bg-surface-elevated flex items-center justify-center">
        <div className="text-center p-8">
          <div className="w-8 h-8 border-2 border-stone-800 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-stone-600">Loading administrative dashboard...</p>
        </div>
      </div>
    );
  }

  // Filtered menu items
  const filteredMenuItems = menuItems.filter((item) => {
    const matchesCategory =
      selectedCategoryFilter === "all" || item.category_id.toString() === selectedCategoryFilter;
    const matchesSearch =
      searchQuery === "" ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.category_name && item.category_name.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="min-h-screen w-full max-w-7xl mx-auto px-4 sm:px-6 overflow-x-hidden bg-surface-elevated text-ink antialiased">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-border sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-stone-900 text-white flex items-center justify-center font-serif text-lg font-bold shadow-xs">
              M
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif font-bold text-lg text-ink leading-none">
                  Admin Controller
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase rounded-full bg-pending text-pending-fg">
                  Manager Tier
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Executive: <span className="font-medium text-ink">{auth.username}</span> ·{" "}
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse [@media_(prefers-reduced-motion):reduce]_animate-none" aria-hidden="true" />
                  Polling every 10s
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 whitespace-nowrap">
            <button
              onClick={() => loadData()}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors disabled:opacity-50 shadow-xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-accent" : "text-ink-muted"}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
            </button>

            <button
              onClick={() => router.push("/counter")}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors shadow-xs"
            >
              Counter View
            </button>

            <button
              onClick={handleLogout}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors shadow-xs"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-nowrap justify-start items-center gap-6 overflow-x-auto border-b border-border/60 text-sm font-medium">
          <button
            onClick={() => setActiveTab("pnl")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === "pnl"
                ? "border-accent text-accent font-semibold"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            <Layout className="w-4 h-4" aria-hidden="true" />
            <span>Daily P&amp;L &amp; Expenses</span>
          </button>

           <button
             onClick={() => setActiveTab("receipts")}
             className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
               activeTab === "receipts"
                 ? "border-accent text-accent font-semibold"
                 : "border-transparent text-ink-muted hover:text-ink"
             }`}
           >
             <Receipt className="w-4 h-4" aria-hidden="true" />
             <span>Live Receipts &amp; Audit Trail</span>
             {receipts.length > 0 && (
               <span className="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-ink-muted"
                 aria-label={`${receipts.length} ${receipts.length === 1 ? "receipt" : "receipts"}`}
               >
                 {receipts.length}
               </span>
             )}
           </button>

           <button
             onClick={() => setActiveTab("menu")}
             className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
               activeTab === "menu"
                 ? "border-accent text-accent font-semibold"
                 : "border-transparent text-ink-muted hover:text-ink"
             }`}
           >
             <LayoutGrid className="w-4 h-4" aria-hidden="true" />
             <span>Menu &amp; Pricing Controller</span>
             <span className="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-ink-muted"
               aria-label={`${menuItems.length} ${menuItems.length === 1 ? "menu item" : "menu items"}`}
             >
               {menuItems.length}
             </span>
           </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Alerts */}
        {error && (
          <div className="p-4 rounded-xl bg-alert border-alert-border text-alert-fg text-sm flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-alert-fg shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-alert-fg font-bold ml-4">
              &times;
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 rounded-xl bg-success border-success-border text-success-fg text-sm flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-success-fg font-bold ml-4">
              &times;
            </button>
          </div>
        )}

        {/* Date Selector Header (for Tab 1 & Tab 2) */}
        {(activeTab === "pnl" || activeTab === "receipts") && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-4 rounded-xl border border-border shadow-xs">
            <div className="flex items-center gap-3">
              <label htmlFor={dateInputId} className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Reporting Date (EAT):
              </label>
              <input
                id={dateInputId}
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 text-sm font-medium border border-border rounded-lg bg-surface-elevated text-ink focus:outline-hidden focus:ring-2 focus:ring-accent"
              />
              <button
                type="button"
                onClick={() => setSelectedDate(getTodayEat())}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-surface-elevated text-ink-muted hover:bg-surface-hover transition-colors"
              >
                Today
              </button>
            </div>
            <div className="text-xs text-ink-muted">
              Auto-updating in real-time · East Africa Time (UTC+3)
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 1: DAILY P&L & EXPENSES */}
        {/* ======================================================== */}
        {activeTab === "pnl" && (
          <div className="space-y-6">
            {/* 4 KPI CARDS (tabular-nums) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Gross Revenue */}
              <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Gross Revenue
                </p>
                <p className="text-2xl font-bold text-ink tabular-nums tracking-tight">
                  {formatPrice(financeSummary?.gross_revenue_cents || 0, "TZS")}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                  <span>{financeSummary?.receipt_count || 0} confirmed orders</span>
                  <span className="text-success-fg font-medium">Billed</span>
                </div>
              </div>

              {/* COGS (Cost of Goods) */}
              <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Cost of Goods (COGS)
                </p>
                <p className="text-2xl font-bold text-ink tabular-nums tracking-tight">
                  {formatPrice(financeSummary?.cogs_cents || 0, "TZS")}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                  <span>Ingredients &amp; prep cost</span>
                  <span>
                    {financeSummary?.gross_revenue_cents
                      ? `${Math.round(((financeSummary.cogs_cents || 0) / financeSummary.gross_revenue_cents) * 100)}% rev`
                      : "0%"}
                  </span>
                </div>
              </div>

              {/* Daily Operating Expenses */}
              <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Daily Expenses
                </p>
                <p className="text-2xl font-bold text-ink tabular-nums tracking-tight">
                  {formatPrice(financeSummary?.expenses_cents || 0, "TZS")}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                  <span>{expenses.length} expense logs</span>
                  <span className="text-alert-fg font-medium">Overhead</span>
                </div>
              </div>

              {/* Net Profit / Loss */}
              <div
                className={`p-5 rounded-2xl border shadow-xs ${
                  (financeSummary?.net_profit_cents || 0) >= 0
                    ? "bg-success/60 border-success-border"
                    : "bg-alert/60 border-alert-border"
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Net Profit / Loss
                </p>
                <p
                  className={`text-2xl font-bold tabular-nums tracking-tight ${
                    (financeSummary?.net_profit_cents || 0) >= 0 ? "text-success-fg" : "text-alert-fg"
                  }`}
                >
                  {formatPrice(financeSummary?.net_profit_cents || 0, "TZS")}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-ink-muted">
                    Margin:{" "}
                    {financeSummary?.gross_revenue_cents
                      ? `${Math.round(((financeSummary.net_profit_cents || 0) / financeSummary.gross_revenue_cents) * 100)}%`
                      : "0%"}
                  </span>
                  <span
                    className={`font-semibold ${
                      (financeSummary?.net_profit_cents || 0) >= 0 ? "text-success-fg" : "text-alert-fg"
                    }`}
                  >
                    {(financeSummary?.net_profit_cents || 0) >= 0 ? "Profitable" : "Deficit"}
                  </span>
                </div>
              </div>
            </div>

            {/* Voided Orders Callout Banner */}
            {financeSummary && financeSummary.voided_count > 0 && (
              <div className="p-4 rounded-xl bg-alert border-alert-border text-alert-fg flex items-center justify-between text-sm shadow-xs">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600 animate-pulse" />
                  <span>
                    <strong>Anti-Corruption Notice:</strong> {financeSummary.voided_count} order(s) voided
                    today amounting to{" "}
                    <strong className="tabular-nums">
                      {formatPrice(financeSummary.voided_amount_cents, "TZS")}
                    </strong>
                    . Excluded from revenue and recorded in audit log.
                  </span>
                </div>
                <button
                  onClick={() => setActiveTab("receipts")}
                  className="text-xs font-semibold underline text-amber-950 hover:text-black shrink-0"
                >
                  Review Audit Trail &rarr;
                </button>
              </div>
            )}

            {/* EXPENSES SECTION: Form + List */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Record Expense Form */}
              <div className="bg-white p-6 rounded-2xl border border-border shadow-xs h-fit">
                <h3 className="font-serif font-bold text-lg text-ink mb-1">Record Daily Expense</h3>
                <p className="text-xs text-ink-muted mb-4">
                  Log ingredient purchases, market produce, fuel, or daily labor.
                </p>

                <form onSubmit={handleAddExpense} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                      Expense Category
                    </label>
                    <select
                      value={newExpenseCategory}
                      onChange={(e) => setNewExpenseCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                      Amount (TZS)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-xs font-semibold text-ink-muted">
                        TZS
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        required
                        placeholder="50,000"
                        value={newExpenseAmount}
                        onChange={(e) => setNewExpenseAmount(e.target.value)}
                        className="w-full pl-12 pr-3 py-2 text-sm font-semibold tabular-nums border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                      Description / Vendor / Receipt Note
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Kariakoo market fresh fish supply"
                      value={newExpenseDesc}
                      onChange={(e) => setNewExpenseDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingExpense}
                    className="w-full py-2.5 px-4 rounded-xl bg-accent text-white font-medium text-sm hover:bg-accent/90 transition-colors shadow-xs disabled:opacity-50"
                  >
                    {isSubmittingExpense ? "Logging Expense..." : "+ Add Daily Expense"}
                  </button>
                </form>
              </div>

              {/* Daily Expense List */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
                <div className="p-5 border-b border-border flex items-center justify-between">
                  <div>
                    <h3 className="font-serif font-bold text-lg text-ink">
                      Daily Expenses ({selectedDate})
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Total:{" "}
                      <span className="font-bold tabular-nums text-ink">
                        {formatPrice(financeSummary?.expenses_cents || 0, "TZS")}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-surface-elevated text-ink-muted font-medium">
                    {expenses.length} items
                  </span>
                </div>

                {expenses.length === 0 ? (
                  <div className="p-12 text-center text-ink-muted text-sm">
                    No operating expenses recorded for this date.
                  </div>
                ) : (
                  <div className="divide-y divide-border overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <caption className="sr-only">Daily expenses: {expenses.length} items with category, description, recorded by, amount, and action</caption>
                      <thead className="bg-surface-elevated text-xs font-semibold uppercase text-ink-muted">
                        <tr>
                          <th className="px-5 py-3">Category</th>
                          <th className="px-5 py-3">Description</th>
                          <th className="px-5 py-3">Recorded By</th>
                          <th className="px-5 py-3 text-right">Amount</th>
                          <th className="px-5 py-3 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {expenses.map((exp) => (
                          <tr key={exp.id} className="hover:bg-surface-hover/70 transition-colors">
                            <td className="px-5 py-3 font-medium text-ink">
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-elevated text-ink">
                                {exp.category}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-ink-muted">
                              {exp.description || <span className="italic text-stone-400">No notes</span>}
                            </td>
                            <td className="px-5 py-3 text-xs text-ink-muted">
                              {exp.recorded_by_username || "Admin"}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink">
                              {formatPrice(exp.amount_cents, "TZS")}
                            </td>
                            <td className="px-5 py-3 text-center">
                              <button
                                onClick={() => handleDeleteExpense(exp.id)}
                                className="text-xs text-alert-fg hover:bg-alert font-medium px-2 py-1 rounded-md transition-colors"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: LIVE RECEIPTS & AUDIT LOG */}
        {/* ======================================================== */}
        {activeTab === "receipts" && (
          <div className="space-y-6">
            {/* Live Receipts Feed */}
            <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-lg text-ink">
                    Confirmed Receipts ({selectedDate})
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Financial receipts issued by counter staff upon order confirmation.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2.5 py-1 rounded-full bg-success border-success-border text-success-fg font-medium">
                    {receipts.filter((r) => r.order_status !== "cancelled").length} Active
                  </span>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-alert border-alert-border text-alert-fg font-medium">
                    {receipts.filter((r) => r.order_status === "cancelled").length} Voided
                  </span>
                </div>
              </div>

              {receipts.length === 0 ? (
                <div className="p-12 text-center text-ink-muted text-sm">
                  No receipts issued on this date yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Live receipts: {receipts.length} receipts with receipt number, order status, confirmed by, revenue, COGS, gross profit, and issued time</caption>
                    <thead className="bg-surface-elevated text-xs font-semibold uppercase text-ink-muted">
                      <tr>
                        <th className="px-5 py-3">Receipt Number</th>
                        <th className="px-5 py-3">Order Status</th>
                        <th className="px-5 py-3">Confirmed By</th>
                        <th className="px-5 py-3 text-right">Revenue</th>
                        <th className="px-5 py-3 text-right">COGS</th>
                        <th className="px-5 py-3 text-right">Gross Profit</th>
                        <th className="px-5 py-3 text-right">Issued At (EAT)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {receipts.map((rcp) => {
                        const isVoided = rcp.order_status === "cancelled";
                        const profit = rcp.total_cents - rcp.total_cost_cents;
                        return (
                          <tr
                            key={rcp.id}
                            className={`transition-colors ${
                              isVoided ? "bg-alert/40 text-ink-muted" : "hover:bg-surface-hover/70 text-ink"
                            }`}
                          >
                            <td className="px-5 py-3 font-mono font-semibold text-xs">
                              <span className={isVoided ? "line-through text-alert-fg" : "text-ink"}>
                                {rcp.receipt_number}
                              </span>
                              <span className="block text-[10px] text-ink-muted font-sans font-normal">
                                Order #{rcp.order_id}
                              </span>
                            </td>
                            <td className="px-5 py-3">
                              {isVoided ? (
                                <div>
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cancelled text-cancelled-fg">
                                    VOIDED / CANCELLED
                                  </span>
                                  {rcp.void_reason && (
                                    <p className="text-[11px] text-rose-900 mt-0.5 font-medium">
                                      Reason: {rcp.void_reason}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-active text-active-fg">
                                  {rcp.order_status.toUpperCase()}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-xs text-ink-muted">
                              {rcp.confirmed_by_username}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums">
                              {formatPrice(rcp.total_cents, "TZS")}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-ink-muted text-xs">
                              {formatPrice(rcp.total_cost_cents, "TZS")}
                            </td>
                            <td
                              className={`px-5 py-3 text-right font-medium tabular-nums ${
                                isVoided ? "text-stone-400" : "text-success-fg"
                              }`}
                            >
                              {formatPrice(profit, "TZS")}
                            </td>
                            <td className="px-5 py-3 text-right text-xs tabular-nums text-ink-muted">
                              {formatEatTime(rcp.issued_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Anti-Corruption Audit Trail */}
            <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-lg text-ink">
                    Anti-Corruption Audit Trail
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Immutable log of all operational events: order voidings, pricing alterations, status transitions.
                  </p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-surface-elevated text-ink-muted font-medium">
                  Last 50 actions
                </span>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-12 text-center text-ink-muted text-sm">
                  No audit log entries recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-border max-h-[500px] overflow-y-auto">
                  {auditLogs.map((log) => {
                    const isVoid = log.action.includes("void");
                    const isPrice = log.action.includes("menu_item") || log.action.includes("price");
                    return (
                      <div
                        key={log.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm transition-colors ${
                          isVoid
                            ? "bg-alert/50 border-l-4 border-l-alert-border"
                            : isPrice
                            ? "bg-amber-50/40 border-l-4 border-l-amber-500"
                            : "hover:bg-surface-hover/60"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-mono font-semibold ${
                                isVoid
                                  ? "bg-rose-200 text-rose-900"
                                  : isPrice
                                  ? "bg-amber-200 text-amber-900"
                                  : "bg-surface-elevated text-ink"
                              }`}
                            >
                              {log.action}
                            </span>
                            <span className="text-xs text-ink-muted">
                              by <strong className="text-ink">{log.actor_username}</strong>
                            </span>
                          </div>
                          <p className="text-xs text-ink font-medium">
                            {log.details || `Action on ${log.entity_type} #${log.entity_id}`}
                          </p>
                        </div>

                        <div className="text-right text-xs text-ink-muted tabular-nums shrink-0">
                          {new Date(log.created_at).toLocaleDateString("en-TZ", {
                            timeZone: "Africa/Dar_es_Salaam",
                          })}{" "}
                          {formatEatTime(log.created_at)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: MENU & PRICING CONTROLLER */}
        {/* ======================================================== */}
        {activeTab === "menu" && (
          <div className="space-y-6">
            {/* Top Toolbar */}
            <div className="bg-white p-5 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  placeholder="Search dishes or categories..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3.5 py-2 text-sm border border-border rounded-xl bg-surface-elevated text-ink focus:ring-2 focus:ring-accent w-64"
                />

                <select
                  value={selectedCategoryFilter}
                  onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-border rounded-xl bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id.toString()}>
                      {c.name} {!c.is_active && "(Inactive)"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowCategoryModal(true)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-border bg-white hover:bg-surface-hover text-ink transition-colors shadow-xs"
                >
                  + Add Category
                </button>
                <button
                  onClick={openAddItemModal}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 transition-colors shadow-xs"
                >
                  + Add Menu Item
                </button>
              </div>
            </div>

            {/* Categories Quick Bar */}
            <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-3">
                Categories Overview
              </h4>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                      cat.is_active
                        ? "bg-white border-border text-ink"
                        : "bg-surface-elevated border-dashed border-border text-ink-muted"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <button
                      onClick={() => handleToggleCategoryActive(cat)}
                      title={cat.is_active ? "Deactivate category" : "Activate category"}
                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold transition-colors ${
                        cat.is_active
                          ? "bg-active text-active-fg hover:bg-active"
                          : "bg-surface-elevated text-ink-muted hover:bg-surface-hover"
                      }`}
                    >
                      {cat.is_active ? "Active" : "Hidden"}
                    </button>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      disabled={deleteCategoryId === cat.id}
                      title="Delete category"
                      className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold text-alert-fg hover:bg-alert transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
              {deleteError && (
                <p className="mt-2 text-xs text-alert-fg bg-alert p-2 rounded-md">{deleteError}</p>
              )}
            </div>

            {/* Menu Items Table */}
            <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-lg text-ink">Menu Dishes &amp; Pricing</h3>
                  <p className="text-xs text-ink-muted">
                    Manage sales prices, unit COGS, dietary tags, and live inventory availability.
                  </p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-surface-elevated text-ink-muted font-medium">
                  {filteredMenuItems.length} dishes
                </span>
              </div>

              {filteredMenuItems.length === 0 ? (
                <div className="p-12 text-center text-ink-muted text-sm">
                  No dishes match the selected category or search filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Menu dishes: {filteredMenuItems.length} dishes with name, category, price, COGS, margin, availability, and actions</caption>
                    <thead className="bg-surface-elevated text-xs font-semibold uppercase text-ink-muted">
                      <tr>
                        <th className="px-5 py-3">Dish</th>
                        <th className="px-5 py-3">Category</th>
                        <th className="px-5 py-3 text-right">Price (TZS)</th>
                        <th className="px-5 py-3 text-right">COGS (TZS)</th>
                        <th className="px-5 py-3 text-right">Margin</th>
                        <th className="px-5 py-3 text-center">Availability</th>
                        <th className="px-5 py-3 text-center">Actions</th>
                      </tr>
                    </thead>
                    {deleteError && (
                      <thead className="bg-alert">
                        <tr>
                          <th colSpan={7} className="px-5 py-3 text-center text-xs text-alert-fg bg-alert">
                            {deleteError}
                          </th>
                        </tr>
                      </thead>
                    )}
                    <tbody className="divide-y divide-border">
                      {filteredMenuItems.map((item) => {
                        const marginPercent = item.price_cents
                          ? Math.round(
                              ((item.price_cents - item.cost_cents) / item.price_cents) * 100
                            )
                          : 0;
                        return (
                          <tr key={item.id} className="hover:bg-surface-hover/70 transition-colors">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-ink">{item.name}</p>
                              {item.description && (
                                <p className="text-xs text-ink-muted line-clamp-1">
                                  {item.description}
                                </p>
                              )}
                              {item.dietary_tags && item.dietary_tags.length > 0 && (
                                <div className="flex gap-1 mt-1">
                                  {item.dietary_tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="text-[10px] uppercase font-semibold px-1.5 py-0.2 rounded-sm bg-surface-elevated text-ink-muted"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-ink-muted">
                              {item.category_name || "Uncategorized"}
                            </td>
                            <td className="px-5 py-3.5 text-right font-bold tabular-nums text-ink">
                              {formatPrice(item.price_cents, item.currency)}
                            </td>
                            <td className="px-5 py-3.5 text-right tabular-nums text-ink-muted text-xs">
                              {formatPrice(item.cost_cents, item.currency)}
                            </td>
                            <td className="px-5 py-3.5 text-right font-medium tabular-nums text-xs">
                              <span
                                className={`px-2 py-0.5 rounded-full ${
                                  marginPercent >= 50
                                    ? "bg-active text-active-fg"
                                    : "bg-pending text-pending-fg"
                                }`}
                              >
                                {marginPercent}%
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-center">
                              <button
                                role="switch"
                                aria-checked={item.is_available}
                                aria-label={`Toggle ${item.name} availability`}
                                onClick={() => handleToggleItemAvailability(item)}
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
                            <td className="px-5 py-3.5 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => openEditItemModal(item)}
                                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors shadow-2xs"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteMenuItem(item.id)}
                                  disabled={deleteItemId === item.id}
                                  title="Delete menu item"
                                  className="px-2 py-1 text-xs font-semibold rounded-lg text-alert-fg hover:bg-alert transition-colors disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ======================================================== */}
      {/* MODAL: ADD CATEGORY */}
      {/* ======================================================== */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-border">
            <h3 className="font-serif font-bold text-xl text-ink mb-1">Create New Category</h3>
            <p className="text-xs text-ink-muted mb-4">
              Add a department or section to your restaurant menu.
            </p>

            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Swahili Mains or Desserts"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  value={newCategoryOrder}
                  onChange={(e) => setNewCategoryOrder(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-border text-ink-muted hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCategory}
                  className="px-4 py-2 text-sm font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 disabled:opacity-50"
                >
                  {isSubmittingCategory ? "Saving..." : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD / EDIT MENU ITEM */}
      {/* ======================================================== */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-border max-h-[90vh] overflow-y-auto">
            <h3 className="font-serif font-bold text-xl text-ink mb-1">
              {editingItem ? `Edit "${editingItem.name}"` : "Add Menu Item"}
            </h3>
            <p className="text-xs text-ink-muted mb-4">
              Changes to pricing and availability will automatically generate an audit log.
            </p>

            <form onSubmit={handleSaveMenuItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Category
                </label>
                <select
                  value={itemCategoryId}
                  onChange={(e) => setItemCategoryId(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Dish Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Samaki wa Kupaka"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Fresh grilled fish simmered in spiced coconut tamarind sauce..."
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Price (TZS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    placeholder="25000"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-semibold tabular-nums border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Cost of Goods (COGS TZS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    placeholder="10000"
                    value={itemCost}
                    onChange={(e) => setItemCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-semibold tabular-nums border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Dietary Tags (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="halal, spicy, gluten-free, vegan"
                  value={itemDietary.join(", ")}
                  onChange={(e) =>
                    setItemDietary(
                      e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Image (optional) — Upload or paste URL
                </label>
                <div className="space-y-3">
                  {/* File upload with preview */}
                  <div className="flex items-center gap-3">
                    <input
                      type="file"
                      id="menuImageUpload"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageSelect}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => document.getElementById("menuImageUpload")?.click()}
                      disabled={uploadingImage}
                      className="px-3 py-2 text-sm font-medium rounded-lg border border-border bg-white hover:bg-surface-hover text-ink transition-colors disabled:opacity-50 shadow-xs"
                    >
                      {uploadingImage ? "Uploading..." : "Choose File"}
                    </button>
                    {uploadError && (
                      <span className="text-xs text-alert-fg">{uploadError}</span>
                    )}
                  </div>

                  {/* Thumbnail preview */}
                  {imagePreview && (
                    <div className="flex items-center gap-3 p-2 bg-surface-elevated rounded-lg border border-border">
                      <img
                        src={imagePreview}
                        alt="Preview"
                        className="w-16 h-16 object-cover rounded-md border border-stone-200"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-ink truncate">
                          {imageFile?.name || "Preview"}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {imageFile ? `${(imageFile.size / 1024).toFixed(1)} KB` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleUploadImage}
                        disabled={uploadingImage}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
                      >
                        Upload
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border text-ink-muted hover:bg-surface-hover transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {/* URL fallback */}
                  <div className="relative">
                    <input
                      type="url"
                      placeholder="Or paste image URL (https://...)"
                      value={itemImageUrl}
                      onChange={(e) => {
                        setItemImageUrl(e.target.value);
                        // Clear upload preview if URL is used
                        if (e.target.value) {
                          setImagePreview(null);
                          setImageFile(null);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface-elevated text-ink focus:ring-2 focus:ring-accent"
                    />
                    {itemImageUrl && imagePreview && (
                      <p className="text-[10px] text-ink-muted mt-1">
                        Using uploaded image. Clear URL field to use uploaded file.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  id="itemAvailableCheckbox"
                  checked={itemIsAvailable}
                  onChange={(e) => setItemIsAvailable(e.target.checked)}
                  className="w-4 h-4 rounded text-accent focus:ring-accent"
                />
                <label htmlFor="itemAvailableCheckbox" className="text-sm font-medium text-ink">
                  Available in Stock
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-border text-ink-muted hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingItem}
                  className="px-4 py-2 text-sm font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 disabled:opacity-50"
                >
                  {isSubmittingItem ? "Saving..." : editingItem ? "Update Dish" : "Create Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
