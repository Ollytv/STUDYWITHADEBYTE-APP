// functions/src/index.ts
export { sendNotificationToAll, sendNotificationToUser, sendNotificationToSegment } from './callable';
export { processScheduledCampaigns } from './scheduled';
export { joinSquad } from './joinSquad';
export { getSquadPreview } from './getSquadPreview';
export { onByteCompleted } from './onByteCompleted';
export { sendChatMessage } from './sendChatMessage';
export { sendConnectionRequest } from './sendConnectionRequest';
export { ensureDirectConversation } from './ensureDirectConversation';
export { respondToGroupInvite } from './respondToGroupInvite';
export { createStudyGroup, inviteToStudyGroup } from './studyGroups';

// Premium and payments
export { startTrial, createPremiumCheckout } from './premium';
export { bachsWebhook } from './bachsWebhook';

// Admin panel
export {
  adminGetOverview,
  adminSetBilling,
  adminFindUser,
  adminGrantPremium,
  adminRevokePremium,
  adminVerifyEmail,
  adminSetUserDisabled,
} from './adminTools';

// QR class attendance
export {
  qrCreateCourse, qrGetDailyCode, qrManageSession, qrSubmitScan, qrRepCheckIn,
} from './qrAttendance';
export { qrRequestRepAccess, adminListQrReps, adminSetQrRep } from './qrReps';
