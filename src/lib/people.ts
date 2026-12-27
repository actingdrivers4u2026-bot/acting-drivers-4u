/** Chose Driver but have not sent the registration: their numbers, admins left out. */
export function notRegistered(wanting: string[], registered: string[], admins: string[]) {
  const out = new Set([...admins, ...registered]);
  return [...new Set(wanting)].filter((m) => !out.has(m));
}

/**
 * How many people can book (customers) and how many are drivers. Admins are neither, and a driver is never
 * also counted as a customer. `wanting` chose Driver at sign-up and have not sent the registration yet.
 */
export function countPeople(users: string[], registered: string[], wanting: string[], admins: string[]) {
  const admin = new Set(admins);
  const done = new Set(registered.filter((m) => !admin.has(m)));
  const notSubmitted = new Set(notRegistered(wanting, registered, admins));
  const customers = new Set(users.filter((m) => !admin.has(m) && !done.has(m) && !notSubmitted.has(m)));
  return { customers: customers.size, drivers: done.size + notSubmitted.size, notSubmitted: notSubmitted.size };
}
