import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppProvider } from '../context/AppContext';
import { AuthProvider } from '../context/AuthContext';
import { Colors } from '../constants/theme';
import { ChatPush } from '../components/chat/ChatPush';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider><AppProvider>
        <ChatPush />
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: {
              backgroundColor: Colors.background,
            },
            headerTintColor: Colors.textPrimary,
            headerTitleStyle: {
              fontWeight: '700',
              fontSize: 18,
            },
            headerShadowVisible: false,
            contentStyle: {
              backgroundColor: Colors.background,
            },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="poll/create"
            options={{ headerShown: false, presentation: 'modal' }}
          />
          <Stack.Screen name="academic-library/index" options={{ headerShown: false }} />
          <Stack.Screen name="academic-library/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="academic-library/viewer/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="ideahub/[id]" options={{ headerShown: false }} />
          <Stack.Screen
            name="ideahub/submit"
            options={{ headerShown: false, presentation: 'modal' }}
          />
          <Stack.Screen name="teams/index" options={{ headerShown: false }} />
          <Stack.Screen name="teams/mine" options={{ headerShown: false }} />
          <Stack.Screen name="teams/[id]" options={{ title: 'Team Details' }} />
          <Stack.Screen
            name="teams/create"
            options={{ headerShown: false, presentation: 'modal' }}
          />
          <Stack.Screen name="teams/create-v2" options={{ headerShown: false }} />
          <Stack.Screen name="opportunities/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="notifications/index" options={{ headerShown: false }} />
          <Stack.Screen name="community/[kind]/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="chat-rooms/index" options={{ title: 'Topic Chat Rooms' }} />
          <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="chat/room/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="messages" options={{ headerShown: false }} />
          <Stack.Screen name="search/index" options={{ headerShown: false }} />
          <Stack.Screen name="settings/index" options={{ title: 'Settings & Privacy' }} />
          <Stack.Screen name="settings/records" options={{ headerShown: false }} />
          <Stack.Screen name="profile/connections" options={{ headerShown: false }} />
          <Stack.Screen name="profile/follow-requests" options={{ headerShown: false }} />
          <Stack.Screen name="profile/add-work" options={{ headerShown: false, presentation: 'modal' }} />
          <Stack.Screen name="post/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="student/[type]/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="resource/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="signup" options={{ headerShown: false }} />
          <Stack.Screen name="verify-email" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
          <Stack.Screen name="reset-password" options={{ headerShown: false }} />
          <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
          <Stack.Screen name="share-resource" options={{ title: 'Share Study PDF', presentation: 'modal' }} />
        </Stack>
        </AppProvider></AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
