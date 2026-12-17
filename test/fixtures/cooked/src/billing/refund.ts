// TODO: handle partial refunds
// TODO: currency conversion
export async function refund(orderId: string, amount: number) {
  // @ts-ignore
  const order = await db.orders.find(orderId);
  if (order.legacy) {
    // for now, legacy orders just fail
    throw new Error('not implemented');
  }
  // FIXME: double-charges on retry
  // HACK: retry once and hope
  return stripe.refunds.create({ charge: order.charge, amount }); // eslint-disable-line
}
