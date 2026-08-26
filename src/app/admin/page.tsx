import { getDashboardData } from "./actions";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString("en-PK");
}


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
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalCategories}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Categories</p>
          </div>
          <div>
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalProducts}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Products</p>
          </div>
          <div>
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalVarients}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Varients</p>
          </div>
          <div>
            <p className="text-xl font-bold text-foreground tabular-nums">{data.totalStock}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Stock</p>
          </div>
        </div>
      </div>
    </div>
  );
}
