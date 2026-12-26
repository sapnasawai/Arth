import {
  captureSourceName,
  parsePaymentNotification,
  type CaptureOptions,
  type RawNotification,
} from '../../core/paymentNotification';
import type { CategoryId, Paise } from '../../core/types';
import type { SqlDatabase, SqlRow } from '../db/SqlDatabase';
import { newId } from '../security/random';
import { insertExpenseWithBalance } from './transactionRepository';

/**
 * Another capture with the same amount this close in time is flagged as a
 * possible duplicate. It's flagged, not dropped: two genuine ₹20 chais can be
 * 90 seconds apart, and silently dropping one would under-count unnoticed.
 */
const NEAR_CAPTURE_MS = 2 * 60 * 1000;
/** A hand-logged spend this close in time with the same amount may be the same payment. */
const POSSIBLE_MANUAL_DUPLICATE_MS = 15 * 60 * 1000;
// Payee text is often third-party personal data (a person's name or phone-based
// UPI ID). It's kept only while pending — the user needs it to recognise the
// payment — and cleared on confirm (the expense has its own merchant) or dismiss.

/** Notifications dated in the future (beyond small clock skew) are rejected. */
const MAX_FUTURE_MS = 5 * 60 * 1000;

export interface PendingCapture {
  id: string;
  sourceApp: string;
  amount: Paise;
  payee: string | null;
  postedAt: string;
  /**
   * Something that may already be this payment: a spend the user logged by
   * hand, or another capture of the same amount moments apart. The UI asks;
   * nothing is ever merged automatically.
   */
  possibleDuplicate: { kind: 'transaction' | 'capture'; id: string } | null;
}

export interface ConfirmCapture {
  categoryId: CategoryId;
  accountId: string;
  merchant: string;
}

export interface CaptureRepository {
  /** Parses raw notifications and stores new captures as pending. Returns how many were added. */
  ingest(notifications: readonly RawNotification[]): Promise<number>;
  /** Captures waiting for the user, newest first. They count in no total yet (O11). */
  listPending(): Promise<PendingCapture[]>;
  /** How many captures are waiting, e.g. for the Home prompt. */
  countPending(): Promise<number>;
  /** Turns a pending capture into a real spend, atomically with its balance change. */
  confirm(id: string, details: ConfirmCapture): Promise<void>;
  /** Marks a pending capture as not a spend; it won't be shown again. */
  dismiss(id: string): Promise<void>;
}

function withinMs(a: string, b: string, ms: number): boolean {
  return Math.abs(Date.parse(a) - Date.parse(b)) <= ms;
}

type CaptureFields = Omit<PendingCapture, 'possibleDuplicate'>;

function rowToCapture(row: SqlRow): CaptureFields {
  const sourcePackage = String(row.source_package);
  return {
    id: String(row.id),
    sourceApp: captureSourceName(sourcePackage),
    amount: Number(row.amount_paise),
    payee: row.payee == null ? null : String(row.payee),
    postedAt: String(row.posted_at),
  };
}

export function createCaptureRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => string = () => new Date().toISOString(),
  options: CaptureOptions = {},
): CaptureRepository {
  async function findPossibleDuplicate(
    db: SqlDatabase,
    capture: CaptureFields,
  ): Promise<PendingCapture['possibleDuplicate']> {
    // Spends logged by hand — not ones created from captures, which are
    // separate payments by definition.
    const manual = (
      await db.execute(
        `SELECT id, occurred_at FROM transactions
         WHERE kind = 'expense' AND amount_paise = ?
           AND id NOT IN (SELECT transaction_id FROM captured_spends WHERE transaction_id IS NOT NULL)`,
        [capture.amount],
      )
    ).rows.find(r =>
      withinMs(
        String(r.occurred_at),
        capture.postedAt,
        POSSIBLE_MANUAL_DUPLICATE_MS,
      ),
    );
    if (manual) {
      return { kind: 'transaction', id: String(manual.id) };
    }
    const nearCapture = (
      await db.execute(
        "SELECT id, posted_at FROM captured_spends WHERE id <> ? AND amount_paise = ? AND status <> 'dismissed'",
        [capture.id, capture.amount],
      )
    ).rows.find(r =>
      withinMs(String(r.posted_at), capture.postedAt, NEAR_CAPTURE_MS),
    );
    return nearCapture ? { kind: 'capture', id: String(nearCapture.id) } : null;
  }

  return {
    async ingest(notifications) {
      const db = await getDb();
      const nowMs = Date.parse(now());
      let added = 0;
      await db.transaction(async sql => {
        for (const raw of notifications) {
          const parsed = parsePaymentNotification(raw, options);
          if (!parsed || Date.parse(parsed.postedAt) - nowMs > MAX_FUTURE_MS) {
            continue; // not a confident completed spend: dropped, never stored
          }
          // The same notification delivered again (re-posted, updated, or the
          // listener reconnecting) is the only thing dropped as a duplicate.
          const exactRepeat = (
            await sql.execute(
              'SELECT 1 FROM captured_spends WHERE source_package = ? AND amount_paise = ? AND posted_at = ?',
              [parsed.sourcePackage, parsed.amount, parsed.postedAt],
            )
          ).rows.length;
          if (exactRepeat > 0) {
            continue;
          }
          await sql.execute(
            `INSERT INTO captured_spends
               (id, source_package, amount_paise, payee, posted_at, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
            [
              newId(),
              parsed.sourcePackage,
              parsed.amount,
              parsed.payee,
              parsed.postedAt,
              now(),
            ],
          );
          added++;
        }
      });
      return added;
    },

    async listPending() {
      const db = await getDb();
      const pending = (
        await db.execute(
          "SELECT * FROM captured_spends WHERE status = 'pending' ORDER BY posted_at DESC",
        )
      ).rows.map(rowToCapture);
      return Promise.all(
        pending.map(async capture => ({
          ...capture,
          possibleDuplicate: await findPossibleDuplicate(db, capture),
        })),
      );
    },

    async countPending() {
      const db = await getDb();
      const { rows } = await db.execute(
        "SELECT COUNT(*) AS n FROM captured_spends WHERE status = 'pending'",
      );
      return Number(rows[0]?.n ?? 0);
    },

    async confirm(id, details) {
      const db = await getDb();
      await db.transaction(async sql => {
        const row = (
          await sql.execute(
            "SELECT * FROM captured_spends WHERE id = ? AND status = 'pending'",
            [id],
          )
        ).rows[0];
        if (!row) {
          throw new RangeError('No pending capture with that id');
        }
        const capture = rowToCapture(row);
        // When it was paid, not when confirmed, but never later than now: a
        // phone clock slightly ahead (ingest allows MAX_FUTURE_MS) must not
        // create a spend dated in the future, which "so far" totals skip.
        const confirmedAt = now();
        const occurredAt = new Date(
          Math.min(Date.parse(capture.postedAt), Date.parse(confirmedAt)),
        ).toISOString();
        const expense = await insertExpenseWithBalance(
          sql,
          {
            amount: capture.amount,
            categoryId: details.categoryId,
            accountId: details.accountId,
            merchant: details.merchant,
            occurredAt,
          },
          confirmedAt,
        );
        await sql.execute(
          "UPDATE captured_spends SET status = 'confirmed', transaction_id = ?, payee = NULL WHERE id = ?",
          [expense.id, id],
        );
      });
    },

    async dismiss(id) {
      const db = await getDb();
      const { rowsAffected } = await db.execute(
        "UPDATE captured_spends SET status = 'dismissed', payee = NULL WHERE id = ? AND status = 'pending'",
        [id],
      );
      if (rowsAffected === 0) {
        throw new RangeError('No pending capture with that id');
      }
    },
  };
}
