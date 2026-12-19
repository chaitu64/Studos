import React, { useEffect, useState } from 'react';
import { View, Image, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Typography } from '../../constants/theme';
import { resolveProfileAvatar } from '../../services/shared/profiles/profileMediaService';

interface AvatarProps {
  uri?: string;
  name?: string;
  size?: number;
  isOnline?: boolean;
  isVerified?: boolean;
  style?: ViewStyle;
}

export const Avatar: React.FC<AvatarProps> = ({
  uri,
  name = 'User',
  size = 40,
  isOnline = false,
  isVerified = false,
  style,
}) => {
  const [failedUri, setFailedUri] = useState<string>();
  const [resolvedImage, setResolvedImage] = useState<{ source: string; uri: string }>();
  const directImageUri = uri && /^(https?:\/\/|file:|data:|blob:)/i.test(uri) ? uri : undefined;
  const imageUri = directImageUri || (resolvedImage && resolvedImage.source === uri ? resolvedImage.uri || undefined : undefined);

  useEffect(() => {
    let active = true;
    if (!uri || directImageUri) return () => { active = false; };
    void resolveProfileAvatar(uri).then(({ url }) => {
      if (active) setResolvedImage({ source: uri, uri: url });
    }).catch((error: unknown) => {
      if (!active) return;
      setResolvedImage({ source: uri, uri: '' });
      if (__DEV__) console.warn('[STUDOS avatar]', error instanceof Error ? error.message : 'Could not resolve profile image.');
    });
    return () => { active = false; };
  }, [directImageUri, uri]);

  const getInitials = (n: string): string => {
    const parts = n.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (parts[0] || 'U').slice(0, 2).toUpperCase();
  };

  const containerStyle: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: 1.5,
    borderColor: imageUri && failedUri !== uri ? Colors.borderLight : 'rgba(255, 255, 255, 0.22)',
    backgroundColor: imageUri && failedUri !== uri ? Colors.surfaceElevated : Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  };

  return (
    <View style={[{ position: 'relative' }, style]}>
      <View style={containerStyle}>
        {imageUri && failedUri !== uri ? (
          <Image
            source={{ uri: imageUri, cache: 'force-cache' }}
            // Keep the clipping on the image as well as its wrapper. This makes
            // avatars circular on native and web renderers alike, including
            // when a caller supplies additional wrapper styles.
            style={{ width: size, height: size, borderRadius: size / 2 }}
            resizeMode="cover"
            onError={() => { if (uri) setFailedUri(uri); }}
          />
        ) : (
          <Text
            style={{
              color: Colors.textOnPrimary,
              fontSize: size * 0.38,
              fontWeight: Typography.bold,
            }}
          >
            {getInitials(name)}
          </Text>
        )}
      </View>

      {isOnline ? (
        <View
          style={[
            styles.onlineBadge,
            {
              width: Math.max(10, size * 0.25),
              height: Math.max(10, size * 0.25),
              borderRadius: Math.max(5, size * 0.125),
            },
          ]}
        />
      ) : null}

      {isVerified && !isOnline ? (
        <View
          style={[
            styles.verifiedBadge,
            {
              width: Math.max(12, size * 0.28),
              height: Math.max(12, size * 0.28),
              borderRadius: Math.max(6, size * 0.14),
            },
          ]}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>✓</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: Colors.success,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: Colors.primary,
    borderWidth: 1.5,
    borderColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
