import type { BillThisMonth } from '../../core/bills';
import { formatInr } from '../../core/money';

export const inr = (paise: number) =>
  formatInr(paise, { showPaise: paise % 100 !== 0 });

/** One line on a bill's state this month, e.g. "Overdue since 5th". */
export function billStatusText(row: BillThisMonth, today: number): string {
  switch (row.status) {
    case 'paid': {
      const diff = row.difference ?? 0;
      const note =
        diff === 0
          ? ''
          : ` · ${inr(Math.abs(diff))} ${
              diff < 0 ? 'less' : 'more'
            } than expected`;
      return `Paid ${inr(row.payment?.actual ?? 0)}${note}`;
    }
    case 'overdue':
      // Arth only knows it wasn't marked paid; autopay may have paid it.
      return `Not marked paid · was due on the ${ordinal(row.dueDay)}`;
    case 'due_today':
      return 'Due today';
    case 'upcoming': {
      const days = row.dueDay - today;
      return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
    }
  }
}

export function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) {
    return `${day}th`;
  }
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`;
}
