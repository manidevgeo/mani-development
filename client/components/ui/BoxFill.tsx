import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { MediaImage } from "@/components/ui/MediaImage";
import { cx } from "@/lib/format";
import { isResizableMedia } from "@/lib/media-image";
import type { BoxImage } from "@/lib/style";

type Marks = (index: number) => Record<string, string>;
type Placed = BoxImage & { index: number };

export type FillLayout = {
  /** The container's own layout classes ("flex flex-col"), kept by its content when a photo stands beside it. */
  layout?: string;
  /** The container sets its content side by side or in a grid: photos above and below then need a column of their own around it. */
  row?: boolean;
  /** A whole section: its photos keep the page's margins. */
  section?: boolean;
};

/**
 * What a container holds, with the photos the admin added to it (lib/style.ts, BoxImage). Without any
 * it is exactly the content, so nothing changes on a page nobody added photos to. The container
 * itself carries boxProps(), which makes it the place "background" and "free" photos are set in.
 * On phones photos beside the content or set freely stand above or below it instead.
 */
export function BoxFill({ images, marks, layout, row, section, children }: FillLayout & { images?: BoxImage[]; /** The live editor's, by the photo's place in the list. */ marks?: Marks; children: ReactNode }) {
  if (!images?.length) return children;
  const at = (place: BoxImage["place"]): Placed[] => images.map((image, index) => ({ ...image, index })).filter((i) => i.place === place);
  const photo = (image: Placed, width = image.size ?? 100) => <Photo key={image.index} image={image} width={width} section={section} marks={marks?.(image.index)} />;

  /** Photos in rows of their own, above or below the content. */
  const rows = (place: "top" | "bottom") =>
    at(place).map((image) => (
      <span key={image.index} className={cx("flex w-full shrink-0", JUSTIFY[image.align ?? "center"], section ? "mx-auto max-w-[77.5rem] px-[5vw] py-[1.125rem]" : place === "top" ? "pb-4" : "pt-4")}>
        {photo(image)}
      </span>
    ));

  /** Photos in a column at the content's side, as wide as the widest of them. */
  const side = (place: "start" | "end") => {
    const list = at(place);
    if (!list.length) return null;
    const widest = Math.max(...list.map((i) => i.size ?? SIDE_SIZE));
    return { width: `${widest}%`, node: <span className="flex min-w-0 flex-col gap-4 max-[700px]:my-2">{list.map((i) => photo(i, ((i.size ?? SIDE_SIZE) / widest) * 100))}</span> };
  };
  const start = side("start");
  const end = side("end");
  const columns = [start?.width, "minmax(0,1fr)", end?.width].filter(Boolean).join(" ");
  const body =
    start || end ? (
      <div className={cx("grid w-full min-w-0 flex-1 gap-x-6 min-[701px]:grid-cols-(--sides)", section && "mx-auto max-w-[90rem] px-[5vw]")} style={{ "--sides": columns } as CSSProperties}>
        {start?.node}
        <div className={cx("min-w-0", layout)}>{children}</div>
        {end?.node}
      </div>
    ) : row ? (
      <div className={cx("w-full min-w-0", layout)}>{children}</div>
    ) : (
      children
    );
  const [top, bottom] = [rows("top"), rows("bottom")];

  return (
    <>
      {at("background").map((image) => (
        <span key={image.index} {...marks?.(image.index)} className="absolute inset-0 -z-10 block overflow-hidden rounded-[inherit]">
          <Picture image={image} width={100} section={section} className="size-full object-cover" style={{ objectPosition: `${image.x ?? 50}% ${image.y ?? 50}%` }} />
        </span>
      ))}
      {row ? (
        <div className="flex w-full min-w-0 flex-col">
          {top}
          {body}
          {bottom}
        </div>
      ) : (
        <>
          {top}
          {body}
          {bottom}
        </>
      )}
      {at("free").map((image) => (
        <span
          key={image.index}
          {...marks?.(image.index)}
          className={cx("box-free z-[1] block overflow-hidden rounded-[10px]", !marks && "pointer-events-none")}
          // Its own share moves it back, so at 100% it still ends at the container's edge.
          style={{ "--x": `${image.x ?? 50}%`, "--y": `${image.y ?? 50}%`, "--w": `${image.size ?? FREE_SIZE}%`, ...(image.height ? { height: image.height } : {}) } as CSSProperties}
        >
          <Picture image={image} width={image.size ?? FREE_SIZE} section={section} className={cx("block w-full", image.height ? "h-full object-cover" : "h-auto")} />
        </span>
      ))}
    </>
  );
}

const SIDE_SIZE = 40;
const FREE_SIZE = 40;
const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" } as const;

function Photo({ image, width, section, marks }: { image: BoxImage; width: number; section?: boolean; marks?: Record<string, string> }) {
  return (
    <span {...marks} className="block max-w-full overflow-hidden rounded-[10px]" style={{ width: `${width}%`, ...(image.height ? { height: image.height } : {}) }}>
      <Picture image={image} width={width} section={section} className={cx("block w-full", image.height ? "h-full object-cover" : "h-auto")} />
    </span>
  );
}

/** The photo itself; uploaded files come resized where the storage can (as in Img.tsx). */
function Picture({ image, width, section, className, style }: { image: BoxImage; width: number; section?: boolean; className: string; style?: CSSProperties }) {
  const widest = Math.round((section ? 1920 : 800) * (width / 100));
  const props = { src: image.src, width: image.w, height: image.h, sizes: `(min-width: 1001px) ${widest}px, 100vw`, className, style };
  if (isResizableMedia(image.src)) return <MediaImage {...props} alt={image.alt} quality={80} />;
  if (image.src.startsWith("/")) return <Image {...props} alt={image.alt} quality={80} />;
  // eslint-disable-next-line @next/next/no-img-element -- uploaded media served by the API/CDN, already sized
  return <img {...props} alt={image.alt} loading="lazy" decoding="async" />;
}
