import { z } from "zod";

const decimalIntent = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "Nilai harus berupa angka non-negatif");

const checkoutItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
});

export const checkoutInputSchema = z
  .object({
    clientRequestId: z.string().uuid(),
    items: z.array(checkoutItemSchema).min(1).max(100),
    discount: z
      .object({
        type: z.enum(["FIXED", "PERCENTAGE"]),
        value: decimalIntent,
      })
      .nullable(),
    taxRateOverride: decimalIntent.nullable(),
    shippingCost: decimalIntent,
    paymentMethod: z.enum(["CASH", "QRIS"]),
    amountPaid: decimalIntent.optional(),
    note: z.string().trim().max(1_000).optional(),
    customerId: z.string().uuid().optional(),
  })
  .superRefine((input, context) => {
    if (input.paymentMethod === "CASH" && input.amountPaid === undefined) {
      context.addIssue({
        code: "custom",
        path: ["amountPaid"],
        message: "Uang diterima wajib diisi untuk pembayaran tunai",
      });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutInputSchema>;
export type CheckoutItem = CheckoutInput["items"][number];

export type CheckoutActionResult = {
  success: boolean;
  message: string;
  transactionId?: string;
  transactionNumber?: string;
  status?: string;
  total?: string;
  snapToken?: string;
  retryRequired?: boolean;
};

export type RecoveryAttempt = { clientRequestId: string; paymentMethod: "CASH" | "QRIS" };
export type RecoveryResult = {kind:"missing"|"unavailable"} | {kind:"found"; transactionId:string; status:string};
