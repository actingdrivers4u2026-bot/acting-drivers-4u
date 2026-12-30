/** Pickup to drop as a two-dot timeline. */
export default function Route({ from, to, fromLabel, toLabel }: { from: string; to: string; fromLabel: string; toLabel: string }) {
  return (
    <ol className="rvroute">
      <li>
        <small>{fromLabel}</small>
        <b>{from}</b>
      </li>
      <li>
        <small>{toLabel}</small>
        <b>{to}</b>
      </li>
    </ol>
  );
}
