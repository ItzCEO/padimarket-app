"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseClient } from "@/lib/supabase-client";

type BankOption = {
  name: string;
  code: string;
};

type SavedBankAccount = {
  bank_name: string;
  bank_code: string;
  account_number: string;
  account_name: string;
  recipient_code?: string;
};

function formatNaira(amount: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export default function SellerWithdrawalsPage() {
  const router = useRouter();
  const supabase = createSupabaseClient();

  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [savedAccount, setSavedAccount] = useState<SavedBankAccount | null>(null);

  const [banks, setBanks] = useState<BankOption[]>([]);
  const [selectedBankCode, setSelectedBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [savingBank, setSavingBank] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Auto-hide popup messages after 4 seconds
  useEffect(() => {
    if (!error && !success) return;
    const timer = setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [error, success]);

  const loadWalletAndBank = useCallback(async (accessToken: string) => {
    const res = await fetch("/api/seller/bank-details", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not load wallet details.");
      return;
    }

    setWalletBalance(Number(data.walletBalance || 0));
    setSavedAccount(data.bankAccount || null);

    if (data.bankAccount) {
      setSelectedBankCode(data.bankAccount.bank_code || "");
      setAccountNumber(data.bankAccount.account_number || "");
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const accessToken = session?.access_token;
      if (!accessToken) {
        router.push("/login");
        return;
      }

      setToken(accessToken);

      try {
        await loadWalletAndBank(accessToken);
      } catch {
        setError("Network error while loading wallet details.");
      }

      try {
        const bankRes = await fetch("/api/banks");
        const bankData = await bankRes.json();
        const rawList = Array.isArray(bankData)
          ? bankData
          : bankData.banks || bankData.data || [];

        const normalized: BankOption[] = rawList
          .filter((b: any) => b?.name && b?.code)
          .map((b: any) => ({ name: String(b.name), code: String(b.code) }));

        setBanks(normalized);
      } catch {
        // Non-fatal: dropdown just stays empty if /api/banks fails
      }

      setLoading(false);
    };

    init();
  }, [router, supabase, loadWalletAndBank]);

  async function handleSaveBank(e: React.FormEvent) {
    e.preventDefault();
    if (!token || savingBank) return;

    const cleanAcc = accountNumber.trim();
    if (!selectedBankCode || !/^\d{10}$/.test(cleanAcc)) {
      setError("Select a bank and enter a valid 10-digit account number.");
      return;
    }

    const bankName =
      banks.find((b) => b.code === selectedBankCode)?.name || selectedBankCode;

    const confirmed = window.confirm(
      `Lock ${bankName} (${cleanAcc}) as your payout account? Once verified and saved, you will need PadiMarket support to change it.`
    );
    if (!confirmed) return;

    setSavingBank(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/seller/bank-details", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bankName,
          bankCode: selectedBankCode,
          accountNumber: cleanAcc,
        }),
      });

      const data = await res.json();

      if (res.status === 409) {
        if (data.bankAccount) {
          setSavedAccount(data.bankAccount);
        }
        setError(
          data.error ||
            "Your payout bank account is verified and locked. Contact PadiMarket support to change it."
        );
        return;
      }

      if (!res.ok) {
        setError(data.error || "Could not verify your bank account.");
        return;
      }

      setSavedAccount(data.bankAccount || null);
      setSuccess(
        data.message || "Bank details verified and saved successfully."
      );
    } catch {
      setError("Network error while verifying bank account.");
    } finally {
      setSavingBank(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!token || withdrawing) return;

    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid amount to withdraw.");
      return;
    }

    if (amount > walletBalance) {
      setError("Withdrawal amount exceeds your available wallet balance.");
      return;
    }

    const confirmed = window.confirm(
      `Withdraw ${formatNaira(amount)} to ${savedAccount?.account_name} (${
        savedAccount?.bank_name
      } · ${savedAccount?.account_number})?`
    );
    if (!confirmed) return;

    setWithdrawing(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/seller/withdraw", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not initiate withdrawal.");
        return;
      }

      setWalletBalance(Number(data.walletBalance ?? walletBalance - amount));
      setWithdrawAmount("");
      setSuccess(
        `Withdrawal of ${formatNaira(amount)} initiated! Reference: ${
          data.reference
        }`
      );
    } catch {
      setError("Network error while initiating withdrawal.");
    } finally {
      setWithdrawing(false);
    }
  }

  const card: React.CSSProperties = {
    background: "var(--pm-surface)",
    borderRadius: 20,
    padding: 22,
    boxShadow: "var(--pm-shadow)",
    border: "1px solid var(--pm-border)",
  };

  const pill: React.CSSProperties = {
    display: "inline-block",
    padding: "10px 16px",
    borderRadius: 999,
    fontWeight: 700,
    fontSize: 13,
    textDecoration: "none",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--pm-border)",
    background: "var(--pm-bg)",
    color: "var(--pm-text)",
    fontSize: 14,
    marginTop: 6,
    boxSizing: "border-box",
  };

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--pm-bg)",
          color: "var(--pm-muted)",
        }}
      >
        Loading your wallet...
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--pm-bg)",
        color: "var(--pm-text)",
        fontFamily: "Plus Jakarta Sans, Arial, sans-serif",
      }}
    >
      {/* Popup toast notification (auto-hides after 4 seconds) */}
      {(error || success) && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: 20,
            right: 20,
            zIndex: 50,
            maxWidth: 420,
            padding: "14px 18px",
            borderRadius: 14,
            fontSize: 14,
            fontWeight: 700,
            color: error ? "#c0392b" : "#0f7a4d",
            background: error ? "#ffe8e8" : "#e6f7ee",
            boxShadow: "0 12px 30px rgba(0, 0, 0, 0.2)",
          }}
        >
          {error || success}
        </div>
      )}

      <header
        style={{
          background: "var(--pm-surface)",
          borderBottom: "1px solid var(--pm-border)",
          padding: "18px 28px",
        }}
      >
        <div
          style={{
            maxWidth: 900,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
              Wallet &amp; Withdrawals
            </h1>
            <p
              style={{
                margin: "4px 0 0",
                color: "var(--pm-muted)",
                fontSize: 14,
              }}
            >
              Link your Nigerian bank account and withdraw released escrow funds
            </p>
          </div>

          <Link
            href="/seller/dashboard"
            style={{
              ...pill,
              background: "var(--pm-bg)",
              color: "var(--pm-text)",
              border: "1px solid var(--pm-border)",
            }}
          >
            ← Back to dashboard
          </Link>
        </div>
      </header>

      <main
        style={{
          maxWidth: 900,
          margin: "0 auto",
          padding: "28px 20px 60px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {/* Wallet Balance Card */}
        <section style={card}>
          <p style={{ margin: 0, color: "var(--pm-muted)", fontSize: 14 }}>
            Available Wallet Balance
          </p>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: 34,
              fontWeight: 800,
              color: "#0b9e77",
            }}
          >
            {formatNaira(walletBalance)}
          </p>
          <p
            style={{
              margin: "8px 0 0",
              fontSize: 12,
              color: "var(--pm-muted)",
            }}
          >
            A 15% platform fee is automatically deducted when escrow funds are
            released to your wallet.
          </p>
        </section>

        {/* Link / Verify Bank Account */}
        <section style={card}>
          <h2 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 800 }}>
            Payout Bank Account
          </h2>

          {savedAccount ? (
            <div
              style={{
                marginTop: 12,
                padding: 14,
                borderRadius: 14,
                background: "rgba(11, 158, 119, 0.08)",
                border: "1px solid rgba(11, 158, 119, 0.25)",
                fontSize: 14,
              }}
            >
              <strong>Verified &amp; Locked:</strong> {savedAccount.account_name}
              <div style={{ fontSize: 13, opacity: 0.85, marginTop: 4 }}>
                {savedAccount.bank_name} · {savedAccount.account_number}
              </div>
              <p
                style={{
                  margin: "10px 0 0",
                  fontSize: 12,
                  color: "var(--pm-muted)",
                }}
              >
                Payout accounts cannot be edited once verified. Contact
                PadiMarket support to request a change.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSaveBank}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>Bank</label>
                <select
                  value={selectedBankCode}
                  onChange={(e) => setSelectedBankCode(e.target.value)}
                  required
                  style={inputStyle}
                >
                  <option value="">Select your bank</option>
                  {banks.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>
                  Account Number (10 digits)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="0123456789"
                  value={accountNumber}
                  onChange={(e) =>
                    setAccountNumber(e.target.value.replace(/\D/g, ""))
                  }
                  required
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={savingBank}
                style={{
                  ...pill,
                  border: 0,
                  background: savingBank ? "#6b7280" : "#0b9e77",
                  color: "#ffffff",
                  cursor: savingBank ? "wait" : "pointer",
                  alignSelf: "flex-start",
                }}
              >
                {savingBank
                  ? "Verifying with Paystack..."
                  : "Verify & Save Bank Account"}
              </button>
            </form>
          )}
        </section>

        {/* Withdraw Funds */}
        <section style={card}>
          <h2 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 800 }}>
            Withdraw Funds
          </h2>
          <p
            style={{
              margin: "0 0 14px",
              fontSize: 13,
              color: "var(--pm-muted)",
            }}
          >
            Transfers are sent directly to your verified bank account via
            Paystack.
          </p>

          <form
            onSubmit={handleWithdraw}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div>
              <label style={{ fontSize: 13, fontWeight: 700 }}>
                Amount (₦)
              </label>
              <input
                type="number"
                min="100"
                step="any"
                placeholder="e.g. 5000"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                required
                disabled={!savedAccount || walletBalance <= 0}
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={withdrawing || !savedAccount || walletBalance <= 0}
              style={{
                ...pill,
                border: 0,
                background:
                  !savedAccount || walletBalance <= 0
                    ? "#6b7280"
                    : withdrawing
                      ? "#6b7280"
                      : "#0b9e77",
                color: "#ffffff",
                cursor:
                  !savedAccount || walletBalance <= 0 || withdrawing
                    ? "not-allowed"
                    : "pointer",
                alignSelf: "flex-start",
              }}
            >
              {withdrawing ? "Processing withdrawal..." : "Withdraw to Bank"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}