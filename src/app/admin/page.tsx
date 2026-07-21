import { getDashboardData } from "./actions";
import { OrderStatusSelect } from "./OrderStatusSelect";
import { PaymentStatusSelect } from "./PaymentStatusSelect";
import Link from "next/link";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString("en-PK");
}

const statusConfig: Record<string, { label: string; className: string }> = {
  confirmed:  { label: "Confirmed",  className: "text-blue-600 bg-blue-50" },
  processing: { label: "Processing", className: "text-purple-600 bg-purple-50" },
  shipped:    { label: "Shipped",    className: "text-indigo-600 bg-indigo-50" },
  delivered: { label: "Delivered", className: "text-green-700 bg-green-50" },
  cancelled: { label: "Cancelled", className: "text-destructive bg-destructive/10" },
};

const paymentMethodLabels: Record<string, string> = {
  cod: "Cash on Delivery",
  bank_transfer: "Bank Transfer",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};

export default async function AdminDashboardPage() {
  const data = await getDashboardData();

  const growthPositive = (data.revenueGrowth ?? 0) >= 0;

  return (
    <div className="px-10 py-10 space-y-12 max-w-6xl">

      {/* ── Headline KPIs ─────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-xl font-semibold text-foreground mb-1">Dashboard</h1>
        <p className="text-sm text-muted-foreground mb-8">
          {new Date().toLocaleDateString("en-PK", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-10 gap-y-8">
          {/* Total Revenue */}
          <div>
            <p className="text-2xl font-bold text-foreground tabular-nums">{fmt(data.totalRevenue)}</p>
            <p className="text-xs text-muted-foreground mt-1">Total Revenue</p>
          </div>

          {/* This Month */}
          <div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-foreground tabular-nums">{fmt(data.thisMonthRevenue)}</p>
              {data.revenueGrowth !== null && (
                <span className={`flex items-center text-xs font-medium gap-0.5 ${growthPositive ? "text-green-600" : "text-destructive"}`}>
                  {growthPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {Math.abs(data.revenueGrowth).toFixed(1)}%
                </span>
              )}
              {data.revenueGrowth === null && <Minus className="w-3 h-3 text-muted-foreground" />}
            </div>
            <p className="text-xs text-muted-foreground mt-1">This Month vs Last</p>
          </div>

          {/* Total Orders */}
          <div>
            <p className="text-2xl font-bold text-foreground tabular-nums">{data.totalOrders}</p>
            <p className="text-xs text-muted-foreground mt-1">Total Orders</p>
          </div>

          {/* Confirmed (newly placed, not yet in processing) */}
          <div>
            <p className={`text-2xl font-bold tabular-nums ${data.confirmedOrders > 0 ? "text-blue-600" : "text-foreground"}`}>
              {data.confirmedOrders}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Confirmed Orders</p>
          </div>
        </div>
      </div>

      {/* ── Order Pipeline ────────────────────────────────────────────────── */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-5">Order Pipeline</p>
        <div className="grid grid-cols-5 gap-6">
          {[
            { label: "Confirmed",  value: data.confirmedOrders,  className: "text-blue-600" },
            { label: "Processing", value: data.processingOrders, className: "text-purple-600" },
            { label: "Shipped",    value: data.shippedOrders,    className: "text-indigo-600" },
            { label: "Delivered",  value: data.deliveredOrders,  className: "text-green-700" },
            { label: "Cancelled",  value: data.cancelledOrders,  className: "text-destructive" },
          ].map(({ label, value, className }) => (
            <div key={label} className="border-l-2 border-border pl-4">
              <p className={`text-xl font-bold tabular-nums ${className}`}>{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Catalog Overview ─────────────────────────────────────────────── */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-5">Catalog</p>
        <div className="flex gap-12">
          <div>
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalProducts}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Products</p>
          </div>
          <div>
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalCategories}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Categories</p>
          </div>
        </div>
      </div>

      {/* ── Recent Orders ─────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent Orders</p>
          {/* Future: Link to full orders page */}
        </div>

        {data.recentOrders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {/* Header */}
            <div className="grid grid-cols-[1fr_140px_110px_130px_90px_100px] gap-4 pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
              <span>Customer</span>
              <span>Order</span>
              <span>Method</span>
              <span>Payment</span>
              <span>Total</span>
              <span>Status</span>
            </div>
            {data.recentOrders.map((order: any) => {
              const s = statusConfig[order.status] ?? { label: order.status, className: "text-muted-foreground bg-muted" };
              return (
                <div
                  key={order.id}
                  className="grid grid-cols-[1fr_140px_110px_130px_90px_100px] gap-4 py-3.5 items-center hover:bg-muted/30 -mx-2 px-2 rounded-md transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">{order.shipping_name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(order.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground font-mono">#{order.order_number}</p>
                  <p className="text-sm text-muted-foreground">
                    {paymentMethodLabels[order.payment_method] ?? order.payment_method}
                  </p>
                  <div className="flex items-center">
                    <PaymentStatusSelect orderId={order.id} currentStatus={order.payment_status} />
                  </div>
                  <p className="text-sm font-semibold text-foreground tabular-nums">{fmt(order.total)}</p>
                  <div className="flex items-center">
                    <OrderStatusSelect orderId={order.id} currentStatus={order.status} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
