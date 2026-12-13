export const AGREEMENT_STATES = [
  'draft',
  'awaiting_confirmation',
  'confirmed',
  'disputed',
  'cancelled',
] as const;
export const FULFILLMENT_STATES = [
  'not_started',
  'in_progress',
  'waiting_on_dependency',
  'completed',
] as const;

export type AgreementState = (typeof AGREEMENT_STATES)[number];
export type FulfillmentState = (typeof FULFILLMENT_STATES)[number];
export interface CommitmentState {
  agreement: AgreementState;
  fulfillment: FulfillmentState;
}

export const TRANSITION_ACTIONS = [
  'request_confirmation',
  'confirm',
  'dispute',
  'cancel',
  'start',
  'wait',
  'resume',
  'complete',
  'reopen',
] as const;
export type TransitionAction = (typeof TRANSITION_ACTIONS)[number];

type Rule =
  | { dimension: 'agreement'; from: readonly AgreementState[]; to: AgreementState }
  | { dimension: 'fulfillment'; from: readonly FulfillmentState[]; to: FulfillmentState };

const RULES: Record<TransitionAction, Rule> = {
  request_confirmation: {
    dimension: 'agreement',
    from: ['draft', 'disputed'],
    to: 'awaiting_confirmation',
  },
  // A personal commitment with no counterparty can be confirmed straight from draft.
  confirm: {
    dimension: 'agreement',
    from: ['draft', 'awaiting_confirmation', 'disputed'],
    to: 'confirmed',
  },
  dispute: { dimension: 'agreement', from: ['awaiting_confirmation', 'confirmed'], to: 'disputed' },
  cancel: {
    dimension: 'agreement',
    from: ['draft', 'awaiting_confirmation', 'confirmed', 'disputed'],
    to: 'cancelled',
  },
  start: { dimension: 'fulfillment', from: ['not_started'], to: 'in_progress' },
  wait: {
    dimension: 'fulfillment',
    from: ['not_started', 'in_progress'],
    to: 'waiting_on_dependency',
  },
  resume: { dimension: 'fulfillment', from: ['waiting_on_dependency'], to: 'in_progress' },
  complete: {
    dimension: 'fulfillment',
    from: ['not_started', 'in_progress', 'waiting_on_dependency'],
    to: 'completed',
  },
  reopen: { dimension: 'fulfillment', from: ['completed'], to: 'in_progress' },
};

export type TransitionResult =
  { ok: true; state: CommitmentState } | { ok: false; reason: 'CANCELLED' | 'INVALID_FROM_STATE' };

/** Pure state machine. Agreement and fulfillment are separate dimensions; a cancelled commitment is frozen. */
export function applyTransition(
  state: CommitmentState,
  action: TransitionAction,
): TransitionResult {
  if (state.agreement === 'cancelled') return { ok: false, reason: 'CANCELLED' };
  const rule = RULES[action];
  if (rule.dimension === 'agreement') {
    if (!rule.from.includes(state.agreement)) return { ok: false, reason: 'INVALID_FROM_STATE' };
    return { ok: true, state: { ...state, agreement: rule.to } };
  }
  if (!rule.from.includes(state.fulfillment)) return { ok: false, reason: 'INVALID_FROM_STATE' };
  return { ok: true, state: { ...state, fulfillment: rule.to } };
}

/** "Active" counts toward plan limits and appears on the dashboard. */
export function isActive(state: CommitmentState): boolean {
  return state.agreement !== 'cancelled' && state.fulfillment !== 'completed';
}
