// «boundary» ListingForm (employee, admin) — use cases "Create listing" (/listings/new) and
// "Update listing" (/listings/:id/edit), with the preview of the card customers will see.
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import CarPhoto from "../components/CarPhoto";
import Icon from "../components/Icon";
import ListingCard from "../components/ListingCard";
import Plate from "../components/Plate";
import { listingsApi } from "../data/listingsApi";
import type { CarOption, ListingCar, ListingDetails, ListingStatus } from "../data/listingsApi";

type FormValues = { carId: string; price: string; description: string; status: ListingStatus };
type Errors = Partial<Record<keyof FormValues, string>>;
const MAX_DESCRIPTION = 2000;

function validate(v: FormValues, editing: boolean, car: CarOption | undefined, listingId: number | null): Errors {
  const e: Errors = {};
  if (!editing && !v.carId) e.carId = "Choose the car of the listing.";
  const price = Number(v.price.replace(",", "."));
  if (!v.price.trim()) e.price = "Enter the price per day.";
  else if (!Number.isFinite(price) || price <= 0) e.price = "The price must be a number greater than 0.";
  else if (price > 10000) e.price = "The price cannot be more than €10,000 per day.";
  else if (!/^\d+([.,]\d{1,2})?$/.test(v.price.trim())) e.price = "Use at most 2 decimals (for example 45.50).";
  if (v.description.length > MAX_DESCRIPTION) e.description = `At most ${MAX_DESCRIPTION} characters.`;
  if (v.status === "published" && car?.published_listing_id && car.published_listing_id !== listingId) {
    e.status = "This car already has a published listing. Choose Unpublished, or unpublish the other listing first.";
  }
  return e;
}

export default function ListingForm() {
  const { id } = useParams();
  const editing = id !== undefined;
  const listingId = editing ? Number(id) : null;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [cars, setCars] = useState<CarOption[]>([]);
  const [listing, setListing] = useState<ListingDetails | null>(null);
  const [values, setValues] = useState<FormValues>({
    carId: searchParams.get("carId") ?? "", price: "", description: "", status: "published",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    Promise.all([listingsApi.carOptions(), listingId !== null ? listingsApi.get(listingId) : Promise.resolve(null)])
      .then(([options, l]) => {
        if (ignore) return;
        setCars(options);
        if (l) {
          setListing(l);
          setValues({
            carId: String(l.car.id),
            price: String(Number(l.price)),
            description: l.description ?? "",
            status: l.status === "published" ? "published" : "unpublished", // a draft is saved as unpublished
          });
        }
      })
      .catch((e: Error) => !ignore && setLoadError(e.message))
      .finally(() => !ignore && setLoading(false));
    return () => { ignore = true; };
  }, [listingId]);

  const option = cars.find((c) => String(c.id) === values.carId);
  const previewCar: ListingCar | null = listing?.car ?? option ?? null;

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setSaveError("");
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validate(values, editing, option, listingId);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setSaving(true);
    const data = {
      price: Number(values.price.replace(",", ".")),
      description: values.description.trim(),
      status: values.status,
    };
    try {
      if (listingId !== null) {
        await listingsApi.update(listingId, data);
        navigate("/listings", { state: { toast: "Listing saved" } });
      } else {
        await listingsApi.create({ ...data, car_id: Number(values.carId) });
        navigate("/listings", { state: { toast: "Listing created" } });
      }
    } catch (err) {
      setSaveError((err as Error).message);
      setSaving(false);
    }
  };

  if (loading) return <div className="loading"><span className="spinner" /> Loading…</div>;
  if (loadError) {
    return (
      <div className="panel empty-state">
        <Icon name="alert" />
        <h3>The listing could not be opened</h3>
        <p>{loadError}</p>
        <Link to="/listings" className="btn btn--secondary">Back to the listings</Link>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <Link to="/listings" className="back-link"><Icon name="chevronLeft" /> Listings</Link>
          <h1>{editing ? "Edit listing" : "Create listing"}</h1>
          <p>What customers read in the catalogue: the car, the price per day and the rental conditions.</p>
        </div>
      </div>

      <div className="form-with-preview">
        <form className="panel panel__body stack" onSubmit={submit} noValidate>
          {saveError && <p className="alert alert--danger" role="alert"><Icon name="alert" />{saveError}</p>}

          {editing && listing ? (
            <div className="field">
              <span className="field__label">Car</span>
              <div className="row">
                <CarPhoto car={listing.car} size="thumb" className="car-thumb" />
                <strong>{listing.car.brand} {listing.car.model}</strong>
                <span className="muted">{listing.car.year}</span>
                <Plate value={listing.car.plate} />
              </div>
              <span className="field__hint">The car of a listing cannot be changed. Create another listing for another car.</span>
            </div>
          ) : (
            <label className="field">
              <span className="field__label">Car</span>
              <select className="select" value={values.carId} aria-invalid={Boolean(errors.carId) || undefined}
                onChange={(e) => set("carId", e.target.value)}>
                <option value="">Choose a car</option>
                {cars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand} {c.model} ({c.plate}){c.published_listing_id ? ", already listed" : ""}
                    {c.status === "maintenance" ? ", in maintenance" : ""}
                  </option>
                ))}
              </select>
              {errors.carId && <span className="field__error">{errors.carId}</span>}
              {cars.length === 0 && <span className="field__hint">The fleet is empty: register a car first (Cars page).</span>}
            </label>
          )}

          <label className="field">
            <span className="field__label">Price per day (EUR, without VAT)</span>
            <input className="input input--short" inputMode="decimal" value={values.price} placeholder="45"
              aria-invalid={Boolean(errors.price) || undefined} onChange={(e) => set("price", e.target.value)} />
            {errors.price && <span className="field__error">{errors.price}</span>}
          </label>

          <label className="field">
            <span className="field__label">Description and rental conditions <span className="field__optional">(optional)</span></span>
            <textarea className="textarea" rows={5} value={values.description}
              aria-invalid={Boolean(errors.description) || undefined} onChange={(e) => set("description", e.target.value)} />
            <span className="field__hint">
              Fuel level on return, gearbox, minimum driver age… ({values.description.length}/{MAX_DESCRIPTION})
            </span>
            {errors.description && <span className="field__error">{errors.description}</span>}
          </label>

          <fieldset className="fieldset">
            <legend className="field__label">Status</legend>
            <div className="choice-list choice-list--inline">
              <label className="choice">
                <input type="radio" name="status" checked={values.status === "published"} onChange={() => set("status", "published")} />
                <span>
                  <span className="choice__title">Published</span>
                  <span className="choice__text">Customers can see and book it</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="status" checked={values.status === "unpublished"} onChange={() => set("status", "unpublished")} />
                <span>
                  <span className="choice__title">Unpublished</span>
                  <span className="choice__text">Saved, but hidden from customers</span>
                </span>
              </label>
            </div>
            {errors.status && <span className="field__error">{errors.status}</span>}
            {option?.status === "maintenance" && values.status === "published" && (
              <span className="field__hint">The car is in maintenance: the listing stays hidden until the car is available again.</span>
            )}
          </fieldset>

          <div className="form-actions form-actions--start">
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? <span className="spinner" /> : <Icon name="save" />} {editing ? "Save changes" : "Create listing"}
            </button>
            <Link to="/listings" className="btn btn--secondary">Cancel</Link>
          </div>
        </form>

        <aside className="preview" aria-label="Preview">
          <span className="preview__label">How customers will see it</span>
          {previewCar ? (
            <>
              <ListingCard listing={{ car: previewCar, price: values.price.replace(",", ".") || "0", description: values.description.trim() || null }} />
              {values.status !== "published" && <p className="preview__text">Unpublished: only the staff can see it.</p>}
            </>
          ) : (
            <div className="preview__empty">Choose a car to see the preview.</div>
          )}
        </aside>
      </div>
    </>
  );
}
