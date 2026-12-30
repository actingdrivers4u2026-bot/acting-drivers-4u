import Logo from "./Logo";

/** The big logo block at the top of the landing, login, OTP and name pages. */
export default function Brand({ tagline }: { tagline: string }) {
  return (
    <div className="brand">
      <Logo bg="#ffc928" />
      <b>Acting Drivers 4U</b>
      <small>{tagline}</small>
    </div>
  );
}
