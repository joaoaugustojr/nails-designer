<script setup lang="ts">
import { type DateValue, parseDate } from "@internationalized/date";
import { ChevronLeftIcon, ChevronRightIcon } from "@lucide/vue";

const props = defineProps<{
  period: RevenuePeriod;
  date: string;
  title: string;
  summary: string;
}>();
const emit = defineEmits<{ select: [date: string] }>();

const MONTHS_PER_YEAR = 12;
const YEARS_PER_PAGE = 12;
const DECADE = 10;
const MONDAY = 1;

const isOpen = ref(false);
const range = computed(() => revenueRange(props.period, props.date));
const year = computed(() => Number(range.value.start.slice(0, 4)));
const week = computed(() => ({
  start: parseDate(range.value.start),
  end: parseDate(addDays(range.value.end, -1)),
}));

const PICKER_LABELS = {
  week: "Escolher a semana",
  month: "Escolher o mês",
  year: "Escolher o ano",
} as const;
const label = computed(() => PICKER_LABELS[props.period as keyof typeof PICKER_LABELS]);

const shownYear = ref(year.value);
watch(isOpen, () => (shownYear.value = year.value));
const yearStep = computed(() => (props.period === "year" ? YEARS_PER_PAGE : 1));
const firstShownYear = computed(() => shownYear.value - (shownYear.value % DECADE));

const heading = computed(() =>
  props.period === "year"
    ? `${firstShownYear.value} – ${firstShownYear.value + YEARS_PER_PAGE - 1}`
    : String(shownYear.value),
);

const choices = computed(() => {
  if (props.period === "year") {
    return Array.from({ length: YEARS_PER_PAGE }, (_, index) => {
      const choiceYear = firstShownYear.value + index;
      return { date: `${choiceYear}-01-01`, label: String(choiceYear) };
    });
  }
  return Array.from({ length: MONTHS_PER_YEAR }, (_, index) => {
    const date = `${shownYear.value}-${String(index + 1).padStart(2, "0")}-01`;
    return { date, label: dateParts(date).month };
  });
});

function select(date: string) {
  isOpen.value = false;
  emit("select", date);
}

function pickDay(value: DateValue | undefined) {
  if (value) select(value.toString());
}
</script>

<template>
  <PanelDayPicker
    v-if="period === 'day'"
    :date="date"
    :title="title"
    :summary="summary"
    @select="select"
  />
  <Popover v-else v-model:open="isOpen">
    <PanelPickerTrigger :title="title" :summary="summary" :label="label" />
    <PopoverContent class="w-auto p-0" align="center">
      <RangeCalendar
        v-if="period === 'week'"
        :model-value="week"
        :default-placeholder="week.start"
        :week-starts-on="MONDAY"
        locale="pt-BR"
        @update:start-value="pickDay"
      />
      <div v-else class="flex w-72 flex-col gap-3 p-3">
        <div class="flex items-center justify-between">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Anterior"
            @click="shownYear -= yearStep"
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <span class="text-sm font-medium">{{ heading }}</span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Próximo"
            @click="shownYear += yearStep"
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <Button
            v-for="choice in choices"
            :key="choice.date"
            :variant="choice.date === range.start ? 'default' : 'ghost'"
            :aria-pressed="choice.date === range.start"
            class="h-11 capitalize"
            @click="select(choice.date)"
          >
            {{ choice.label }}
          </Button>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>
