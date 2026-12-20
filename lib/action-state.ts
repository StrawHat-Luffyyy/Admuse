/** What a form's server action returns: nothing, or one message to show. */
export type ActionState = {
  error?: string;
  /** Set when the plan has no room for the request: how many it has room for, and whether a bigger plan helps. */
  limit?: { left: number; canUpgrade: boolean };
};
