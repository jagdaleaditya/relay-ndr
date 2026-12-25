import { z } from "zod";
export function istDay(offset = 0, now = Date.now()) {
  return new Date(now + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function allowed(date: string, now = Date.now()) {
  return (
    z.iso.date().safeParse(date).success &&
    date >= istDay(0, now) &&
    date <= istDay(3, now) &&
    new Date(date).getUTCDay() !== 0
  );
}
