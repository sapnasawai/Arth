import { getAppDatabase } from '../../data/db/appDatabase';
import { createAccountRepository } from '../../data/repositories/accountRepository';

export const accountRepository = createAccountRepository(getAppDatabase);
