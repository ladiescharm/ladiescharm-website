import { Star } from "lucide-react";

interface RatingStarsProps {
  rating: number;
  size?: string;
  className?: string;
}

/** Five-star row with proportional partial fill for fractional ratings. */
export function RatingStars({ rating, size = "w-3.5 h-3.5", className }: RatingStarsProps) {
  const pct = Math.max(0, Math.min(5, rating)) / 5 * 100;
  return (
    <div className={`relative inline-block ${className ?? ""}`} aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star key={star} className={`${size} fill-transparent text-muted-foreground/30`} />
        ))}
      </div>
      <div className="absolute inset-y-0 left-0 flex gap-0.5 overflow-hidden" style={{ width: `${pct}%` }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star key={star} className={`${size} shrink-0 fill-amber-400 text-amber-400`} />
        ))}
      </div>
    </div>
  );
}
