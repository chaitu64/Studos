import React from 'react';
import { Redirect } from 'expo-router';

/** Preserve the older V2 create URL while keeping one canonical form route. */
export default function CreateV2TeamAlias() {
  return <Redirect href="/teams/create" />;
}
