export const REVENUE_PERIOD_OPTIONS = [
  { value: "day", label: "Dia" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "year", label: "Ano" },
] as const;

type Period = (typeof REVENUE_PERIOD_OPTIONS)[number]["value"];
const DEFAULT_PERIOD: Period = "month";

const isPeriod = (value: unknown): value is Period =>
  REVENUE_PERIOD_OPTIONS.some((option) => option.value === value);

export async function useRevenue() {
  const route = useRoute();
  const period = computed(() =>
    isPeriod(route.query.period) ? route.query.period : DEFAULT_PERIOD,
  );
  const requestedDate = computed(() =>
    typeof route.query.date === "string" ? route.query.date : undefined,
  );

  const timezone = useStoreTimezone();
  const date = computed(() => requestedDate.value ?? todayIn(timezone.value));
  const range = computed(() => revenueRange(period.value, date.value));

  const { data: revenue } = await useFetch("/api/admin/revenue", {
    query: computed(() => ({ period: period.value, date: date.value })),
  });

  const title = computed(() => {
    const { start, end } = range.value;
    const year = start.slice(0, 4);
    if (period.value === "day") return formatAgendaDay(start, todayIn(timezone.value));
    if (period.value === "week") return formatDayRange(start, addDays(end, -1));
    if (period.value === "month") return `${dateParts(start).longMonth} ${year}`;
    return year;
  });

  const totalCents = computed(() =>
    revenue.value ? revenue.value.earnedCents + revenue.value.expectedCents : 0,
  );
  const averageCents = computed(() =>
    revenue.value?.bookingCount ? Math.round(totalCents.value / revenue.value.bookingCount) : 0,
  );
  const changePercent = computed(() => {
    const previous = revenue.value?.previousCents;
    if (!previous) return null;
    return Math.round(((totalCents.value - previous) / previous) * 100);
  });

  function selectPeriod(value: unknown) {
    if (!isPeriod(value)) return;
    return navigateTo({ query: { period: value, date: date.value } });
  }

  function goToDate(date: string) {
    return navigateTo({ query: { period: period.value, date } });
  }

  function goToPeriod(direction: -1 | 1) {
    return goToDate(direction < 0 ? range.value.previousStart : range.value.end);
  }

  return {
    revenue,
    period,
    date,
    title,
    totalCents,
    averageCents,
    changePercent,
    selectPeriod,
    goToPeriod,
    goToDate,
  };
}
