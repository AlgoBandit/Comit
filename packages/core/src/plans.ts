/** Single source of plan limits; see documentation/ENTITLEMENT_MATRIX.md. Enforced on the server only. */
export const PLANS = ['free', 'plus', 'premium', 'family', 'business'] as const;
export type Plan = (typeof PLANS)[number];

export interface PlanLimits {
  activeCommitments: number;
  aiOpsPerMonth: number;
  activeSharedCommitments: number;
  storageBytes: number;
  members: number;
}

const MB = 1024 ** 2;
const GB = 1024 ** 3;

export const PLAN_LIMITS: Readonly<Record<Plan, PlanLimits>> = {
  free: {
    activeCommitments: 50,
    aiOpsPerMonth: 20,
    activeSharedCommitments: 5,
    storageBytes: 100 * MB,
    members: 1,
  },
  plus: {
    activeCommitments: 1_000,
    aiOpsPerMonth: 500,
    activeSharedCommitments: 100,
    storageBytes: 5 * GB,
    members: 1,
  },
  premium: {
    activeCommitments: 5_000,
    aiOpsPerMonth: 2_000,
    activeSharedCommitments: 500,
    storageBytes: 20 * GB,
    members: 1,
  },
  family: {
    activeCommitments: 10_000,
    aiOpsPerMonth: 3_000,
    activeSharedCommitments: 500,
    storageBytes: 30 * GB,
    members: 5,
  },
  business: {
    activeCommitments: 5_000,
    aiOpsPerMonth: 2_000,
    activeSharedCommitments: 500,
    storageBytes: 20 * GB,
    members: 3,
  },
};
