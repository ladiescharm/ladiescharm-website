"use client";

import { useState, useEffect } from "react";
import { bookOrderWithPostEx, cancelPostExBooking } from "./actions";
import { toast } from "sonner";
import { Truck, Loader2, RotateCcw, XCircle } from "lucide-react";

interface PostExBookingButtonProps {
  orderId: number;
  trackingNumber: string | null;
  postexStatus?: string | null;
  mode?: "normal" | "reversed" | "cancel";
  onBooked?: (trackingNumber: string, postexStatus?: string) => void;
  onCancelled?: () => void;
}

export function PostExBookingButton({
  orderId,
  trackingNumber: initialTracking,
  postexStatus,
  mode = "normal",
  onBooked,
  onCancelled,
}: PostExBookingButtonProps) {
  const [trackingNumber, setTrackingNumber] = useState<string | null>(initialTracking);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTrackingNumber(initialTracking);
  }, [initialTracking]);

  const isReverse = mode === "reversed";
  const isCancel = mode === "cancel";

  if (trackingNumber && !isReverse && !isCancel) {
    return null;
  }

  const handleCancel = async () => {
    if (!confirm("Are you sure you want to cancel this PostEx parcel booking?")) {
      return;
    }

    setLoading(true);
    try {
      const res = await cancelPostExBooking(orderId);
      if (res.error) {
        toast.error(`PostEx Cancellation Error: ${res.error}`);
      } else {
        if (onCancelled) {
          onCancelled();
        }
        toast.success("PostEx parcel booking cancelled successfully!");
      }
    } catch (err) {
      toast.error("Failed to cancel order with PostEx.");
    } finally {
      setLoading(false);
    }
  };

  const handleBook = async () => {
    setLoading(true);
    const orderType = isReverse ? "Reversed" : "Normal";
    try {
      const res = await bookOrderWithPostEx(orderId, orderType);
      if (res.error) {
        toast.error(`PostEx Booking Error: ${res.error}`);
      } else if (res.trackingNumber) {
        setTrackingNumber(res.trackingNumber);
        if (onBooked) {
          onBooked(res.trackingNumber, "UnBooked");
        }
        toast.success(
          isReverse
            ? `Booked Return Pickup with PostEx (Reverse): ${res.trackingNumber}`
            : `Booked with PostEx: ${res.trackingNumber}`
        );
      }
    } catch (err) {
      toast.error("Failed to book order with PostEx.");
    } finally {
      setLoading(false);
    }
  };

  if (isCancel) {
    return (
      <button
        onClick={handleCancel}
        disabled={loading}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors disabled:opacity-50"
        title="Cancel this PostEx shipment booking"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" />
        ) : (
          <XCircle className="w-3.5 h-3.5 text-red-600" />
        )}
        <span>Cancel PostEx</span>
      </button>
    );
  }

  if (isReverse) {
    return (
      <button
        onClick={handleBook}
        disabled={loading}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-orange-800 bg-orange-50 border border-orange-200 rounded-md hover:bg-orange-100 transition-colors disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-600" />
        ) : (
          <RotateCcw className="w-3.5 h-3.5 text-orange-600" />
        )}
        <span>Book Return (Reverse)</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleBook}
      disabled={loading}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 transition-colors disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
      ) : (
        <Truck className="w-3.5 h-3.5 text-rose-600" />
      )}
      <span>Book PostEx</span>
    </button>
  );
}
