import React, { memo, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { Colors } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';

export const unstable_settings = { anchor: 'index' };

const TAB_ORDER = ['index', 'swipe', 'toolkit', 'study', 'profile'] as const;
const VISIBLE_TABS = new Set<string>(TAB_ORDER);
const DOCK_PADDING = 6;

const TabBarItem = memo(function TabBarItem({
  routeName,
  label,
  accessibilityLabel,
  focused,
  avatarUri,
  userName,
  onPress,
  onLongPress,
}: {
  routeName: string;
  label: string;
  accessibilityLabel?: string;
  focused: boolean;
  avatarUri?: string;
  userName?: string;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const iconColor = focused ? Colors.white : 'rgba(255, 255, 255, 0.72)';
  const renderIcon = () => {
    if (routeName === 'index') {
      return <MaterialCommunityIcons name={focused ? 'home-variant' : 'home-variant-outline'} size={21} color={iconColor} />;
    }
    if (routeName === 'swipe') {
      return <MaterialCommunityIcons name={focused ? 'account-multiple' : 'account-multiple-outline'} size={21} color={iconColor} />;
    }
    if (routeName === 'toolkit') {
      return <MaterialCommunityIcons name={focused ? 'toolbox' : 'toolbox-outline'} size={21} color={iconColor} />;
    }
    if (routeName === 'study') {
      return <MaterialCommunityIcons name="book-open-variant" size={21} color={iconColor} />;
    }
    return (
      <View style={[styles.avatarRing, focused && styles.avatarRingFocused]}>
        {avatarUri ? (
          <Avatar key={avatarUri} uri={avatarUri} name={userName} size={20} />
        ) : (
          <MaterialCommunityIcons name={focused ? 'account' : 'account-outline'} size={20} color={iconColor} />
        )}
      </View>
    );
  };

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={(state) => {
        const hovered = 'hovered' in state ? Boolean((state as { hovered?: boolean }).hovered) : false;
        return [
          styles.tabItem,
          Platform.OS === 'web' && styles.tabItemWeb,
          !focused && hovered && styles.tabItemHover,
          state.pressed && styles.tabItemPressed,
        ];
      }}
    >
      {renderIcon()}
    </Pressable>
  );
});

function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets: barInsets }: BottomTabBarProps) {
  const safeAreaInsets = useSafeAreaInsets();
  const insets = barInsets ?? safeAreaInsets;
  const reduceMotion = useReducedMotion();
  const { user } = useApp();
  const [barWidth, setBarWidth] = useState(0);

  const visibleRoutes = state.routes
    .filter((route) => {
      if (!VISIBLE_TABS.has(route.name)) return false;
      const opts = descriptors[route.key]?.options as { hidden?: boolean; href?: string | null } | undefined;
      return opts?.hidden !== true && opts?.href !== null;
    })
    .sort((a, b) => TAB_ORDER.indexOf(a.name as (typeof TAB_ORDER)[number]) - TAB_ORDER.indexOf(b.name as (typeof TAB_ORDER)[number]));

  const activeRouteKey = state.routes[state.index]?.key;
  const activeIndex = Math.max(0, visibleRoutes.findIndex((route) => route.key === activeRouteKey));
  const innerWidth = Math.max(0, barWidth - DOCK_PADDING * 2);
  const slotWidth = visibleRoutes.length > 0 ? innerWidth / visibleRoutes.length : 0;

  const pillX = useSharedValue(0);
  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = activeIndex * slotWidth;
    pillX.value = reduceMotion
      ? targetX
      : withSpring(targetX, { damping: 17, stiffness: 210, mass: 0.72 });
  }, [activeIndex, pillX, reduceMotion, slotWidth]);

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  if (!visibleRoutes.length) return null;

  return (
    <View pointerEvents="box-none" style={[styles.dockOverlay, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={[styles.dock, Platform.OS === 'web' && styles.dockGlassWeb]}
      >
        {slotWidth > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.activePill, { width: slotWidth }, pillAnimatedStyle]}>
            <View style={styles.activeTopBeam} />
          </Animated.View>
        ) : null}

        {visibleRoutes.map((route, idx) => {
          const { options } = descriptors[route.key];
          const label = typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title || route.name;
          const focused = idx === activeIndex;

          const handlePress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const handleLongPress = () => {
            emitter.emit({ type: 'tabLongPress', target: route.key });
          };

          return (
            <TabBarItem
              key={route.key}
              routeName={route.name}
              label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              focused={focused}
              avatarUri={user.avatar}
              userName={user.name}
              onPress={handlePress}
              onLongPress={handleLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, animation: 'fade' }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home, community feed',
        }}
      />
      <Tabs.Screen
        name="swipe"
        options={{
          title: 'Connect',
          tabBarAccessibilityLabel: 'Connect, student collaboration discovery',
        }}
      />
      <Tabs.Screen
        name="toolkit"
        options={{
          title: 'Toolkit',
          tabBarAccessibilityLabel: 'Toolkit, tools and student discounts',
        }}
      />
      <Tabs.Screen
        name="study"
        options={{
          title: 'Study',
          tabBarAccessibilityLabel: 'Study, academic resources',
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile, student portfolio',
        }}
      />
      <Tabs.Screen name="chat" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 6,
    zIndex: 40,
  },
  dock: {
    width: '100%',
    maxWidth: 460,
    height: 62,
    borderRadius: 999,
    paddingHorizontal: DOCK_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.65,
    shadowRadius: 24,
    elevation: 16,
    position: 'relative',
  },
  dockGlassWeb: {
    backdropFilter: 'blur(20px)',
    boxShadow: '0 14px 38px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255, 255, 255, 0.08)',
  } as any,
  activePill: {
    position: 'absolute',
    left: DOCK_PADDING,
    top: DOCK_PADDING,
    bottom: DOCK_PADDING,
    borderRadius: 999,
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
  },
  activeTopBeam: {
    width: 14,
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    marginTop: 3,
  },
  tabItem: {
    flex: 1,
    minWidth: 44,
    height: '100%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  tabItemWeb: {
    transitionProperty: 'background-color, transform, opacity',
    transitionDuration: '120ms',
    cursor: 'pointer',
  } as any,
  tabItemHover: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabItemPressed: {
    transform: [{ scale: 0.94 }],
  },
  avatarRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  avatarRingFocused: {
    borderColor: Colors.white,
  },
});
