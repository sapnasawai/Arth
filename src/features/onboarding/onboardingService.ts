import { getAppDatabase } from '../../data/db/appDatabase';
import { createOnboardingRepository } from '../../data/repositories/onboardingRepository';

export const onboardingRepository = createOnboardingRepository(getAppDatabase);
