// Export all services from a central location
export {
  usersService,
  companiesService,
  companyContactsService,
  consultantsService
} from './supabaseService';

export {
  timesheetsService,
  invoicesService,
  consultantPaymentsService
} from './dataServices';

export {
  employeesService,
  employeeSalariesService,
  advancesService
} from './employeeServices';

export {
  commentsService,
  settingsService,
  auditLogsService,
  fileAttachmentsService,
  dashboardService
} from './utilityServices';

export {
  fxRateService
} from './fxRateService';

export {
  invoiceGenerationService
} from './invoiceGenerationService';

export {
  PDFStorageService
} from './pdfStorageService';

export {
  greenCardTrackingService,
  h1bTrackingService
} from './trackingServices';

export {
  csvExportService
} from './csvExportService';

export {
  projectService
} from './projectService';

export {
  userService
} from './userService';

// Re-export types for convenience
export type * from '../types/database';
