import { PLAN_LIMITS, PLANS_FOR_SALE, type Usage } from '@commit/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { ensurePurchases, purchasesAvailable } from '../billing';
import { useMe, useSubscription, useSyncSubscription, useUsage } from '../queries';
import { colors, space } from '../theme';
import { Button, ErrorMessage, Loading, Notice, Screen, styles, T } from '../ui';

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const bytes = (n: number) => (n >= GB ? `${+(n / GB).toFixed(1)} GB` : `${Math.round(n / MB)} MB`);
const num = (n: number) => n.toLocaleString();

/** RevenueCat entitlement ids are the plan names; packages say which one they unlock via the product id. */
const planOfPackage = (p: PurchasesPackage) =>
  PLANS_FOR_SALE.find((plan) => p.product.identifier.includes(plan));

export default function Plans() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const sub = useSubscription();
  const usage = useUsage();
  const sync = useSyncSubscription();

  const offerings = useQuery({
    queryKey: ['offerings', me.id],
    enabled: purchasesAvailable,
    queryFn: async () => {
      await ensurePurchases(me.id);
      return (await Purchases.getOfferings()).current?.availablePackages ?? [];
    },
  });
  const buy = useMutation({
    mutationFn: async (p: PurchasesPackage) => {
      await ensurePurchases(me.id);
      try {
        await Purchases.purchasePackage(p);
      } catch (e) {
        if ((e as { userCancelled?: boolean }).userCancelled) return; // not an error
        throw e;
      }
      await sync.mutateAsync(); // the server decides the plan, not this screen
    },
  });
  const restore = useMutation({
    mutationFn: async () => {
      await ensurePurchases(me.id);
      await Purchases.restorePurchases();
      await sync.mutateAsync();
    },
  });

  if (sub.isPending || usage.isPending) return <Loading />;
  if (sub.isError || usage.isError)
    return (
      <Screen>
        <ErrorMessage error={sub.error ?? usage.error} />
      </Screen>
    );
  const s = sub.data;
  const expires = s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : null;

  return (
    <Screen>
      <View style={styles.card}>
        <T variant="label">{t('plans.current')}</T>
        <T variant="title">{t(`plans.name.${s.plan}`)}</T>
        {s.status !== 'none' ? (
          <T muted>{t(`plans.status.${s.status}`, { date: expires ?? '' })}</T>
        ) : null}
        {s.managementUrl ? (
          <Button
            variant="link"
            label={t('plans.manage')}
            onPress={() => void Linking.openURL(s.managementUrl!)}
          />
        ) : null}
      </View>

      <UsageCard usage={usage.data} />

      {PLANS_FOR_SALE.map((plan) => {
        const l = PLAN_LIMITS[plan];
        const pkg = offerings.data?.find((p) => planOfPackage(p) === plan);
        const current = s.plan === plan;
        return (
          <View
            key={plan}
            style={[styles.card, current && { borderWidth: 1, borderColor: colors.accentSoft }]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T variant="heading">{t(`plans.name.${plan}`)}</T>
              {pkg ? (
                <T variant="heading">{t('plans.perMonth', { price: pkg.product.priceString })}</T>
              ) : null}
            </View>
            <T muted>{t('plans.limits.commitments', { n: num(l.activeCommitments) })}</T>
            <T muted>{t('plans.limits.ai', { n: num(l.aiOpsPerMonth) })}</T>
            <T muted>{t('plans.limits.shared', { n: num(l.activeSharedCommitments) })}</T>
            <T muted>{t('plans.limits.storage', { size: bytes(l.storageBytes) })}</T>
            {current ? (
              <Notice>{t('plans.yours')}</Notice>
            ) : pkg ? (
              <Button
                label={t('plans.choose', { plan: t(`plans.name.${plan}`) })}
                loading={buy.isPending && buy.variables === pkg}
                disabled={buy.isPending}
                onPress={() => buy.mutate(pkg)}
              />
            ) : null}
          </View>
        );
      })}

      {!purchasesAvailable || !s.billingAvailable ? (
        <Notice>{t('plans.unavailable')}</Notice>
      ) : offerings.isPending ? (
        <Loading />
      ) : offerings.data?.length === 0 ? (
        <Notice>{t('plans.noProducts')}</Notice>
      ) : null}
      <ErrorMessage error={offerings.error ?? buy.error ?? restore.error ?? sync.error} />

      {purchasesAvailable && s.billingAvailable ? (
        <>
          <Button
            variant="secondary"
            label={t('plans.restore')}
            loading={restore.isPending}
            onPress={() => restore.mutate()}
          />
          <T variant="caption" muted>
            {t('plans.legal')}
          </T>
        </>
      ) : null}
    </Screen>
  );
}

function UsageCard({ usage }: { usage: Usage }) {
  const { t } = useTranslation();
  const rows = [
    ['commitments', num(usage.used.activeCommitments), num(usage.limits.activeCommitments)],
    ['ai', num(usage.used.aiOpsPerMonth), num(usage.limits.aiOpsPerMonth)],
    ['shared', num(usage.used.activeSharedCommitments), num(usage.limits.activeSharedCommitments)],
    ['storage', bytes(usage.used.storageBytes), bytes(usage.limits.storageBytes)],
  ] as const;
  return (
    <View style={[styles.card, { gap: space.xs }]}>
      <T variant="label">{t('plans.usage')}</T>
      {rows.map(([k, used, limit]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T muted>{t(`plans.usageRow.${k}`)}</T>
          <T>{`${used} / ${limit}`}</T>
        </View>
      ))}
    </View>
  );
}
