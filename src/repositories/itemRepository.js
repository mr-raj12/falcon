import { deriveStatus } from '../itemModel.js';

export class DuplicateSkuError extends Error {
  constructor(message = 'Item with this sku already exists.') {
    super(message);
    this.name = 'DuplicateSkuError';
  }
}

export function createItemRepository(prisma) {
  return {
    async create(item) {
      try {
        return await prisma.item.create({ data: item });
      } catch (error) {
        if (error?.code === 'P2002') {
          throw new DuplicateSkuError();
        }

        throw error;
      }
    },

    async list({ status } = {}) {
      const where = status ? { status } : undefined;

      return prisma.item.findMany({
        where,
        orderBy: [
          { created_at: 'desc' },
          { sku: 'asc' }
        ]
      });
    },

    async getBySku(sku) {
      return prisma.item.findUnique({ where: { sku } });
    },

    async updateBySku(sku, patch) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.item.findUnique({ where: { sku } });
        if (!existing) {
          return null;
        }

        const nextQuantity = Object.prototype.hasOwnProperty.call(patch, 'quantity')
          ? patch.quantity
          : existing.quantity;

        const updated = await tx.item.update({
          where: { sku },
          data: {
            ...(Object.prototype.hasOwnProperty.call(patch, 'name') ? { name: patch.name } : {}),
            ...(Object.prototype.hasOwnProperty.call(patch, 'category') ? { category: patch.category } : {}),
            quantity: nextQuantity,
            status: deriveStatus(nextQuantity)
          }
        });

        return {
          previous_status: existing.status,
          ...updated
        };
      });
    },

    async deleteBySku(sku) {
      try {
        return await prisma.item.delete({ where: { sku } });
      } catch (error) {
        if (error?.code === 'P2025') {
          return null;
        }

        throw error;
      }
    }
  };
}
