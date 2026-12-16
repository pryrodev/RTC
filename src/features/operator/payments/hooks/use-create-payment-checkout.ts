import { useMutation } from "@tanstack/react-query";
import { createPaymentCheckout } from "../api/create-payment-checkout";

export function useCreatePaymentCheckout() {
  return useMutation({ mutationFn: createPaymentCheckout, retry: false });
}
