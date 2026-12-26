import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';

/** Where a figure is written. */
export interface LawRef {
  /** The code, law or decree: "CIDTA". */
  text: string;
  /** Its article, in the numbering of the time: "104 II-3 a" since 2022, "104" before. */
  article: string;
  /** The text that gave the article its present words: "LF 2022 art. 31". */
  writtenBy: string;
}

/** The days a row is in force, both included, as `2026-01-31`. */
export interface Validity {
  from: string;
  /** The last day, or the last one covered by a text that was read. */
  to: string;
}

/** A decimal without its loss in a `number`: `12.21`. */
export type DecimalText = string;

/** Refuses what is not a day of the calendar, 31 February included. */
export function requireDay(day: string): string {
  const time = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day || day < '0001') {
    throw new JibayaError(`${day} is not a day`, 'INVALID_INPUT');
  }
  return day;
}

/** Refuses a day that no text read covers. */
export function requireInForce({ from, to }: Validity, on: string): void {
  if (requireDay(on) < from || on > to) unknownDay(on);
}

/** The row in force on a day. */
export function inForce<T extends { validity: Validity }>(rows: readonly T[], on: string): T {
  requireDay(on);
  return rows.find(({ validity }) => validity.from <= on && on <= validity.to) ?? unknownDay(on);
}

function unknownDay(on: string): never {
  throw new JibayaError(`No text was read for the day ${on}`, 'UNKNOWN_DAY');
}

export const da = (dinars: number): Dinar => Dinar.fromDinars(dinars);
