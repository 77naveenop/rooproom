import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../common/middleware/auth';
import { adminCatalogueRouter } from './admin.catalogue.routes';
import { adminOperationsRouter } from './admin.operations.routes';
import { adminGrowthRouter } from './admin.growth.routes';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);
adminRouter.use('/', adminCatalogueRouter);
adminRouter.use('/', adminOperationsRouter);
adminRouter.use('/', adminGrowthRouter);
