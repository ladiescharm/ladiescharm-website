import Link from "next/link";
import { getDashboardData } from "./actions";
import { AdminPageHeader } from "@/components/admin/page-header";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { ArrowUpRight, ArrowDownRight, Minus, ExternalLink, PackageX, Users, Activity } from "lucide-react";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString("en-PK");
}

// Vercel collects analytics site-wide (see <Analytics /> in the root layout) but
// exposes no query API, so the dashboard links out to the project's analytics page.
const VERCEL_ANALYTICS_URL = process.env.NEXT_PUBLIC_VERCEL_ANALYTICS_URL ?? "https://vercel.com/dashboard";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-2xl font-bold text-foreground tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground/70 mt-0.5">{hint}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-5">{title}</p>
      {children}
    </div>
  );
}

export default async function AdminDashboardPage() {
  const data = await getDashboardData();

  const growthPositive = (data.revenueGrowth ?? 0) >= 0;
  const topProductMax = Math.max(...data.topProducts.map((p) => p.revenue), 1);

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminPageHeader
        title="Dashboard"
        subtitle={new Date().toLocaleDateString("en-PK", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
      />

      <div className="px-6 py-8 md:px-8 space-y-8">
        {/* ── Headline KPIs ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 md:gap-x-10 gap-y-8">
          {/* Gross Revenue */}
          <Stat label="Gross Revenue" value={fmt(data.grossRevenue)} hint="Delivered order totals" />

          {/* Gross Profit */}
          <div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-foreground tabular-nums">{fmt(data.grossProfit)}</p>
              {data.grossMargin !== null && (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {data.grossMargin.toFixed(0)}%
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Gross Profit</p>
            <p className="text-[11px] text-muted-foreground/70 mt-0.5">After {fmt(data.cogs)} cost of goods</p>
          </div>

          {/* This Month (net of cost, vs last month) */}
          <div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-foreground tabular-nums">{fmt(data.thisMonthRevenue)}</p>
              {data.revenueGrowth !== null && (
                <span className={`flex items-center text-xs font-medium gap-0.5 ${growthPositive ? "text-success" : "text-destructive"}`}>
                  {growthPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {Math.abs(data.revenueGrowth).toFixed(1)}%
                </span>
              )}
              {data.revenueGrowth === null && <Minus className="w-3 h-3 text-muted-foreground" />}
            </div>
            <p className="text-xs text-muted-foreground mt-1">This Month vs Last</p>
          </div>

          {/* Total Orders */}
          <Stat
            label="Total Orders"
            value={String(data.totalOrders)}
            hint={`${data.cancelledOrders} cancelled`}
          />
        </div>

        {/* ── Money breakdown ──────────────────────────────────────────────── */}
        <Section title="Profit & Cost">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-6 md:gap-x-10 gap-y-6">
            <Stat label="Gross Revenue" value={fmt(data.grossRevenue)} />
            <Stat label="Cost of Goods" value={fmt(data.cogs)} />
            <Stat label="Gross Profit" value={fmt(data.grossProfit)} />
            <Stat
              label="Margin"
              value={data.grossMargin !== null ? `${data.grossMargin.toFixed(1)}%` : "—"}
            />
            <Stat label="Avg Order Value" value={fmt(data.avgOrderValue)} />
            <Stat label="Units Sold" value={data.unitsSold.toLocaleString("en-PK")} />
          </div>
        </Section>

        {/* ── 30-day revenue vs profit ─────────────────────────────────────── */}
        <Section title="Last 30 Days">
          <RevenueChart data={data.dailySeries} />
        </Section>

        {/* ── Product insights ──────────────────────────────────────────────── */}
        <div className="grid gap-8 md:grid-cols-2">
          <Section title="Top Products">
            {data.topProducts.length > 0 ? (
              <ul className="space-y-3">
                {data.topProducts.map((product, i) => (
                  <li key={`${product.slug}-${i}`} className="space-y-1.5">
                    <div className="flex items-start justify-between gap-4">
                      <Link
                        href={`/category/${product.slug}`}
                        target="_blank"
                        rel="noopener"
                        className="min-w-0 flex-1 text-sm text-foreground hover:text-primary line-clamp-2 wrap-break-word"
                      >
                        {i + 1}. {product.name}
                      </Link>
                      <span className="text-sm tabular-nums text-muted-foreground shrink-0">
                        {fmt(product.revenue)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max((product.revenue / topProductMax) * 100, 2)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">{product.units} units</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRow icon={PackageX} text="No delivered sales yet" />
            )}
          </Section>

          <Section title="Low Stock">
            {data.lowStock.length > 0 ? (
              <ul className="space-y-2.5">
                {data.lowStock.map((item, i) => (
                  <li key={`${item.slug}-${item.stock}-${i}`} className="flex items-start justify-between gap-4">
                    <Link
                      href={`/category/${item.slug}`}
                      target="_blank"
                      rel="noopener"
                      className="min-w-0 flex-1 text-sm text-foreground hover:text-primary line-clamp-2 wrap-break-word"
                    >
                      {item.name}
                    </Link>
                    <span
                      className={`text-xs font-medium tabular-nums shrink-0 pt-0.5 ${
                        item.stock === 0 ? "text-destructive" : "text-warning"
                      }`}
                    >
                      {item.stock === 0 ? "Out of stock" : `${item.stock} left`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRow icon={PackageX} text="Every variant has more than 5 in stock" />
            )}
          </Section>
        </div>

        {/* ── Customers & traffic ───────────────────────────────────────────── */}
        <Section title="Customers & Traffic">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-muted-foreground mt-1" />
              <div>
                <p className="text-xl font-bold text-foreground tabular-nums">{data.totalCustomers}</p>
                <p className="text-xs text-muted-foreground">Registered Customers</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-muted-foreground mt-1" />
              <div>
                <p className="text-xl font-bold text-foreground tabular-nums">
                  {data.newCustomersThisMonth}
                </p>
                <p className="text-xs text-muted-foreground">New This Month</p>
              </div>
            </div>
            <a
              href={VERCEL_ANALYTICS_URL}
              target="_blank"
              rel="noopener"
              className="flex items-start gap-3 group"
            >
              <Activity className="w-4 h-4 text-muted-foreground mt-1" />
              <div>
                <p className="text-sm font-medium text-foreground group-hover:text-primary flex items-center gap-1">
                  Vercel Analytics
                  <ExternalLink className="w-3 h-3" />
                </p>
                <p className="text-xs text-muted-foreground">Visitors, pages &amp; traffic sources</p>
              </div>
            </a>
          </div>
        </Section>

        {/* ── Order Pipeline ────────────────────────────────────────────────── */}
        <Section title="Order Pipeline">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
            {[
              { label: "Confirmed",  value: data.confirmedOrders,  className: "text-info" },
              { label: "Processing", value: data.processingOrders, className: "text-violet" },
              { label: "Shipped",    value: data.shippedOrders,    className: "text-indigo" },
              { label: "Delivered",  value: data.deliveredOrders,  className: "text-success" },
              { label: "Cancelled",  value: data.cancelledOrders,  className: "text-destructive" },
            ].map(({ label, value, className }) => (
              <div key={label} className="border-l-2 border-border pl-4">
                <p className={`text-xl font-bold tabular-nums ${className}`}>{value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ── Catalog Overview ─────────────────────────────────────────────── */}
        <Section title="Catalog">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-6">
            <Stat label="Categories" value={String(data.totalCategories)} />
            <Stat label="Products" value={String(data.totalProducts)} />
            <Stat label="Varients" value={String(data.totalVarients)} />
            <Stat label="Stock" value={String(data.totalStock)} />
          </div>
        </Section>
      </div>
    </div>
  );
}

function EmptyRow({ icon: Icon, text }: { icon: typeof PackageX; text: string }) {
  return (
    <Empty>
      <EmptyMedia variant="icon">
        <Icon className="size-4" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>{text}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
