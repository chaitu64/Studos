import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../../../constants/theme';
import { faviconFailed, faviconLoaded, markFaviconFailed, markFaviconLoaded, resolveFaviconSource } from '../utils/favicon';

export function getFaviconUrl(website: string) {
  return resolveFaviconSource(website)?.uri ?? null;
}
export function AiToolLogo({ name, website, large = false }: { name: string; website: string; large?: boolean }) {
  const uri = useMemo(() => getFaviconUrl(website), [website]);
  const [localFailed, setLocalFailed] = useState(() => Boolean(uri && faviconFailed(uri)));
  const imageFailed = localFailed || Boolean(uri && faviconFailed(uri));
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  return <View style={[styles.box, large && styles.large]}>{uri && !imageFailed ? <Image source={{ uri, cache: faviconLoaded(uri) ? 'force-cache' : 'default' }} onLoad={() => markFaviconLoaded(uri)} onError={() => { markFaviconFailed(uri); setLocalFailed(true); }} style={large ? styles.imageLarge : styles.image} resizeMode="contain"/> : <Text style={[styles.initials, large && styles.initialsLarge]}>{initials}</Text>}</View>;
}
const styles = StyleSheet.create({ box: { width: 46, height: 46, borderRadius: 14, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, large: { width: 92, height: 92, borderRadius: 25 }, image: { width: 30, height: 30 }, imageLarge: { width: 62, height: 62 }, initials: { color: Colors.primary, fontSize: 14, fontWeight: Typography.bold }, initialsLarge: { fontSize: 28 } });
