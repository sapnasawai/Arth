import { getAppDatabase } from '../../data/db/appDatabase';
import { createTransferRepository } from '../../data/repositories/transferRepository';

export const transferRepository = createTransferRepository(getAppDatabase);
