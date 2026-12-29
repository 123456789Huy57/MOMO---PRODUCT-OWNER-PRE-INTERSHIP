export type TxType =
  | 'payment' // MoMo payment to a merchant
  | 'paylater' // payment made with Ví Trả Sau
  | 'transfer_out' // transfer to another person
  | 'transfer_own' // transfer between the user's own accounts
  | 'topup' // top-up into the wallet
  | 'withdraw' // withdrawal to a bank account
  | 'refund' // money returned for an earlier payment
  | 'manual'; // off-MoMo spending added by the user (cash, bank card)

export type TxSource = 'momo' | 'manual';

export interface Transaction {
  id: string;
  amount: number; // positive dong; refunds are positive too, their effect is negative
  type: TxType;
  source: TxSource;
  occurredAt: string; // ISO instant
  notSpending?: boolean; // user marked a transfer as not spending (BR03)
  billId?: string | null; // set when the payment settles a recurring bill (BR05)
}

export interface PlannedBill {
  billId: string;
  name: string;
  dueDay: number; // 1..31
  amount: number;
  kept: boolean; // user kept it in set-up (FR04)
}

export interface Plan {
  month: string; // YYYY-MM
  budget: number; // B
  goal: number; // G
  bills: PlannedBill[];
  /** Budget and goal that applied before each change this month (BR10). */
  past?: PlanVersion[];
  /** First day the card was on this month. Earlier days never had an amount. Missing means day 1. */
  startedOn?: string;
}

export interface PlanVersion {
  changedOn: string; // YYYY-MM-DD; these values applied to the days before it
  budget: number;
  goal: number;
}

export interface WeeklyEstimate {
  answeredOn: string; // YYYY-MM-DD (a Sunday)
  range: EstimateRange;
}

export type EstimateRange = 'none' | 'under200' | '200to500' | '500to1000';

export type CardState = 'notsetup' | 'normal' | 'low' | 'usedup' | 'exhausted';

export interface DayResult {
  date: string;
  B: number;
  G: number;
  S: number; // counted spending from day 1 until yesterday, bills paid and `estimated` included
  R: number; // kept bills not yet paid this month
  D: number; // days left including today
  E: number; // today's reserve for off-MoMo spending
  refunded: number; // refunds today above what was spent before them; back in the month (BR02)
  estimated: number; // part of S that comes from the weekly estimate, not from a transaction (BR11)
  covered: number; // spending written down today that the weekly estimate already holds
  cover: number; // how much more could be written down today before it lowers `remaining`
  left: number; // B - G - S - R + refunded
  allowance: number; // A, rounded down to 1,000đ, never negative
  spentToday: number; // counted day-to-day spending today (bill payments excluded)
  remaining: number; // allowance - spentToday (may be negative internally)
  state: CardState;
}
