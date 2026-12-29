export function totals(
  items: { price: number; cost: number }[],
  discount = 0,
  fees = 0,
) {
  const subtotal = items.reduce((sum, i) => sum + i.price, 0),
    cost = items.reduce((sum, i) => sum + i.cost, 0);
  if (
    discount > subtotal ||
    !items.length ||
    [subtotal, cost, discount, fees].some(
      (n) => !Number.isSafeInteger(n) || n < 0,
    )
  )
    throw new RangeError("Nominal atau diskon tidak valid.");
  const total = subtotal - discount + fees;
  if (!Number.isSafeInteger(total))
    throw new RangeError("Total terlalu besar.");
  let running = 0,
    assigned = 0;
  const portions = items.map((i, index) => {
    running += i.price;
    const target = Number(
      (BigInt(total) * BigInt(subtotal ? running : index + 1)) /
        BigInt(subtotal || items.length),
    );
    const net = target - assigned;
    assigned = target;
    return net;
  });
  return { subtotal, total, cost, profit: total - cost, portions };
}
export const paymentState = (paid: number, total: number) =>
  paid === total ? "Paid" : paid ? "Partial" : "Unpaid";
