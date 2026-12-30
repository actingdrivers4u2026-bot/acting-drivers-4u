"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { priceForHours } from "@/lib/pricing/engine";
import { useApp } from "./AppProvider";
import Logo from "./Logo";

/** A QR drawn on the device, so no outside service sees the link. */
function Qr({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, { width: 360, margin: 1 }).then((u) => live && setSrc(u)).catch(() => undefined);
    return () => { live = false; };
  }, [text]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={label} width={150} height={150} /> : null;
}

const SERVICES = [
  ["🚗", "Hourly trip", "Shopping, hospital visits, functions, a late night out. Book by the hour and pay for the hours used."],
  ["🧳", "Outstation / multi-day", "Family trips and business travel. Every 24 hours from the start counts as one day."],
  ["⛰️", "Hill station", "Ooty, Kodaikanal, Yercaud and more, with a driver experienced on hill roads."],
  ["👩", "Women drivers", "Prefer a woman at the wheel? Ask for one while booking."],
] as const;

const STEPS = [
  ["Tell us your trip", "Choose the date, time, pickup, drop and your car. You see the price breakup before you book."],
  ["We assign a driver", "You get the driver's name, photo and phone number."],
  ["Enjoy the ride", "The driver drives your car. Pay the driver by cash or UPI after the trip."],
] as const;

const SAFETY = [
  ["🪪", "Checked before approval", "Each driver's licence, ID and photo are reviewed before they can take a trip."],
  ["📄", "Car papers", "The driver confirms the RC and insurance before the trip starts."],
  ["💰", "Clear billing", "The final bill comes from the real start and finish time, line by line."],
  ["⭐", "Ratings", "Rate your driver after every trip, and ask for the same driver again."],
] as const;

/** The home page for someone visiting the website, not using the installed app. English only. */
export default function Landing() {
  const { trEn, cfg, user } = useApp();
  const money = trEn.money;
  // drivers and admins do not book; a logged-in person gets a way into their own pages instead of Login
  const staff = !!(user?.isAdmin || user?.isDriver || user?.driverStatus);
  const account: [string, string] = !user ? ["/login", "Log in"] : user.isAdmin ? ["/admin", "Admin panel"] : staff ? ["/driver", "Driver dashboard"] : ["/bookings", "My bookings"];
  const { androidUrl, iosUrl, phone, email } = cfg.business;
  const [site, setSite] = useState("");
  useEffect(() => setSite(window.location.origin), []);
  const stores = [["Android", androidUrl], ["iPhone", iosUrl]] as const;
  const book = <Link className="btn" href={staff ? account[0] : "/home"}>{staff ? account[1] : "Book a driver"}</Link>;
  const min = cfg.hourly.minHours;
  const night = `${money(cfg.night.perHour)} per hour`;

  const prices = [
    ["Hourly", money(priceForHours(cfg, min).amount), `for ${min} hours`],
    ["One day", money(cfg.fullDay.price), `up to ${cfg.fullDay.hours} hours, then ${money(cfg.fullDay.extraHourRate)} per hour`],
    ["Hill station", money(cfg.hillStation.price), `per day up to ${cfg.hillStation.hours} hours, then ${money(cfg.hillStation.extraHourRate)} per hour`],
  ] as const;

  const faq = [
    ["Whose car is used?", "Yours. We send only the driver. Your car needs a valid RC and insurance."],
    ["Who pays for fuel, tolls and parking?", "You do, as the car owner."],
    ["What about the driver's food and stay?", "That is the car owner's responsibility: food at meal times on long trips and a proper place to sleep on overnight trips, or the cost of both. It is not included in the fare."],
    ["What if I finish earlier than booked?", `An hourly trip is billed for the hours actually used, with a minimum of ${min} hours.`],
    ["Is there a night charge?", `Yes, ${night} for night hours.`],
    ["I need only a one-way drop.", `Choose "Single trip". The driver's return hours and an estimated return fare are added, and shown before you book.`],
    ["How do I pay?", "Pay the driver by cash or UPI when the trip ends."],
  ] as const;

  return (
    <div className="site" lang="en">
      <header>
        <div className="in">
          <Logo bg="#ffc928" />
          <div>
            <b>Acting Drivers 4U</b>
            <small>{trEn.t("tag")}</small>
          </div>
        </div>
      </header>

      <section className="top">
        <div className="in">
          <h2>{trEn.t("tag")}</h2>
          <p>Relax in your own car while a verified acting driver takes the wheel: a few hours in town, outstation trips or the hills.</p>
          {book}
        </div>
      </section>

      <section>
        <div className="in">
          <h3>What we offer</h3>
          <div className="cols four">
            {SERVICES.map(([icon, title, text]) => (
              <div className="box" key={title}><i aria-hidden="true">{icon}</i><b>{title}</b><small>{text}</small></div>
            ))}
          </div>
        </div>
      </section>

      <section className="white">
        <div className="in">
          <h3>How it works</h3>
          <div className="cols three">
            {STEPS.map(([title, text], i) => (
              <div className="box" key={title}><em>{i + 1}</em><b>{title}</b><small>{text}</small></div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="in">
          <h3>Simple prices</h3>
          <div className="cols three">
            {prices.map(([name, price, text]) => (
              <div className="box" key={name}><b>{name}</b><strong>{price}</strong><small>{text}</small></div>
            ))}
          </div>
          <p className="hint">Night charge {night}. <Link href="/package">See all rates</Link> or <Link href="/calculator">calculate a trip</Link>.</p>
        </div>
      </section>

      <section className="white">
        <div className="in">
          <h3>Safe and transparent</h3>
          <div className="cols four">
            {SAFETY.map(([icon, title, text]) => (
              <div className="box" key={title}><i aria-hidden="true">{icon}</i><b>{title}</b><small>{text}</small></div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="in narrow">
          <h3>Common questions</h3>
          {faq.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <section className="white">
        <div className="in">
          <h3>Get the app</h3>
          <div className="stores">
            {stores.map(([name, url]) => (
              <div key={name}>
                <b>{name}</b>
                {url ? (
                  <>
                    <Qr text={url} label={`${name} QR`} />
                    <a className="btn alt" href={url} rel="noopener noreferrer">Download</a>
                  </>
                ) : (
                  <span className="soon">Coming soon</span>
                )}
              </div>
            ))}
            {!androidUrl && !iosUrl && site && (
              <div>
                <Qr text={site} label="QR code for this website" />
                <span className="hint">Scan to open on your phone</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {!staff && (
        <section className="top">
          <div className="in">
            <h3>Drive with us</h3>
            <p>Have a driving licence and want trips near you? Register as a driver and we will review your details.</p>
            {/* someone already logged in cannot use the login page again: Profile has "Become a driver" */}
            <Link className="btn" href={user ? "/profile" : "/login?role=driver"}>Register as a driver</Link>
          </div>
        </section>
      )}

      <footer>
        <div className="in">
          <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">WhatsApp us</a>
          {email && <a href={`mailto:${email}`}>{email}</a>}
          <Link href="/terms">Terms and conditions</Link>
          {!staff && <Link href={account[0]}>{account[1]}</Link>}
        </div>
      </footer>
    </div>
  );
}
