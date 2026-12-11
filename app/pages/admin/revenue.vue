<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from "@lucide/vue";

definePageMeta({
  layout: "panel",
  middleware: () => {
    if (!usePanelUser().isOwner.value) return navigateTo("/admin");
  },
});
useHead({ title: "Faturamento" });

const {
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
} = await useRevenue();

const countLabel = computed(() =>
  plural(revenue.value?.bookingCount ?? 0, "atendimento", "atendimentos"),
);

const chartPeriod = computed(() => {
  const shownPeriod = revenue.value?.period;
  return shownPeriod === "day" ? null : shownPeriod;
});

const changeLabel = computed(() => {
  if (changePercent.value === null) return "Sem faturamento no período anterior";
  const sign = changePercent.value > 0 ? "+" : "";
  return `${sign}${changePercent.value}% em relação ao período anterior`;
});

const stats = computed(() => [
  { label: "Realizado", value: formatPrice(revenue.value?.earnedCents ?? 0) },
  { label: "Previsto", value: formatPrice(revenue.value?.expectedCents ?? 0) },
  { label: "Atendimentos", value: String(revenue.value?.bookingCount ?? 0) },
  { label: "Ticket médio", value: formatPrice(averageCents.value) },
]);
</script>

<template>
  <div>
    <PanelHeader title="Faturamento">
      <template #bottom>
        <ToggleGroup
          type="single"
          variant="outline"
          size="lg"
          :spacing="2"
          class="w-full"
          :model-value="period"
          aria-label="Período"
          @update:model-value="selectPeriod"
        >
          <ToggleGroupItem
            v-for="option in REVENUE_PERIOD_OPTIONS"
            :key="option.value"
            :value="option.value"
            class="flex-1"
          >
            {{ option.label }}
          </ToggleGroupItem>
        </ToggleGroup>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-lg"
            aria-label="Período anterior"
            @click="goToPeriod(-1)"
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <PanelPeriodPicker
            :period="period"
            :date="date"
            :title="title"
            :summary="countLabel"
            @select="goToDate"
          />
          <Button
            variant="outline"
            size="icon-lg"
            aria-label="Próximo período"
            @click="goToPeriod(1)"
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      </template>
    </PanelHeader>

    <div v-if="revenue" class="flex flex-col gap-4 px-5 py-4">
      <SurfaceCard class="flex flex-col gap-1 p-4">
        <span class="text-[13px] text-muted-foreground">Total</span>
        <span class="text-3xl font-extrabold">{{ formatPrice(totalCents) }}</span>
        <span class="text-[13px] text-muted-foreground">{{ changeLabel }}</span>
      </SurfaceCard>

      <div class="grid grid-cols-2 gap-2.5">
        <SurfaceCard v-for="stat in stats" :key="stat.label" class="flex flex-col gap-1 p-4">
          <span class="text-[13px] text-muted-foreground">{{ stat.label }}</span>
          <span class="text-lg font-bold">{{ stat.value }}</span>
        </SurfaceCard>
      </div>

      <SurfaceCard v-if="chartPeriod" class="p-4">
        <PanelRevenueChart :period="chartPeriod" :buckets="revenue.buckets" />
      </SurfaceCard>

      <section class="flex flex-col gap-2.5">
        <PanelSectionTitle>Serviços</PanelSectionTitle>
        <SurfaceCard v-if="revenue.services.length" as="ul" class="divide-y divide-border">
          <li
            v-for="service in revenue.services"
            :key="service.name"
            class="flex items-center justify-between gap-3 p-4"
          >
            <span class="min-w-0">
              <span class="block truncate font-semibold">{{ service.name }}</span>
              <span class="text-[13px] text-muted-foreground">
                {{ plural(service.count, "atendimento", "atendimentos") }}
              </span>
            </span>
            <span class="font-bold">{{ formatPrice(service.cents) }}</span>
          </li>
        </SurfaceCard>
        <p v-else class="py-6 text-center text-sm text-muted-foreground">
          Nenhum atendimento neste período.
        </p>
      </section>
    </div>
  </div>
</template>
