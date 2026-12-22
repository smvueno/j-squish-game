/** The calendar day on the device's own clock, as days since 1970: it changes at local midnight. */
export const dayNumber = (date: Date): number =>
  Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
