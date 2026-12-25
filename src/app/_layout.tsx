import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Font from 'expo-font';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppProvider } from '../context/AppContext';
import { AuthProvider } from '../context/AuthContext';
import { Colors } from '../constants/theme';
import { ChatPush } from '../components/chat/ChatPush';
import { AppDialogHost } from '../components/ui/AppDialogHost';

export default function RootLayout() {
  const [fontsReady, setFontsReady] = useState(
    () => Font.isLoaded('ionicons') && Font.isLoaded('material-community')
  );

  useEffect(() => {
    if (fontsReady) return;
    let active = true;
    const webCssReadyTimer = Platform.OS === 'web'
      ? setTimeout(() => {
          if (active && Font.isLoaded('ionicons') && Font.isLoaded('material-community')) {
            setFontsReady(true);
          }
        }, 3500)
      : null;
    const fallbackTimer = setTimeout(() => {
      if (active) setFontsReady(true);
    }, 15000);

    const loadIconFonts = async () => {
      try {
        await Font.loadAsync({
          ...Ionicons.font,
          ...MaterialCommunityIcons.font,
        });
      } catch {
        // Ignore transient web font timeout rejections; CSS @font-face rules remain active.
      } finally {
        if (active) setFontsReady(true);
      }
    };

    void loadIconFonts();
    return () => {
      active = false;
      if (webCssReadyTimer) clearTimeout(webCssReadyTimer);
      clearTimeout(fallbackTimer);
    };
  }, [fontsReady]);

  if (!fontsReady) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style="light" />
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider><AppProvider>
        <ChatPush />
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            // One consistent push transition on iOS and Android; modals rise from the bottom.
            animation: 'ios_from_right',
            headerStyle: {
              backgroundColor: Colors.background,
            },
            headerTintColor: Colors.textPrimary,
            headerTitleStyle: {
              fontWeight: '700',
              fontSize: 17,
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
            options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="academic-library/index" options={{ headerShown: false }} />
          <Stack.Screen name="study-hub" options={{ headerShown: false }} />
          <Stack.Screen name="academic-library/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="academic-library/viewer/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="ideahub/[id]" options={{ headerShown: false }} />
          <Stack.Screen
            name="ideahub/submit"
            options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="teams/index" options={{ headerShown: false }} />
          <Stack.Screen name="teams/mine" options={{ headerShown: false }} />
          <Stack.Screen name="teams/[id]" options={{ headerShown: true, title: 'Team Details' }} />
          <Stack.Screen
            name="teams/create"
            options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="teams/create-v2" options={{ headerShown: false }} />
          <Stack.Screen name="opportunities/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="notifications/index" options={{ headerShown: false }} />
          <Stack.Screen name="community/[kind]/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="chat-rooms/index" options={{ headerShown: true, title: 'Topic Chat Rooms' }} />
          <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="chat/room/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="messages" options={{ headerShown: false }} />
          <Stack.Screen name="search/index" options={{ headerShown: false }} />
          <Stack.Screen name="hashtag/[tag]" options={{ headerShown: false }} />
          <Stack.Screen name="settings/index" options={{ headerShown: false }} />
          <Stack.Screen name="settings/records" options={{ headerShown: false }} />
          <Stack.Screen name="profile/connections" options={{ headerShown: false }} />
          <Stack.Screen name="profile/follow-requests" options={{ headerShown: false }} />
          <Stack.Screen name="profile/add-work" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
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
          <Stack.Screen name="share-resource" options={{ headerShown: true, title: 'Share Study PDF', presentation: 'modal', animation: 'slide_from_bottom' }} />
        </Stack>
        <AppDialogHost />
        </AppProvider></AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
