/**
 * Turns a spoken deadline ("by Friday", "kal tak", "15th Jan") into a calendar
 * date, relative to the day the meeting happened. Plain code, not an LLM: the
 * same words always give the same date. Returns null when the phrase names no
 * date ("before the demo"), so Helm never invents a deadline.
 */
const DAY = 86_400_000;

const WEEKDAYS: [RegExp, number][] = [
  [/\b(sunday|ravivar|itvaar|itwar|nyayiru|gnayiru)\b/, 0],
  [/\b(monday|somvar|somwar|thingal)\b/, 1],
  [/\b(tuesday|tues|mangalvar|mangalwar|sevvai)\b/, 2],
  [/\b(wednesday|budhvar|budhwar|budhan)\b/, 3],
  [/\b(thursday|thurs|guruvar|guruwar|viyazhan)\b/, 4],
  [/\b(friday|shukravar|shukrawar|velli)\b/, 5],
  [/\b(saturday|shanivar|shaniwar|sani)\b/, 6],
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const COUNT: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  oru: 1, rendu: 2, moonu: 3,
};
const COUNT_RE = `(\\d{1,3}|${Object.keys(COUNT).join("|")})`;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

function validDate(y: number, m: number, d: number): number | null {
  const t = Date.UTC(y, m, d);
  const back = new Date(t);
  return back.getUTCMonth() === m && back.getUTCDate() === d ? t : null;
}

/** The meeting's calendar day in India, as UTC midnight. */
function referenceDay(meetingDate: string | Date): number {
  if (typeof meetingDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(meetingDate)) {
    return Date.parse(meetingDate + "T00:00:00Z");
  }
  const day = new Date(meetingDate).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return Date.parse(day + "T00:00:00Z");
}

export function resolveDeadline(raw: string | null | undefined, meetingDate: string | Date): string | null {
  if (!raw?.trim()) return null;
  const s = raw.toLowerCase().replace(/[,.]/g, " ").replace(/\s+/g, " ").trim();
  const ref = referenceDay(meetingDate);
  const refDate = new Date(ref);
  const y = refDate.getUTCFullYear();
  const dow = refDate.getUTCDay();
  let m: RegExpMatchArray | null;

  // No year said: the next such date, unless it only just passed (then it is overdue).
  const nearest = (month: number, day: number): string | null => {
    const t = validDate(y, month, day);
    if (t !== null && t >= ref - 30 * DAY) return iso(t);
    const next = validDate(y + 1, month, day);
    return next === null ? null : iso(next);
  };

  // Explicit dates first
  if ((m = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) {
    const t = validDate(+m[1], +m[2] - 1, +m[3]);
    return t === null ? null : iso(t);
  }
  if ((m = s.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/))) {
    const [d, mo] = [+m[1], +m[2] - 1]; // Indian order: day/month
    if (!m[3]) return nearest(mo, d);
    const t = validDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], mo, d);
    return t === null ? null : iso(t);
  }
  const dayMonth = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH_RE}\\b(?: (\\d{4}))?`));
  const monthDay = s.match(new RegExp(`\\b${MONTH_RE} (\\d{1,2})(?:st|nd|rd|th)?\\b(?: (\\d{4}))?`));
  if (dayMonth || monthDay) {
    const [d, name, yr] = dayMonth ? [dayMonth[1], dayMonth[2], dayMonth[3]] : [monthDay![2], monthDay![1], monthDay![3]];
    const mo = MONTHS.indexOf(name.slice(0, 3));
    if (!yr) return nearest(mo, +d);
    const t = validDate(+yr, mo, +d);
    return t === null ? null : iso(t);
  }

  // Relative days
  if (/\b(day after tomorrow|parso|parson|parsoon|naalai marunaal|nalanniki)\b/.test(s)) return iso(ref + 2 * DAY);
  if (/\b(tomorrow|tmrw|kal|naalaikku|nalaikku|naalai|nalai|nalaiku)\b/.test(s)) return iso(ref + DAY);
  if (/\b(today|tonight|eod|end of (the )?day|aaj|innikku|inniki|indru)\b/.test(s)) return iso(ref);

  if ((m = s.match(new RegExp(`\\b${COUNT_RE} (?:more )?(day|days|din|naal|week|weeks|hafte|hafta|vaaram|month|months|mahine)\\b`)))) {
    const n = COUNT[m[1]] ?? +m[1];
    if (/^(month|mahine)/.test(m[2])) {
      const last = new Date(Date.UTC(y, refDate.getUTCMonth() + n + 1, 0)).getUTCDate();
      return iso(Date.UTC(y, refDate.getUTCMonth() + n, Math.min(refDate.getUTCDate(), last)));
    }
    return iso(ref + n * (/^(week|haft|vaaram)/.test(m[2]) ? 7 : 1) * DAY);
  }

  const isNext = /\b(next|agle|agla|adutha)\b/.test(s);
  const mondayThisWeek = ref - ((dow + 6) % 7) * DAY;
  for (const [re, target] of WEEKDAYS) {
    if (!re.test(s)) continue;
    // "next Friday" = Friday of next week; plain "Friday" = the coming one.
    if (isNext) return iso(mondayThisWeek + (7 + ((target + 6) % 7)) * DAY);
    return iso(ref + ((target - dow + 7) % 7 || 7) * DAY);
  }

  if (/\bweekend\b/.test(s)) return iso(mondayThisWeek + (isNext ? 13 : 6) * DAY);
  if (/\b(week|hafte|hafta|vaaram)\b/.test(s)) {
    if (isNext) return iso(mondayThisWeek + 11 * DAY); // Friday of next week
    const friday = mondayThisWeek + 4 * DAY;
    if (/\b(this|end of|is)\b/.test(s)) return iso(friday >= ref ? friday : mondayThisWeek + 6 * DAY);
  }
  if (/\bmonth\b|\bmahine\b/.test(s) && /\b(end|this|next|is|agle)\b/.test(s)) {
    return iso(Date.UTC(y, refDate.getUTCMonth() + (isNext ? 2 : 1), 0));
  }
  if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/)) || (m = s.match(/\b(\d{1,2}) tareekh\b/))) {
    const month = refDate.getUTCMonth();
    for (let i = 0; i < 3; i++) {
      const t = validDate(y + Math.floor((month + i) / 12), (month + i) % 12, +m[1]);
      if (t !== null && t >= ref) return iso(t);
    }
  }
  return null;
}
