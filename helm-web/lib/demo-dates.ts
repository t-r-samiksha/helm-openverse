/** "{{d+4}}" -> "2 January", "{{D+4}}" -> "January 2", "{{i+4}}" -> "2027-01-02". */
export function datesFrom(text: string, today: Date): string {
  return text.replace(/\{\{([dDi])([+-]\d+)\}\}/g, (_, kind: string, days: string) => {
    const at = new Date(today.getTime() + Number(days) * 86_400_000);
    const local = at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    if (kind === "i") return local;
    const month = at.toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", month: "long" });
    const day = Number(local.slice(8));
    return kind === "d" ? `${day} ${month}` : `${month} ${day}`;
  });
}
