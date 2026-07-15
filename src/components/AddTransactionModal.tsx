import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { collection, addDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { logLiveEvent } from "../lib/rtdbService";
import { Modal } from "./ui/Modal";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Button } from "./ui/Button";
import { toast } from "react-hot-toast";
import { TransactionType, PaymentMethod } from "../types";

// Category options depending on transaction type
const EXPENSE_CATEGORIES = [
  { value: "food_beverage", label: "Food & Beverage" },
  { value: "shopping", label: "Shopping" },
  { value: "housing", label: "Housing & Rent" },
  { value: "transportation", label: "Transportation" },
  { value: "utilities", label: "Utilities" },
  { value: "entertainment", label: "Entertainment" },
  { value: "healthcare", label: "Healthcare & Gym" },
  { value: "education", label: "Education" },
  { value: "other_expense", label: "Other Expense" }
];

const INCOME_CATEGORIES = [
  { value: "salary", label: "Salary" },
  { value: "freelance", label: "Freelance & Consulting" },
  { value: "investments", label: "Investments" },
  { value: "gifts", label: "Gifts & Grants" },
  { value: "other_income", label: "Other Income" }
];

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Debit/Credit Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "other", label: "Other Method" }
];

const transactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z
    .string()
    .min(1, "Amount is required")
    .refine(
      (val) => !isNaN(Number(val)) && Number(val) > 0,
      "Amount must be a positive number"
    ),
  category: z.string().min(1, "Category is required"),
  description: z.string().min(1, "Description is required").max(100, "Too long"),
  date: z.string().min(1, "Date is required"),
  paymentMethod: z.enum(["cash", "card", "bank_transfer", "other"]),
  isRecurring: z.boolean()
});

type TransactionFormValues = z.infer<typeof transactionSchema>;

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = React.useState(false);

  // Default values
  const todayStr = new Date().toISOString().split("T")[0];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors }
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: "expense",
      amount: "",
      category: EXPENSE_CATEGORIES[0].value,
      description: "",
      date: todayStr,
      paymentMethod: "card",
      isRecurring: false
    }
  });

  const transactionType = watch("type");

  // Keep category value in sync when switching between income and expense
  useEffect(() => {
    if (transactionType === "expense") {
      setValue("category", EXPENSE_CATEGORIES[0].value);
    } else {
      setValue("category", INCOME_CATEGORIES[0].value);
    }
  }, [transactionType, setValue]);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      reset({
        type: "expense",
        amount: "",
        category: EXPENSE_CATEGORIES[0].value,
        description: "",
        date: todayStr,
        paymentMethod: "card",
        isRecurring: false
      });
    }
  }, [isOpen, reset, todayStr]);

  const onSubmit = async (data: TransactionFormValues) => {
    if (!user) {
      toast.error("You must be logged in to add a transaction");
      return;
    }

    setIsLoading(true);
    try {
      // Create transaction object matching schema
      const newTransaction = {
        userId: user.uid,
        type: data.type as TransactionType,
        amount: parseFloat(data.amount),
        category: data.category,
        description: data.description,
        date: data.date,
        paymentMethod: data.paymentMethod as PaymentMethod,
        isRecurring: data.isRecurring,
        createdAt: new Date().toISOString()
      };

      // Add to Firestore collection
      const transactionsRef = collection(db, "transactions");
      await addDoc(transactionsRef, newTransaction);

      // Log real-time database event
      logLiveEvent(
        user.uid,
        "transaction_added",
        `Created ${data.type} of $${parseFloat(data.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} for "${data.description}"`
      ).catch(console.error);

      toast.success("Transaction added successfully!");
      onSuccess?.();
      onClose();
    } catch (error: any) {
      console.error("Error saving transaction:", error);
      toast.error("Failed to add transaction. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const categories = transactionType === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add New Transaction">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        {/* Type Toggle Segmented Control */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Transaction Type
          </label>
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200/50 dark:border-slate-800/50">
            <button
              type="button"
              onClick={() => setValue("type", "expense")}
              className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                transactionType === "expense"
                  ? "bg-rose-500 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => setValue("type", "income")}
              className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                transactionType === "income"
                  ? "bg-emerald-500 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Income
            </button>
          </div>
        </div>

        {/* Amount and Date row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Amount ($)"
            type="text"
            placeholder="0.00"
            error={errors.amount?.message}
            {...register("amount")}
          />

          <Input
            label="Date"
            type="date"
            error={errors.date?.message}
            {...register("date")}
          />
        </div>

        {/* Category and Payment Method row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Category"
            options={categories}
            error={errors.category?.message}
            {...register("category")}
          />

          <Select
            label="Payment Method"
            options={PAYMENT_METHODS}
            error={errors.paymentMethod?.message}
            {...register("paymentMethod")}
          />
        </div>

        {/* Description */}
        <Input
          label="Description / Vendor"
          placeholder="e.g. Grocery store, Rent payment, Monthly Salary"
          error={errors.description?.message}
          {...register("description")}
        />

        {/* Recurring Switch */}
        <div className="flex items-center gap-3 py-1.5 border-t border-b border-slate-100 dark:border-slate-800">
          <input
            id="isRecurring"
            type="checkbox"
            className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 dark:bg-slate-950 dark:border-slate-800"
            {...register("isRecurring")}
          />
          <label htmlFor="isRecurring" className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            Mark as recurring transaction
          </label>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={isLoading}
            variant={transactionType === "expense" ? "danger" : "primary"}
            className={transactionType === "income" ? "bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500" : ""}
          >
            Add {transactionType === "income" ? "Income" : "Expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default AddTransactionModal;
