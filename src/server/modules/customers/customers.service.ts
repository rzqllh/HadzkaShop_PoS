import type { CustomersRepository } from "./customers.repository";
import type { CustomerUpdate } from "./customers.schema";
export function customersService(repository: CustomersRepository) {
  return {
    async update(shopId: string, input: CustomerUpdate) {
      const { id, ...data } = input;
      const result = await repository.update(shopId, id, data);
      return result.count === 1 ? repository.findUpdated(shopId, id) : null;
    },
    async remove(shopId: string, id: string) {
      const result = await repository.remove(shopId, id);
      return result.count === 1;
    },
  };
}
