import React from 'react';
import { Tabs } from 'expo-router/tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Typography } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';
import { View } from 'react-native';

export const unstable_settings = { initialRouteName: 'swipe' };

export default function TabLayout() {
  const { user } = useApp();
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          paddingTop: 4,
          paddingBottom: 4,
          minHeight: 64,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: Typography.semiBold,
          marginBottom: 0,
        },
        tabBarItemStyle: { minHeight: 48, minWidth: 44, paddingVertical: 2 },
      }}
    >
      <Tabs.Screen
        name="swipe"
        options={{
          title: 'Connect',
          tabBarAccessibilityLabel: 'Connect, student collaboration discovery',
          tabBarIcon: ({ focused }) => <MaterialCommunityIcons name="account-multiple-outline" size={22} color={focused ? Colors.primary : Colors.textMuted} />,
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home, community feed',
          tabBarIcon: ({ focused }) => <MaterialCommunityIcons name="home-variant-outline" size={22} color={focused ? Colors.primary : Colors.textMuted} />,
        }}
      />
      <Tabs.Screen
        name="toolkit"
        options={{
          title: 'Toolkit',
          tabBarAccessibilityLabel: 'Toolkit, tools and student discounts',
          tabBarIcon: ({ focused }) => <MaterialCommunityIcons name="toolbox-outline" size={22} color={focused ? Colors.primary : Colors.textMuted} />,
        }}
      />
      <Tabs.Screen
        name="study"
        options={{
          title: 'Study',
          tabBarAccessibilityLabel: 'Study, academic resources',
          tabBarIcon: ({ focused }) => <MaterialCommunityIcons name="book-open-variant" size={22} color={focused ? Colors.primary : Colors.textMuted} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile, student portfolio',
          tabBarIcon: ({ focused }) => <View style={{ width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: focused ? 1.5 : 0, borderColor: focused ? Colors.primary : 'transparent' }}>
            {user.avatar ? <Avatar key={user.avatar} uri={user.avatar} name={user.name} size={22} /> : <MaterialCommunityIcons name="account-outline" size={22} color={focused ? Colors.primary : Colors.textMuted} />}
          </View>,
        }}
      />
      <Tabs.Screen name="chat" options={{ href: null }} />
    </Tabs>
  );
}
