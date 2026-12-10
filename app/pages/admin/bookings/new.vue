<script setup lang="ts">
const { backTo, prefill } = readNewBookingQuery(useRoute().query);

useHead({ title: "Novo agendamento" });
</script>

<template>
  <PanelBookingForm
    title="Novo agendamento"
    :back-to="backTo"
    :prefill="prefill"
    submit-label="Agendar"
    pending-label="Agendando…"
  />
</template>
