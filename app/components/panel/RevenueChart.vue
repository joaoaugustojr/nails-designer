<script setup lang="ts">
const props = defineProps<{
  period: "week" | "month" | "year";
  buckets: { key: string; cents: number }[];
}>();

const MONTH_DAY_LABEL_STEP = 5;

const selectedKey = ref<string | null>(null);
watch(
  () => props.buckets,
  () => (selectedKey.value = null),
);

const maxCents = computed(() => Math.max(1, ...props.buckets.map(({ cents }) => cents)));
function fullLabel(key: string) {
  if (props.period === "year") return dateParts(`${key}-01`).longMonth;
  return formatDayWithWeekday(key);
}

function axisLabel(key: string, index: number) {
  if (props.period === "year") return dateParts(`${key}-01`).month;
  if (props.period === "week") return dateParts(key).weekday;
  const isLabeled = index === 0 || (index + 1) % MONTH_DAY_LABEL_STEP === 0;
  return isLabeled ? String(dateParts(key).day) : "";
}

const barHeight = (cents: number) => `${(cents / maxCents.value) * 100}%`;

const selected = computed(() => props.buckets.find(({ key }) => key === selectedKey.value));
const caption = computed(() =>
  selected.value
    ? `${fullLabel(selected.value.key)} · ${formatPrice(selected.value.cents)}`
    : "Toque numa barra para ver o valor",
);
</script>

<template>
  <div class="flex flex-col gap-3">
    <p
      class="text-sm font-semibold"
      :class="{ 'text-muted-foreground': !selected }"
      aria-live="polite"
    >
      {{ caption }}
    </p>
    <div class="flex h-40 items-end gap-0.5">
      <button
        v-for="bucket in buckets"
        :key="bucket.key"
        type="button"
        class="flex h-full min-w-0 flex-1 items-end"
        :aria-label="`${fullLabel(bucket.key)}: ${formatPrice(bucket.cents)}`"
        :aria-pressed="bucket.key === selectedKey"
        @click="selectedKey = bucket.key"
      >
        <span
          class="w-full rounded-t-[3px] transition-opacity"
          :class="[
            bucket.cents ? 'bg-primary' : 'bg-border',
            selectedKey && bucket.key !== selectedKey ? 'opacity-40' : '',
          ]"
          :style="{ height: bucket.cents ? barHeight(bucket.cents) : '2px' }"
        />
      </button>
    </div>
    <div class="flex gap-0.5" aria-hidden="true">
      <span
        v-for="(bucket, index) in buckets"
        :key="bucket.key"
        class="min-w-0 flex-1 text-center text-[11px] whitespace-nowrap text-muted-foreground"
      >
        {{ axisLabel(bucket.key, index) }}
      </span>
    </div>
  </div>
</template>
