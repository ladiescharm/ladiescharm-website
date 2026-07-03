import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-ivory flex flex-col items-center justify-center py-16 lg:py-24 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        {/* <div className="mb-8 text-center">
          <Link href="/" className="inline-flex items-center text-sm text-muted-foreground hover:text-rose-petal transition-colors mb-6">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to home
          </Link>
          <h2 className="text-3xl font-heading font-bold text-charcoal">
            Ladies<span className="text-rose-petal"> Charm</span>
          </h2>
        </div> */}
        <div className="bg-white rounded-2xl border border-border/50 p-8 shadow-sm">
          {children}
        </div>
      </div>
    </div>
  );
}
