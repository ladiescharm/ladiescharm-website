"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { toggleProductField } from "./actions";

interface ProductToggleCellProps {
  productId: number;
  field: "is_featured" | "is_new";
  checked: boolean;
  label: string;
}

export function ProductToggleCell({
  productId,
  field,
  checked,
  label,
}: ProductToggleCellProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [optimistic, setOptimistic] = useState(checked);

  const handleChange = async (value: boolean) => {
    setOptimistic(value);
    setPending(true);
    try {
      const result = await toggleProductField(productId, field, value);
      if (result.error) {
        setOptimistic(!value); // revert
        toast.error(`Failed to update ${label}: ${result.error}`);
      } else {
        router.refresh();
      }
    } catch {
      setOptimistic(!value);
      toast.error(`Failed to update ${label}`);
    } finally {
      setPending(false);
    }
  };

  return (
    <Switch
      size="sm"
      checked={optimistic}
      onCheckedChange={handleChange}
      disabled={pending}
      aria-label={`Toggle ${label}`}
    />
  );
}
