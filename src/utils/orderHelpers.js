import Product from '../models/Product.js';

export async function restoreOrderStock(order) {
  await Promise.all(
    order.items.map((item) => {
      if (!item.product) return Promise.resolve();
      return Product.updateOne(
        { _id: item.product },
        { $inc: { stock: item.quantity } }
      );
    })
  );
}
