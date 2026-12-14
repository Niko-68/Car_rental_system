// Real car photos (Unsplash, free to use under the Unsplash License: https://unsplash.com/license).
// The database has no photo of each car, so every car gets the photo of its model when we have one,
// otherwise the photo of a similar car of the same kind (small car, saloon, SUV, van, electric),
// marked "Similar model". The browser loads the photos from Unsplash (internet needed); without
// internet the pages show the drawn cars instead (components/CarPhoto.tsx).
// To use another photo: open it on unsplash.com, copy the "photo-…" part of its image address.

type Photo = {
  id: string;
  page: string;
  /** Photographer, when the Unsplash page names one. */
  by?: string;
  /** Height (0 top – 1 bottom) of the car in a portrait photo, so the landscape crop keeps it. */
  fy?: number;
};

const PHOTOS = {
  corolla: { id: "photo-1638618164682-12b986ec2a75", page: "https://unsplash.com/photos/DwNmXuRb1Tk", by: "Bestami Sarıkaya", fy: 0.47 },
  rav4: { id: "photo-1706509234538-9831b1b33d66", page: "https://unsplash.com/photos/MN0-x2hDNrc", by: "Gino Marcelo Hernandez Sanchez" },
  bmwX3: { id: "photo-1677961019377-d45643fde74f", page: "https://unsplash.com/photos/1_Mha1F-vPQ", by: "Alexandr Bendus" },
  bmwX2: { id: "photo-1711711112388-39ad855598b3", page: "https://unsplash.com/photos/N4It_SiUD08", by: "Nitish Nayak" },
  van: { id: "photo-1579992822406-2092a7bd5a36", page: "https://unsplash.com/photos/shMymEhk86g" },
  polo: { id: "photo-1683115917806-2476660f0708", page: "https://unsplash.com/photos/j0PtK-YhIyM", by: "Goutham Binuraj" },
  clio: { id: "photo-1666335009164-2597314da8e7", page: "https://unsplash.com/photos/ZRuo9qFprXk", by: "Samy Mounichy" },
  octavia: { id: "photo-1528820846917-a476472ee6b3", page: "https://unsplash.com/photos/u6AsEEX0uJA", by: "Joachim Bardua" },
  tesla: { id: "photo-1648866892162-9336ef9182e2", page: "https://unsplash.com/photos/__AnLu4gQ8M", by: "Sandra Tan", fy: 0.52 },
  audiA4: { id: "photo-1600191762849-bf8fd13e9dc0", page: "https://unsplash.com/photos/ZvVNJOnV3ho", by: "Arvid Skywalker" },
} satisfies Record<string, Photo>;

type PhotoKey = keyof typeof PHOTOS;

/** Big photo at the top of the welcome pages: a white BMW parked at sunrise (car in the middle). */
export const HERO_PHOTO: Photo = {
  id: "photo-1554666869-04dafcdc7a48",
  page: "https://unsplash.com/photos/FZmeqj4H-ZM",
  by: "Sebastian Huxley",
};

// exact model -> photo of that model
const EXACT: { brand: RegExp; model: RegExp; key: PhotoKey }[] = [
  { brand: /toyota/i, model: /^corolla/i, key: "corolla" },
  { brand: /toyota/i, model: /^rav\s*-?4/i, key: "rav4" },
  { brand: /bmw/i, model: /^x3\b/i, key: "bmwX3" },
  { brand: /bmw/i, model: /^x2\b/i, key: "bmwX2" },
  { brand: /volkswagen|^vw$/i, model: /^polo/i, key: "polo" },
  { brand: /renault/i, model: /^clio/i, key: "clio" },
  { brand: /skoda|škoda/i, model: /^octavia/i, key: "octavia" },
  { brand: /tesla/i, model: /^model\s*3/i, key: "tesla" },
  { brand: /audi/i, model: /^a4\b/i, key: "audiA4" },
];

// kind of car from the model name (the database has no body type)
const VAN = /trafic|transit|vito|sprinter|master|kangoo|caddy|transporter|multivan|jumper|boxer|ducato|berlingo|vivaro|v-class|minibus/i;
const EV = /model [3sxy]|id\.?\d|zoe|leaf|ioniq|ev\d|e-golf|e-208|mach-e|enyaq|taycan|polestar|electric/i;
const SUV = /rav4|^x[1-7]\b|^q[2-8]\b|tiguan|kodiaq|karoq|qashqai|cr-?v|sportage|tucson|3008|5008|duster|kuga|captur|xc[4-9]0|touareg|range|land|jeep|niro|gl[abce]\b/i;
const SALOON = /octavia|superb|passat|jetta|arteon|corolla|camry|avensis|civic|accord|insignia|mondeo|talisman|laguna|elantra|optima|leon|toledo|508|408|mazda\s*6|giulia/i;
const PREMIUM = /bmw|mercedes|audi|volvo|lexus|jaguar|porsche|alfa/i;

// photos of similar cars, by kind (two different models of the same kind get different photos when possible)
const SIMILAR: Record<"van" | "ev" | "premiumSuv" | "suv" | "premium" | "saloon" | "hatch", PhotoKey[]> = {
  van: ["van"],
  ev: ["tesla"],
  premiumSuv: ["bmwX2", "bmwX3"],
  suv: ["rav4"],
  premium: ["audiA4"],
  saloon: ["octavia", "corolla"],
  hatch: ["polo", "clio"],
};

export type CarLike = { brand: string; model: string; seats?: number };

/** Photo of a car: its model when we have it, otherwise a similar car. */
export function photoFor(car: CarLike): Photo & { similar: boolean } {
  const model = car.model.trim();
  const exact = EXACT.find((e) => e.brand.test(car.brand) && e.model.test(model));
  if (exact) return { ...PHOTOS[exact.key], similar: false };
  let kind: keyof typeof SIMILAR;
  if ((car.seats ?? 5) >= 7 || VAN.test(model)) kind = "van";
  else if (EV.test(model) || /tesla/i.test(car.brand)) kind = "ev";
  else if (SUV.test(model)) kind = PREMIUM.test(car.brand) ? "premiumSuv" : "suv";
  else if (PREMIUM.test(car.brand)) kind = "premium";
  else if (SALOON.test(model)) kind = "saloon";
  else kind = "hatch";
  const options = SIMILAR[kind];
  const hash = [...`${car.brand} ${model}`.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
  return { ...PHOTOS[options[hash % options.length]], similar: true };
}

const BASE = "https://images.unsplash.com/";

/** Address of a photo cropped to `ratio` (width / height), `width` pixels wide. */
export function photoUrl(photo: Photo, width: number, ratio = 3 / 2): string {
  const crop = photo.fy === undefined ? "crop=entropy" : `crop=focalpoint&fp-x=0.5&fp-y=${photo.fy}`;
  return `${BASE}${photo.id}?auto=format&fit=crop&${crop}&w=${width}&h=${Math.round(width / ratio)}&q=70`;
}

/** Address of the whole photo (not cropped), `width` pixels wide. */
export function fullPhotoUrl(photo: Photo, width: number): string {
  return `${BASE}${photo.id}?auto=format&fit=max&w=${width}&q=72`;
}

/** All the photos used, for the credits. */
export const PHOTO_CREDITS: Photo[] = [...Object.values(PHOTOS), HERO_PHOTO];
