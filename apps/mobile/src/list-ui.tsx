import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, minTouch, radius, space } from './theme';
import { ErrorMessage, styles, T } from './ui';

/** A paged list with pull-to-refresh, load-more on scroll, and honest empty and error states. */
export function PagedList<T extends { id: string }>({
  query,
  render,
  header,
  empty,
}: {
  query: UseInfiniteQueryResult<{ pages: { items: T[] }[] }>;
  render: (item: T) => ReactElement;
  header: ReactElement;
  empty: string;
}) {
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => render(item)}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ gap: space.md, marginBottom: space.sm }}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        contentContainerStyle={{ padding: space.lg }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={colors.accentSoft}
          />
        }
        ListEmptyComponent={
          query.isPending ? (
            <ActivityIndicator color={colors.accentSoft} />
          ) : query.isError ? (
            <ErrorMessage error={query.error} />
          ) : (
            <T muted>{empty}</T>
          )
        }
        ListFooterComponent={
          query.isFetchingNextPage ? <ActivityIndicator color={colors.accentSoft} /> : undefined
        }
      />
    </SafeAreaView>
  );
}

export function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: minTouch,
        height: minTouch,
        borderRadius: radius.pill,
        backgroundColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="add" size={26} color={colors.onAccent} />
    </Pressable>
  );
}

export function TitleRow({ title, children }: { title: string; children?: ReactElement }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <T variant="title" role="header">
        {title}
      </T>
      {children}
    </View>
  );
}
