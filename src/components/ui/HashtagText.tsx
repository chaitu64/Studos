import React from 'react';
import { Text, type TextProps } from 'react-native';
import { router } from 'expo-router';
import { Colors } from '@/constants/theme';
import { normalizeHashtag } from '@/utils/hashtag';

const HASHTAG_RE = /#[A-Za-z0-9_]+/g;

type Props = TextProps & { children: React.ReactNode };

/** Renders hashtag tokens as links while preserving the surrounding text style. */
export function HashtagText({ children, style, ...props }: Props) {
  const text = typeof children === 'string' ? children : React.Children.toArray(children).join('');
  const parts = text.split(HASHTAG_RE);
  const matches = text.match(HASHTAG_RE) || [];
  return (
    <Text {...props} style={style}>
      {parts.map((part, index) => {
        const hashtag = matches[index];
        if (index === parts.length - 1) return part;
        return (
          <React.Fragment key={`${hashtag}:${index}`}>
            {part}
            <Text
              accessibilityRole="link"
              accessibilityLabel={`Open hashtag ${hashtag.slice(1)}`}
              onPress={(event) => {
                event.stopPropagation();
                router.push({ pathname: '/hashtag/[tag]', params: { tag: normalizeHashtag(hashtag) } } as never);
              }}
              style={{ color: Colors.primary }}
            >
              {hashtag}
            </Text>
          </React.Fragment>
        );
      })}
    </Text>
  );
}
