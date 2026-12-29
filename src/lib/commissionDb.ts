// Reading and writing commission. Every read copes with a database that does not have the new column and table yet.
import { commissionFor, DEFAULT_RULES, duesOf, ledger, NO_DUES, type CommissionRules, type Dues, type LedgerTrip } from "./commission.ts";
import { countCompletedTrips, dbEnabled, getSetting, rest } from "./db.ts";
import { allPages, chunks } from "./paging.ts";

export const getRules = async (): Promise<CommissionRules> => ({ ...DEFAULT_RULES, ...((await getSetting<CommissionRules>("commission")) ?? {}) });

export interface Payment { amount: number; discount?: number; note: string | null; received_by: string; created_at: string }

async function read<T>(path: string): Promise<T[]> {
  return allPages(async (offset, limit) => (await (await rest(`${path}&limit=${limit}&offset=${offset}`, { cache: "no-store" })).json()) as T[]);
}

/** What each of these drivers owes. Drivers with nothing charged are not in the result. */
export async function duesFor(ids?: number[]): Promise<Map<number, Dues>> {
  const out = new Map<number, Dues>();
  if (!dbEnabled()) return out;
  try {
    const rules = await getRules();
    const parts = ids ? chunks(ids, 200).map((p) => `&driver_id=in.(${p.join(",")})`) : ["&driver_id=not.is.null"];
    const charges = new Map<number, number[]>();
    const paid = new Map<number, number>();
    for (const f of parts) {
      const [c, p] = await Promise.all([
        read<{ driver_id: number; commission: number }>(`bookings?commission=gt.0&select=driver_id,commission&order=trip_finished_at.asc,id.asc${f}`),
        read<{ driver_id: number; amount: number; discount?: number }>(`commission_payments?select=*&order=id.asc${f}`),
      ]);
      for (const x of c) charges.set(x.driver_id, [...(charges.get(x.driver_id) ?? []), Number(x.commission)]);
      for (const x of p) paid.set(x.driver_id, (paid.get(x.driver_id) ?? 0) + Number(x.amount) + Number(x.discount ?? 0));
    }
    for (const [id, list] of charges) out.set(id, duesOf(rules, list, paid.get(id) ?? 0));
  } catch (e) {
    console.error("commission read failed (has the SQL been run?)", e);
  }
  return out;
}

export async function addPayment(driverId: number, amount: number, discount: number, note: string, by: string): Promise<void> {
  await rest("commission_payments", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ driver_id: driverId, amount, ...(discount ? { discount } : {}), note: note || null, received_by: by }) });
}

export interface Account extends Dues { ledger: LedgerTrip[]; charged: number; paid: number; discount: number; payments: Payment[] }

/** One driver's whole commission account from two reads. Trips and payments are newest first and cut to what a screen shows. */
export async function accountFor(driverId: number, rules: CommissionRules): Promise<Account> {
  try {
    const [c, p] = await Promise.all([
      read<{ ref: string; start_date: string; total: number; final_total: number | null; commission: number }>(`bookings?driver_id=eq.${driverId}&commission=gt.0&select=ref,start_date,total,final_total,commission&order=trip_finished_at.asc,id.asc`),
      read<Payment>(`commission_payments?driver_id=eq.${driverId}&select=*&order=id.asc`),
    ]);
    const paid = p.reduce((a, x) => a + Number(x.amount), 0);
    const discount = p.reduce((a, x) => a + Number(x.discount ?? 0), 0);
    const charges = c.map((x) => ({ ref: x.ref, date: x.start_date, total: Number(x.final_total ?? x.total), commission: Number(x.commission) }));
    return {
      ...duesOf(rules, charges.map((x) => x.commission), paid + discount),
      ledger: ledger(charges, paid + discount).reverse().slice(0, 200),
      charged: Math.round(charges.reduce((a, x) => a + x.commission, 0)),
      paid: Math.round(paid),
      discount: Math.round(discount),
      payments: p.slice(-20).reverse(),
    };
  } catch (e) {
    console.error("commission read failed", e);
    return { ...NO_DUES, ledger: [], charged: 0, paid: 0, discount: 0, payments: [] };
  }
}

/** Called when a trip is finished. A failure here never stops the trip from finishing. */
export async function chargeCommission(ref: string, driverId: number, total: number, lines: { key: string; amount?: number }[]): Promise<void> {
  try {
    const completed = await countCompletedTrips(driverId); // this trip included
    const commission = commissionFor(await getRules(), total, lines, completed - 1);
    await rest(`bookings?ref=eq.${encodeURIComponent(ref)}&commission=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ commission }) });
  } catch (e) {
    console.error("commission not saved", ref, e);
  }
}
