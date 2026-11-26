// Grid placement for the built-in page sections, kept free of conflicting classes (Tailwind emits
// col-span before col-start, so two of either on one element don't override as written).

/** The photo and text columns of a story section (12-column grid from lg up). */
export function featureColumns(hasPhoto: boolean, side: "left" | "right"): { photo: string; text: string } {
  if (!hasPhoto) return { photo: "", text: "lg:col-start-1 lg:col-span-8" };
  return side === "right"
    ? { photo: "lg:order-2 lg:col-start-8 lg:col-span-5", text: "lg:order-1 lg:col-start-1 lg:col-span-6" }
    : { photo: "lg:col-span-5", text: "lg:col-start-7 lg:col-span-6" };
}
