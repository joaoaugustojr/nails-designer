<script setup lang="ts">
defineProps<{ title: string; summary: string; label: string }>();
</script>

<template>
  <PopoverTrigger as-child>
    <button
      type="button"
      class="flex min-h-11 flex-1 flex-col items-center justify-center rounded-xl text-center"
      :aria-label="label"
    >
      <span class="text-[15px] font-bold">{{ title }}</span>
      <span class="text-xs text-muted-foreground">{{ summary }}</span>
    </button>
  </PopoverTrigger>
</template>
