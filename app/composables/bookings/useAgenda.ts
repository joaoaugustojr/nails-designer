export async function useAgenda() {
  const route = useRoute();
  const requestedDate = computed(() =>
    typeof route.query.date === "string" ? route.query.date : undefined,
  );

  const agendaRequest = useFetch("/api/admin/agenda", {
    query: computed(() => ({ date: requestedDate.value })),
  });
  const { data: agenda, refresh } = agendaRequest;
  const confirmCancel = useCancelBooking();

  const title = computed(() =>
    agenda.value ? formatAgendaDay(agenda.value.date, agenda.value.today) : "",
  );

  const summary = computed(() => {
    if (!agenda.value) return "";
    const { bookingCount, workingRanges } = agenda.value;
    const count = plural(bookingCount, "atendimento", "atendimentos");
    if (!workingRanges.length) return `${count} · Fechado`;
    const opens = minutesToTime(workingRanges[0]!.startMinute);
    const closes = minutesToTime(workingRanges.at(-1)!.endMinute);
    return `${count} · ${opens} às ${closes}`;
  });

  const lastDate = computed(() => {
    if (!agenda.value) return "";
    const { lastOpenDate, bookedDates } = agenda.value;
    const lastBooked = bookedDates.at(-1) ?? "";
    return lastBooked > lastOpenDate ? lastBooked : lastOpenDate;
  });
  const isLastDate = computed(() => !!agenda.value && agenda.value.date >= lastDate.value);

  const isClosedDay = (date: string) =>
    !!agenda.value &&
    !isOpenWeekday(date, agenda.value.openWeekdays) &&
    !agenda.value.bookedDates.includes(date);

  function goToDay(offset: number) {
    if (!agenda.value) return;
    return navigateTo({ query: { date: addDays(agenda.value.date, offset) } });
  }

  function goToDate(date: string) {
    return navigateTo({ query: { date } });
  }

  async function cancelBooking(id: number, clientName: string) {
    if (await confirmCancel(id, clientName)) await refresh();
  }

  await agendaRequest;

  return {
    agenda,
    title,
    summary,
    lastDate,
    isLastDate,
    isClosedDay,
    goToDay,
    goToDate,
    cancelBooking,
    refresh,
  };
}
