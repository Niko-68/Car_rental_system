import { Link } from "react-router-dom";

const features = [
  { icon: "💶", title: "Transparent pricing", text: "No hidden fees. You see the full price before you book." },
  { icon: "📅", title: "Flexible booking", text: "Reserve online in minutes and pick the dates that suit you." },
  { icon: "🛟", title: "24/7 assistance", text: "Roadside help whenever you need it, day or night." },
];

export default function Home() {
  return (
    <>
      <section className="landing-hero">
        <span className="landing-eyebrow">Car rental made simple</span>
        <h1>Welcome to Car Rental</h1>
        <p>The renting of cars has never been easier.</p>
        <div className="landing-cta">
          <Link to="/register" className="btn primary">Get started</Link>
          <Link to="/description" className="btn">Learn more</Link>
        </div>
        <div className="landing-road" aria-hidden="true">
          <span>🚗</span>
        </div>
      </section>

      <section className="landing-features">
        {features.map((f) => (
          <article key={f.title} className="landing-feature">
            <div className="icon" aria-hidden="true">{f.icon}</div>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </section>
    </>
  );
}
