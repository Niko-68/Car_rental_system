import { useState } from "react";
import CarArt from "./CarArt";
import { photoFor, photoUrl } from "../data/carPhotos";
import type { CarLike } from "../data/carPhotos";

// Photo of a car (see data/carPhotos.ts). Without internet, or if the photo cannot be loaded,
// the drawn car of the UI mock-up is shown instead, so a page never shows a broken image.
const WIDTHS = { thumb: 240, card: 800, hero: 1400 } as const;
const SIZES = { card: "(max-width: 640px) 100vw, 420px", hero: "(max-width: 900px) 100vw, 860px" } as const;

type Car = CarLike & { id?: number };

export default function CarPhoto({ car, size = "card", ratio = 3 / 2, className, eager = false }: {
  car: Car;
  size?: keyof typeof WIDTHS;
  /** width / height of the crop */
  ratio?: number;
  className?: string;
  eager?: boolean;
}) {
  const photo = photoFor(car);
  const [failedId, setFailedId] = useState<string | null>(null);
  const label = `${car.brand} ${car.model}`;
  if (failedId === photo.id) return <CarArt car={car} className={className} label={label} />;
  const w = WIDTHS[size];
  return (
    <img
      className={`car-photo${className ? ` ${className}` : ""}`}
      src={photoUrl(photo, w, ratio)}
      srcSet={size === "thumb" ? undefined : `${photoUrl(photo, w / 2, ratio)} ${w / 2}w, ${photoUrl(photo, w, ratio)} ${w}w`}
      sizes={size === "thumb" ? undefined : SIZES[size]}
      width={w}
      height={Math.round(w / ratio)}
      alt={photo.similar ? `${label} (photo of a similar model)` : label}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailedId(photo.id)}
    />
  );
}

/** Photo in a fixed frame, marked "Similar model" when it is not the same model. */
export function CarMedia({ car, hero = false }: { car: Car; hero?: boolean }) {
  const { similar } = photoFor(car);
  return (
    <figure className={`car-media${hero ? " car-media--hero" : ""}`}>
      <CarPhoto car={car} size={hero ? "hero" : "card"} ratio={hero ? 16 / 9 : 3 / 2} eager={hero} />
      {similar && (
        <figcaption className="car-media__tag" title="The photo shows a similar car, not this exact model">
          Similar model
        </figcaption>
      )}
    </figure>
  );
}
