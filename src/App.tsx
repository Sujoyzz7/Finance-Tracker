import { useState, useEffect } from "react";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { ForgotPassword } from "./pages/ForgotPassword";
import { Layout } from "./components/Layout";
import { AddTransactionModal } from "./components/AddTransactionModal";
import { Toaster, toast } from "react-hot-toast";
import { 
  Loader2, 
  Plus, 
  ArrowUpRight, 
  ArrowDownRight, 
  Wallet, 
  Target, 
  Search, 
  Trash2, 
  TrendingUp, 
  Calendar,
  PiggyBank,
  CheckCircle2,
  AlertCircle,
  GitBranch,
  Tag,
  History,
  Sparkles,
  RefreshCw,
  Activity,
  Wifi,
  WifiOff,
  Database,
  Download
} from "lucide-react";
import { collection, query, where, onSnapshot, doc, deleteDoc } from "firebase/firestore";
import { db } from "./lib/firebase";
import { Transaction, LiveEvent } from "./types";
import { logLiveEvent, subscribeToLiveEvents, setupPresence } from "./lib/rtdbService";
import { Table } from "./components/ui/Table";
import { Input } from "./components/ui/Input";
import { Select } from "./components/ui/Select";
import { Button } from "./components/ui/Button";
import versionText from "../version.txt?raw";

type AuthView = "login" | "register" | "forgot_password";

const CATEGORY_MAP: Record<string, string> = {
  // Expenses
  food_beverage: "Food & Beverage",
  shopping: "Shopping",
  housing: "Housing & Rent",
  transportation: "Transportation",
  utilities: "Utilities",
  entertainment: "Entertainment",
  healthcare: "Healthcare & Gym",
  education: "Education",
  other_expense: "Other Expense",
  // Incomes
  salary: "Salary",
  freelance: "Freelance & Consulting",
  investments: "Investments",
  gifts: "Gifts & Grants",
  other_income: "Other Income"
};

const PAYMENT_METHOD_MAP: Record<string, string> = {
  cash: "Cash",
  card: "Debit/Credit Card",
  bank_transfer: "Bank Transfer",
  other: "Other"
};

// Colors for category badges
const CATEGORY_COLOR_MAP: Record<string, string> = {
  food_beverage: "bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900/30",
  shopping: "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30",
  housing: "bg-purple-50 text-purple-700 border-purple-100 dark:bg-purple-950/20 dark:text-purple-400 dark:border-purple-900/30",
  transportation: "bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/30",
  utilities: "bg-cyan-50 text-cyan-700 border-cyan-100 dark:bg-cyan-950/20 dark:text-cyan-400 dark:border-cyan-900/30",
  entertainment: "bg-pink-50 text-pink-700 border-pink-100 dark:bg-pink-950/20 dark:text-pink-400 dark:border-pink-900/30",
  healthcare: "bg-teal-50 text-teal-700 border-teal-100 dark:bg-teal-950/20 dark:text-teal-400 dark:border-teal-900/30",
  education: "bg-orange-50 text-orange-700 border-orange-100 dark:bg-orange-950/20 dark:text-orange-400 dark:border-orange-900/30",
  other_expense: "bg-slate-50 text-slate-700 border-slate-100 dark:bg-slate-900/50 dark:text-slate-400 dark:border-slate-800",
  salary: "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30",
  freelance: "bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900/30",
  investments: "bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/20 dark:text-violet-400 dark:border-violet-900/30",
  gifts: "bg-lime-50 text-lime-700 border-lime-100 dark:bg-lime-950/20 dark:text-lime-400 dark:border-lime-900/30",
  other_income: "bg-slate-50 text-slate-700 border-slate-100 dark:bg-slate-900/50 dark:text-slate-400 dark:border-slate-800"
};

function AppContent() {
  const { user, loading, profile, updateProfile } = useAuth();
  const [authView, setAuthView] = useState<AuthView>("login");
  const [currentTab, setCurrentTab] = useState("dashboard");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Real data state
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);

  // Realtime Database state
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [isOnline, setIsOnline] = useState(false);

  // Connect to Firebase Realtime Database
  useEffect(() => {
    if (!user) {
      setLiveEvents([]);
      setIsOnline(false);
      return;
    }

    // Connect to presence
    const unsubscribePresence = setupPresence(user.uid, (status) => {
      setIsOnline(status);
    });

    // Subscribe to live event logs
    const unsubscribeEvents = subscribeToLiveEvents(user.uid, (events) => {
      setLiveEvents(events);
    });

    // Log connection session started
    logLiveEvent(user.uid, "session_started", "Synchronized live session via Firebase Realtime Database.").catch(console.error);

    return () => {
      unsubscribePresence();
      unsubscribeEvents();
    };
  }, [user]);

  // Filters state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Budget settings (defaults to 2000 unless custom set in profile)
  const monthlyBudgetLimit = profile?.monthlyBudgetLimit ?? 2000;
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [tempBudgetInput, setTempBudgetInput] = useState("2000");

  // Synchronize tempBudgetInput whenever monthlyBudgetLimit changes
  useEffect(() => {
    setTempBudgetInput(monthlyBudgetLimit.toString());
  }, [monthlyBudgetLimit]);

  // Version Control automated background synchronization
  const localFileVersion = versionText.trim();

  useEffect(() => {
    if (!profile) return;
    
    if (profile.projectVersion !== localFileVersion) {
      const currentHistory = profile.versionHistory || [];
      const exists = currentHistory.some(release => release.version === localFileVersion);
      
      const newRelease = {
        version: localFileVersion,
        description: `Developer published release v${localFileVersion} (automated sync via version.txt).`,
        date: new Date().toISOString().substring(0, 10)
      };
      
      const updatedHistory = exists ? currentHistory : [newRelease, ...currentHistory];
      
      updateProfile({
        projectVersion: localFileVersion,
        versionHistory: updatedHistory
      }).then(() => {
        toast.success(`System automatically updated to v${localFileVersion}!`);
      }).catch(err => {
        console.error("Failed to automatically sync developer version:", err);
      });
    }
  }, [profile, localFileVersion, updateProfile]);

  // Setup Firestore listener for user's transactions
  useEffect(() => {
    if (!user) {
      setTransactions([]);
      setTransactionsLoading(false);
      return;
    }

    setTransactionsLoading(true);
    // Simple query to avoid composite indexes, sort in memory
    const q = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((doc) => {
        txs.push({ id: doc.id, ...doc.data() } as Transaction);
      });

      // Sort in-memory: Date Descending, then createdAt Descending
      txs.sort((a, b) => {
        const dateCompare = b.date.localeCompare(a.date);
        if (dateCompare !== 0) return dateCompare;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });

      setTransactions(txs);
      setTransactionsLoading(false);
    }, (error) => {
      console.error("Error fetching transactions:", error);
      setTransactionsLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Loading indicator for initial authentication
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Initializing secure database connection...
        </p>
      </div>
    );
  }

  // Not authenticated? Show the Authentication state machine
  if (!user) {
    if (authView === "register") {
      return <Register onNavigateToLogin={() => setAuthView("login")} />;
    }
    if (authView === "forgot_password") {
      return <ForgotPassword onNavigateToLogin={() => setAuthView("login")} />;
    }
    return (
      <Login
        onNavigateToRegister={() => setAuthView("register")}
        onNavigateToForgotPassword={() => setAuthView("forgot_password")}
      />
    );
  }

  // Currency Formatter
  const formatCurrency = (value: number) => {
    const currency = profile?.currency || "USD";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
    }).format(value);
  };

  // Calculations for KPI Cards
  const totalIncome = transactions
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpenses = transactions
    .filter((tx) => tx.type === "expense")
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalBalance = totalIncome - totalExpenses;

  // Monthly Budget calculations (filter expenses in current month)
  const currentMonthStr = new Date().toISOString().substring(0, 7); // "YYYY-MM"
  const currentMonthExpenses = transactions
    .filter((tx) => tx.type === "expense" && tx.date.startsWith(currentMonthStr))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const budgetProgressPercent = Math.min(
    Math.round((currentMonthExpenses / monthlyBudgetLimit) * 100),
    100
  );

  // Deletion logic
  const handleDeleteTransaction = async (id: string) => {
    try {
      const tx = transactions.find((t) => t.id === id);
      const desc = tx ? `for "${tx.description}" (${formatCurrency(tx.amount)})` : "";
      
      await deleteDoc(doc(db, "transactions", id));
      toast.success("Transaction deleted successfully");
      
      if (user) {
        logLiveEvent(
          user.uid,
          "transaction_deleted",
          `Removed ${tx?.type || "transaction"} ${desc}`
        ).catch(console.error);
      }
    } catch (error) {
      console.error("Error deleting transaction:", error);
      toast.error("Failed to delete transaction");
    }
  };

  // Handle manual budget update
  const handleSaveBudget = async () => {
    const val = parseFloat(tempBudgetInput);
    if (isNaN(val) || val <= 0) {
      toast.error("Budget must be a valid positive number");
      return;
    }
    try {
      await updateProfile({ monthlyBudgetLimit: val });
      setIsEditingBudget(false);
      toast.success("Monthly budget limit updated successfully");
      if (user) {
        logLiveEvent(
          user.uid,
          "budget_updated",
          `Adjusted monthly budget limit to ${formatCurrency(val)}`
        ).catch(console.error);
      }
    } catch (error) {
      console.error("Error saving budget limit:", error);
      toast.error("Failed to update budget limit in database");
    }
  };

  // Handle Export Transactions to CSV
  const handleExportCSV = () => {
    if (sortedTransactions.length === 0) {
      toast.error("No transactions available to export");
      return;
    }

    // Define headers
    const headers = [
      "Date",
      "Description/Vendor",
      "Category",
      "Type",
      "Amount",
      "Payment Method",
      "Is Recurring",
      "Created At"
    ];

    // Helper to escape CSV fields correctly
    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return "";
      let str = String(val);
      // Escape double quotes with double-quotes
      str = str.replace(/"/g, '""');
      // Wrap in double quotes if there are commas, newlines or quotes
      if (str.includes(",") || str.includes("\n") || str.includes("\r") || str.includes('"')) {
        return `"${str}"`;
      }
      return str;
    };

    // Construct the rows
    const rows = sortedTransactions.map((tx) => [
      escapeCSV(tx.date),
      escapeCSV(tx.description),
      escapeCSV(CATEGORY_MAP[tx.category] || tx.category),
      escapeCSV(tx.type.toUpperCase()),
      escapeCSV(tx.amount.toFixed(2)),
      escapeCSV(tx.paymentMethod.replace("_", " ").toUpperCase()),
      escapeCSV(tx.isRecurring ? "YES" : "NO"),
      escapeCSV(tx.createdAt)
    ]);

    // Format content
    const csvContent = [headers.join(","), ...rows.map(row => row.join(","))].join("\n");

    try {
      // Create and trigger file download
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const timestampString = new Date().toISOString().slice(0, 10);
      
      link.setAttribute("href", url);
      link.setAttribute("download", `finance_export_${timestampString}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(`Successfully exported ${sortedTransactions.length} transactions to CSV!`);

      // Log realtime event
      if (user) {
        logLiveEvent(
          user.uid,
          "session_started",
          `Exported ${sortedTransactions.length} transaction entries to a CSV spreadsheet.`
        ).catch(console.error);
      }
    } catch (err) {
      console.error("Error generating CSV:", err);
      toast.error("Failed to generate CSV export file");
    }
  };

  // Filter and Sort Transactions
  const filteredTransactions = transactions.filter((tx) => {
    // 1. Search filter
    const matchesSearch = 
      tx.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (CATEGORY_MAP[tx.category] || tx.category).toLowerCase().includes(searchTerm.toLowerCase());
    
    // 2. Type filter
    const matchesType = filterType === "all" || tx.type === filterType;

    // 3. Category filter
    const matchesCategory = filterCategory === "all" || tx.category === filterCategory;

    return matchesSearch && matchesType && matchesCategory;
  });

  // Sort logic for lists
  const sortedTransactions = [...filteredTransactions].sort((a, b) => {
    if (sortBy === "newest") {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    }
    if (sortBy === "oldest") {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    }
    if (sortBy === "amount_high") {
      return b.amount - a.amount;
    }
    if (sortBy === "amount_low") {
      return a.amount - b.amount;
    }
    return 0;
  });

  // Extract top expense categories for insight list
  const expenseByCategory = transactions
    .filter((tx) => tx.type === "expense")
    .reduce((acc, tx) => {
      acc[tx.category] = (acc[tx.category] || 0) + tx.amount;
      return acc;
    }, {} as Record<string, number>);

  const sortedCategories: { category: string; amount: number }[] = Object.entries(expenseByCategory)
    .map(([category, amount]) => ({ category, amount: Number(amount) }))
    .sort((a, b) => b.amount - a.amount);

  // Authenticated? Show Layout with live data pages
  return (
    <>
      <Layout currentTab={currentTab} onTabChange={setCurrentTab}>
        {/* Dashboard Tab */}
        {currentTab === "dashboard" && (
          <div className="flex flex-col gap-8 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Welcome back, {profile?.displayName || "User"}!
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Here's a snapshot of your finances today.
                </p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center justify-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm focus:outline-none cursor-pointer"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Transaction
              </button>
            </div>

            {/* Dynamic KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Balance
                  </span>
                  <h3 className={`text-lg sm:text-2xl font-bold mt-1 sm:mt-1.5 ${totalBalance >= 0 ? "text-slate-900 dark:text-white" : "text-rose-600 dark:text-rose-400"}`}>
                    {formatCurrency(totalBalance)}
                  </h3>
                </div>
                <div className="p-2 sm:p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
                  <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Income
                  </span>
                  <h3 className="text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 sm:mt-1.5">
                    {formatCurrency(totalIncome)}
                  </h3>
                </div>
                <div className="p-2 sm:p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl">
                  <ArrowUpRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Expenses
                  </span>
                  <h3 className="text-lg sm:text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 sm:mt-1.5">
                    {formatCurrency(totalExpenses)}
                  </h3>
                </div>
                <div className="p-2 sm:p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-xl">
                  <ArrowDownRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm">
                <div className="flex items-center justify-between mb-2 sm:mb-3">
                  <div>
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Monthly Budget
                    </span>
                    {isEditingBudget ? (
                      <div className="flex items-center gap-1.5 mt-1 sm:mt-1.5">
                        <input
                          type="number"
                          value={tempBudgetInput}
                          onChange={(e) => setTempBudgetInput(e.target.value)}
                          className="w-16 sm:w-20 px-1.5 py-0.5 text-xs sm:text-sm font-semibold border rounded dark:bg-slate-950 dark:border-slate-800"
                        />
                        <button onClick={handleSaveBudget} className="text-xs text-indigo-600 font-bold hover:underline">Save</button>
                      </div>
                    ) : (
                      <h3 className="text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 sm:mt-1.5 cursor-pointer hover:underline" onClick={() => { setIsEditingBudget(true); setTempBudgetInput(monthlyBudgetLimit.toString()); }} title="Click to edit budget">
                        {formatCurrency(monthlyBudgetLimit)}
                      </h3>
                    )}
                  </div>
                  <div className="p-2 sm:p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-xl">
                    <Target className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                </div>
                {/* Mini progress bar */}
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 sm:h-2 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      budgetProgressPercent > 90 ? "bg-rose-500" : budgetProgressPercent > 70 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${budgetProgressPercent}%` }}
                  />
                </div>
                <p className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 mt-1 sm:mt-1.5 flex justify-between">
                  <span>Spent: {formatCurrency(currentMonthExpenses)}</span>
                  <span>{budgetProgressPercent}%</span>
                </p>
              </div>
            </div>

            {/* Dashboard Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Recent Transactions List */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Recent Transactions
                  </h4>
                  <button
                    onClick={() => setCurrentTab("transactions")}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <Table<Transaction>
                    isLoading={transactionsLoading}
                    data={transactions.slice(0, 5)}
                    emptyMessage="You have no transactions yet. Click 'Add Transaction' to get started!"
                    columns={[
                      {
                        header: "Date",
                        key: "date",
                        className: "hidden sm:table-cell",
                        render: (row) => (
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {row.date}
                          </div>
                        )
                      },
                      {
                        header: "Description",
                        key: "description",
                        render: (row) => (
                          <div className="font-semibold text-slate-900 dark:text-white text-sm">
                            {row.description}
                          </div>
                        )
                      },
                      {
                        header: "Category",
                        key: "category",
                        render: (row) => (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${CATEGORY_COLOR_MAP[row.category] || "bg-slate-50 text-slate-700"}`}>
                            {CATEGORY_MAP[row.category] || row.category}
                          </span>
                        )
                      },
                      {
                        header: "Amount",
                        key: "amount",
                        className: "text-right",
                        render: (row) => (
                          <span className={`font-bold ${row.type === "income" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                            {row.type === "income" ? "+" : "-"} {formatCurrency(row.amount)}
                          </span>
                        )
                      }
                    ]}
                  />
                </div>
              </div>

              {/* Sidebar Insights */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Spending Insights
                </h4>

                {transactions.filter(t => t.type === "expense").length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl flex-1">
                    <TrendingUp className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="text-xs text-slate-400 dark:text-slate-500">No expense records found. Add expenses to generate smart insights!</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 flex-1 justify-between">
                    <div className="flex flex-col gap-3">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Top Spending Categories</span>
                      <div className="flex flex-col gap-2">
                        {sortedCategories.slice(0, 3).map(({ category, amount }) => {
                          const percentage = Math.round((amount / totalExpenses) * 100);
                          return (
                            <div key={category} className="flex flex-col gap-1 p-2 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                              <div className="flex items-center justify-between text-xs font-medium">
                                <span className="text-slate-800 dark:text-slate-200">{CATEGORY_MAP[category] || category}</span>
                                <span className="text-slate-500">{formatCurrency(amount)} ({percentage}%)</span>
                              </div>
                              <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${percentage}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100/30 dark:border-indigo-900/40 rounded-xl flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-semibold text-indigo-950 dark:text-indigo-200">Zero-Trust Rules Active</p>
                        <p className="text-indigo-700/90 dark:text-indigo-300/85 mt-1">Transactions are stored securely inside Firestore scoped directly to your account credentials.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Transactions Tab */}
        {currentTab === "transactions" && (
          <div className="flex flex-col gap-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Transaction History</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Manage, search, and audit all recorded financial statements.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  id="btn-export-csv"
                  onClick={handleExportCSV}
                  className="inline-flex items-center justify-center px-4 py-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-lg text-sm transition-all shadow-sm focus:outline-none cursor-pointer"
                >
                  <Download className="w-4 h-4 mr-2 text-slate-500 dark:text-slate-400" />
                  Export CSV
                </button>
                <button
                  id="btn-add-transaction"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center justify-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm focus:outline-none cursor-pointer"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Transaction
                </button>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-xl sm:rounded-2xl shadow-sm grid grid-cols-2 md:flex md:flex-row gap-2.5 sm:gap-4">
              {/* Search */}
              <div className="col-span-2 md:flex-1 relative">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search description or category..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-slate-100 transition-all"
                />
              </div>

              {/* Type Filter */}
              <div className="col-span-1 md:w-40">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-slate-100 transition-colors cursor-pointer"
                >
                  <option value="all">All Types</option>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
              </div>

              {/* Category Filter */}
              <div className="col-span-1 md:w-48">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-slate-100 transition-colors cursor-pointer"
                >
                  <option value="all">All Categories</option>
                  {Object.entries(CATEGORY_MAP).map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
              </div>

              {/* Sorting */}
              <div className="col-span-2 md:w-44">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-slate-100 transition-colors cursor-pointer"
                >
                  <option value="newest">Date: Newest</option>
                  <option value="oldest">Date: Oldest</option>
                  <option value="amount_high">Amount: High to Low</option>
                  <option value="amount_low">Amount: Low to High</option>
                </select>
              </div>
            </div>

            {/* Main Transaction List */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
              <Table<Transaction>
                isLoading={transactionsLoading}
                data={sortedTransactions}
                emptyMessage="No transactions match your current search/filter parameters."
                columns={[
                  {
                    header: "Date",
                    key: "date",
                    className: "hidden sm:table-cell",
                    render: (row) => (
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {row.date}
                      </div>
                    )
                  },
                  {
                    header: "Description / Vendor",
                    key: "description",
                    render: (row) => (
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.description}
                      </div>
                    )
                  },
                  {
                    header: "Category",
                    key: "category",
                    render: (row) => (
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${CATEGORY_COLOR_MAP[row.category] || "bg-slate-50 text-slate-700"}`}>
                        {CATEGORY_MAP[row.category] || row.category}
                      </span>
                    )
                  },
                  {
                    header: "Method",
                    key: "paymentMethod",
                    className: "hidden sm:table-cell",
                    render: (row) => (
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">
                        {PAYMENT_METHOD_MAP[row.paymentMethod] || row.paymentMethod}
                      </span>
                    )
                  },
                  {
                    header: "Amount",
                    key: "amount",
                    className: "text-right font-bold",
                    render: (row) => (
                      <span className={row.type === "income" ? "text-emerald-600 dark:text-emerald-400 text-sm" : "text-rose-600 dark:text-rose-400 text-sm"}>
                        {row.type === "income" ? "+" : "-"} {formatCurrency(row.amount)}
                      </span>
                    )
                  },
                  {
                    header: "Action",
                    key: "action",
                    className: "text-center w-20",
                    render: (row) => (
                      <button
                        onClick={() => row.id && handleDeleteTransaction(row.id)}
                        className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        title="Delete Transaction"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  }
                ]}
              />
            </div>
          </div>
        )}

        {/* Budgets Tab */}
        {currentTab === "budget" && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Budget Planner</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Configure spending thresholds to protect savings and prevent overdraft.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left Settings Panel */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">Global Budget Boundary</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">Set the maximum sum of money you intend to spend on all categories this month.</p>
                <div className="flex flex-col gap-2 mt-2">
                  <Input
                    label="Monthly Limit ($)"
                    type="number"
                    value={tempBudgetInput}
                    onChange={(e) => setTempBudgetInput(e.target.value)}
                  />
                  <Button onClick={handleSaveBudget} className="w-full mt-2">
                    Save New Target
                  </Button>
                </div>
              </div>

              {/* Right list cards */}
              <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">Category Budget Consumption</h4>
                  <span className="text-xs font-semibold text-slate-400 uppercase">This Month</span>
                </div>

                <div className="flex flex-col gap-4">
                  {/* General Overview Card */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl flex items-center justify-between border border-slate-200/50 dark:border-slate-800/50">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Total Month Consumption</p>
                      <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {formatCurrency(currentMonthExpenses)} / <span className="text-slate-400 font-medium text-sm">{formatCurrency(monthlyBudgetLimit)}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                        currentMonthExpenses > monthlyBudgetLimit ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                      }`}>
                        {currentMonthExpenses > monthlyBudgetLimit ? (
                          <>
                            <AlertCircle className="w-3 h-3" />
                            Over Limit
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            Within Target
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* List each expense category with spending progress */}
                  <div className="flex flex-col gap-3.5 mt-2">
                    {sortedCategories.length === 0 ? (
                      <p className="text-xs text-center text-slate-400 py-8">No category spending records available. Add expenses to populate budget bars.</p>
                    ) : (
                      sortedCategories.map(({ category, amount }) => {
                        // Let's dynamically divide up limits for visual display or simply compare to total budget
                        const ratio = Math.min(Math.round((amount / monthlyBudgetLimit) * 100), 100);
                        return (
                          <div key={category} className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">{CATEGORY_MAP[category] || category}</span>
                              <span className="font-medium text-slate-500">
                                {formatCurrency(amount)} ({ratio}% of limit)
                              </span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${
                                ratio > 90 ? "bg-rose-500" : ratio > 60 ? "bg-amber-500" : "bg-indigo-500"
                              }`} style={{ width: `${ratio}%` }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Reports Tab */}
        {currentTab === "reports" && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Financial Reports</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Visual analysis of cashflow, savings velocity, and categorizations.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Expense Ratio Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                <h4 className="text-base font-bold text-slate-900 dark:text-white mb-4">Cashflow Stream Ratio</h4>
                {transactions.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-12">No data available</p>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                      <span className="text-xs text-slate-500">Income Stream</span>
                      <span className="text-sm font-bold text-emerald-600">{formatCurrency(totalIncome)}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                      <span className="text-xs text-slate-500">Expense Stream</span>
                      <span className="text-sm font-bold text-rose-600">{formatCurrency(totalExpenses)}</span>
                    </div>
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs">
                        <span>Savings Velocity</span>
                        <span className="font-semibold">{totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 100) : 0}%</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-full rounded-full" 
                          style={{ width: `${Math.max(0, Math.min(100, totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 100) : 0))}%` }} 
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Category Breakdown Table Card */}
              <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                <h4 className="text-base font-bold text-slate-900 dark:text-white mb-4">Aesthetic Distribution List</h4>
                <div className="overflow-x-auto">
                  <Table<{ category: string; amount: number }>
                    data={sortedCategories}
                    isLoading={transactionsLoading}
                    emptyMessage="Add transactions to populate reports breakdown!"
                    columns={[
                      {
                        header: "Category",
                        key: "category",
                        render: (row) => (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${CATEGORY_COLOR_MAP[row.category] || "bg-slate-50 text-slate-700"}`}>
                            {CATEGORY_MAP[row.category] || row.category}
                          </span>
                        )
                      },
                      {
                        header: "Consolidated Sum",
                        key: "amount",
                        render: (row) => (
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatCurrency(row.amount)}
                          </span>
                        )
                      },
                      {
                        header: "Proportion",
                        key: "proportion",
                        render: (row) => (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500 w-12 text-right">
                              {Math.round((row.amount / totalExpenses) * 100)}%
                            </span>
                            <div className="w-24 bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-indigo-500 h-full" 
                                style={{ width: `${Math.round((row.amount / totalExpenses) * 100)}%` }} 
                              />
                            </div>
                          </div>
                        )
                      }
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Profile Settings Tab */}
        {currentTab === "profile" && (
          <div className="flex flex-col gap-6 animate-fade-in max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 rounded-2xl shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Profile Settings</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Customize secure profile configurations, currency, and notifications.
              </p>
            </div>

            <div className="flex flex-col gap-4 mt-4 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Display Name"
                  type="text"
                  value={profile?.displayName || ""}
                  onChange={(e) => updateProfile({ displayName: e.target.value }).catch(console.error)}
                />
                <Input
                  label="Account Email"
                  type="email"
                  value={profile?.email || ""}
                  disabled
                  helperText="Primary email cannot be updated"
                />
              </div>

              {/* Currency Configuration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Display Currency Symbol"
                  options={[
                    { value: "USD", label: "US Dollar ($)" },
                    { value: "EUR", label: "Euro (€)" },
                    { value: "GBP", label: "British Pound (£)" },
                    { value: "INR", label: "Indian Rupee (₹)" }
                  ]}
                  value={profile?.currency || "USD"}
                  onChange={(e) => updateProfile({ currency: e.target.value }).catch(console.error)}
                />

                <Select
                  label="Aesthetic Theme Mode"
                  options={[
                    { value: "light", label: "Standard Light Theme" },
                    { value: "dark", label: "Immersive Twilight Dark" }
                  ]}
                  value={profile?.theme || "light"}
                  onChange={(e) => {
                    const themeVal = e.target.value as "light" | "dark";
                    document.documentElement.classList.toggle("dark", themeVal === "dark");
                    updateProfile({ theme: themeVal }).catch(console.error);
                  }}
                />
              </div>

              {/* Toggle rules information */}
              <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100/30 dark:border-emerald-900/40 rounded-xl flex items-start gap-2.5 mt-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 dark:text-emerald-300">
                  <p className="font-semibold">Security Settings Confirmed</p>
                  <p className="mt-1">All changes are updated instantly to Cloud Firestore. Zero-trust rules safeguard your data against external reads.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Layout>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <Toaster position="top-right" reverseOrder={false} />
    </AuthProvider>
  );
}
