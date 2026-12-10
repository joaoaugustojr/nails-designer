<script setup lang="ts">
const id = Number(useRoute().params.id);
const { data: booking } = await useFetch(`/api/admin/bookings/${id}`);
if (!booking.value)
  throw createError({ statusCode: 404, statusMessage: "Agendamento não encontrado" });

useHead({ title: "Editar agendamento" });
</script>

<template>
  <PanelBookingForm
    v-if="booking"
    title="Editar agendamento"
    :back-to="`/admin?date=${booking.date}`"
    :prefill="booking"
    :booking-id="id"
    submit-label="Salvar"
    pending-label="Salvando…"
  />
</template>
