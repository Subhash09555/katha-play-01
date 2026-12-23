import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, ShieldCheck, Smartphone, X } from 'lucide-react';

export interface CheckoutTarget {
  type: 'vip' | 'series';
  title: string;
  subtitle: string;
  amount: number;
  seriesId?: string;
}

interface CheckoutModalProps {
  target: CheckoutTarget | null;
  onClose: () => void;
  onConfirmPayment: (target: CheckoutTarget) => Promise<void>;
}

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  target,
  onClose,
  onConfirmPayment,
}) => {
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [selectedUpi, setSelectedUpi] = useState(UPI_APPS[0]);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!target) {
      setProcessing(false);
      setDone(false);
    }
  }, [target]);

  if (!target) return null;

  const handlePay = async () => {
    setProcessing(true);
    await new Promise((res) => window.setTimeout(res, 900));
    await onConfirmPayment(target);
    setProcessing(false);
    setDone(true);
    window.setTimeout(() => {
      setDone(false);
      onClose();
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] overflow-hidden shadow-2xl">
        {/* Simulated Razorpay top band */}
        <div className="bg-[#0B0B0F] px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold text-[#F59E0B]">
              KathaPlay Secure Checkout · Prototype Mode
            </p>
            <h2 id="checkout-modal-title" className="font-display text-base font-bold text-white mt-0.5">
              {target.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {done ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h3 className="font-display text-xl font-bold text-white">
                Payment Successful
              </h3>
              <p className="text-sm text-zinc-400">
                {target.type === 'vip'
                  ? 'VIP access is now active across every series.'
                  : 'All episodes in this series are now unlocked.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between pb-4 border-b border-white/[0.06]">
                <div>
                  <p className="text-xs text-zinc-400">{target.subtitle}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">No real money is charged in prototype mode.</p>
                </div>
                <span className="font-display text-2xl font-bold text-white tabular-nums">
                  ₹{target.amount}
                </span>
              </div>

              {/* Payment method tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0B0F] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setMethod('upi')}
                  className={`flex items-center justify-center gap-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    method === 'upi' ? 'bg-[#1F1F29] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>UPI / QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('card')}
                  className={`flex items-center justify-center gap-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    method === 'card' ? 'bg-[#1F1F29] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Card</span>
                </button>
              </div>

              {method === 'upi' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {UPI_APPS.map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setSelectedUpi(app)}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                        selectedUpi === app
                          ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#FBBF24]'
                          : 'bg-[#0B0B0F] border-white/[0.08] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-[#0B0B0F] border border-white/[0.08] p-3.5 text-xs text-zinc-400 space-y-1">
                  <p className="text-zinc-200 font-medium">Simulated Test Card</p>
                  <p className="font-mono tabular-nums text-zinc-400">4242 •••• •••• 4242 · 12/28</p>
                </div>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={handlePay}
                className="w-full min-h-[48px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors tabular-nums"
              >
                {processing ? 'Verifying payment...' : `Pay ₹${target.amount} (Simulate Razorpay)`}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Ready to connect live Razorpay order verification</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
