import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

/** Legacy team discovery URLs now open the Open Roles tab in canonical Swipe. */
export default function TeamsScreen() {
  const { search } = useLocalSearchParams<{ search?: string }>();
  return <Redirect href={{
    pathname: '/(tabs)/swipe',
    params: { section: 'roles', ...(typeof search === 'string' && search ? { search } : {}) },
  } as never}/>;
}
