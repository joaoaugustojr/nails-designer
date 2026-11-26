export function useCancelBooking() {
  const { confirmAction } = useConfirmDialog();
  const { data: storeInfo } = useStoreInfo();

  return function cancelBooking(id: number, clientName: string) {
    const canNotifyClient = storeInfo.value?.isWhatsappActive ?? false;
    return confirmAction({
      title: `Cancelar o atendimento de ${clientName}?`,
      description: "O horário volta a ficar livre na agenda.",
      confirmLabel: "Cancelar atendimento",
      pendingLabel: "Cancelando…",
      isDestructive: true,
      toggle: canNotifyClient ? { label: "Avisar a cliente no WhatsApp", isOn: true } : undefined,
      action: async (isToggleOn) => {
        await $fetch(`/api/admin/bookings/${id}/cancel`, {
          method: "POST",
          body: { notifyClient: canNotifyClient && isToggleOn },
        });
      },
    });
  };
}
