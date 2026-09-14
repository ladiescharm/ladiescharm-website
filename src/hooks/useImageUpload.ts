"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { uploadImage } from "@/app/admin/actions";

export type PendingImage = { localUrl: string; group?: string };

export function useImageUpload() {
  const [pending, setPending] = useState<PendingImage[]>([]);
  const pendingCount = pending.length;

  const uploadImages = useCallback(
    async ({
      files,
      group,
      onResolved,
    }: {
      files: FileList | null;
      group?: string;
      onResolved: (url: string) => void;
    }) => {
      if (!files || files.length === 0) return;

      const targets = Array.from(files).map((file) => ({
        file,
        entry: { localUrl: URL.createObjectURL(file), group },
      }));

      setPending((prev) => [...prev, ...targets.map((t) => t.entry)]);

      const results = await Promise.allSettled(
        targets.map(async ({ file }) => {
          const formData = new FormData();
          formData.append("file", file);
          const result = await uploadImage(formData);
          if (result.error) throw new Error(result.error);
          if (!result.url) throw new Error("Upload failed");
          return result.url;
        })
      );

      let succeeded = 0;
      results.forEach((r, i) => {
        const { entry } = targets[i];
        URL.revokeObjectURL(entry.localUrl);
        if (r.status === "fulfilled") {
          succeeded += 1;
          onResolved(r.value);
        } else {
          const message = r.reason instanceof Error ? r.reason.message : "Upload failed";
          toast.error(`Failed to upload an image: ${message}`);
        }
      });
      setPending((prev) => prev.filter((p) => !targets.some((t) => t.entry === p)));

      if (succeeded > 0) {
        toast.success(`${succeeded} image${succeeded === 1 ? "" : "s"} uploaded`);
      }
    },
    []
  );

  return { pending, pendingCount, uploadImages };
}