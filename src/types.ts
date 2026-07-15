export type TransactionType = "income" | "expense";

export type PaymentMethod = "cash" | "card" | "bank_transfer" | "other";

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string;
  currency: string; // e.g. "USD", "EUR", "INR", "GBP"
  timezone: string;
  language: string;
  theme: "light" | "dark";
  emailNotifications: boolean;
  updatedAt: string;
  projectVersion?: string;
  versionHistory?: { version: string; description: string; date: string }[];
  monthlyBudgetLimit?: number;
}

export interface Transaction {
  id?: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD or ISO string
  paymentMethod: PaymentMethod;
  attachmentUrl?: string;
  isRecurring: boolean;
  createdAt: string;
}

export interface LiveEvent {
  id?: string;
  type: "transaction_added" | "transaction_deleted" | "budget_updated" | "theme_changed" | "session_started";
  message: string;
  timestamp: number;
}

export interface Budget {
  id?: string;
  userId: string;
  month: string; // YYYY-MM
  category: string;
  limitAmount: number;
  createdAt: string;
}
