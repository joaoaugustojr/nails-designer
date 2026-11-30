<script setup lang="ts">
import { CalendarIcon, CalendarPlusIcon } from "@lucide/vue";

import type { ApiGet } from "~/types/api";

const props = defineProps<{ client: ApiGet<"/api/admin/clients">["items"][number] }>();
const emit = defineEmits<{ cancelNext: []; remove: [] }>();

const { isOwner } = usePanelUser();
const route = useRoute();

const timezone = useStoreTimezone();

const bookingPath = computed(() =>
  newBookingPath({ name: props.client.name, phone: props.client.phone, from: route.fullPath }),
);

const isNew = computed(() => props.client.visits === 0);

const metrics = computed(() => [
  {
    value: String(props.client.visits),
    label: props.client.visits === 1 ? "atendimento" : "atendimentos",
  },
  { value: formatPriceShort(props.client.spentCents), label: "total gasto" },
  {
    value: props.client.lastVisitAt
      ? formatDay(utcToZoned(props.client.lastVisitAt, timezone.value).date)
      : "—",
    label: "último",
  },
]);

const nextVisit = computed(() => {
  if (!props.client.nextVisitAt) return null;
  const { date, minutes } = utcToZoned(props.client.nextVisitAt, timezone.value);
  return [props.client.nextServiceName, formatDayWithWeekday(date), minutesToTime(minutes)]
    .filter(Boolean)
    .join(" · ");
});

const canRemove = computed(() => isOwner.value && !props.client.nextBookingId);

const cancellations = computed(() =>
  props.client.cancellations
    ? plural(props.client.cancellations, "cancelamento", "cancelamentos")
    : null,
);
</script>

<template>
  <SurfaceCard as="article" class="flex flex-col gap-3 p-3.5">
    <div class="flex items-center gap-3">
      <div
        aria-hidden="true"
        class="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-[15px] font-extrabold text-primary"
      >
        {{ initials(client.name) }}
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 class="flex items-center gap-2 text-[15px] font-bold">
          <span class="truncate">{{ client.name }}</span>
          <Badge v-if="isNew" variant="secondary">Nova</Badge>
        </h2>
        <span class="text-[13px] text-muted-foreground">{{ formatPhone(client.phone) }}</span>
      </div>
      <div class="flex shrink-0 gap-2">
        <Button as-child variant="secondary" size="icon-lg" class="text-primary">
          <a
            :href="whatsappUrl(client.phone)"
            target="_blank"
            rel="noopener"
            :aria-label="`Conversar com ${client.name} no WhatsApp`"
          >
            <WhatsappIcon aria-hidden="true" />
          </a>
        </Button>
        <Button as-child variant="secondary" size="icon-lg" class="text-primary">
          <NuxtLink :to="bookingPath" :aria-label="`Agendar para ${client.name}`">
            <CalendarPlusIcon aria-hidden="true" />
          </NuxtLink>
        </Button>
      </div>
    </div>

    <dl class="grid grid-cols-3 gap-2">
      <div
        v-for="metric in metrics"
        :key="metric.label"
        class="flex flex-col-reverse gap-px rounded-[10px] bg-background px-2.5 py-2"
      >
        <dt class="text-[11px] text-muted-foreground">{{ metric.label }}</dt>
        <dd class="text-base font-extrabold">{{ metric.value }}</dd>
      </div>
    </dl>

    <div class="flex items-center justify-between gap-3">
      <span
        v-if="nextVisit"
        class="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-bold text-secondary-foreground"
      >
        <CalendarIcon :size="14" class="shrink-0" aria-hidden="true" />
        <span class="truncate">{{ nextVisit }}</span>
      </span>
      <span v-else class="text-xs text-muted-foreground">Sem agendamento futuro</span>
      <div class="flex shrink-0 items-center gap-3">
        <span v-if="cancellations" class="text-xs text-muted-foreground">{{ cancellations }}</span>
        <Button
          v-if="nextVisit"
          variant="quiet"
          size="inline"
          :aria-label="`Cancelar o próximo atendimento de ${client.name}`"
          @click="emit('cancelNext')"
        >
          Cancelar
        </Button>
        <Button
          v-else-if="canRemove"
          variant="quiet"
          size="inline"
          :aria-label="`Remover ${client.name}`"
          @click="emit('remove')"
        >
          Remover
        </Button>
      </div>
    </div>
  </SurfaceCard>
</template>
