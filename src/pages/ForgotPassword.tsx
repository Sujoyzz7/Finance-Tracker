import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../lib/firebase";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { toast } from "react-hot-toast";
import { motion } from "motion/react";
import { Wallet, ArrowLeft, Mail } from "lucide-react";

const forgotPasswordSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address")
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

interface ForgotPasswordProps {
  onNavigateToLogin: () => void;
}

export const ForgotPassword: React.FC<ForgotPasswordProps> = ({ onNavigateToLogin }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: ""
    }
  });

  const onSubmit = async (data: ForgotPasswordFormValues) => {
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(auth, data.email);
      setIsSent(true);
      toast.success("Password reset email sent! Check your inbox.");
    } catch (error: any) {
      console.error(error);
      let errMsg = "Failed to send password reset email.";
      if (error.code === "auth/user-not-found") {
        errMsg = "This email is not registered.";
      }
      toast.error(errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 transition-colors duration-300">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden p-8 flex flex-col gap-6"
      >
        {/* Brand Header */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-xl">
            <Wallet className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
            Reset Password
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isSent 
              ? "We've sent recovery instructions to your email." 
              : "Enter your email to receive password reset instructions"
            }
          </p>
        </div>

        {isSent ? (
          <div className="flex flex-col gap-4 text-center">
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-xl text-emerald-800 dark:text-emerald-300 text-sm">
              We sent a recovery link to the email you provided. Please check your spam folder if you don't see it within a few minutes.
            </div>
            <Button
              variant="outline"
              onClick={onNavigateToLogin}
              className="w-full mt-2"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Login
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Input
              label="Email Address"
              type="email"
              placeholder="name@example.com"
              error={errors.email?.message}
              {...register("email")}
            />

            <Button
              type="submit"
              className="w-full mt-2"
              isLoading={isLoading}
            >
              <Mail className="w-4 h-4 mr-2" />
              Send Recovery Link
            </Button>

            <button
              type="button"
              onClick={onNavigateToLogin}
              className="inline-flex items-center justify-center text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 mt-2 hover:underline focus:outline-none"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Back to Login
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
};

export default ForgotPassword;
