export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background flex flex-col items-center justify-center py-16 lg:py-24 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="bg-card rounded-2xl border border-border/50 p-8 shadow-sm">
          {children}
        </div>
      </div>
    </div>
  );
}
