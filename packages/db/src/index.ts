export { bootstrapRoles } from "./bootstrap-roles";
export {
  createDbClient,
  type CreateDbClientOptions,
  type DbClient,
  type DbConnection,
  type DbExecutor,
  type DbSchema,
  type DbTransaction
} from "./client";
export {
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  requireDatabaseUrl
} from "./env";
export { runMigrations } from "./migrate";
export {
  createTenantResource,
  createTenantService,
  deleteScheduleBlock,
  listAllWorkingSchedules,
  listTenantBookingsForRange,
  listUpcomingScheduleBlocks,
  replaceWorkingSchedules,
  updateTenantResource,
  updateTenantService,
  type AdminBookingListItem,
  type CreateTenantResourceInput,
  type CreateTenantServiceInput,
  type DeleteScheduleBlockInput,
  type ListAllWorkingSchedulesParams,
  type ListTenantBookingsForRangeParams,
  type ListUpcomingScheduleBlocksParams,
  type ReplaceWorkingScheduleItem,
  type ReplaceWorkingSchedulesInput,
  type UpdateTenantResourceInput,
  type UpdateTenantServiceInput
} from "./repositories/admin";
export {
  createAdminSession,
  createTenantUser,
  findTenantUserByEmail,
  getActiveTenantUserById,
  getPublicTenantById,
  resolveAdminSessionByTokenHash,
  revokeAdminSession,
  type CreateAdminSessionInput,
  type CreateTenantUserInput,
  type FindTenantUserByEmailParams,
  type GetActiveTenantUserByIdParams,
  type ResolvedAdminSession,
  type RevokeAdminSessionInput
} from "./repositories/auth";
export {
  cancelBooking,
  confirmBooking,
  createBooking,
  expirePendingBooking,
  getBookingById,
  getPgErrorCode,
  getPublicTenantBySlug,
  GROUP_CAPACITY_EXHAUSTED_MESSAGE,
  listPublicTenants,
  type CancelBookingInput,
  type ConfirmBookingInput,
  type CreateBookingInput,
  type ExpirePendingBookingInput,
  type ExpirePendingBookingResult,
  type GetBookingByIdInput,
  type PublicTenant
} from "./repositories/bookings";
export {
  getTenantCatalogBySlug,
  getTenantServiceAndResource,
  listBlockingBookingsForRange,
  listOneToOneBlockingBookingsForRange,
  listTenantResources,
  listTenantServices,
  type GetTenantServiceAndResourceParams,
  type ListBlockingBookingsForRangeParams,
  type ListTenantResourcesOptions,
  type TenantCatalog,
  type TenantServiceAndResource
} from "./repositories/catalog";
export {
  claimDueOutboxEvents,
  markOutboxEventFailed,
  markOutboxEventProcessed,
  type ClaimDueOutboxEventsParams,
  type MarkOutboxEventFailedParams,
  type MarkOutboxEventProcessedParams
} from "./repositories/outbox";
export {
  createScheduleBlock,
  listGroupOccupanciesForRange,
  listScheduleBlocksForRange,
  listWorkingSchedulesForDay,
  upsertWorkingSchedules,
  type CreateScheduleBlockInput,
  type GroupOccupancyRangeItem,
  type ListGroupOccupanciesForRangeParams,
  type ListScheduleBlocksForRangeParams,
  type ListWorkingSchedulesForDayParams,
  type ScheduleBlockRangeItem,
  type UpsertWorkingScheduleItem,
  type WorkingScheduleWindow
} from "./repositories/schedules";
export {
  findLatestBookingByCustomerPhone,
  getTenantWhatsAppConfig,
  recordInboundWhatsAppMessageIdempotent,
  recordOutboundWhatsAppMessage,
  reserveTenantWhatsAppQuota,
  resolveTenantIdByWhatsAppPhoneNumberId,
  upsertTenantWhatsAppConfig,
  type FindLatestBookingByCustomerPhoneParams,
  type RecordInboundWhatsAppMessageInput,
  type RecordInboundWhatsAppMessageResult,
  type RecordOutboundWhatsAppMessageInput,
  type ReserveTenantWhatsAppQuotaParams,
  type ReserveTenantWhatsAppQuotaResult,
  type UpsertTenantWhatsAppConfigInput
} from "./repositories/whatsapp";
export {
  ADMIN_USER_ROLES,
  adminSessions,
  bookings,
  groupSessions,
  OUTBOX_EVENT_STATUSES,
  OUTBOX_EVENT_TYPES,
  outboxEvents,
  resources,
  scheduleBlocks,
  services,
  tenants,
  tenantUsers,
  tenantWhatsappConfigs,
  WHATSAPP_MESSAGE_CHANNELS,
  WHATSAPP_MESSAGE_DIRECTIONS,
  WHATSAPP_MESSAGE_STATUSES,
  whatsappMessages,
  workingSchedules,
  type AdminSession,
  type AdminUserRole,
  type Booking,
  type GroupSession,
  type NewAdminSession,
  type NewBooking,
  type NewGroupSession,
  type NewOutboxEvent,
  type NewResource,
  type NewScheduleBlock,
  type NewService,
  type NewTenant,
  type NewTenantUser,
  type NewTenantWhatsAppConfig,
  type NewTenantWhatsappConfig,
  type NewWhatsAppMessage,
  type NewWhatsappMessage,
  type NewWorkingSchedule,
  type OutboxEvent,
  type OutboxEventStatus,
  type OutboxEventType,
  type Resource,
  type ScheduleBlock,
  type Service,
  type Tenant,
  type TenantUser,
  type TenantWhatsAppConfig,
  type TenantWhatsappConfig,
  type WhatsAppMessage,
  type WhatsappMessage,
  type WhatsappMessageChannel,
  type WhatsappMessageDirection,
  type WhatsappMessageStatus,
  type WorkingSchedule
} from "./schema";
export { seedDatabase } from "./seed";
export { isDbTransaction, isValidUuid, withTenant } from "./tenant";
export {
  parseTstzRange,
  serializeTstzRange,
  tstzrange
} from "./types/tstzrange";
