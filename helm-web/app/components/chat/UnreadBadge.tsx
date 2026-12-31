/** How many messages are new. */
export default function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ffc845] px-1.5 text-xs font-semibold text-ink">{count > 99 ? "99+" : count}</span>;
}
