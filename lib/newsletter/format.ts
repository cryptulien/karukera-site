/** `2026-12-29` → « 29 décembre 2026 ». */
export function formatDate(date: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
