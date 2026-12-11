<script setup lang="ts">
import { type DateValue, parseDate } from "@internationalized/date";

const props = defineProps<{
  date: string;
  title: string;
  summary: string;
  maxDate?: string;
  isDateDisabled?: (date: string) => boolean;
}>();
const emit = defineEmits<{ select: [date: string] }>();

const isOpen = ref(false);
const selected = computed(() => parseDate(props.date));
const max = computed(() => (props.maxDate ? parseDate(props.maxDate) : undefined));

const isDisabled = (day: DateValue) => props.isDateDisabled?.(day.toString()) ?? false;

function pick(value: DateValue | undefined) {
  if (!value) return;
  isOpen.value = false;
  emit("select", value.toString());
}
</script>

<template>
  <Popover v-model:open="isOpen">
    <PanelPickerTrigger :title="title" :summary="summary" label="Escolher o dia no calendário" />
    <PopoverContent class="w-auto p-0" align="center">
      <Calendar
        :model-value="selected"
        :default-placeholder="selected"
        :max-value="max"
        :is-date-disabled="isDisabled"
        locale="pt-BR"
        class="[--cell-size:--spacing(10)]"
        @update:model-value="pick"
      />
    </PopoverContent>
  </Popover>
</template>
