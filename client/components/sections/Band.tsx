import type { CSSProperties, ReactNode } from "react";
import { BoxFill } from "@/components/ui/BoxFill";
import { boxProps, type ElementStyle } from "@/lib/style";

/** How a page section is drawn across the page: its classes and colors, and its own height and photos (`look`). */
export type SectionBand = { className: string; style?: CSSProperties; look?: ElementStyle };

export function Band({ band, children }: { band: SectionBand; children: ReactNode }) {
  return (
    <section className={band.className} {...boxProps(band.look, band.style)}>
      <BoxFill images={band.look?.images} section>
        {children}
      </BoxFill>
    </section>
  );
}
