import { getAppDatabase } from '../../data/db/appDatabase';
import { createBillRepository } from '../../data/repositories/billRepository';

export const billRepository = createBillRepository(getAppDatabase);
