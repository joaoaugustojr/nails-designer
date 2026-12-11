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

  const { data: revenue } = await useFetch("/api/admin/revenue", {
    query: computed(() => ({ period: period.value, date: requestedDate.value })),
  });

  const title = computed(() => {
    if (!revenue.value) return "";
    const { period: shownPeriod, start, end, today } = revenue.value;
    const year = start.slice(0, 4);
    if (shownPeriod === "day") return formatAgendaDay(start, today);
    if (shownPeriod === "week") return formatDayRange(start, addDays(end, -1));
    if (shownPeriod === "month") return `${dateParts(start).longMonth} ${year}`;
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
    return navigateTo({ query: { period: value, date: requestedDate.value } });
  }

  function goToPeriod(direction: -1 | 1) {
    if (!revenue.value) return;
    const date = direction < 0 ? revenue.value.previousStart : revenue.value.end;
    return navigateTo({ query: { period: period.value, date } });
  }

  return {
    revenue,
    period,
    title,
    totalCents,
    averageCents,
    changePercent,
    selectPeriod,
    goToPeriod,
  };
}
