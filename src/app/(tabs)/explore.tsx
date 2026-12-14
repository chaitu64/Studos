import { Redirect } from 'expo-router';

// Preserve the old route for saved links while sending users to the current home.
export default function RetiredExploreRoute() {
  return <Redirect href="/(tabs)/index" />;
}
