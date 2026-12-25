"use client";

import { api, ApiError, type MediaAsset } from "./api";
import { nameOfFile } from "./photo-link";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

type UploadTicket = { id: string; uploadUrl: string; uploadMethod: "raw" | "put" };

async function dimensionsOf(file: File): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

/**
 * Uploads one image: the server hands out a short-lived upload address (the R2 bucket, or the API
 * itself in local development), the browser sends the file there, then tells the server it's done.
 */
export async function uploadImage(file: File): Promise<MediaAsset> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiError(400, "UNSUPPORTED_TYPE", `${file.name}: only JPEG, PNG, WebP or AVIF images.`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(400, "TOO_LARGE", `${file.name}: larger than 10 MB.`);
  }
  const size = await dimensionsOf(file).catch(() => {
    throw new ApiError(400, "UNREADABLE", `${file.name}: the image can't be read.`);
  });

  // The file's name, when it is a real one, is the photo's first description: search engines read it and
  // the photo's address is made of it. Changed in Media.
  const altKa = nameOfFile(file.name).slice(0, 300);
  const ticket = await api<UploadTicket>("/api/admin/media/uploads", {
    method: "POST",
    body: { filename: file.name, mimeType: file.type, bytes: file.size, ...(altKa ? { altKa } : {}) },
  });

  let res: Response;
  try {
    if (ticket.uploadMethod === "put") {
      // The address is signed for this exact type, so the Content-Type must match it.
      res = await fetch(ticket.uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
        credentials: "omit",
      });
    } else {
      res = await fetch(ticket.uploadUrl, {
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
        credentials: "include",
      });
    }
  } catch {
    throw new ApiError(0, "UPLOAD_FAILED", `${file.name}: upload failed (network).`);
  }
  if (!res.ok) throw new ApiError(res.status, "UPLOAD_FAILED", `${file.name}: upload failed (${res.status}).`);

  return api<MediaAsset>(`/api/admin/media/${ticket.id}/complete`, { method: "POST", body: size });
}
