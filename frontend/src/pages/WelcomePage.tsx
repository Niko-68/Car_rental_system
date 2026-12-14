// Welcome page of the visitors (not signed in): hero with a car photo and the car search of the UI mock-up,
// cars free today, brands of the catalogue, how renting works and why rent with us.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BrandTiles, CarsSection, HowItWorks, PhotoHero, SearchCard } from "../components/HomeParts";
import Icon from "../components/Icon";
import type { IconName } from "../components/Icon";
import { getRole } from "../auth";
import { listingsApi } from "../data/listingsApi";
import type { Listing } from "../data/listingsApi";
import { addDays, todayIso, weekdayDate } from "../format";

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "euro", title: "Transparent pricing", text: "No hidden fees. You see the full price before you book." },
  { icon: "calendar", title: "Flexible booking", text: "Reserve online in minutes and pick the dates that suit you." },
  { icon: "shield", title: "24/7 assistance", text: "Roadside help whenever you need it, day or night." },
];

export default function WelcomePage() {
  const [freeToday, setFreeToday] = useState<Listing[]>([]);
  const [all, setAll] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [todayLabel] = useState(() => weekdayDate(new Date()));

  useEffect(() => {
    const today = todayIso();
    Promise.all([
      listingsApi.browse({ start: today, end: addDays(today, 1), sort: "price-asc" }),
      listingsApi.browse(),
    ])
      .then(([free, every]) => {
        setFreeToday(free.filter((l) => l.car.status === "available").slice(0, 3)); // not out on a rental now
        setAll(every);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PhotoHero>
        <h1 className="hero__title">Pick up a car around the corner.</h1>
        <p className="hero__lede">
          Daily car rental made simple. Choose a car, send your booking online and drive away once we confirm it.
        </p>
        <SearchCard />
      </PhotoHero>

      <div className="container">
        <CarsSection
          icon="calendarCheck"
          title="Free right now"
          subtitle={`Cars you can take today, ${todayLabel}`}
          listings={freeToday}
          loading={loading}
          error={error}
          empty="All the cars are booked today. Try other dates."
          actions={<Link to="/browse">See all cars</Link>}
        />

        {all.length > 0 && (
          <section className="section" aria-labelledby="brands-title">
            <div className="section__head">
              <h2 id="brands-title">Choose by brand</h2>
              <Link to="/browse">See all cars</Link>
            </div>
            <BrandTiles listings={all} />
          </section>
        )}

        <HowItWorks signedIn={getRole() !== null} />

        <section className="section" aria-labelledby="why-title">
          <h2 id="why-title">Why rent with us</h2>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <article key={f.title} className="feature">
                <Icon name={f.icon} />
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
