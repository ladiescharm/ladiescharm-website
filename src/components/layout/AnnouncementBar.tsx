"use client";

export function AnnouncementBar() {
  return (
    <div className="bg-velvet text-white text-xs py-2 overflow-hidden">
      <div className="animate-marquee whitespace-nowrap flex gap-12">
        {[...Array(10)].map((_, i) => (
          <div key={i} className="flex items-center gap-12 shrink-0">
            {/* <span>✨ Free shipping on orders over Rs. 3,000</span>
            <span className="text-blush/70">•</span>
            <span>💎 100% Authentic Products Guaranteed</span>
            <span className="text-blush/70">•</span>
            <span>🚚 Nationwide Delivery Across Pakistan</span>
            <span className="text-blush/70">•</span>
            <span>💳 Cash on Delivery Available</span>
            <span className="text-blush/70">•</span>
            <span>🎁 New Arrivals Added Weekly</span>
            <span className="text-blush/70">•</span> */}
            <span>Website Comming Soon!</span>
            <span className="text-blush/70">•</span>
          </div>
        ))}
      </div>
    </div>
  );
}
