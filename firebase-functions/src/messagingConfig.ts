// Shared options for every messaging callable function.
// Keep the region next to your Firestore database (europe-west2) to cut latency,
// and cap instances so a traffic spike (or abuse) cannot run up a surprise bill.
// If you change REGION, change MESSAGING_REGION in src/services/messaging.ts to match.
export const MESSAGING_CALLABLE_OPTIONS = {
  region: 'europe-west2',
  maxInstances: 10,
};
